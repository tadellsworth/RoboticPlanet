// The Salt Mirror's buttons, clicked in the real game: node tools/salt-e2e.js
// The menu's row for it, Follow Trail, Spread Out and Break the Crust from the bar and from a Warbot's panel, a Mortar Pit's
// Break the Crust, what a hidden robot shows, the tips, and that drawing it all changes nothing in the game.
'use strict';
const path = require('node:path'), { chromium } = require('playwright');
const PAGE = 'file://' + path.join(__dirname, '..', 'index.html');
let bad = 0; const say = (ok, what, more) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (more ? ': ' + more : '')); };
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage(), errs = []; p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto(PAGE, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await p.evaluate(() => { UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s.salt); UI.menu.size = 1; UI.menu.seed = 5; UI.menu.murmur = 'off'; UI.menu.biomeRnd = false; });
  say(await p.evaluate(() => shapeLive(UI.menu.shape) && !noSkyShape(UI.menu.shape) && /Salt Mirror/.test(noTerrWhy(UI.menu.shape)) && /Salt Mirror/.test(ugWhyNot(UI.menu.shape))), 'the menu offers it, with Uplinks, and says why there are no territories or caves');
  await p.click('#m-new'); await p.waitForFunction(() => S && S.salt && S.time > 0.5);
  const st = (f, a) => p.evaluate(f, a), at = (x, y) => st(([x, y]) => { const q = worldToScreen(x, y); return [q.x, q.y]; }, [x, y]);
  const look = async (x, y, z = 40) => { await st(([x, y, z]) => { R.cam.x = x; R.cam.y = y; R.cam.z = z; }, [x, y, z]); await p.waitForTimeout(400); };
  const click = async (x, y, how) => { const q = await at(x, y); await p.mouse.move(...q); await p.waitForTimeout(400); await p.mouse.click(...q, how); await p.waitForTimeout(400); };
  /** Run the game on until ok() is true, at most s seconds of its time (by hand: quick, and the same on a slow machine). */
  const run = (ok, s) => st(([ok, s]) => { const f = eval(ok); let n = 0; while (!f() && n < s / SIM_STEP) { simStep(SIM_STEP); n++; } return f(); }, [String(ok), s]);
  await st(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) closeBriefing(); setSpeed(0, true); for (const q of S.players) q.ai = false;
    window.bot = (o, kind, x, y) => { const u = addBot(o, kind, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.bat = 100; if (isArmy(u)) u.ammo = botMag(kind, o); u.task = { type: 'stand', i: Math.floor(x), j: Math.floor(y) }; return u.id; };
    // Open salt with six tiles of it all round, nearest the middle of the map: everything below happens there.
    let best = -1, bd = 1e9; for (let t = 0; t < S.W * S.H; t++) { const i = t % S.W, j = (t / S.W) | 0; let ok = true; for (let b = -3; b <= 3 && ok; b++) for (let a = -4; a <= 4 && ok; a++) ok = inMap(i + a, j + b) && saltThin(tIdx(i + a, j + b)); const d = dist2(i, j, S.W / 2, S.H * 0.62); if (ok && d < bd) { bd = d; best = t; } } window.C = [best % S.W, (best / S.W) | 0]; });
  const C = await st(() => C), c = [C[0] + 0.5, C[1] + 0.5];

  // A rival Warbot crosses, seen by nobody: hidden, and its trail stays.
  const foe = await st(([x, y]) => { const id = bot(1, 'warbot', x - 3.5, y); orderMove(1, [id], Math.floor(x + 3), Math.floor(y)); return id; }, c);
  await run(() => S.salt.tr.length >= 5, 30); await look(...c);
  say(await st((id) => getE(id).kh === 1 && seaUnseen(getE(id)) && S.salt.tr.some((q) => q[2] === 1), foe), 'a rival Warbot far from everything of yours is hidden, and leaves a trail');
  const h0 = await st(() => hashState()); await p.mouse.move(500, 400); await p.waitForTimeout(900); await p.mouse.move(800, 500); await p.waitForTimeout(900);
  say(h0 === await st(() => hashState()), 'drawing it and pointing at it change nothing in the game');
  const tr = await st(() => { const q = S.salt.tr.filter((q) => q[2] === 1)[1]; return [(q[0] % S.W) + 0.5, ((q[0] / S.W) | 0) + 0.5]; });
  await p.mouse.move(...(await at(...tr))); await p.waitForTimeout(900); say(await st(() => /Enemy trail/.test(document.body.innerText) && /ago/.test(document.body.innerText)), 'pointing at its trail says whose it is and how old');

  // Follow Trail, from the bar.
  const us = await st(([x, y]) => [0, 1, 2, 3].map((k) => bot(ME, 'warbot', x - 3.5 + 0.4 * k, y + 2.6)), c);
  await st((us) => { closeSheet(); selectBots(us, false); }, us); await p.waitForTimeout(400);
  say(await p.isVisible('#sel-spread') && await p.isVisible('#sel-trail') && await p.isVisible('#sel-crust'), 'Spread Out, Follow Trail and Break the Crust are on the bar with Warbots selected');
  await p.click('#sel-trail'); await click(...tr); say(await st(() => S.salt.hunts.some((h) => h.p === ME)), 'Follow Trail and a click on the trail send them along it'); say(await run(() => S.players[ME].stats.saltFound > 0, 60), 'they find the robot that made it');
  await st((id) => { const u = getE(id); if (u) killBot(u, true); }, foe);

  // Spread Out.
  await st((us) => selectBots(us, false), us); await look(...c); await p.click('#sel-spread'); await click(c[0] - 2, c[1] + 2); say(await st((us) => us.every((i) => getE(i).wide), us), 'Spread Out and a click on the salt give each its own way');
  await p.click('#sel-crust'); await p.waitForTimeout(300); say(await st(() => !!saltAim()), 'Break the Crust asks for a spot'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); say(!await st(() => saltAim()), 'Esc closes it');

  // Break the Crust, from a Warbot's panel, under two rivals.
  await st(([x, y]) => { bot(1, 'warbot', x, y); bot(1, 'warbot', x + 0.2, y + 0.2); }, c); await run(() => false, 1);
  await st((us) => { selectBots([], false); openBotSheet(getE(us[0])); }, us); await p.waitForTimeout(400); say(/^(Yes|No): /.test(await st(() => $('sh-salt-hid').textContent)), 'its panel says whether it is hidden', await st(() => $('sh-salt-hid').textContent));
  await p.click('#sh-crust'); await click(...c); say(await st((us) => us.some((i) => { const t = getE(i).task; return t && t.salt !== undefined; }), us), 'Break the Crust on a Warbot\'s panel and a click on the salt give it the job');
  say(await st(() => /send more robots/.test(document.body.innerText)), 'and it says that one Warbot has too little Ammo for it');
  const more = await st(([x, y]) => [0, 1, 2, 3, 4].map((k) => bot(ME, 'warbot', x - 3 + 0.4 * k, y + 3)), c); await st((ids) => { closeSheet(); selectBots(ids, false); }, more); await p.waitForTimeout(400); await p.click('#sel-crust'); await click(...c);
  say(await run(() => S.salt.hole[tIdx(...C)] !== undefined, 120), 'five more from the bar break it'); say(await st(() => S.bots.some((u) => u.owner === 1 && u.saltT > S.time)), 'the rivals on it are stuck');

  // A Mortar Pit: two shells.
  const m = await st(([x, y]) => { selectBots([], false); closeSheet(); const t = nearestTile(tIdx(Math.floor(x), Math.floor(y) + 6), (q) => walkable(q) && !S.bAt[q] && !S.res[q] && !S.road[q]), b = addBuilding(ME, 'mortar', t % S.W, (t / S.W) | 0, true); b.stock.ammo = 20; openBuildingSheet(b); return b.id; }, c);
  await look(c[0], c[1] + 1, 34); await p.waitForTimeout(400); await p.click('#sh-crust'); await click(c[0] - 2, c[1]); say(await st((m) => getE(m).iceT === tIdx(C[0] - 2, C[1]), m), 'Break the Crust on a Mortar Pit\'s panel and a click pick the spot'); say(await run(() => S.salt.hole[tIdx(C[0] - 2, C[1])] !== undefined, 60), 'its shells break it');

  say(!errs.length, 'no errors on the page', errs.slice(0, 3).join(' | '));
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message.slice(0, 600)); process.exit(1); });

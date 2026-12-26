// The Geode's buttons, clicked in the real game: node tools/geode-e2e.js
// The menu's row for it, Turn Crystal (pick a crystal, pick an arrow), a crystal's panel and Shoot Crystal, a heap shot from
// the bar, a right-click on a crystal, a Mortar Pit's Shoot Crystal, the Heart's panel, a road tapped onto a crystal, and that
// drawing the light changes nothing in the game.
'use strict';
const path = require('node:path'), { chromium } = require('playwright');
const PAGE = 'file://' + path.join(__dirname, '..', 'index.html');
let bad = 0; const say = (ok, what, more) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (more ? ': ' + more : '')); };
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage(), errs = []; p.setDefaultTimeout(90000);
  p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto(PAGE, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await p.evaluate(() => { UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s.geode); UI.menu.size = 1; UI.menu.seed = 5; UI.menu.murmur = 'off'; UI.menu.biomeRnd = false; });
  say(await p.evaluate(() => shapeLive(UI.menu.shape) && !!noUplinksWhy(UI.menu.shape) && /Geode/.test(noTerrWhy(UI.menu.shape)) && /Geode/.test(ugWhyNot(UI.menu.shape))), 'the menu offers it, and says why there are no Uplinks, territories or caves');
  await p.click('#m-new'); await p.waitForFunction(() => S && S.geode && S.time > 0.5);
  const st = (f, a) => p.evaluate(f, a), at = (x, y) => st(([x, y]) => { const q = worldToScreen(x, y); return [q.x, q.y]; }, [x, y]);
  const look = async (x, y, z = 40) => { await st(([x, y, z]) => { R.cam.x = x; R.cam.y = y; R.cam.z = z; }, [x, y, z]); await p.waitForTimeout(400); };
  const click = async (x, y, how) => { const q = await at(x, y); await p.mouse.move(...q); await p.waitForTimeout(400); await p.mouse.click(...q, how); await p.waitForTimeout(400); };
  /** Run the game on until ok() is true, at most s seconds of its time (by hand: quick, and the same on a slow machine). */
  const run = (ok, s) => st(([ok, s]) => { const f = eval(ok); let n = 0; while (!f() && n < s / SIM_STEP) { simStep(SIM_STEP); n++; } return f(); }, [String(ok), s]);
  await st(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) closeBriefing(); setSpeed(0, true); for (const q of S.players) q.ai = false;
    window.bots = (kind, x, y, n) => { const out = []; for (let k = 0; k < n; k++) { const t = nearestTile(tIdx(Math.floor(x) + (k % 2), Math.floor(y) + (k >> 1)), (q) => walkable(q) && gemAt(q) < 2), u = addBot(ME, kind, t % S.W, (t / S.W) | 0); u.bat = 100; if (isArmy(u)) u.ammo = botMag(kind, ME); u.task = { type: 'hold', x: u.x, y: u.y }; out.push(u.id); } return out; }; });
  const gemXY = (k) => st((k) => gemPlace(k).slice(0, 2), k);

  const h0 = await st(() => hashState()); await p.mouse.move(500, 400); await p.waitForTimeout(900); await p.mouse.move(800, 500); await p.waitForTimeout(900);
  say(h0 === await st(() => hashState()), 'drawing the light and pointing at it change nothing in the game');

  // Turn Crystal, from the bar: the crystal, then an arrow.
  const g0 = await gemXY(0), ids = await st(([x, y]) => bots('warbot', x - 2, y + 2, 2), g0);
  await look(...g0); await st((ids) => selectBots(ids, false), ids); await p.waitForTimeout(400);
  say(await p.isVisible('#sel-turn') && await p.isVisible('#sel-shoot'), 'Turn Crystal and Shoot Crystal are on the bar with Warbots selected');
  await p.click('#sel-turn'); await click(...g0); const ring = await st(() => { const A = gemAim(); return A && A.k; }); say(ring === 0, 'a click on a crystal opens its ring of arrows', String(ring));
  await click(g0[0], g0[1] - 2.2); const way = await st((ids) => ids.map((i) => getE(i).task).filter((t) => t && t.gem === 'turn' && t.k === 0)[0], ids);
  say(!!way && way.a === 6, 'a click on the arrow that points up gives a Warbot the job', JSON.stringify(way));
  say(await run(() => S.geode.a[0] === 6, 60), 'the crystal turns');

  // Its panel: Shoot Crystal, with ten Warbots about.
  await st(([x, y]) => bots('warbot', x - 3, y + 4, 10), g0);
  await st(() => { selectBots([], false); closeSheet(); }); await click(...g0);
  say(await st(() => !$('sheet').hidden && !!$('gm-turn') && !!$('gm-shoot') && /geode/i.test($('sheet').innerText)), 'a click on a crystal opens its panel, with Turn Crystal and Shoot Crystal');
  await p.click('#gm-shoot'); await p.waitForTimeout(300); say(await run(() => S.geode.gone[0] > 0, 90), 'Shoot Crystal blows it up');
  say(await run(() => !S.geode.gone[0], 300), 'and it grows back');

  // An orange heap, from the bar; and a right-click on a crystal.
  const h1 = await gemXY(100), ids2 = await st(([x, y]) => bots('warbot', x - 3, y + 4, 4), h1);
  await st((ids) => { closeSheet(); selectBots(ids, false); }, ids2); await look(...h1); await p.click('#sel-shoot'); await click(...h1);
  say(await st((ids) => ids.some((i) => { const t = getE(i).task; return t && t.gem === 'shoot'; }), ids2), 'Shoot Crystal and a click on a heap give Warbots the job'); say(await run(() => !!S.geode.open[0], 90), 'the heap blows up');
  const g1 = await gemXY(1), w = await st(([x, y]) => bots('warbot', x - 2, y + 2, 1), g1); await st((ids) => selectBots(ids, false), w); await look(...g1); await click(...g1, { button: 'right' });
  say(await st(() => { const A = gemAim(); return !!A && A.act === 'turn' && A.k === 1; }), 'a right-click on a crystal with a Warbot selected opens the ring'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); say(!await st(() => gemAim()), 'Esc closes it');

  // A Worker's panel: Turn Crystal.
  const wk = await st(([x, y]) => { selectBots([], false); const id = bots('worker', x - 2, y + 2, 1)[0]; openBotSheet(getE(id)); return id; }, g1); await p.click('#sh-turn'); await click(...g1); await click(g1[0], g1[1] - 2.2);
  say(await st((id) => { const t = getE(id).task; return !!t && t.gem === 'turn' && t.k === 1 && t.a === 6; }, wk), 'Turn Crystal on a Worker\'s panel sends that Worker');

  // A Mortar Pit: Shoot Crystal.
  const m = await st(([x, y]) => { selectBots([], false); closeSheet(); const t = nearestTile(tIdx(Math.floor(x) + 3, Math.floor(y) + 6), (q) => walkable(q) && !S.bAt[q] && !S.res[q] && !S.road[q] && !gemKeepWhy(q)), b = addBuilding(ME, 'mortar', t % S.W, (t / S.W) | 0, true); b.stock.ammo = 20; openBuildingSheet(b); return b.id; }, g1);
  await look(...g1, 34); await p.click('#sh-gem'); await click(...g1); say(await run(() => S.geode.gone[1] > 0, 200), 'a Mortar Pit told to Shoot Crystal blows up the crystal picked', 'pit ' + m);

  // The Heart's panel, and a road tapped onto a crystal.
  await st(() => closeSheet()); const H = await st(() => S.geode.gems.length - 1), hx = await gemXY(H); await look(...hx); await click(...hx);
  say(await st(() => !$('sheet').hidden && !!$('gm-turn') && !!$('gm-roof') && !$('gm-shoot')), 'the Heart\'s panel has Turn Crystal and Point at the Roof, and no Shoot Crystal');
  await st(() => { closeSheet(); selectBots([], false); }); const g2 = await gemXY(2); await look(...g2); await p.keyboard.press('r'); await p.waitForTimeout(600); await click(...g2);
  const words = await st(() => $('banner').innerText); say(/crystal/i.test(words), 'a road tapped onto a crystal says a crystal is there', words.split('\n')[0].slice(0, 90));

  say(!errs.length, 'no errors on the page', errs.slice(0, 3).join(' | '));
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message.slice(0, 600)); process.exit(1); });

// The Giant Forest's buttons, clicked in the real game: node tools/forest-e2e.js
// Cut Tree (pick a tree, point the way), a trunk's panel and Clear the Trunk, a tree's panel and Burn Tree, a Mortar Pit's
// Shoot a Tree Down, a road tapped onto a tree, and that drawing the forest changes nothing in the game.
'use strict';
const path = require('node:path'), { chromium } = require('playwright');
const PAGE = 'file://' + path.join(__dirname, '..', 'index.html');
let bad = 0; const say = (ok, what, more) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (more ? ': ' + more : '')); };
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage(), errs = []; p.setDefaultTimeout(90000);
  p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto(PAGE, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await p.evaluate(() => { UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s.forest); UI.menu.size = 1; UI.menu.seed = 5; UI.menu.murmur = 'off'; UI.menu.biomeRnd = false; });
  await p.click('#m-new'); await p.waitForFunction(() => S && S.forest && S.time > 0.5);
  const st = (f, a) => p.evaluate(f, a), at = (x, y) => st(([x, y]) => { const q = worldToScreen(x, y); return [q.x, q.y]; }, [x, y]);
  const look = async (x, y, z = 40) => { await st(([x, y, z]) => { R.cam.x = x; R.cam.y = y; R.cam.z = z; }, [x, y, z]); await p.waitForTimeout(500); };
  const click = async (x, y) => { const q = await at(x, y); await p.mouse.move(...q); await p.waitForTimeout(500); await p.mouse.click(...q); await p.waitForTimeout(500); };
  /** Run the game on until ok() is true, at most s seconds of its time (by hand: quick, and the same on a slow machine). */
  const run = (ok, s) => st(([ok, s]) => { const f = eval(ok); let n = 0; while (!f() && n < s / SIM_STEP) { simStep(SIM_STEP); n++; } return f(); }, [String(ok), s]);
  await st(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) closeBriefing(); setSpeed(0, true); for (const q of S.players) q.ai = false; });

  // Drawing the forest and pointing at it leaves the game as it is.
  const h0 = await st(() => hashState()); await p.mouse.move(500, 400); await p.waitForTimeout(900); await p.mouse.move(800, 500); await p.waitForTimeout(900);
  say(h0 === await st(() => hashState()), 'drawing the forest and pointing at it change nothing in the game');

  // Cut Tree: two Torches, a tree with open ground beside it, and the way it falls.
  const T = await st(() => {
    const F = S.forest, L = getE(S.players[ME].lander); let best = null;
    F.trees.forEach((q, k) => { if (woodWhy(k) || dist2(q[0], q[1], L.x, L.y) < 100) return; for (let n = 0; n < 16; n++) { const a = n * Math.PI / 8, c = Math.cos(a), s = Math.sin(a); let free = 0; for (let r = 2; r < 10; r++) { const i = Math.floor(q[0] + c * r), j = Math.floor(q[1] + s * r); if (inMap(i, j) && S.terrain[tIdx(i, j)] === T_GROUND && woodTrunk(tIdx(i, j)) < 0) free++; } const d = dist2(q[0], q[1], L.x, L.y) - free * 500; if (!best || d < best.d) best = { k, d, x: q[0], y: q[1], c, s }; } });
    const ids = [[best.s, -best.c], [-best.s, best.c]].map(([u, v]) => { const t = addBot(ME, 'torch', best.x, best.y); t.x = best.x - best.c * 2.4 + u; t.y = best.y - best.s * 2.4 + v; t.bat = 100; t.maxHp = t.hp = 9999; t.task = { type: 'hold', x: t.x, y: t.y }; return t.id; });
    window.K = best.k; return { ...best, ids };
  });
  await look(T.x, T.y); await st((ids) => selectBots(ids, false), T.ids); await p.waitForTimeout(500);
  say(await st(() => !$('sel-cut').hidden && !$('sel-burn').hidden), 'Cut Tree and Burn Tree are on the bar with Torches selected');
  await p.click('#sel-cut'); await click(T.x, T.y); await click(T.x + T.c * 6, T.y + T.s * 6);
  const task = await st((ids) => ids.map((i) => getE(i).task).filter((t) => t && t.type === 'tideburn' && t.wood).length, T.ids);
  say(task === 2, 'a click on the tree and one the way it should fall give both Torches the job', String(task));
  say(await run(() => S.forest.st[K] === 2, 60), 'the tree comes down');

  // The trunk's panel.
  await st(() => selectBots([], false));
  const log = await st(() => { const t = Object.keys(S.forest.log).map(Number).find((q) => S.forest.log[q] === K && !woodSpan(q)); return [t % S.W + 0.5, ((t / S.W) | 0) + 0.5]; });
  await look(...log); await click(...log);
  say(await st(() => !$('sheet').hidden && !!$('wd-clear')), 'a click on the trunk opens its panel, with Clear the Trunk');
  await p.click('#wd-clear'); await p.waitForTimeout(300);
  say(await st(() => S.bots.some((u) => u.owner === ME && u.task && u.task.type === 'logclear')) || await run(() => S.bots.some((u) => u.owner === ME && u.task && u.task.type === 'logclear'), 10), 'Clear the Trunk sends a Worker');

  // A standing tree's panel: Burn Tree.
  await st(() => closeSheet());
  const T2 = await st(() => { let k = -1, d = 1e9; S.forest.trees.forEach((q, n) => { const e = dist2(q[0], q[1], R.cam.x, R.cam.y); if (S.forest.st[n] === 0 && !(S.forest.fire[n] > 0) && e < d) { d = e; k = n; } }); window.K2 = k; return S.forest.trees[k].slice(0, 2); });
  await look(...T2); await click(...T2);
  say(await st(() => !$('sheet').hidden && !!$('wd-burn')), 'a click on a tree opens its panel, with Burn Tree');
  await p.click('#wd-burn'); await p.waitForTimeout(300);
  say(await run(() => S.forest.fire[K2] > 0, 90), 'Burn Tree sets it on fire');

  // A Mortar Pit: Shoot a Tree Down.
  const T3 = await st(() => {
    closeSheet(); const F = S.forest, L = getE(S.players[ME].lander); let m = null;
    for (let r = 4; r < 16 && !m; r++) for (let n = 0; n < 64 && !m; n++) { const i = Math.floor(L.x + Math.cos(n / 10) * r), j = Math.floor(L.y + Math.sin(n / 10) * r), t = tIdx(i, j); if (inMap(i, j) && walkable(t) && !S.bAt[t] && !S.res[t] && !S.road[t] && !woodKeepWhy(t)) m = addBuilding(ME, 'mortar', i, j, true); }
    m.built = true; m.stock.ammo = 20; window.MRT = m.id; let k = -1, d = 1e9;
    F.trees.forEach((q, n) => { const e = dist2(q[0], q[1], m.x, m.y); if (!woodWhy(n) && !(F.fire[n] > 0) && !woodMortarWhy(m, q[0], q[1]) && e < d) { d = e; k = n; } });
    window.K3 = k; openBuildingSheet(m); return k < 0 ? null : F.trees[k].slice(0, 2);
  });
  await look(...T3); await p.click('#sh-tree'); await click(...T3); await st(() => { window.HP3 = S.forest.hp[K3]; });
  say(await run(() => S.forest.hp[K3] < HP3 || S.forest.st[K3] > 0, 30), 'Shoot a Tree Down: the Mortar Pit hits the tree picked');

  // A road tapped onto a tree says why not.
  await st(() => { closeSheet(); selectBots([], false); }); const T4 = await st(() => { const L = getE(S.players[ME].lander); let k = -1, d = 1e9; S.forest.trees.forEach((q, n) => { const e = dist2(q[0], q[1], L.x, L.y); if (S.forest.st[n] === 0 && e < d) { d = e; k = n; } }); return S.forest.trees[k].slice(0, 2); });
  await look(...T4); await p.keyboard.press('r'); await p.waitForTimeout(700); await click(...T4);
  const words = await st(() => $('banner').innerText); say(/giant tree stands here/i.test(words), 'a road tapped onto a tree says a tree is there', words.split('\n')[0].slice(0, 90));

  say(!errs.length, 'no errors on the page', errs.slice(0, 3).join(' | '));
  console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message.slice(0, 600)); process.exit(1); });

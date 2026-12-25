// Browser check that a click isn't lost when what it is on redraws itself between the press and the release (pressIn,
// liveHtml and afterPress in js/ui.js), on index.html loaded from file:// (no server), with a real mouse. In a running game
// it presses on an army's card, the line of robots in no army, a commander's Send and Ignore, the goal card, the robot count, a
// message's Go, and a button on two panels, has the numbers on them change and the game's own quarter-second redraw run
// while the button is down, lets go, and checks that the click did its work. Then a group's card dragged onto the map
// through the same redraws; that the cards go on changing after a press, and when a release never comes; and that a press
// on something gone by the release does nothing.
// Usage: node tools/lost-clicks-e2e.js [index.html] (another copy of the game to try it on: an older one fails)
const path = require('node:path');
const { chromium } = require('playwright');
const url = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 940 } })).newPage(), errors = [];
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); } catch (e) { /* none */ }
    // LOST: the game never hears of a release (these run before its own listeners).
    for (const ev of ['pointerup', 'mouseup', 'click']) window.addEventListener(ev, (e) => { if (window.LOST) e.stopImmediatePropagation(); }, true);
    // A group's card held 550 ms opens its panel: a slow machine mustn't make that of a press here.
    const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms === 550 ? 60000 : ms, ...a);
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.murmur = 'off'; UI.menu.events = 0; UI.menu.players = 2; UI.menu.size = 3; UI.menu.seed = 21; });
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForFunction(() => UI.inGame && S && S.players.length === 2, null, { timeout: 60000 });
  // On the way to the rival (kept quiet): a group of 8 under your orders and one of 5 under a commander, holding a line;
  // 10 more by the base to send. And a Research Lab with goods for some of its upgrades.
  const setup = await page.evaluate(() => {
    S.players[1].aiT = 1e9;
    const B = getE(S.players[0].lander), r = frontBase(1), x = B.x + (r.x - B.x) * 0.45, y = B.y + (r.y - B.y) * 0.45, z = S.zone[tIdx(B.x + 1, B.y)];
    const free = (x, y, d) => { for (let q = 0; q < 16; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const a = Math.floor(x) + i, b = Math.floor(y) + j; if (Math.max(Math.abs(i), Math.abs(j)) === q && inMap(a, b) && walkable(tIdx(a, b)) && S.zone[tIdx(a, b)] === z && !S.buildings.some((q) => !q.dead && Math.abs(q.x - a) < d && Math.abs(q.y - b) < d)) return [a, b]; } return null; };
    const put = (n, x, y) => Array.from({ length: n }, (_, k) => { const s = free(x + (k % 4), y + (k >> 2), 1); return addBot(0, 'warbot', s[0], s[1]); }); // (tiles: half a tile further, the last row lies over the map's edge, where the caves' rows begin)
    const L = free(B.x + 6, B.y + 6, 3), lab = addBuilding(0, 'lab', L[0], L[1], true);
    for (const g of ['chip', 'crystal', 'alloy', 'cement', 'panel']) B.stock[g] = 60;
    computeZones(); computeTerritory();
    const us = put(8, x, y), cs = put(5, x + 6, y), rest = put(10, B.x - 5, B.y + 5);
    const g = agById(agNew(0, us.map((u) => u.id))), c = agById(agNew(0, cs.map((u) => u.id)));
    const p = [agSpot(Math.floor(x + 5), Math.floor(y + 3)), agSpot(Math.floor(x + 11), Math.floor(y + 3))];
    const why = act('cmdSet', [c.id, [], 'line', p, 0, 1]);
    centerOn(x, y); FR.t = -1e9; refreshAgCards();
    window.E2E = { g: g.id, c: c.id, lab: lab.id, x, y, n: 0, asked: 0, rest: rest.map((u) => u.id) };
    // Something new to show each time: health down, a request that wants more, a stock that comes and goes, a message.
    E2E.change = () => {
      E2E.n++;
      for (const q of [agById(E2E.g), agById(E2E.c)]) if (q) for (const u of agMembers(q)) u.hp = u.maxHp * (0.95 - 0.05 * (E2E.n % 9));
      const o = agById(E2E.c) && agById(E2E.c).ord; if (o && o.rq) { o.rq.b++; o.rq.n = o.rq.n > 5 ? 4 : o.rq.n + 1; }
      B.stock.alloy = B.stock.alloy ? 0 : 60;
      if (E2E.say) toast(`Something else happened (${++E2E.said}).`, 'info');
    };
    E2E.said = 0;
    // n redraws by the game's own loop, each with new numbers.
    E2E.tick = async (n) => { for (let k = 0; k < n; k++) { E2E.change(); UI.hudT = 0; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } };
    E2E.ask = () => { const o = agById(E2E.c).ord; o.ax = { k: 'more', s: S.time, l: S.time + 1e6, z: 0, q: {} }; o.rq = { id: S.tick * 10 + ++E2E.asked, k: 'more', n: 4, a: 5, b: 9, t: S.time }; UI.hudT = 0; return o.rq.id; };
    E2E.shows = (q) => { const el = document.querySelector(`#agcards .agcard[data-g="${agById(q).n}"]`); return !!el && el.title.includes(`health ${agStats(agById(q)).hp}%`); };
    return { why, fronts: FR.list.map((f) => [f.id, f.ids.length]), us: us.length };
  });
  check('a front, a group and a commander to begin with', setup.fronts.length === 1 && setup.why !== null && await page.evaluate(() => cmdOn(agById(E2E.c))), setup);
  const spot = async (sel) => {
    await page.waitForFunction((s) => { const e = document.querySelector(s); return e && e.getClientRects().length; }, sel, { timeout: 15000 });
    return page.evaluate((s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, at = document.elementFromPoint(x, y); return { x, y, on: !!at && (e.contains(at) || at.contains(e)), at: at && (at.id || at.className) }; }, sel);
  };
  /** The mouse goes down on sel, the game redraws twice with new numbers (and `mid` happens), and the mouse comes up. */
  const press = async (sel, mid) => {
    const p = await spot(sel); if (!p.on) console.log(`(something lies over ${sel}: ${p.at})`);
    await page.mouse.move(p.x, p.y); await page.mouse.down();
    if (mid) await page.evaluate(mid);
    await page.evaluate(() => E2E.tick(2));
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  const none = () => page.evaluate(() => { closeSheet(); selectBots([], false); AGK.tapN = -1; });
  const until = (f, a, ms) => page.waitForFunction(f, a, { timeout: ms || 3000 }).then(() => true, () => false);

  // The cards.
  let r;
  await none(); await press('#agcards .ar-row [data-a="lsel"]');
  check('a click on the robots in no army selects them', await page.evaluate(() => UI.sel.length >= 9 && UI.sel.every((id) => !getE(id).grp)), await page.evaluate(() => UI.sel.length));
  await none(); await press('#agcards .agcard[data-g="1"] .ag-name');
  check('a click on a group\'s card selects it', await page.evaluate(() => UI.sel.length === 8), await page.evaluate(() => UI.sel.length));
  const was = await page.evaluate(() => { const q = document.querySelector('#agcards .agcard[data-g="1"]').title; E2E.change(); return q; });
  r = await until(() => E2E.shows(E2E.g)); const now = await page.evaluate(() => document.querySelector('#agcards .agcard[data-g="1"]').title);
  check('and the cards go on changing after', r && now !== was, [was, now]);
  await none(); await page.evaluate(() => { E2E.n0 = agMembers(agById(E2E.c)).length; E2E.ask(); });
  await press('#agcards [data-ask="send"]');
  r = await page.evaluate(() => ({ was: E2E.n0, n: agMembers(agById(E2E.c)).length, open: !!agById(E2E.c).ord.rq }));
  check('Send on a request\'s card sends them', r.n > r.was && !r.open, r);
  await page.evaluate(() => { delete agById(E2E.c).ord.rq; E2E.ask(); });
  await press('#agcards [data-ask="ignore"]');
  check('Ignore puts it away', await page.evaluate(() => !agById(E2E.c).ord.rq));

  // A press that outlives what it is on.
  await page.evaluate(() => { delete agById(E2E.c).ord.rq; E2E.n0 = agMembers(agById(E2E.c)).length; E2E.ask(); });
  await press('#agcards [data-ask="send"]', () => { delete agById(E2E.c).ord.rq; });
  r = await page.evaluate(() => ({ was: E2E.n0, n: agMembers(agById(E2E.c)).length }));
  check('Send on a request that is over by the release sends nobody', r.n === r.was, r);
  check('and its box is gone', await until(() => !document.querySelector('#agcards .cmd-ask')));

  // Dragged onto the map, through redraws all the way.
  await none();
  const from = await spot('#agcards .agcard[data-g="1"] .ag-name');
  const to = await page.evaluate(() => { R.cam.z = 40; centerOn(E2E.x, E2E.y); const s = agSpot(Math.floor(E2E.x - 3), Math.floor(E2E.y - 2)), a = worldToScreen(s[0] + 0.5, s[1] + 0.5), q = document.getElementById('game').getBoundingClientRect(); return { s, x: a.x + q.left, y: a.y + q.top }; });
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.evaluate(() => E2E.tick(1));
  await page.mouse.move(from.x - 20, from.y, { steps: 4 });
  await page.evaluate(() => E2E.tick(2));
  const live = await until(() => E2E.shows(E2E.g));
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 });
  await page.evaluate(() => E2E.tick(2));
  await page.mouse.move(to.x, to.y, { steps: 3 });
  const ghost = await page.evaluate(() => { const q = document.querySelector('.ag-ghost'); return q ? [parseFloat(q.style.left), parseFloat(q.style.top)] : null; });
  await page.mouse.up(); await page.waitForTimeout(400);
  r = await page.evaluate(() => ({ k: agById(E2E.g).ord.k, pts: agById(E2E.g).ord.pts, ghosts: document.querySelectorAll('.ag-ghost').length }));
  check('a group\'s card dragged onto the map: the label follows the mouse', !!ghost && Math.hypot(ghost[0] - to.x, ghost[1] - to.y) < 3, [ghost, to]);
  check('it attacks where it was dropped, and the label goes', r.k === 'attack' && r.pts.length === 1 && Math.abs(r.pts[0][0] - to.s[0]) <= 1 && Math.abs(r.pts[0][1] - to.s[1]) <= 1 && !r.ghosts, [r, to]);
  check('and the cards change meanwhile', live);

  // Elsewhere: what else redraws itself while you play.
  await none(); await page.evaluate(() => { UI.objCollapsed = false; UI.objManual = true; UI.hudT = 0; for (const t of document.querySelectorAll('#toasts > *')) t.remove(); });
  await page.waitForTimeout(300);
  await press('#objective b');
  check('a click on the goal card folds it', await page.evaluate(() => UI.objCollapsed === true));
  await press('#pop b', () => { for (let k = 0; k < 2; k++) addBot(0, 'worker', getE(S.players[0].lander).x + 3.5, getE(S.players[0].lander).y + 3.5); });
  check('a click on the count of Workers opens the workforce', await page.evaluate(() => UI.sheetKind === 'wf'), await page.evaluate(() => UI.sheetKind));
  await none(); await page.evaluate(() => { centerOn(10, 10); toast('A message with a place.', 'info', Math.floor(E2E.x), Math.floor(E2E.y)); E2E.say = true; });
  await press('#toasts .toast-go');
  r = await page.evaluate(() => { E2E.say = false; const c = screenToWorld(innerWidth / 2, innerHeight / 2); return { x: c.x, y: c.y, to: [E2E.x, E2E.y] }; });
  check('Go on a message goes there, though more came in', Math.hypot(r.x - r.to[0], r.y - r.to[1]) < 8, r);
  check('and those show after', await until(() => [...document.querySelectorAll('#toasts .toast')].some((t) => /Something else/.test(t.textContent))));
  await none(); await page.evaluate(() => { delete agById(E2E.c).ord.rq; E2E.n0 = agMembers(agById(E2E.c)).length; E2E.ask(); agCardPanel(agById(E2E.c).n); });
  await press('#ag-cmd [data-ask="ignore"]');
  check('Ignore on the group\'s panel', await page.evaluate(() => !agById(E2E.c).ord.rq));
  await page.evaluate(() => { closeSheet(); openBuildingSheet(getE(E2E.lab)); });
  await press('#sh-research button[data-k]:not([disabled])');
  check('Research on the Lab\'s panel starts it', await page.evaluate(() => !!S.players[0].research), await page.evaluate(() => getE(S.players[0].lander).stock));
  await none();

  // A group gone while its card is held: nothing happens, and the card goes.
  await press('#agcards .agcard[data-g="1"] .ag-name', () => agDisband(agById(E2E.g)));
  check('a card whose group is gone by the release does nothing', await page.evaluate(() => !UI.sel.length));
  check('and goes', await until(() => !document.querySelector('#agcards .agcard[data-g="1"]')));

  // The release never comes.
  const lost = async () => {
    const p = await spot('#agcards .agcard[data-g="2"] .ag-name');
    await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.evaluate(() => { window.LOST = true; });
    await page.mouse.up(); await page.evaluate(() => { window.LOST = false; }); await page.evaluate(() => E2E.tick(1)); return p;
  };
  let p = await lost();
  check('a release that never came: the cards change again in a few seconds', await until(() => E2E.shows(E2E.c), null, 9000));
  await page.mouse.move(p.x + 3, p.y); await page.waitForTimeout(200);
  p = await lost(); await page.mouse.move(p.x + 3, p.y);
  check('or as soon as the mouse moves with no button down', await until(() => !UI.press && E2E.shows(E2E.c), null, 1500));
  p = await spot('#agcards .agcard[data-g="2"] .ag-name');
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.evaluate(() => { window.dispatchEvent(new Event('blur')); return E2E.tick(1); });
  check('or when the window loses the focus', await until(() => !UI.press && E2E.shows(E2E.c), null, 1500));
  await page.mouse.up(); await none();
  await press('#agcards .agcard[data-g="2"] .ag-name');
  check('and the next click counts', await page.evaluate(() => UI.sel.length > 0));
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL it stopped: ' + e.message); process.exit(1); });

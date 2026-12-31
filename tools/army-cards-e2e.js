// Browser check for the armies' column at the top right (js/armies.js), on index.html loaded from file:// (no server), by
// clicking as a person does: a card an army and every robot counted once; robots in no army on a line of their own; Add on
// a card, New army, an empty army; a commander given in three clicks and Done (a front, a line of one's own, a push at a
// building, a push to a line from robots in no army); the menu's keys and ways out; F and F then a number; a press that a
// redraw falls into; a card dragged onto the map; Resume; a place renamed; the way of a push drawn with the mouse; five armies and a request at 1600x900; a building's panel opened over the column's place.
// Screenshots go to outDir. Usage: node tools/army-cards-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.', url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] }); // (file://: a panel's icon draws from local images)
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage(), errors = [];
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.addInitScript(() => {
    window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', '0'); } catch (e) { /* none */ }
    // A card held 550 ms opens its army's panel: a slow machine mustn't make that of a press or a drag here.
    const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms === 550 ? 60000 : ms, ...a);
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => { UI.menu.murmur = 'off'; UI.menu.events = 0; UI.menu.players = 2; UI.menu.size = 3; UI.menu.seed = 21; });
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForFunction(() => UI.inGame && S && S.players.length === 2);
  // An army of 5 and 16 robots in no army by an Outpost with 4 in it, on the way to the rival (kept quiet), who has an Outpost ahead. The game stands still and takes orders.
  await page.evaluate(() => {
    S.players[1].aiT = 1e9;
    const B = getE(S.players[0].lander), r = frontBase(1), at = (t) => [B.x + (r.x - B.x) * t, B.y + (r.y - B.y) * t], [x, y] = at(0.45), z = S.zone[tIdx(B.x + 1, B.y)];
    const free = (x, y, d) => { for (let q = 0; q < 16; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const a = Math.floor(x) + i, b = Math.floor(y) + j; if (Math.max(Math.abs(i), Math.abs(j)) === q && inMap(a, b) && a > 2 && b > 2 && walkable(tIdx(a, b)) && S.zone[tIdx(a, b)] === z && !S.bAt[tIdx(a, b)] && (!d || !S.buildings.some((w) => !w.dead && Math.abs(w.x - a) < d && Math.abs(w.y - b) < d))) return [a, b]; } return null; };
    const put = (n, x, y, own) => Array.from({ length: n }, (_, k) => { const s = free(x + (k % 4) - 1.5, y + ((k / 4) | 0) - 1), u = addBot(own || 0, 'warbot', s[0] + 0.5, s[1] + 0.5); u.ammo = 10; return u.id; });
    const p = free(x, y, 3), O = addBuilding(0, 'outpost', p[0], p[1], true); O.stock.ammo = 100;
    for (let k = 0; k < 4; k++) { const u = addBot(0, 'warbot', O.x + 0.5, O.y + 0.5); u.inside = O.id; u.post = O.id; u.task = null; O.garrison.push(u.id); }
    const q = free(...at(0.72), 3), E = addBuilding(1, 'outpost', q[0], q[1], true); E.stock.ammo = 100;
    computeZones(); computeTerritory();
    const five = put(5, x - 5, y + 4), loose = put(16, x + 3, y + 3), g = agNew(0, five);
    UI.paused = true; UI.plan = true; if (typeof syncPlanBanner === 'function') syncPlanBanner();
    window.E2E = { O: O.id, E: E.id, g, five, loose, x, y, free };
    R.cam.z = 26; centerOn(x, y); FR.t = -1e9; refreshAgCards();
  });
  const text = (q) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => (e.innerText || e.textContent).replace(/\s*\n\s*/g, ' | ')), q);
  const box = (q) => page.evaluate((w) => { const r = document.querySelector(w).getBoundingClientRect(); return { x: r.left, y: r.top }; }, q);
  const banner = () => page.evaluate(() => { const b = document.getElementById('banner'); return b.hidden ? '' : b.innerText.replace(/\s*\n\s*/g, ' | '); });
  const where = (i, j) => page.evaluate(([x, y]) => { const q = worldToScreen(x + 0.5, y + 0.5), r = document.getElementById('game').getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; }, [i, j]);
  const map = async (p, o) => { const s = await where(p[0], p[1]); await page.mouse.move(s[0], s[1]); await page.waitForTimeout(200); if (o !== 'hover') await page.mouse.click(s[0], s[1], o || {}); await page.waitForTimeout(250); };
  const look = (x, y, z) => page.evaluate(([a, b, c]) => { R.cam.z = c; centerOn(a, b); }, [x, y, z || 26]);
  // (keys pressed in the same moment, as a person does, however slow this machine is)
  const keys = (list) => page.evaluate((L) => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); for (const [key, code, shiftKey] of L) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code, shiftKey: !!shiftKey, bubbles: true, cancelable: true })); }, list);
  const state = () => page.evaluate(() => ({ sel: UI.sel.slice().sort((a, b) => a - b), on: [...document.querySelectorAll('#agcards .agcard.on')].map((c) => +c.dataset.g), cam: [R.cam.x, R.cam.y], gs: armyList().map((g) => ({ n: g.n, k: agMembers(g).length, goal: cmdOn(g) ? g.ord.goal : '', st: g.ord.st, pts: g.ord.pts.length, home: g.home, at: armyAt(g) })) }));

  // What the column shows.
  const c0 = await page.evaluate(() => ({ cards: document.querySelectorAll('#agcards .agcard').length, fr: document.querySelectorAll('#agcards .frcard').length, sum: [...document.querySelectorAll('#agcards .ag-count')].reduce((a, e) => a + +e.textContent, 0), rows: [...document.querySelectorAll('#agcards .ar-where')].map((e) => [+e.querySelector('b').textContent, e.innerText.replace(/\s+/g, ' ')]), tail: (document.querySelector('.ar-tail') || {}).textContent || '', all: S.bots.filter((u) => !u.dead && u.owner === ME && isArmy(u)).length, one: document.querySelector('#agcards .agcard').innerText.replace(/\s*\n\s*/g, ' | ') }));
  const guard = +(/(\d+)(?: more)? on guard/.exec(c0.tail) || [0, 0])[1];
  check('a card for the army, none for a front', c0.cards === 1 && c0.fr === 0, c0);
  check('every robot is counted once', c0.sum + c0.rows.reduce((a, r) => a + r[0], 0) + guard === c0.all, c0);
  check('the card: number, name, the place, how many, and a button for a commander', /^1 \| 1st \| .*front \| Rally \| 5 \| Holding [^|]* \| \+? ?\|? ?Assign a commander$/.test(c0.one), c0.one);
  check('robots in no army: a line with the place in words', c0.rows.some((r) => r[0] === 16 && /^16 in no army ?.*front$/.test(r[1])), c0.rows);
  await page.screenshot({ path: `${out}/army-cards-1.png` });

  // Robots in no army: a click selects them; Add puts some in the army.
  await look(20, 20);
  await page.click('.ar-row:has(.ar-dots) .ar-where');
  let s = await state();
  check('a click on their line selects them and goes there', s.sel.length === 16 && await page.evaluate((c) => Math.hypot(c[0] - E2E.x - 3, c[1] - E2E.y - 3) < 6, s.cam), s);
  await page.evaluate(() => selectBots(E2E.loose.slice(0, 6), false));
  check('6 selected: Add 6 on the card, New army and Assign a commander at the top', JSON.stringify(await text('#agcards .ag-add')) === '["Add 6"]' && /^6 selected \| New army \| Assign a commander$/.test((await text('.ar-head'))[0]), [await text('.ar-head'), await text('.ag-add')]);
  await page.screenshot({ path: `${out}/army-cards-2-add.png` });
  await page.click('#agcards [data-a="add"]');
  s = await state();
  check('Add 6: they are in, and the army is what is selected', s.gs[0].k === 11 && s.sel.length === 11 && s.on[0] === 1, s);
  check('no Add for an army that is itself selected', (await text('#agcards .ag-add')).length === 0, await text('.ag-add'));

  // New armies: of the robots selected, and an empty one that takes its home where its first robots stand.
  await page.evaluate(() => selectBots(E2E.loose.slice(6, 9), false));
  await page.click('.ar-head [data-a="selnew"]');
  s = await state();
  check('New army: the 3 selected are the 2nd', s.gs.length === 2 && s.gs[1].k === 3 && s.on[0] === 2, s);
  await page.evaluate(() => selectBots([], false));
  await page.click('.ar-head [data-a="new"]');
  check('an empty army says that it waits, and for how many', /^3 \| 3rd \| Rally \| 0 \| Waits for 6 new robots \| \+? ?\|? ?Assign a commander$/.test((await text('#agcards .agcard[data-g="3"]'))[0]), await text('#agcards .agcard[data-g="3"]'));
  // Rally: new robots all join that army, one army at a time; a second click turns it off
  const rally = async (n) => { await page.click(`#agcards .agcard[data-g="${n}"] [data-a="newb"]`); await page.waitForTimeout(400); return page.evaluate(() => [agMine().filter((g) => g.reinf).map((g) => g.n).join(), [...document.querySelectorAll('#agcards .ag-newb.on')].map((b) => b.closest('.agcard').dataset.g).join()].join('/')); };
  const rl = [await rally(3), await rally(1), await rally(1)];
  check('Rally on a card: one army at a time, off with a second click', rl.join(' ') === '3/3 1/1 /', rl);
  await page.evaluate(() => selectBots(E2E.loose.slice(9, 12), false));
  await page.click('#agcards .agcard[data-g="3"] [data-a="add"]');
  s = await state();
  check('its first robots stay where they are (its home is there, not at the Command Base)', s.gs[2].k === 3 && await page.evaluate(() => agByN(3).home.b !== S.players[0].lander), s.gs[2]);

  // A commander for the 1st: its button, Defend a front, the front, Done.
  const front = await page.evaluate(() => { const n = agMembers(agByN(1)).length, q = []; for (let j = -14; j <= 14; j++) for (let i = -14; i <= 14; i++) { const x = Math.floor(E2E.x) + i, y = Math.floor(E2E.y) + j; if (inMap(x, y) && walkable(tIdx(x, y)) && !S.bAt[tIdx(x, y)]) q.push([x, y, Math.hypot(i, j)]); } q.sort((a, b) => a[2] - b[2]); for (const [x, y] of q) { const F = cmdFrontAt(ME, x, y, n); if (F && !F.why) return [x, y]; } return null; });
  check('there is a front to defend', !!front, front);
  await look(front[0], front[1]);
  await page.click('#agcards .agcard[data-g="1"] [data-a="cmd"]');
  const menu = await text('#cmdmenu .cm-goals b');
  check('the goals: Defend a front, Push to a line, Push at a target, Harass, Fall back to a line, Escort', menu.join() === 'Defend a front,Push to a line,Push at a target,Harass,Fall back to a line,Escort', menu);
  await page.screenshot({ path: `${out}/army-cards-3-goals.png` });
  await page.click('#cmd-front');
  check('the banner says what to do, and Done waits', /border/.test(await banner()) && await page.evaluate(() => document.getElementById('banner-ok').disabled), await banner());
  await map(front, 'hover');
  check('the front under the mouse lights up, with its length in words', /^The front here: \d+ tiles?/.test(await banner()) && await page.evaluate(() => !!UI.agPick.near), await banner());
  await map(front);
  check('one click: Done, or more clicks', /^The front here: \d+ tiles?.*Done \(Enter, or the same spot again\), or click more points/.test(await banner()), await banner());
  await page.screenshot({ path: `${out}/army-cards-4-front.png` });
  await page.click('#banner-ok');
  s = await state();
  check('the 1st defends the front there, Balanced', s.gs[0].goal === 'front' && s.gs[0].st === 1 && s.gs[0].pts === 1, s.gs[0]);
  check('no panel opens, and the card shows its commander', await page.evaluate(() => document.getElementById('sheet').hidden && R.mode === 'normal' && !!document.querySelector('.agcard[data-g="1"].cmdr .ag-face')) && /Defend a front/.test((await text('.agcard[data-g="1"] .ag-goal'))[0]), await text('.agcard[data-g="1"]'));

  // Its flag is not drawn while the orders show, so it takes no click there: a robot on that spot is what a click picks.
  const flag = await page.evaluate(() => { const g = agByN(1), r = S.rallies.find((q) => q.grp === g.id); if (!r) return null; const at = () => rallyAtTap(r.x + 0.1, r.y - 0.35), was = WM.on; WM.on = true; const shown = !!at(); WM.on = false; const hid = at() === r; WM.on = was; return { shown, hid }; });
  check('a flag nobody can see takes no click; with the orders hidden it is drawn, and does', !!flag && !flag.shown && flag.hid, flag);

  // A new goal: its face, a line of one's own by clicks, one taken back, Enter; Bold.
  const line = await page.evaluate((f) => [[-1, -5], [0, 1], [1, 5]].map((d) => E2E.free(f[0] + d[0], f[1] + d[1])), front);
  await page.click('#agcards .agcard[data-g="1"] [data-a="cmd"]');
  check('the menu marks the goal it has now', (await text('#cmdmenu .now b')).join() === 'Defend a front', await text('#cmdmenu .now b'));
  await page.click('#cmd-st-2');
  await page.click('#cmd-front');
  await map(line[0]); await map(line[1]);
  check('more clicks draw a line of your own', /^Your line: \d+ tiles?.*\(2 of 5\)/.test(await banner()), await banner());
  await map(line[2]);
  check('a third point', /\(3 of 5\)/.test(await banner()), await banner());
  await map(line[2], { button: 'right' });
  check('right-click takes it back', await page.evaluate(() => UI.agPick && UI.agPick.pts.length === 2) && /\(2 of 5\)/.test(await banner()), await banner());
  await page.keyboard.press('Enter');
  s = await state();
  check('Enter is Done: it defends that line, Bold', s.gs[0].goal === 'line' && s.gs[0].pts === 2 && s.gs[0].st === 2, s.gs[0]);

  // By keys: Shift+Z, 3, then a click on the enemy's Outpost.
  await page.evaluate(() => selectBots(agMembers(agByN(2)).map((u) => u.id), false));
  await keys([['Z', 'KeyZ', true]]);
  check('Shift+Z opens the menu for the army selected', /for the 2nd/.test((await text('#cmd-for')).join()), await text('#cmdmenu'));
  await keys([['3', 'Digit3']]);
  const E = await page.evaluate(() => { const b = getE(E2E.E); return [b.x, b.y]; });
  await look(E[0], E[1]); await map(E);
  s = await state();
  check('3: Push at a target, and one click on the building gives it', s.gs[1].goal === 'push' && await page.evaluate(() => agByN(2).ord.tb === E2E.E), s.gs[1]);

  // Robots in no army, straight under a commander: Assign a commander at the top, Push to a line, two clicks, Done.
  const ahead = await page.evaluate(() => { const b = getE(E2E.O), e = getE(E2E.E), l = Math.hypot(e.x - b.x, e.y - b.y), ux = (e.x - b.x) / l, uy = (e.y - b.y) / l, at = (f) => [-4, 4].map((d) => E2E.free(b.x + ux * l * f - uy * d, b.y + uy * l * f + ux * d));
    return [0.55, 0.45, 0.65, 0.35, 0.75].map(at).find((P) => !cmdFit(ME, P, 4).why) || at(0.55); }); // (ground that can be held: see cmdFit)
  await page.evaluate(() => selectBots(E2E.loose.slice(12), false));
  await page.click('.ar-head [data-a="selcmd"]');
  await page.click('#cmd-adv');
  await look((ahead[0][0] + ahead[1][0]) / 2, (ahead[0][1] + ahead[1][1]) / 2);
  await map(ahead[0]);
  check('one point is not a line yet', await page.evaluate(() => document.getElementById('banner-ok').disabled), await banner());
  await map(ahead[1]);
  check('the line to reach, in words, and Done', /^The line to reach: [1-9]\d* tiles?/.test(await banner()) && await page.evaluate(() => !document.getElementById('banner-ok').disabled), await banner());
  await page.click('#banner-ok');
  s = await state();
  check('the 4 are a new army that pushes to that line', s.gs.length === 4 && s.gs[3].k === 4 && s.gs[3].goal === 'adv' && s.gs[3].st === 1, s.gs[3]);
  check('nobody is left in no army out there', await page.evaluate(() => armyLoose().rows.every((r) => !r.fid || r.ids.every((id) => postOf(getE(id))))), await text('.ar-loose'));

  // Ways out of the menu, and of picking.
  await page.click('#agcards .agcard[data-g="3"] [data-a="cmd"]');
  await keys([['Escape', 'Escape']]);
  check('Esc closes the menu and nothing else', await page.evaluate(() => !document.getElementById('cmdmenu') && document.getElementById('screen-pause').hidden), null);
  await page.click('#agcards .agcard[data-g="3"] [data-a="cmd"]'); await page.click('#agcards .agcard[data-g="3"] [data-a="cmd"]');
  check('the button again closes it', await page.evaluate(() => !document.getElementById('cmdmenu')), null);
  await page.click('#agcards .agcard[data-g="3"] [data-a="cmd"]'); await page.click('#cmd-harass'); await page.click('#banner-cancel');
  s = await state();
  check('Cancel: it keeps what it had', !s.gs[2].goal && await page.evaluate(() => R.mode === 'normal'), s.gs[2]);

  // F.
  // (as near as the camera can get: a view as wide as the map stays in its middle)
  const near = (a, b) => page.evaluate(([p, q]) => { const c = [R.cam.x, R.cam.y]; centerOn(q[0], q[1]); const w = [R.cam.x, R.cam.y]; R.cam.x = c[0]; R.cam.y = c[1]; return Math.hypot(p[0] - w[0], p[1] - w[1]) < 2.5; }, [a, b]), seen = [];
  await page.evaluate(() => { selectBots([], false); AGK.at = 0; AGK.chordAt = 0; });
  for (let k = 0; k < 5; k++) { await keys([['f', 'KeyF']]); const q = await state(), g = q.gs.find((w) => w.n === q.on[0]); seen.push([q.on[0], !!g && await near(q.cam, g.at) && q.sel.length === g.k]); await page.evaluate(() => { AGK.chordAt = 0; }); }
  check('F steps through the armies: selected, the camera on each, round again', JSON.stringify(seen.map((q) => q[0])) === '[1,2,3,4,1]' && seen.every((q) => q[1]), seen);
  await keys([['f', 'KeyF'], ['4', 'Digit4']]); s = await state();
  check('F then 4: the 4th', s.on.join() === '4' && await near(s.cam, s.gs[3].at), s);
  await keys([['f', 'KeyF'], ['2', 'Digit2'], ['f', 'KeyF'], ['#', 'Digit3', true]]); s = await state();
  check('F then Shift+3: the 3rd added to the 2nd', s.sel.length === s.gs[1].k + s.gs[2].k, s);
  await page.evaluate(() => { selectBots([], false); AGK.chordAt = 0; });
  await keys([['3', 'Digit3']]);
  check('a number on its own is still a control group', (await state()).sel.length === 0, await state());

  // All of a card selects its army, but for its buttons: its place and its lower half too.
  for (const q of ['.ag-place', '.ag-face', '.ag-goal', '.ag-doing', '.ag-count']) {
    await page.evaluate(() => { selectBots([], false); AGK.tapAt = 0; refreshAgCards(); }); await page.click(`#agcards .agcard[data-g="1"] ${q}`);
    const r = await page.evaluate(() => [UI.sel.length === agMembers(agByN(1)).length, !document.getElementById('cmdmenu'), !document.getElementById('frmenu')]); check(`a click on ${q} selects the army and opens nothing`, r.every(Boolean), r);
  }
  await page.evaluate(() => { selectBots([], false); AGK.tapAt = 0; });

  // A click on a card selects it, a second goes there; a redraw in the middle of a press loses nothing.
  await look(20, 20);
  await page.click('#agcards .agcard[data-g="1"] [data-a="sel"]'); s = await state();
  const c1 = s.cam.slice();
  check('a click selects the army, the camera stays', s.on.join() === '1' && c1[0] < 40, s);
  await page.waitForTimeout(600);
  await page.click('#agcards .agcard[data-g="1"] [data-a="sel"]'); s = await state();
  check('again: the camera goes there', await near(s.cam, s.gs[0].at), s);
  const b3 = await box('#agcards .agcard[data-g="3"] [data-a="cmd"]');
  await page.mouse.move(b3.x + 16, b3.y + 11); await page.mouse.down();
  await page.evaluate(() => { for (const u of agMembers(agByN(3))) u.hp = Math.round(u.maxHp * 0.4); refreshAgCards(); uiTick(0.3); });
  await page.mouse.up();
  check('a card that changes under a press still takes the click', await page.evaluate(() => !!document.getElementById('cmdmenu')), null);
  await keys([['Escape', 'Escape']]);

  // Dragged onto the map; and an order of yours, with Resume.
  await look(E[0], E[1]);
  const b2 = await box('#agcards .agcard[data-g="3"] .ag-name'), to = await where(E[0], E[1]);
  await page.mouse.move(b2.x + 5, b2.y + 8); await page.mouse.down(); await page.mouse.move(b2.x - 60, b2.y + 40, { steps: 3 }); await page.mouse.move(to[0], to[1], { steps: 3 }); await page.mouse.up();
  check('a card dragged onto the map sends the army', await page.evaluate(() => agByN(3).ord.k === 'attack' && Math.hypot(agByN(3).ord.pts[0][0] - getE(E2E.E).x, agByN(3).ord.pts[0][1] - getE(E2E.E).y) < 3), await page.evaluate(() => agByN(3).ord));
  // One robot of it ordered away: it steps out, the rest carry on, and Bring back sends it back.
  const one = await page.evaluate(() => { const g = agByN(1), us = agMembers(g), u = us[0]; act('command', [[u.id], { i: Math.floor(u.x) + 1, j: Math.floor(u.y) }]); selectBots([], false); refreshAgCards(); return { n: us.length, now: agMembers(g).length, p: g.paused }; });
  check('one robot ordered away steps out; the card offers Bring back', one.now === one.n - 1 && !one.p && /Bring 1 back/.test((await text('.agcard[data-g="1"]'))[0]), [one, await text('.agcard[data-g="1"]')]);
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${out}/bring-back.png` });
  await page.click('.agcard[data-g="1"] [data-a="callin"]');
  check('Bring back: it is in the army again', await page.evaluate((n) => agMembers(agByN(1)).length === n && !agOuts(agByN(1)).length, one.n), null);
  await page.evaluate(() => { const us = agMembers(agByN(1)), u = us[0]; act('command', [us.map((v) => v.id), { i: Math.floor(u.x) + 1, j: Math.floor(u.y) }]); refreshAgCards(); });
  check('an order of yours: the card says so, with Resume', /^1 \| 1st \| Your orders \|.*Commander paused \| Resume/.test((await text('.agcard[data-g="1"]'))[0]), await text('.agcard[data-g="1"]'));
  await page.waitForTimeout(450); // (for 0.4 s after a card was dragged the column takes no click: AGK.noClick)
  await page.click('.agcard[data-g="1"] [data-a="back"]');
  check('Resume: back under its commander', await page.evaluate(() => !agByN(1).paused && cmdOn(agByN(1))), null);

  // A robot stationed in a building but sent to a flag is out in the open: in the line of its place, never lost.
  const sent = await page.evaluate(() => {
    const O = getE(E2E.O), s = E2E.free(O.x + 5, O.y + 6), u = addBot(0, 'warbot', s[0] + 0.5, s[1] + 0.5); u.post = O.id; act('command', [[u.id], { i: s[0], j: s[1] }]); u.post = O.id; FR.t = -1e9; refreshAgCards();
    const L = armyLoose(), army = S.bots.filter((q) => !q.dead && q.owner === ME && isArmy(q)); return { task: u.task && u.task.type, out: L.rows.some((r) => r.ids.includes(u.id)), all: army.length, seen: army.filter((q) => q.grp).length + L.rows.reduce((a, r) => a + r.ids.length, 0) + L.stay, tail: (document.querySelector('.ar-tail') || {}).textContent || '' };
  });
  check('a robot at a flag is in the open whatever building it was posted to, and every robot is still counted', sent.out && sent.all === sent.seen && /on guard/.test(sent.tail), sent);

  // The place's own menu.
  await page.evaluate(() => { selectBots([], false); FR.t = -1e9; refreshAgCards(); });
  await page.click('#agcards .ar-row .ar-dots');
  await page.fill('#fr-name', 'Ridge line'); await page.click('#frmenu [data-a="name"]');
  check('a place renamed from the line of robots in no army there, and the cards say so', (await text('#agcards .ag-place')).includes('Ridge line'), await text('#agcards .ag-place'));

  // The way of a push drawn with the mouse: held on the army, dragged to the target. A plain click still picks the target alone, and the right button still moves the map.
  {
    const pick = async () => { await page.click('#agcards .agcard[data-g="1"] [data-a="cmd"]'); await page.waitForSelector('#cmd-push'); await page.click('#cmd-push'); await page.waitForTimeout(200); };
    const P = await page.evaluate(() => { const a = armyAt(agByN(1)), b = getE(E2E.E), d = Math.hypot(b.x - a[0], b.y - a[1]), side = [1, -1].map((s) => { const q = [[0.35, 0.45], [0.7, 0.4]].map(([f, w]) => agSpot(Math.floor(a[0] + (b.x - a[0]) * f - (b.y - a[1]) * w * s), Math.floor(a[1] + (b.y - a[1]) * f + (b.x - a[0]) * w * s))); return q; }).find((q) => q.every(Boolean)); return { a: a.map(Math.floor), via: side, b: [b.x, b.y], d }; });
    await look((P.a[0] + P.b[0]) / 2, (P.a[1] + P.b[1]) / 2, 24); await page.waitForTimeout(300);
    const now = () => page.evaluate(() => ({ mode: R.mode, path: UI.agPick && UI.agPick.path ? UI.agPick.path.length : 0, arrows: WM.pick ? WM.pick.arrows.length : 0, say: WM.pick ? WM.pick.say : '', cam: [R.cam.x, R.cam.y], box: !!R.box, text: document.getElementById('banner').hidden ? '' : document.getElementById('banner-text').textContent, ord: JSON.stringify(agByN(1).ord), goal: agByN(1).ord.goal, dr: agByN(1).ord.dr, dw: agByN(1).ord.dw, way: agByN(1).ord.way, tb: agByN(1).ord.tb, toast: document.getElementById('toasts').textContent }));
    const drag = async (list, up, button) => { let q = await where(list[0][0], list[0][1]); await page.mouse.move(q[0], q[1]); await page.mouse.down({ button: button || 'left' }); for (const p of list.slice(1)) { q = await where(p[0], p[1]); await page.mouse.move(q[0], q[1], { steps: 12 }); } await page.waitForTimeout(300); if (up !== false) { await page.mouse.up({ button: button || 'left' }); await page.waitForTimeout(400); } };
    const line = [P.a, ...P.via, P.b];
    await pick(); const p0 = await now();
    check('while the target is picked, the words say it can be clicked, or a way drawn', /^Click the enemy building to take, or a spot on open ground\. Or hold and drag from the army/.test(p0.text), p0.text);
    await drag(line.slice(0, 3), false); const p1 = await now(); await page.screenshot({ path: `${out}/army-cards-7-path.png` });
    check('held and dragged: the arrow follows the mouse, the map stays where it is, nothing is ordered yet', p1.path > 5 && p1.arrows === 1 && p1.cam.join() === p0.cam.join() && !p1.box && /^Your path/.test(p1.text) && p1.ord === p0.ord, p1);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100); const p2 = await now(); await page.mouse.move(700, 500, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(300); const p3 = await now();
    check('Esc in the middle of it: off, and letting go then does nothing', p2.mode === 'normal' && p3.mode === 'normal' && p3.ord === p0.ord && p3.cam.join() === p0.cam.join(), [p2, p3]);
    await pick(); await look(20, 25, 60); await page.waitForTimeout(200); const c4 = (await now()).cam; await drag([[20, 25], [23, 27]], true, 'right'); const p4 = await now(); // (close up: from further out this small map fills the screen, and can't be moved)
    check('the right button still drags the map, and the picking goes on', p4.mode === 'agpick' && !p4.path && Math.hypot(p4.cam[0] - c4[0], p4.cam[1] - c4[1]) > 2 && p4.ord === p0.ord, [c4, p4]);
    await look((P.a[0] + P.b[0]) / 2, (P.a[1] + P.b[1]) / 2, 24); await page.waitForTimeout(200);
    const O = await page.evaluate(() => { const b = getE(E2E.O); return [b.x, b.y]; });
    await drag([P.via[0], O]); const p5 = await now();
    check('let go on a building of your own: not taken, and it says why', p5.mode === 'agpick' && !p5.path && /not an enemy's/.test(p5.text) && p5.ord === p0.ord, p5);
    // (let go off the map, or the right button while drawing: nothing ordered, and it says why; the picking goes on)
    const press = async () => { const q = await where(P.a[0], P.a[1]); await page.mouse.move(q[0], q[1]); await page.mouse.down(); await page.mouse.move(q[0] + 60, q[1] + 30, { steps: 6 }); await page.waitForTimeout(150); return (await now()).path; };
    const n9 = await press(), pn = await page.evaluate(() => { const r = document.getElementById('banner').getBoundingClientRect(); return [r.left + 12, r.top + r.height / 2]; }); await page.mouse.move(pn[0], pn[1], { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(250); const p9 = await now();
    check('let go over a panel: nothing ordered, and it says so; the picking goes on', n9 > 1 && p9.mode === 'agpick' && !p9.path && /Let go on the map itself/.test(p9.text) && p9.ord === p0.ord, [n9, p9]);
    const n10 = await press(); await page.mouse.move(-60, 420, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(250); const p10 = await now();
    check('let go outside the window: the same', n10 > 1 && p10.mode === 'agpick' && !p10.path && /outside the window/.test(p10.text) && p10.ord === p0.ord, [n10, p10]);
    await look((P.a[0] + P.b[0]) / 2, (P.a[1] + P.b[1]) / 2, 24); await page.waitForTimeout(200);
    const n11 = await press(); await page.mouse.down({ button: 'right' }); await page.waitForTimeout(100); const p11 = await now(); await page.mouse.up({ button: 'right' }); await page.mouse.move(800, 500, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(250); const p12 = await now();
    check('the right button while drawing: that drawing is off, the picking goes on, and letting go does nothing', n11 > 1 && !p11.path && p11.mode === 'agpick' && !p12.path && p12.mode === 'agpick' && p12.ord === p0.ord, [n11, p11, p12]);
    // (the mouse at the edge of the window: the map moves on under it, and the path with it)
    await look(P.a[0], P.a[1], 60); await page.waitForTimeout(250); await press(); const c13 = await now(); const e13 = P.a[1] < 40 ? 898 : 1; await page.mouse.move(700, e13, { steps: 6 }); await page.waitForTimeout(900); const p13 = await now();
    check('drawing, with the mouse at the edge of the window: the map moves on, and the path goes on under the mouse', Math.hypot(p13.cam[0] - c13.cam[0], p13.cam[1] - c13.cam[1]) > 2 && p13.path > c13.path + 3 && p13.mode === 'agpick' && p13.ord === p0.ord, [c13, p13]);
    await page.keyboard.press('Escape'); await page.mouse.up(); await page.mouse.move(700, 450); await page.waitForTimeout(150); await look((P.a[0] + P.b[0]) / 2, (P.a[1] + P.b[1]) / 2, 24); await page.waitForTimeout(200); await pick();
    await drag(line); const p6 = await now(); await page.screenshot({ path: `${out}/army-cards-8-path-given.png` });
    const by = (L, p) => { let d = 1e9; for (let k = 1; k < L.length; k++) { const [ax, ay] = L[k - 1], dx = L[k][0] - ax, dy = L[k][1] - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l)) : 0; d = Math.min(d, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy)); } return d; };
    check('let go on the enemy Outpost: the push goes there by that way, in few points', p6.mode === 'normal' && p6.goal === 'push' && p6.tb === await page.evaluate(() => E2E.E) && Array.isArray(p6.dr) && p6.dr.length >= 3 && p6.dr.length <= 40 && p6.dr.every((p) => by(line, p) < 1.6) && line.every((p) => by(p6.dr, p) < 1.6) && p6.dw === 1 && p6.way.length > 1 && /along your path/.test(p6.toast), p6);
    await pick(); await map(P.b); const p7 = await now();
    check('a plain click on it: the commander picks the way, no path left', p7.mode === 'normal' && p7.goal === 'push' && p7.tb === p6.tb && !p7.dr && p7.dw === undefined && p7.way.length > 0, p7);
    await page.evaluate(() => { selectBots([], false); }); await drag([P.via[0], [P.via[0][0] + 3, P.via[0][1] + 3]], false); const p8 = await now(); await page.mouse.up(); await page.waitForTimeout(150);
    check('with nothing being picked, a drag draws the selection box as ever', p8.box && p8.ord === p7.ord, p8);
    await page.evaluate(() => { selectBots([], false); refreshAgCards(); });
  }

  // Five armies, a request and robots in no army, at 1600x900.
  await page.evaluate(() => {
    const L = getE(S.players[0].lander), add = (n, x, y) => Array.from({ length: n }, (_, k) => { const s = E2E.free(x + (k % 4), y + (k >> 2)); return addBot(0, 'warbot', s[0] + 0.5, s[1] + 0.5).id; });
    act('agNew', [add(8, E2E.x - 8, E2E.y)]); add(7, E2E.x + 4, E2E.y + 5); add(5, L.x + 3, L.y + 3);
    agByN(2).ord.rq = { id: 1, k: 'push', n: 4, a: 3, b: 9, at: S.time };
    FR.t = -1e9; R.cam.z = 26; centerOn(E2E.x, E2E.y); refreshAgCards();
  });
  const fit = await page.evaluate(() => { const el = document.getElementById('agcards'), r = el.getBoundingClientRect(); return { cards: el.querySelectorAll('.agcard').length, ask: el.querySelectorAll('.cmd-ask').length, rows: el.querySelectorAll('.ar-row').length, bottom: r.bottom, over: el.scrollHeight - el.clientHeight, w: r.width, cut: [...el.querySelectorAll('.ag-goal span, .ag-doing, .ag-name, .ar-head, .ar-btns')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent) }; });
  check('five armies, a request and the robots in no army all fit, nothing cut off', fit.cards === 5 && fit.ask === 1 && fit.rows >= 1 && fit.over <= 1 && fit.bottom <= 900 && fit.w <= 266 && !fit.cut.length, fit);
  await page.screenshot({ path: `${out}/army-cards-5-five.png` });

  // A building's panel over their place: the cards stand beside it at the height they had, in one step, and stay there when the top bar gets longer; where a wide panel leaves no room they wait unseen. Closed: back where they were.
  for (const [w, h] of [[1366, 768], [1600, 900], [2560, 1440]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700);
    for (const type of ['lander', 'outpost']) {
      const q = await page.evaluate(async (type) => {
        const el = document.getElementById('agcards'), sh = document.getElementById('sheet'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), shown = async () => { for (let k = 0; k < 2; k++) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };
        const at = () => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.bottom), getComputedStyle(el).visibility].join(); };
        closeSheet(); await shown(); refreshAgCards(); refreshAgCards(); const home = at();
        openBuildingSheet(getE(type === 'lander' ? S.players[0].lander : E2E.O)); await shown(); const first = at(); await wait(900); const open = at(), gap = sh.getBoundingClientRect().left - el.getBoundingClientRect().right;
        const c = document.createElement('div'); c.className = 'event-card'; c.style.cssText = 'height:90px;width:300px'; document.getElementById('topbar').appendChild(c); await wait(700); const longer = at(); c.remove();
        closeSheet(); await shown(); return { home, first, open, gap, longer, back: at() };
      }, type);
      const [H, O] = [q.home, q.open].map((v) => v.split(','));
      check(`${w}x${h}, the ${type === 'lander' ? 'Command Base' : 'Outpost'}'s panel: the armies' cards keep their height and stay put, ${O[3] === 'hidden' ? 'unseen (no room beside it)' : 'beside it'}`,
        H[3] === 'visible' && O[1] === H[1] && O[2] === H[2] && q.first === q.open && q.longer === q.open && q.back === q.home && (O[3] === 'hidden' ? w < 2000 : q.gap >= 4 && q.gap <= 16), q);
    }
  }
  await page.setViewportSize({ width: 1600, height: 900 }); await page.waitForTimeout(500);

  // A low screen: more cards than fit. They get smaller, the column says there is more below, and F brings each into view.
  await page.setViewportSize({ width: 1280, height: 640 }); await page.waitForTimeout(700);
  await page.evaluate(() => { selectBots([], false); AGK.at = 0; AGK.chordAt = 0; refreshAgCards(); refreshAgCards(); });
  const low = await page.evaluate(() => { const el = document.getElementById('agcards'), q = el.querySelector('.ar-below'); return { tight: el.classList.contains('tight'), more: el.classList.contains('below') && getComputedStyle(q).display !== 'none', over: el.scrollHeight - el.clientHeight, bottom: el.getBoundingClientRect().bottom }; });
  check('a low screen: smaller cards, and "More below"', low.tight && low.more && low.over > 0 && low.bottom <= 640, low);
  const view = [];
  for (let k = 0; k < 6; k++) { await keys([['f', 'KeyF']]); view.push(await page.evaluate(() => { AGK.chordAt = 0; const c = document.querySelector('.agcard.on').getBoundingClientRect(), r = document.getElementById('agcards').getBoundingClientRect(); return c.top >= r.top - 1 && c.bottom <= r.bottom + 1; })); }
  check('F: each army\'s card comes into view', view.every(Boolean), view);
  await page.screenshot({ path: `${out}/army-cards-6-low.png` });

  // The end of the game takes the menu and a goal half picked with it; the main menu has no armies on it.
  await page.setViewportSize({ width: 1600, height: 900 }); await page.waitForTimeout(400);
  await page.evaluate(() => { selectBots([], false); refreshAgCards(); });
  await page.click('#agcards .agcard[data-g="1"] [data-a="cmd"]'); await page.click('#cmd-adv');
  await page.evaluate(() => { openCmdMenu({ gid: agByN(2).id }, null); overFlare('Victory', 'Battle won', 'win'); });
  check('the game over: no menu, no picking', await page.evaluate(() => !document.getElementById('cmdmenu') && !UI.agPick && R.mode === 'normal'), null);
  await page.evaluate(() => { document.getElementById('screen-over').hidden = true; toMenu(); }); await page.waitForTimeout(600);
  check('back on the main menu: no armies', await page.evaluate(() => document.getElementById('agcards').hidden && !document.getElementById('cmdmenu')), null);
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

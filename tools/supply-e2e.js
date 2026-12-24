// Browser check for Supply lines (Territories: js/territories.js, js/territories-ui.js), on index.html loaded from file://,
// by clicking as a person does: on with Territories, no switch; the links on the map, the minimap and Tab; an enemy mast's
// panel says what taking it puts out of supply; a link lost: the warning with its Go, the striped land, the card, the
// mast's panel with why, a slowed warbot's panel; linked again. Then Islands: a sea lane between two Ports, an enemy
// Destroyer in it, and its clearing. By day and by night. Observer mode: the lines are on the map there too. Screenshots go to outDir.
// Usage: node tools/supply-e2e.js outDir [width height]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2], W = +process.argv[3] || 1600, H = +process.argv[4] || 900;
if (!out) { console.error('Usage: node tools/supply-e2e.js outDir [width height]'); process.exit(2); }
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  for (const night of [0, 1]) {
    const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage(), D = night ? 'night' : 'day';
    page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
    const shot = (n) => page.screenshot({ path: `${out}/supply-${W}-${D}-${n}.png` });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
    await page.addInitScript((n) => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('botfall.daynight', n ? 'night' : '0'); } catch (e) { /* none */ } }, night);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
    await page.waitForTimeout(1000);
    const run = (sec, until) => page.evaluate(([n, u]) => { const f = u ? new Function('return ' + u) : null; for (let k = 0; k < n * 30; k++) { simStep(SIM_STEP); if (f && f()) return S.time; } return -1; }, [sec, until]);
    const click = async (x, y) => { const s = await page.evaluate(([a, b]) => { const q = worldToScreen(a, b), r = document.getElementById('game').getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; }, [x, y]); await page.mouse.click(s[0], s[1]); };
    const start = async (o) => {
      await page.evaluate((q) => { Object.assign(UI.menu, { murmur: 'off', events: 0, players: 2, shapeRnd: 0, victory: 'territories', mode: 'versus', eclipse: 0 }, q); syncMenu(); document.getElementById('m-new').click(); }, o);
      await page.waitForFunction(() => UI.inGame && S && S.terr, null, { timeout: 60000 });
      await page.waitForTimeout(900);
      await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); for (const u of S.bots) if (u.owner === 1) u.dead = true; S.players[1].ai = false; });
    };
    if (!night) {
      // Part of Territories: no switch, whatever this device had set before; every way to start a game passes it, and only with Territories.
      const sw = await page.evaluate(() => { Object.assign(UI.menu, { murmur: 'off', events: 0, players: 2, seed: 3, shape: 0, shapeRnd: 0, victory: 'capture', mode: 'versus', supply: 0 }); syncMenu(); const no = [menuSupply(), mpMenuSettings(false).supply, mpGameOpts(mpMenuSettings(true), [0, 1]).supply];
        UI.menu.victory = 'territories'; syncMenu(); return { no, yes: [menuSupply(), mpMenuSettings(false).supply, mpGameOpts(mpMenuSettings(true), [0, 1]).supply], sw: !!document.querySelector('#m-supply, #w-supply') }; });
      check('supply lines come with Territories, and only with it: no switch', !sw.sw && sw.yes.every((v) => v === true) && !sw.no.some(Boolean), sw);
    }
    await start({ seed: 3, shape: 0 });
    // Territories handed out so that one of the enemy's, and one of ours, holds others in supply.
    const g = await page.evaluate(() => {
      const M = S.terr.m, deal = (f) => M.forEach((m) => { m.o = m.h >= 0 ? m.h : f(m); supNew(m); });
      let best = null;
      for (let k = 0; k < 4096; k++) { deal((m) => (k >> (m.id % 12) & 1)); const A = supGraph(0), B = supGraph(1); if (M.some((m, i) => (m.o === 0 ? A : B).d[i] === Infinity)) continue;
        const a = Math.max(...M.map((m, i) => (m.o === 0 ? supLoss(A, i).length : 0))), b = Math.max(...M.map((m, i) => (m.o === 1 ? supLoss(B, i).length : 0))), v = Math.min(a, 3) + Math.min(b, 3); if (a && b && (!best || v > best.v)) best = { v, k }; }
      deal((m) => (best.k >> (m.id % 12) & 1));
      const A = supGraph(0), B = supGraph(1), pick = (o, G) => M.filter((m) => m.o === o && m.h < 0).sort((a, b) => supLoss(G, b.id - 1).length - supLoss(G, a.id - 1).length)[0], a = pick(0, A), b = pick(1, B);
      return { best, mine: a.id, my: supLoss(A, a.id - 1).map((i) => i + 1), foe: b.id, their: supLoss(B, b.id - 1).length, x: b.x, y: b.y, mx: a.x, my2: a.y, need: ttyNeed() };
    });
    await run(3);
    await page.evaluate(() => { R.cam.z = 14; centerOn(S.W / 2, S.H / 2); updateHUD(); });
    await page.waitForTimeout(900);
    await shot('2-links');
    // An enemy mast: what taking it does.
    await page.evaluate((q) => { R.cam.z = 26; centerOn(q.x + 0.5, q.y + 0.5); }, g); await page.waitForTimeout(400);
    await click(g.x + 0.5, g.y + 0.5); await page.waitForTimeout(700);
    const take = await page.evaluate(() => document.getElementById('sheet').textContent);
    check('an enemy mast says what taking it puts out of supply', new RegExp(`Taking this puts ${g.their} of theirs out of supply`).test(take), { take, g });
    await page.evaluate(() => { R.cam.z = 12; centerOn(S.W / 2, S.H / 2); }); await page.waitForTimeout(500);
    await shot('3-preview');
    // One of ours, a link, is lost.
    await page.evaluate((id) => { closeSheet(); UI.msgLog.length = 0; ttyTaken(S.terr.m[id - 1], 1); }, g.mine);
    await run(3); await page.waitForTimeout(600);
    const warn = await page.evaluate(() => UI.msgLog.map((m) => [m.text, m.x, m.y]));
    check('one message says what it puts out, with a Go', warn.length === 1 && /out of supply in 30 seconds/.test(warn[0][0]) && warn[0][1] > 0, warn);
    await run(40);
    await page.evaluate((id) => { const m = S.terr.m[id - 1]; UI.e2eBot = addBot(ME, 'warbot', m.x + 2, m.y + 1).id; }, g.my[0]);
    await run(2); await page.evaluate(() => updateHUD()); await page.waitForTimeout(800);
    await shot('4-out');
    const c = await page.evaluate(() => ({ t: document.getElementById('win-card').textContent, log: UI.msgLog.map((m) => m.text), held: ttyHeld()[0], st: S.terr.m.filter((m) => m.o === 0 && supState(m) > 1).length }));
    check('out of supply: the card counts the supplied, and a second message', c.st === g.my.length && new RegExp(`${c.held} held, ${c.held - c.st} supplied`).test(c.t) && /was lost/.test(c.t) && c.log.filter((t) => /^Out of supply/.test(t)).length === 1, c);
    const m1 = await page.evaluate((id) => S.terr.m[id - 1], g.my[0]);
    await page.evaluate((m) => { R.cam.z = 46; centerOn(m.x + 0.5, m.y + 0.5); }, m1); await page.waitForTimeout(500);
    await click(m1.x + 0.5, m1.y + 0.5); await page.waitForTimeout(700);
    await shot('5-mast');
    const p = await page.evaluate(() => document.getElementById('sheet').textContent);
    check('its panel: since when, why, what it costs, what to do', /Out of supply for/.test(p) && /was lost/.test(p) && /half speed/.test(p) && /back, or link it another way/.test(p), p);
    await page.click('[data-supgo]'); await page.waitForTimeout(700);
    check('Go shows the place', await page.evaluate((q) => { const s = worldToScreen(q.mx + 0.5, q.my2 + 0.5); return s.x > 0 && s.y > 0 && s.x < innerWidth && s.y < innerHeight; }, g));
    await page.evaluate(() => { closeSheet(); openBotSheet(getE(UI.e2eBot)); }); await page.waitForTimeout(500);
    const bot = await page.evaluate(() => document.getElementById('sheet').textContent);
    check('a warbot there shows its half-speed reload', /half speed: .* is out of supply/.test(bot), bot);
    await shot('6-warbot');
    await run(125); await page.evaluate(() => { closeSheet(); UI.cmdView = true; R.cam.z = 12; centerOn(S.W / 2, S.H / 2); updateHUD(); }); await page.waitForTimeout(800);
    await shot('7-not-counting');
    check('two minutes on, they stop counting', await page.evaluate((n) => ttyHeld()[0] - ttyCounts()[0] === n && UI.msgLog.some((m) => /no longer counts? toward winning/.test(m.text)), g.my.length));
    await page.evaluate((id) => { UI.cmdView = false; ttyTaken(S.terr.m[id - 1], 0); }, g.mine); await run(3);
    check('taken back, all of it is in supply at once', await page.evaluate(() => ttyHeld()[0] === ttyCounts()[0] && UI.msgLog.some((m) => /^Back in supply/.test(m.text))), await page.evaluate(() => UI.msgLog.map((m) => m.text)));

    // Islands: two Ports, a lane, an enemy Destroyer in it.
    await page.evaluate(() => { toMenu(); }); await page.waitForTimeout(1500);
    await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
    await start({ seed: 9, shape: 3 });
    const s = await page.evaluate(() => {
      const M = S.terr.m, L = getE(S.players[0].lander), map = ttyMap(), hz = homeZone(0);
      const shore = (m, home) => { let b = null, bd = 1e9; for (let t = 0; t < S.W * S.H; t++) { const i = t % S.W, j = (t / S.W) | 0; if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || S.ramp[t] || (home ? S.zone[t] !== hz : map[t] !== m.id - 1 || S.zone[t] !== S.zone[tIdx(m.x, m.y)]) || !portDocks(i, j).length) continue; const d = dist2(i, j, m.x, m.y); if (d < bd) { bd = d; b = [i, j]; } } return b; };
      let best = null;
      for (const m of M) { if (m.h >= 0 || S.zone[tIdx(m.x, m.y)] === hz) continue; const a = shore(m, false), h = a && shore({ x: a[0], y: a[1] }, true); if (!h) continue; const A = { x: a[0], y: a[1] }, B = { x: h[0], y: h[1] }; if (!seaLinked(A, B)) continue; const d = dist(A.x, A.y, B.x, B.y); if (d > 9 && (!best || d < best.d)) best = { d, m: m.id, a, h }; }
      for (const m of M) if (m.h !== 1 && S.zone[tIdx(m.x, m.y)] === hz) m.o = 0;
      M[best.m - 1].o = 0;
      const p = addBuilding(0, 'port', best.h[0], best.h[1], true), q = addBuilding(0, 'port', best.a[0], best.a[1], true); computeTerritory(); computeZones();
      return { ...best, p: p.id, q: q.id };
    });
    await run(3);
    const lane = await page.evaluate((k) => { const m = S.terr.m[k.m - 1], l = supLanesOf(0)[0]; return { up: m.up, uk: m.uk, s: m.s, n: l && l.r.length, mid: l && [l.r[l.r.length >> 1] % S.W, (l.r[l.r.length >> 1] / S.W) | 0] }; }, s);
    check('Islands: a sea lane between two Ports supplies the far territory', lane.uk === 2 && lane.s === 0 && lane.n > 4, lane);
    await page.evaluate((q) => { R.cam.z = 18; centerOn(q[0], q[1]); updateHUD(); }, lane.mid); await page.waitForTimeout(800);
    await shot('8-lane');
    await page.evaluate((q) => { UI.msgLog.length = 0; const u = addBot(1, 'destroyer', q[0], q[1]); u.inside = 0; u.mag = 0; u.dryT = S.time + 9999; u.task = { type: 'nhold', i: q[0], j: q[1] }; UI.e2eD = u.id; }, lane.mid);
    await run(45); await page.evaluate(() => updateHUD()); await page.waitForTimeout(800);
    await shot('9-blockade');
    const b = await page.evaluate((k) => ({ b: S.terr.sup.b, w: S.terr.m[k.m - 1].wy, s: S.terr.m[k.m - 1].s, log: UI.msgLog.map((m) => m.text), card: document.getElementById('win-card').textContent }), s);
    check('an enemy Destroyer in the lane blocks it, and the far side goes out of supply', b.b.length === 1 && b.w && b.w[0] === 2 && b.s > 30 && b.log.some((t) => /an enemy Destroyer blocks the sea lane/i.test(t)), b);
    await page.evaluate((q) => { R.cam.z = 40; centerOn(q[0], q[1]); }, lane.mid); await page.waitForTimeout(700);
    await shot('10-blockade-near');
    await page.evaluate((q) => { const u = getE(UI.e2eD); const v = addBot(0, 'destroyer', q[0] + 1, q[1]); v.inside = 0; v.mag = 0; v.dryT = S.time + 9999; v.x = u.x + 0.5; v.y = u.y; v.task = { type: 'nhold', i: Math.floor(v.x), j: Math.floor(v.y) }; }, lane.mid);
    await run(2);
    check('one of ours beside it opens the lane again', await page.evaluate((k) => S.terr.m[k.m - 1].s === 0 && !S.terr.sup.b.length, s), await page.evaluate((k) => [S.terr.m[k.m - 1], S.terr.sup.b], s));
    if (!night) { // Observer mode: every side's lines on the map itself, zoomed out; none over a picture (photo mode).
      const w = await page.evaluate(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms)), n = { map: 0, names: 0 }, d0 = supDraw, l0 = ttyLabel;
        toMenu(); await wait(800); watchStart(Object.assign(watchSetup(), { n: 2, shape: 0, shapeRnd: 0, size: 2, biome: 0, biomeRnd: 0, victory: 'territories', murmur: 'off', seed: 21 })); UI.paused = true;
        const L = S.players.map((P) => getE(P.lander)); for (const m of S.terr.m) { const d = L.map((q) => dist2(q.x, q.y, m.x, m.y)); if (m.o < 0) m.o = d[0] < d[1] ? 0 : 1; } for (let k = 0; k < 120; k++) simStep(SIM_STEP);
        watchFollow(false); R.cam.z = 14; centerOn(S.W / 2, S.H / 2);
        supDraw = function (ctx, P, w, mini) { if (!mini) n.map++; return d0.apply(this, arguments); }; ttyLabel = function () { n.names++; return l0.apply(this, arguments); };
        const count = async () => { n.map = n.names = 0; await wait(1500); return { ...n }; };
        const far = await count(), sides = [...new Set(supLinesNow().out.map((q) => q.m.o))].sort(); photoEnter(); const photo = await count(); photoExit(); supDraw = d0; ttyLabel = l0;
        return { watch: !!UI.watch, far, sides, photo };
      });
      await shot('11-observer');
      check('Observer mode: the territories\' names and the supply lines are on the map, zoomed out, and not in photo mode', w.watch && w.sides.join() === '0,1' && w.far.map > 0 && w.far.names > 3 && !w.photo.map && !w.photo.names, w);
    }
    await page.close();
  }
  check('no page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(fails ? `${fails} failed` : 'all passed');
  process.exit(fails ? 1 : 0);
})();

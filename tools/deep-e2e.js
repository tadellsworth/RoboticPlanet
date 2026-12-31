// Browser check of the great cavern far under the caves (rules: js/deep.js; screen: js/deep-ui.js, js/deep-look.js), on index.html loaded from file:// (no server), played by its
// own rules with real clicks and keys. In parts; without names, all of them (some ten minutes, longer on a busy computer):
//   find     a Tunneler in a cave: Survey (V) hears it, the card with the price and the time, Later, and the same on the Tunneler's panel; Dig down (G), how far it is, Stop and
//            Dig on, what it says when storage runs short, a Bore that can't reach it; you are through; Go, the first look (painted ahead, dark until it is whole, how long its longest
//            frame is), the minimap, U, the switch, the way's own panel, what to do next
//   ground   bridges of road and track over a lake and a chasm are seen, fallen stone is dark, a conveyor no black box, no road through the rock and why; on a map with lava the drawing comes to rest
//   hum      drills at work: how many, how long; Stop drills and Start drills on the card and on the cavern's own panel (a click on its name); a press that a redraw falls into; then
//            too many for too long: loud, the silence, they come up at the mound, a save loaded in the middle of it, they are gone; Mend all, Start all
//   next     the first steps as the card tells them: a game saved right after the break-through and loaded still says "You are through"; the cavern's name keeps clear of the messages at
//            the top; the card's Outpost, then its Lay road, and the Outpost is built; a tile of it torn up; a second one placed after the road: the card offers the few tiles missing;
//            Later puts that away until one more stands there
//   names    the cavern's name over a hundred views on each of two screens, messages up, goods in two rows: never under a message, a card, the pause or the bar, nor on the mound; a way down right by
//            the tunnel's portal: a click on the portal opens the portal's panel, one on the way's name the way's; its panel after a waking with broken drills: the text has the panel's
//            width; Go pressed, saved before anybody has gone in and loaded: "You are through" isn't said again; the portal above lost with every Hauler below: a site at the base says who carries
//   off      with the Murmur off: the strain, the roof groans, the rings, rock falls, it settles
//   army     an army and its commander: sent there from the cave above in three clicks, its arrow on both sides of the way, black ground refused, its card and F, a path drawn there and
//            one from the cave down the way, a line defended, the minimap; nothing drawn on the black; cards, switch and name side by side on three screens; and only looked at
//   read     looking changes nothing: every card, panel, picture and sound of it asked for over and over, and the game's hash and all that a save holds are the same
//   seen     the minimap: only the ground your robots have seen, black for the rest, its edge soft; a click in the dark goes there all the same; FIND and the panel's Deposits go by it;
//            no enemy, creature or rock about to fall shows in the black, your armies' orders do;
//            a warbot that walks across uncovers it, for good; a save, one from before there was any of this, a finished game and an Observer
//   small    the smallest map, and a colony of two on the largest: the view reaches every edge of the cavern; a new game knows nothing of it
//   two      two pages in one multiplayer game (served from here, the relay's own room on relay/test's stand-in; nothing leaves this computer): one hears it, digs down, builds an Outpost,
//            lays the road and mends, all by clicks and keys; the other looks on, down there too; every fingerprint of some five minutes is the same on both
//   mission  What Lies Under, from the menu to its last goal: Survey, Dig on, an Outpost, four Crystal Taps, two turrets, roads, warbots sent down, a waking lived through
// Time is run forward by the rules' own steps (simStep); what takes an hour (the dig's 12 minutes, the hum) is set most of the way first. Pictures at 1440 x 900 go to outDir.
// Usage: node tools/deep-e2e.js [outDir, or -] [part ...]
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', url = 'file://' + path.join(__dirname, '..', 'index.html');
const only = process.argv.slice(3), want = (n) => !only.length || only.includes(n), LONG = 240000;
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  if (out) fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'], timeout: LONG });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
    page.setDefaultTimeout(240000);
    await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('terrafall.welcomed', '1'); } catch (e) { /* none */ } });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: LONG });
    await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new') && window.TERRAFALL_UP === true, null, { polling: 500 });
    await page.addScriptTag({ path: path.join(__dirname, 'deep-setup.js') });

    const wait = (ms) => page.waitForTimeout(ms), shot = async (n) => { if (out) await page.screenshot({ path: `${out}/${n}.png` }); };
    const text = (id) => page.evaluate((id) => { const e = document.getElementById(id); return e && !e.hidden ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, id);
    const until = async (f, a, ms) => { try { await page.waitForFunction(f, a, { timeout: ms || 60000, polling: 200 }); return true; } catch (e) { return false; } };
    const says = (id, re, ms) => until(([id, re]) => { const e = document.getElementById(id); return e && !e.hidden && new RegExp(re, 'i').test(e.innerText.replace(/\s+/g, ' ')); }, [id, re], ms);
    // The rules' own steps, s seconds of them or until `f` holds; a little at a time, so that the page goes on drawing.
    const run = async (s, f, keep) => { for (let left = Math.round(s * 30); left > 0; left -= 240) { const r = await page.evaluate(([n, u, keep]) => { const f = u ? new Function('return ' + u) : null; for (let k = 0; k < n; k++) { if (f && f()) return true; if (keep) for (const b of S.bots) if (b.owner === ME) b.bat = 100; simStep(SIM_STEP); } return f ? !!f() : false; }, [Math.min(240, left), f || '', !!keep]); if (r) return true; } return !f; };
    const tap = async (x, y, o) => { await page.mouse.move(x, y); await page.mouse.click(x, y, o); await wait(350); };
    // A click on the map, on the middle of grid tile (i, j), brought to a spot of the screen that nothing covers.
    const tile = async (i, j, o) => { const p = await page.evaluate(([i, j]) => { const on = (p) => { const e = document.elementFromPoint(p.x, p.y); return e && e.id === 'game'; }; let p = worldToScreen(i + 0.5, j + 0.5); if (!(p.x > 420 && p.x < 900 && p.y > 220 && p.y < 640 && on(p))) { centerOn(i + 0.5 + 2, j + 0.5 + 1); clampCam(); p = worldToScreen(i + 0.5, j + 0.5); } return { ...p, on: on(p) }; }, [i, j]); await tap(p.x, p.y, o); return p; };
    const robot = async () => tile(...(await page.evaluate(() => { const u = getE(window._T); return [u.x - 0.5, u.y - 0.5]; }))); // (a click on the Tunneler)
    const plan = () => page.evaluate(() => { UI.paused = true; UI.plan = true; }); // (paused to plan: the map takes orders, and time is ours)
    const begin = async (o) => page.evaluate((o) => {
      startNewGame({ seed: 5, difficulty: 'normal', mode: 'versus', size: 2, rough: 1, rich: DEFAULT_RICH, shape: 0, nuke: true, mega: true, biome: 'desert', players: 2, style: 'balanced', murmur: 'active', caves: true, ...o });
      closeBriefing(); UI.paused = true; UI.plan = true; for (const P of S.players) P.aiT = 1e9; // (the rival sits still)
      const L = getE(S.players[ME].lander), c = UCSET.cave(); for (const q in L.stock) L.stock[q] = 300;
      const u = addBot(ME, 'tunneler', c.x + 0.5, c.y + S.ug.k + 0.5); window._T = u.id; window._c = c.id; centerOn(u.x, u.y); R.cam.z = 40;
      return { W: S.W, H: S.H, rows: S.ug.rows };
    }, o || {});
    const NAME = await page.evaluate(() => UC.name); // (its name, wherever it is said: from the one constant)
    const painted = () => until(() => dlAt() && DL.D && DK.ready(DL.D) && DP.all.size && DP.frame > window._fr0 + 2 && !DP.want.some((w) => !DP.all.has(dpKey(w.lv, w.a, w.b))), null, 200000); // (DP.want: what the last frame missed)
    const drills = () => page.evaluate(() => { const l = ucDrills(ME); return { n: l.length, still: l.filter((b) => b.paused).length }; });
    const face = () => page.evaluate(() => ({ ph: S.uc.ph, hum: ucHum(ME), red: document.getElementById('uc-card').classList.contains('red'), foes: S.bots.filter((u) => u.deep && !u.dead).length }));
    // Drills there with their Workers in, kept going whatever the haul: the hum is what is looked at.
    const base = (n) => page.evaluate((n) => { const p = UCSET.post(n); window._post = p; R.cam.x = S.uc.x0 + p.tap[0] + 0.5; R.cam.y = S.uc.y0 + p.tap[1] + 0.5; ucCave().kn[ME] = 3; ucDrills = ((f) => (p) => { const l = f(p); if (window._full) for (const b of l) { b.staff = 2; b.gFull = 0; b.cut = 0; b.rest = 0; b.depleted = 0; for (const g in b.stock) if (g !== 'fuel') b.stock[g] = 0; } return l; })(window._ucDrills || (window._ucDrills = ucDrills)); window._full = 1; return p; }, n);

    /* ---------------------------------------------------------------- find */
    if (want('find')) {
      console.log('game', JSON.stringify(await begin()));
      await wait(1200);
      await robot();
      check('a click on the Tunneler in its cave: the panel says that something hums below, and to Survey', await says('sh-uc', 'hum.*Survey', 8000), await text('sh-uc'));
      await page.keyboard.press('v'); await wait(300);
      await run(40, 'S.uc && S.uc.heard[ME]');
      check('Survey hears it: the panel has the dig, with 48 Fuel, 24 Cement and 12:00', await says('sh-uc', 'Dig down.*48 Fuel.*24 Cement.*12:00'), await text('sh-uc'));
      await shot('find-panel');
      await page.click('#sheet-close');
      check('with the panel shut the card says it', await says('uc-card', 'A huge cavern.*48 Fuel.*Dig down.*Later'), await text('uc-card'));
      await shot('find');
      await page.click('#uc-card [data-uclater]'); await wait(400);
      const f2 = await text('uc-card');
      await robot(); await wait(300);
      check('Later puts the card away, the panel still offers it', !f2 && /Dig down/i.test(await text('sh-uc')), { f2, p: await text('sh-uc') });

      // The dig, by its key.
      await page.keyboard.press('g'); await wait(400); await run(20);
      const d0 = await page.evaluate(() => ({ d: ucDigOf(ME), task: getE(window._T).task && getE(window._T).task.type }));
      check('G digs', d0.d && d0.d.st === 'dig' && d0.task === 'ucdig', d0);
      await page.evaluate(() => { const d = ucDigBy(ME); d.w = 290; d.pd = 10; });
      check('the panel says how far it is', await says('sh-uc', 'Digging down 40%.*7:1\\d to go'), await text('sh-uc'));
      await page.evaluate(() => closeSheet()); await says('uc-card', 'Digging down 40%');
      await shot('dig');
      await page.click('#uc-card [data-ucstop]'); await run(2);
      check('Stop on the card: stopped at 40%, and Dig on is there', await says('uc-card', 'stopped.*40%.*Dig on'), await text('uc-card'));
      await page.click('#uc-card [data-ucdig]'); await wait(400); await run(8);
      const d3 = await page.evaluate(() => ucDigOf(ME));
      check('Dig on goes on from there', d3 && d3.st === 'dig' && d3.pct >= 40, d3);
      await page.evaluate(() => { for (const b of S.buildings) if (b.owner === ME && b.stock) b.stock.fuel = 0; });
      await run(70, "ucDigOf(ME).st === 'wait'");
      check('out of Fuel: the card says what it waits for', await says('uc-card', 'It waits.*fuel'), await text('uc-card'));
      await page.evaluate(() => { getE(S.players[ME].lander).stock.fuel = 300; }); await run(5, "ucDigOf(ME).st === 'dig'");
      // (past halfway the page paints ahead where you will come out: the six minutes of it at once)
      await page.evaluate(() => { const d = ucDigBy(ME); d.w = UC.digSecs * 0.6; d.pd = Math.ceil(d.w / UC.digStep); }); await until(() => DL.D && artPending() === 0, null, 200000);
      for (let k = 0; k < 60; k++) if (await page.evaluate(() => { const t = performance.now(); dlWork(1000); return performance.now() - t < 900; })) break;
      const ahead = await page.evaluate(() => { const o = {}; for (const p of DP.all.values()) o[p.lv] = (o[p.lv] || 0) + 1; return { open: S.uc.open || 0, ready: DK.ready(DL.D), o }; });
      check('while the dig runs its ground is painted ahead, at the sharpness you look with', !ahead.open && ahead.ready && Object.keys(ahead.o).length >= 2, ahead);
      await page.evaluate(() => { const d = ucDigBy(ME); d.w = UC.digSecs - 2; d.pd = UC.digSecs / UC.digStep; });
      check('it breaks through', await run(20, 'S.tunnels && S.tunnels.some((T) => T.deep)'), await page.evaluate(() => S.uc));
      check('the card says that you are through', await says('uc-card', "The way down is open.*can't be closed again.*Keep guards at your base"), await text('uc-card'));

      // The first look: how long the longest frame of it is.
      await page.evaluate(() => { window._veil = []; const show = dlShow; dlShow = (ready, none) => { const was = DL.veil && DL.veil.of === DL.D ? DL.veil.k : 0; show(ready, none); window._veil.push([was, DL.veil.k, none || 0, DP.want.length, Math.round(performance.now())]); }; });
      await page.evaluate(() => { window._fr0 = DP.frame; window._long = []; let t = performance.now(); window._w = true; const f = () => { const n = performance.now(); window._long.push(n - t); t = n; if (window._w) requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await page.click('#uc-card [data-ucgo]');
      const seen = await painted();
      console.log('first look: frames', JSON.stringify(await page.evaluate(() => { window._w = false; const l = window._long.slice().sort((a, b) => b - a); return { n: l.length, top: l.slice(0, 5).map(Math.round), mid: Math.round(l[l.length >> 1]), s: Math.round(l.reduce((a, b) => a + b, 0) / 1000) }; })));
      const v0 = await page.evaluate(() => ({ at: dlAt(), y: R.cam.y, top: dlTop(), tag: document.getElementById('mm-under').innerText.replace(/\s+/g, ' ').trim() }));
      check('Go: the view is over the cavern, painted whole, and the switch has a line under it, up to the caves', seen && v0.at && v0.y > v0.top && v0.tag === 'SURFACE CAVES \u25B2 UP TO THE CAVES', { seen, v0 });
      const lit = await until(() => DL.veil && DL.veil.k >= 1, null, 60000), veil = await page.evaluate(() => { const l = window._veil, k = l.findIndex((q) => q[1] > 0); return { n: l.length, dark: k, from: l[k], after: l.slice(k).filter((q) => q[2] > 0).length, ms: l[k] && l[k][4] - l[0][4] }; });
      check('the first look is dark until every piece of it is there, then the light comes up on all of it', lit && veil.dark >= 0 && veil.from[2] === 0 && veil.after === 0, veil);
      console.log('  dark for', veil.ms, 'ms,', veil.dark, 'frames');
      await shot('first-look');
      const mm = await page.evaluate(() => { const r = document.getElementById('mm-canvas').getBoundingClientRect(), D = DL.D, M = ucxMini(); return { x: r.left, y: r.top, w: r.width, h: r.height, fx: ((D.x0 + D.mound.cx - M.x) * M.s) / MM.w, fy: ((D.y0 + D.mound.cy - M.y) * M.s) / MM.h }; });
      await tap(mm.x + mm.w * mm.fx, mm.y + mm.h * mm.fy); await wait(400);
      const v1 = await page.evaluate(() => ({ at: dlAt(), dx: R.cam.x - DL.D.x0 - DL.D.mound.cx, dy: R.cam.y - DL.D.y0 - DL.D.mound.cy }));
      check('a click on the mound on the minimap brings the view to it', v1.at && Math.abs(v1.dx) < 5 && Math.abs(v1.dy) < 5, v1);
      await page.keyboard.press('u'); await wait(500); const u0 = await page.evaluate(() => [R.ug, dlAt()]);
      await page.keyboard.press('u'); await wait(500); const u1 = await page.evaluate(() => [R.ug, dlAt(), R.cam.y > S.H]);
      check('U goes up to the surface and back down', !u0[0] && !u0[1] && u1[0] === 1 && u1[2], { u0, u1 });
      // The same zoomed all the way out, where the view cannot stand right over the way in (there every other press went to the caves and back).
      const lv = () => page.evaluate(() => (R.ug ? (dlAt() ? 'below' : 'caves') : 'up')), z0 = await page.evaluate(() => { ucxGo(); const z = R.cam.z; R.cam.z = 1; clampCam(); return z; }), ul = [await lv()];
      for (let k = 0; k < 4; k++) { await page.keyboard.press('u'); await wait(400); ul.push(await lv()); }
      check('zoomed all the way out, U goes up and back down to where you were, every time', ul.join() === 'below,up,below,up,below', ul); await page.evaluate((z) => { R.cam.z = z; clampCam(); ucxGo(); }, z0); await wait(300);
      const part = async (q) => { await page.click(`#mm-under ${q}`); await wait(500); return page.evaluate(() => [R.ug, dlAt(), (document.querySelector('#mm-under .uc-t') || {}).textContent || '']); }, SF = 'span:nth-child(1)', CV = 'span:nth-child(2)', DN = '.uc-t';
      const t0 = await part(DN), t1 = await part(DN), t2 = await part(SF), t3 = await part(CV); let t4 = t3; if (!t3[1]) t4 = await part(DN);
      check('the line under the switch goes up to the caves and down again; SURFACE and CAVES do as ever, and on the surface there is no line', t0[0] === 1 && !t0[1] && /DOWN TO/.test(t0[2]) && t1[1] && /UP TO THE CAVES/.test(t1[2]) && !t2[0] && !t2[2] && t3[0] === 1 && !!t3[2] && t4[1], { t0, t1, t2, t3, t4 });

      const t5 = await part(CV), t6 = await part(CV), t7 = await page.evaluate(() => { ugFlip(false); DL.D = null; ucxGo(); return [R.ug, dlAt()]; });
      check('CAVES from down there goes up to the caves, and pressed there it stays; Go works before anything of the cavern has been laid out', t5[0] === 1 && !t5[1] && t6[0] === 1 && !t6[1] && t7[0] === 1 && t7[1], { t5, t6, t7 }); await wait(400);

      // What to do next, and the way's own panel.
      check('the card says what comes next: an Outpost, and why there is no road yet', await says('uc-card', 'Next: build an Outpost.*(tunnel into the cave|Lay road)'), await text('uc-card'));
      await page.click('#uc-card [data-ucplace]'); await wait(300); const pm = await page.evaluate(() => [R.mode, UI.placeType, dlAt()]);
      check('its Outpost button has one in hand, over the cavern', pm[1] === 'outpost' && pm[2], pm); await page.evaluate(() => setMode('normal'));
      await page.evaluate(() => { const e = S.tunnels.find((T) => T.deep).p[1]; closeSheet(); selectBots([], false); R.cam.z = 36; centerOn((e % S.W) + 2.5, ((e / S.W) | 0) - 1.5); clampCam(); }); let wt = null;
      for (let k = 0; k < 40 && !wt; k++) { await wait(250); wt = await page.evaluate(() => { const h = (R.linkHit || []).find((q) => q.way), x = h && h.x + h.w / 2, y = h && h.y + h.h / 2, at = h && document.elementFromPoint(x, y); return at && at.id === 'game' ? { x, y } : null; }); }
      if (wt) await tap(wt.x, wt.y); const ws = await text('sheet');
      check('the way in is named on the map, and a click on it opens its panel', wt && /Way up to/i.test(ws) && /open to everyone/i.test(ws) && /Look at its top/i.test(ws), { wt, ws }); await shot('way-panel');
      await page.evaluate(() => { const b = document.querySelector('#sh-ucway [data-ucend]'); if (b) b.click(); }); await wait(500); const w2 = await page.evaluate(() => [R.ug, dlAt(), document.getElementById('sheet').innerText.replace(/\s+/g, ' ')]);
      check('and from there you see its other end, up in the cave', w2[0] === 1 && !w2[1] && /Way down to/i.test(w2[2]) && /Look down there/i.test(w2[2]), w2); await page.evaluate(() => { closeSheet(); ucxGo(); }); await wait(400);
      const fit = await page.evaluate(() => { const f = ucRoadPlan; ucRoadPlan = () => ({ why: '', list: Array(48).fill(1), goods: { cement: 48, alloy: 2 }, pending: 0 }); UI.ucRoad = null; UI.ucQ = null; ucCard(); const q = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom].map(Math.round); }, o = { card: q(document.getElementById('uc-card')), btn: [...document.querySelectorAll('#uc-card button')].map((b) => [b.textContent, ...q(b)]) }; ucRoadPlan = f; UI.ucRoad = null; UI.ucQ = null; ucCard(); return o; });
      check('Outpost, Lay road and Later all stand inside the card', fit.btn.length === 3 && fit.btn.every((b) => b[1] >= fit.card[0] && b[2] <= fit.card[1] && b[3] >= fit.card[2] && b[4] <= fit.card[3]), fit);
      await page.click('#uc-card [data-ucnext]').catch(() => {}); await wait(400); check('Later puts the next step away', !/Next: build an Outpost/i.test(await text('uc-card')), await text('uc-card'));
      // A Bore doesn't reach it, and says so.
      await page.evaluate(() => { const T = S.tunnels.find((t) => t.deep); window._e = T.p[1]; openBotSheet(getE(window._T)); }); await wait(300);
      await page.keyboard.press('b'); await wait(300);
      const e = await page.evaluate(() => [window._e % S.W, (window._e / S.W) | 0]); await page.evaluate(() => { document.getElementById('toasts').textContent = ''; });
      await tile(e[0], e[1] - 6); // (above the planning card, which lies over the way up's own foot)
      const bw = await page.evaluate(() => ({ t: document.getElementById('toasts').innerText, n: UI.bore ? UI.bore.pts.length : -1 }));
      check('a Bore clicked down there: too deep, and no point is set', /Too deep for a Bore/.test(bw.t) && bw.n === 0, bw);
      await page.keyboard.press('Escape'); await page.evaluate(() => { setMode('normal'); closeSheet(); });
    }

    /* ---------------------------------------------------------------- hum */
    if (want('hum')) {
      if (!want('find')) { await begin(); await page.evaluate(() => { UCSET.open(window._T); UI.ucBeen = S.ug; }); }
      await page.evaluate(() => { getE(window._T).task = null; });
      await base(6); await page.evaluate(() => { window._fr0 = DP.frame; if (!R.ug) ugFlip(true); R.cam.y = S.uc.y0 + window._post.tap[1] + 0.5; R.cam.z = 32; clampCam(); S.uc.stir = 41; UI.ucQ = null; });
      await painted(); await run(1);
      const n0 = (await drills()).n;
      check(`the card: ${n0} drills at work, how long until they wake at this pace, and Stop drills`, await says('uc-card', `Hum.*${n0} drills at work\\. At this pace the Murmur attack in \\d+ minutes\\. Two can work without risk.*Stop drills`), await text('uc-card'));
      await shot('hum');
      const s1 = await page.evaluate(() => S.uc.stir); await run(60); const s2 = await page.evaluate(() => S.uc.stir);
      check('a minute on, the hum is up by what the rules say (6 more than 2 can feed)', Math.abs(s2 - s1 - 6) < 0.3, { s1, s2 });
      await page.click('#uc-card [data-uchush]'); await says('uc-card', 'Start drills');
      const h1 = { ...(await drills()), t: await text('uc-card') };
      check('Stop drills: every one of them stands still, the hum sinks, and the card offers Start drills', h1.still === n0 && /are stopped\. The hum is going down/.test(h1.t), h1);
      await run(60); const s3 = await page.evaluate(() => S.uc.stir);
      check('and it does sink, 3 a minute', Math.abs(s2 - s3 - 3) < 0.2, { s2, s3 });
      // One of them started by hand: the card has both, and Start all starts the rest.
      await page.evaluate(() => { setPaused(ucDrills(ME)[0], false); ucCard(); }); const mixed = await says('uc-card', 'Stop drills.*Start all'); await page.click('#uc-card [data-uchush="0"]'); await wait(400); const h1b = await drills();
      check('with some of them stopped the card has Stop drills and Start all, and Start all starts the rest', mixed && h1b.still === 0, { mixed, h1b, t: await text('uc-card') }); await page.click('#uc-card [data-uchush="1"]'); await says('uc-card', 'Start drills');
      // (pressed on the button, the card changes under the mouse, let go: the click still counts)
      const bt = await page.evaluate(() => { const r = document.querySelector('#uc-card [data-uchush]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await page.mouse.move(bt.x, bt.y); await page.mouse.down(); await run(2); await page.evaluate(() => ucCard()); await wait(300); await page.mouse.up(); await wait(500);
      const h2 = await drills();
      check('a press that a redraw falls into still counts: Start drills', h2.still === 0, h2);
      // Its own panel, by a click on its name.
      let nm = null; await page.evaluate(() => { R.cam.z = 26; clampCam(); });
      for (let k = 0; k < 40 && !nm; k++) { await wait(250); nm = await page.evaluate(() => { const h = (R.linkHit || []).find((q) => q.c && q.c.deep), x = h && h.x + h.w / 2, y = h && h.y + h.h / 2, at = h && document.elementFromPoint(x, y); return at && at.tagName === 'CANVAS' ? { x, y } : null; }); }
      if (nm) await tap(nm.x, nm.y);
      const w0 = (await text('sheet')).slice(0, 400); await until(() => !/\bHUM\b/i.test(document.getElementById('uc-card').innerText), null, 5000); const c1 = await text('uc-card');
      check('a click on its name opens its panel: the hum, the deposits, the ways down, yours there; the card does not say it twice', nm && w0.toLowerCase().includes(NAME.toLowerCase()) && /Hum/i.test(w0) && /Deposits/i.test(w0) && /Ways down/i.test(w0) && /Yours there/i.test(w0) && !/HUM/i.test(c1), { nm, w0, c1 });
      if (!w0) await page.evaluate(() => openCaveSheet(ucCave())); await wait(300);
      await shot('panel');
      await page.click('#sh-cave [data-uchush]'); await wait(400); const h3 = await drills(), w1 = await text('sh-cave');
      await page.click('#sh-cave [data-uchush]'); await wait(300); const h4 = await drills();
      check('Stop drills and Start drills on the panel', h3.still === n0 && /Start drills/i.test(w1) && h4.still === 0, { h3, w1, h4 });
      await page.click('#sheet-close');

      // Too many for too long.
      await page.evaluate(() => { S.uc.stir = 74.8; S.time = Math.max(S.time, 1500); }); await run(20, "S.uc.ph === 'loud'");
      check('loud: a message says so, the card turns amber', await until(() => document.getElementById('uc-card').classList.contains('amber') && UI.msgLog.some((m) => /is loud now/.test(m.text))) && await says('uc-card', 'the Murmur attack in'), { t: await text('uc-card'), m: await page.evaluate(() => [document.getElementById('uc-card').className, S.uc.ph, UI.msgLog.slice(-3).map((m) => m.text)]) });
      await page.evaluate(() => { S.uc.stir = 99.8; }); await run(20, "S.uc.ph === 'hush'"); await run(1);
      const q0 = await says('uc-card', 'Murmur attack coming.*Your drilling woke the Murmur\\. The ground is shaking\\. They will attack in .*, along the [a-z-]+ root.*Go'), q1 = await face();
      check('the silence: the card is red and says which root they come along; no hum at all', q0 && q1.red && q1.hum === 0, { t: await text('uc-card'), q1 });
      await page.click('#uc-card [data-ucgo]'); await wait(500);
      const q2 = await page.evaluate(() => { const D = DL.D, p = D.veins[S.uc.root].p; return { at: dlAt(), d: Math.min(...p.map((q) => Math.hypot(D.x0 + q[0] - R.cam.x, D.y0 + q[1] - R.cam.y))) }; });
      check('Go: the view is on that root', q2.at && q2.d < 6, q2);
      await page.evaluate(() => { const M = DL.D.mound; window._fr0 = DP.frame; R.cam.x = DL.D.x0 + M.cx; R.cam.y = DL.D.y0 + M.cy; R.cam.z = 30; clampCam(); }); await painted(); await wait(1500); await shot('silence');
      await run(70, "S.uc.ph === 'wake'"); await run(6); await wait(700);
      const k0 = await face();
      check('they are awake, and come up at the mound\'s foot', await says('uc-card', 'Murmur attack in') && k0.foes >= 5, { k0, t: await text('uc-card') });
      await shot('awake');
      // A save in the middle of it, loaded: the same game, the same card, the same view.
      const sv = await page.evaluate(() => { const s = serializeGame(), h = hashState(); deserializeGame(s); enterGame(true); UI.paused = true; UI.plan = true; return { up: !R.ug, same: h === hashState(), kb: Math.round(s.length / 1024), ph: S.uc.ph, foes: S.bots.filter((u) => u.deep && !u.dead).length }; });
      await until(() => dlKnown()); if (await page.evaluate(() => !R.ug)) { await page.click('#mm-under span:nth-child(2)'); await wait(400); } if (!(await page.evaluate(() => dlAt()))) await page.click('#mm-under .uc-t'); await wait(400); await page.evaluate(() => { window._fr0 = DP.frame; });
      check('a save loaded in the middle of it is the same game, and is drawn again', sv.same && sv.up && sv.ph === 'wake' && sv.foes === k0.foes && await painted() && await says('uc-card', 'Murmur attack in'), { sv, t: await text('uc-card') });
      await run(240, "S.uc.ph === 'rest'"); await run(4); const hw = await page.evaluate(() => { UI.ucQ = null; ucCard(); return !!ucHarrow(); }); check('the Harrow is still there, and the card says so', hw && await says('uc-card', 'The Harrow is still there, until you kill it'), await text('uc-card')); await page.evaluate(() => { damageBot(ucHarrow(), 9999); }); await run(1); await wait(500); const g0 = await face();
      const beat = await page.evaluate(() => { const v = ucView(ME); return { still: ucDrills(ME).filter(ucBroken).length, broken: v.broken, mend: v.mend, up: ucDrills(ME).length, stir: S.uc.stir }; });
      check('they are gone, what they beat down stands, and the card says what is broken', g0.foes === 0 && beat.up === n0 && beat.stir === 0 && beat.still > 0 && await says('uc-card', `${beat.still} of your drills? (are|is) broken|${beat.still} of your drills are broken`), { g0, beat, t: await text('uc-card') });
      const gone = await text('uc-card'), glow = await page.evaluate(() => ucDrills(ME).filter((b) => ucBroken(b) && buildingNightOn(b)).length);
      check('it says that the attack is over and that they stand still until mended, not that they are gone; no light in a broken one', /The attack is over\. Broken drills don't work until they are repaired/.test(gone) && !/The Murmur are gone/.test(gone) && glow === 0, { gone, glow });
      console.log('after the waking:', JSON.stringify(beat)); await shot('broken');
      const wide = await page.evaluate(() => { const d = document.querySelector('#uc-card .ev-desc').getBoundingClientRect(), c = document.getElementById('uc-card').getBoundingClientRect(); return [Math.round(d.width), Math.round(c.width)]; });
      check('with three buttons on the card its text keeps the whole width', wide[0] > 0.8 * wide[1], wide);
      await page.evaluate(() => { applyOrder(ME, 'ucHush', [false]); getE(S.players[ME].lander).stock.cement = 300; ucCard(); }); await run(3); const h5 = await page.evaluate(() => ucDrills(ME).filter(ucWorks).length);
      check('Start drills does nothing for a broken one', h5 === beat.up - beat.still, { h5, beat });
      await says('uc-card', 'Repair: \\d+ Cement'); await page.click('#uc-card [data-ucmend]'); await wait(500); const m1 = await page.evaluate(() => ({ way: ucHeld(ME).filter((b) => b.armor <= 1 && b.fixLeft > 0).length, left: ucView(ME).mend }));
      check('Mend all has all of it mended', m1.way === beat.broken && m1.left === 0, { m1, beat, t: await text('uc-card') });
      await page.evaluate(() => { for (const b of ucHeld(ME)) { b.fixLeft = 0; b.armor = armorMax(b); } }); await run(4); const h6 = await page.evaluate(() => [ucDrills(ME).filter(ucBroken).length, ucDrills(ME).filter((b) => b.paused).length, ucView(ME).broken]);
      check('mended, none of them needs another click', h6.join() === '0,0,0', h6);
      // Track up into the cave above and none on from there: the card says what is missing, and links that cave.
      const rl = await page.evaluate(() => {
        const W = S.W, T = S.tunnels.find((t) => t.deep), out = []; S.rail = S.rail || new Uint8Array(S.road.length);
        for (const e of T.p) { const prev = new Map([[e, -1]]), q = [e]; let to = -1; for (let h = 0; h < q.length && to < 0; h++) for (const d of [1, -1, W, -W]) { const t = q[h] + d; if (prev.has(t) || S.terrain[t] !== T_GROUND || S.cave[t] !== 1 || S.bAt[t] || S.res[t] || S.elev[t] !== S.elev[q[h]]) continue; prev.set(t, q[h]); q.push(t); let n = 0; for (let v = t; v >= 0; v = prev.get(v)) n++; if (n > 5) { to = t; break; } }
          out.push(to); if (to < 0) continue; for (let v = prev.get(to); v >= 0; v = prev.get(v)) { S.road[v] = 0; S.rail[v] = 1; S.wown[v] = ME; S.dirtyTiles.push(v); } addBuilding(ME, 'station', to % W, (to / W) | 0, true); }
        S.roadVer = (S.roadVer || 0) + 1; S.railVer = (S.railVer || 0) + 1; UI.ucQ = null; return out; });
      await run(3); const on = await says('uc-card', 'Next: rail on to your base.*stay in the station.*Link .+ by rail.*Later'), ot = await text('uc-card'); await shot('rail-on');
      await page.click('#uc-card [data-uclink]').catch(() => {}); await wait(400); const ob = await text('banner'); await page.keyboard.press('Escape'); await wait(300);
      check('with track that ends in the cave above the card says so, and its button starts that cave\'s own link', rl.every((t) => t > 0) && on && /Link Cave \d+ by rail/i.test(ob), { rl, ot, ob });
      await page.evaluate(() => { setMode('normal'); linkStart(linkCaveTile(ucCave(), -1)); }); await wait(400); const lb = await text('banner'); await page.evaluate(() => { setMode('normal'); });
      check('Link by rail from the cavern names the one place it can go to, and no other land', new RegExp(NAME, 'i').test(lb) && !/another place|For more|land of yours/i.test(lb), lb);
      await page.click('#uc-card [data-ucnext="rail"]').catch(() => {}); await wait(400); check('Later puts that one away', !/rail on to your base/i.test(await text('uc-card')), await text('uc-card'));
    }

    /* ---------------------------------------------------------------- next */
    if (want('next')) {
      await begin({ seed: 29, murmur: 'off' }); const again = () => page.evaluate(() => { const s = serializeGame(), h = hashState(); deserializeGame(s); enterGame(true); UI.paused = true; UI.plan = true; for (const P of S.players) P.aiT = 1e9; return [h === hashState(), !!R.ug]; });
      await page.evaluate(() => { const L = getE(S.players[ME].lander); for (const q in L.stock) L.stock[q] = 400; UCSET.mouth(S.ug.c[window._c - 1]); UCSET.open(window._T); }); const l1 = await again();
      check('saved right after the break-through and loaded: the card still says that you are through, with Go', l1[0] && await says('uc-card', "The way down is open.*can't be closed again.*Go", 15000), { l1, t: await text('uc-card') });
      // The name of the cavern, on the first look, while messages stand at the top; every frame of it is looked at.
      await page.evaluate(() => {
        window._name = { n: 0, under: 0, at: [], msgs: 0, f: linkTags }; const f = linkTags; linkTags = (...a) => { f(...a); const N = window._name, h = (R.linkHit || []).find((q) => q.c && q.c.deep), m = [...document.querySelectorAll('#toasts .toast:not(.out)')].map((e) => e.getBoundingClientRect()).filter((q) => q.height); if (!h || !dlAt()) return; N.n++; if (m.length) N.msgs++; N.at.push(Math.round(h.y)); if (m.some((q) => h.x < q.right && h.x + h.w > q.left && h.y < q.bottom && h.y + h.h > q.top)) N.under++; };
        window._say = () => { document.getElementById('toasts').textContent = ''; toast('The first line of two that stand at the top while you look, long enough to be there for a good while and to run over two lines of it.', 'info'); toast('And the second, as after a dig: your Tunneler has come through, and Workers are on their way to it.', 'good'); };
        _say(); UI.paused = false; UI.plan = false; // (as it is played, not paused: the messages stand higher then)
      });
      await page.evaluate(() => { window._fr0 = DP.frame; }); await page.click('#uc-card [data-ucgo]', { timeout: 9000 }).catch(() => page.evaluate(() => ucxGo())); await painted(); // (without the card's Go the rest is still looked at)
      await page.evaluate(() => { _say(); _name.was = _name.msgs; }); // (and again now: painting the first look takes a busy computer longer than they stand there)
      await until(() => _name.msgs > _name.was + 12, null, 15000); await shot('next-name');
      await page.evaluate(() => { _say(); UI.paused = UI.plan = true; _name.p0 = _name.n; _name.p1 = performance.now(); }); await until(() => _name.n > _name.p0 + 8 && performance.now() > _name.p1 + 1300, null, 15000); // (a planning pause and out of it: the messages stand lower in one, and go up the moment it ends)
      await page.evaluate(() => { _say(); UI.paused = UI.plan = false; _name.p0 = _name.n; }); await until(() => _name.n > _name.p0 + 12, null, 15000);
      const nm = await page.evaluate(() => { const N = _name, y = N.at.slice(-1)[0]; return { n: N.n, under: N.under, msgs: N.msgs, was: N.was, at: [...new Set(N.at)].slice(0, 8), y }; }); check('on the first look the name of the cavern is never under a message at the top', nm.msgs > nm.was + 5 && nm.under === 0, nm);
      const gone = await until(() => !document.querySelector('#toasts .toast'), null, 40000); await wait(600); const nm2 = await page.evaluate(() => { linkTags = _name.f; return _name.at.slice(-1)[0]; }); await plan(); check('and it goes back up once they are gone', gone && nm2 < nm.y, { y: nm.y, nm2 });
      // The card's Outpost, a few tiles from the foot; then its road.
      await says('uc-card', 'Next: build an Outpost'); await page.click('#uc-card [data-ucplace]', { timeout: 9000 }).catch(() => page.evaluate(() => enterPlaceMode('outpost'))); await wait(300);
      const spot = (d) => page.evaluate((d) => { const e = UCSET.at().end, W = S.W, x = e % W, y = (e / W) | 0, l = []; for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (ucAt(t) && S.zone[t] === S.zone[e] && !S.plan[t] && !S.road[t] && canPlace(ME, 'outpost', t % W, (t / W) | 0).ok) l.push(t); const q = (t) => Math.abs(Math.sqrt(dist2(t % W, (t / W) | 0, x, y)) - d); const t = l.sort((a, b) => q(a) - q(b) || a - b)[0]; return [t % W, (t / W) | 0]; }, d);
      const post = async (d) => { const at = await spot(d); await tile(...at); if (!(await until(([i, j]) => S.bAt[tIdx(i, j)] || !document.getElementById('banner-ok').hidden, at, 8000))) return 0; if (await page.evaluate(([i, j]) => !S.bAt[tIdx(i, j)], at)) { await page.click('#banner-ok'); await wait(300); } const id = await page.evaluate(([i, j]) => { setMode('normal'); closeSheet(); return S.bAt[tIdx(i, j)]; }, at); await run(0.5); return id; };
      const p1 = await post(3.7), c1 = await says('uc-card', 'No road down yet.*from your Outpost up to your own.*Lay road: \\d+ tiles', 15000), t1 = await text('uc-card'); await shot('next-road');
      check('with the Outpost placed the card says that it wants a road, from the Outpost up to your own', p1 > 0 && c1, { p1, t1 });
      await page.click('#uc-card [data-ucroad]', { timeout: 9000 }).catch(() => {}); await wait(500); await run(1); const off = await until(() => !/Lay road/.test(document.getElementById('uc-card').hidden ? '' : document.getElementById('uc-card').innerText), null, 9000);
      const b1 = await run(420, `getE(${p1}) && getE(${p1}).built`, true); check('its Lay road goes all the way: the card has nothing left to ask, and the Outpost is built', off && b1, { off, b1, t: await text('uc-card'), why: await page.evaluate((id) => (getE(id) || {}).status, p1) });
      // One tile of that road torn up, by the surface portal: a gap, not 'no road yet', and the button mends it.
      const whole = () => run(300, '!S.plan.some((v) => v) && ucRoadPlan(ME, S.tunnels.find((T) => T.deep).id).up', true), w0 = await whole();
      const cut = await page.evaluate(() => { const T = S.tunnels.find((q) => q.o === ME && !q.nat), t = [1, -1, S.W, -S.W].map((d) => T.p[0] + d).find((v) => S.road[v]); if (t === undefined) return -1; wreckRoad(t, ME, ''); return t; }); await run(1);
      const c5 = await says('uc-card', 'Your road down has a gap.*lay what is missing.*Lay road: 1 tile,', 15000), t5 = await text('uc-card'); await shot('next-gap');
      await page.click('#uc-card [data-ucroad]', { timeout: 9000 }).catch(() => {}); await wait(400); const w1 = await whole() && await page.evaluate((t) => !!S.road[t], cut); await wait(500);
      check('a tile of the road torn up: the card says that the road down has a gap, not that there is none, and its button closes it', w0 && cut >= 0 && c5 && w1 && !/gap|No road/i.test(await text('uc-card')), { w0, cut, t5, w1, t: await text('uc-card') });
      await page.evaluate(() => enterPlaceMode('outpost')); await wait(300); const p2 = await post(9), c2 = await says('uc-card', 'No road to your Outpost yet.*the rest, to your Outpost.*Lay road: \\d+ tile', 15000), t2 = await text('uc-card'); await shot('next-second');
      check('one placed after the road: the card offers the few tiles missing', p2 > 0 && c2 && +(/Lay road: (\d+)/i.exec(t2) || [0, 99])[1] < 14, { p2, t2 });
      const btn = await page.evaluate(() => { const c = document.getElementById('uc-card').getBoundingClientRect(); return [...document.querySelectorAll('#uc-card button')].every((b) => { const q = b.getBoundingClientRect(); return q.left >= c.left && q.right <= c.right && q.bottom <= c.bottom; }); });
      await page.click('#uc-card [data-ucroad]', { timeout: 9000 }).catch(() => {}); await wait(400); await run(1); check('and then it is on its way too', btn && await page.evaluate((id) => { const b = getE(id); return ucRoadPlan(ME, S.tunnels.find((T) => T.deep).id).list.length === 0 && [1, -1, S.W, -S.W].some((d) => S.plan[tIdx(b.x, b.y) + d] || S.road[tIdx(b.x, b.y) + d]); }, p2), { btn });
      // Later on it: put away, until yet another Outpost stands there.
      await page.evaluate(() => enterPlaceMode('outpost')); await wait(300); const p3 = await post(12), c3 = await says('uc-card', 'No road to your Outpost yet', 15000); await page.click('#uc-card [data-ucnext]', { timeout: 9000 }).catch(() => {}); await wait(400); const a3 = await text('uc-card');
      await page.evaluate(() => enterPlaceMode('outpost')); await wait(300); const p4 = await post(15), c4 = await says('uc-card', 'No road to your Outposts? yet.*Lay road: \\d+ tile', 15000);
      check('Later puts the road away, and one more Outpost brings it back', p3 > 0 && c3 && !/No road/i.test(a3) && p4 > 0 && c4, { p3, c3, a3, p4, t: await text('uc-card') });
      const l2 = await again(); await wait(1200); check('loaded with something of yours down there, the card doesn\'t say that you are through', l2[0] && !/The way down is open/i.test(await text('uc-card')), { l2, t: await text('uc-card') });
    }

    /* ---------------------------------------------------------------- names */
    if (want('names')) {
      for (const [w, h, size] of [[1600, 900, 3], [1366, 768, 0]]) {
        await page.setViewportSize({ width: w, height: h });
        await begin({ seed: 5, size, advanced: true }); await page.evaluate((many) => { if (many) { const L = getE(S.players[ME].lander); for (const q of Object.keys(GOOD)) L.stock[q] = 2345; } UCSET.mouth(S.ug.c[window._c - 1]); UCSET.open(window._T); getE(window._T).task = null; if (!R.ug) ugFlip(true); UCSET.post(4); ucCave().kn[ME] = 3; S.uc.stir = 30; UI.ucQ = null; R.cam.z = 30; centerOn(S.uc.x0 + 10, S.uc.y0 + 10); }, w < 1400); await run(1); await wait(1500);
        const v = await page.evaluate(() => {
          const M = ucLay().mound, X = S.uc.x0 + M.cx, Y = S.uc.y0 + M.cy, o = { n: 0, bad: [], rows: document.getElementById('goods').getBoundingClientRect().height > 50 }, box = (q) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
          const say = () => { document.getElementById('toasts').textContent = ''; toast('The first line of two that stand at the top while you look, long enough to be there for a good while and to run over two lines of it.', 'info'); toast('And the second, as after a dig: your Tunneler has come through, and Workers are on their way to it.', 'good'); };
          for (const z of [36, 47]) for (const msg of [1, 0]) for (const fy of [-0.6, -0.05, 0.08, 0.2, 0.45]) for (const fx of [0.3, 0.38, 0.46, 0.54, 0.62]) {
            if (msg) say(); else document.getElementById('toasts').textContent = ''; R.cam.z = z; R.cam.x = X + ((0.5 - fx) * R.w) / z; R.cam.y = Y + ((0.5 - fy) * R.h) / z; clampCam(); R.linkTopAt = -1e9; render(0.03);
            const t = (R.linkHit || []).find((q) => q.c && q.c.deep); if (!t) continue; o.n++; const on = (r, m = 1) => t.x + m < r.right && t.x + t.w - m > r.left && t.y + m < r.bottom && t.y + t.h - m > r.top;
            const a = worldToScreen(S.uc.x0 + M.x, S.uc.y0 + M.y), b = worldToScreen(S.uc.x0 + M.x + M.w, S.uc.y0 + M.y + M.h), l = [box('#toasts .toast').some((r) => on(r)) && 'message', box('.event-card, #plan-banner').some((r) => on(r)) && 'card', box('#topbar .goods, #topbar .toprow').some((r) => on({ left: 0, top: 0, right: R.w, bottom: r.bottom + 6 })) && 'bar', on({ left: a.x, top: a.y, right: b.x, bottom: b.y }) && 'mound'].filter(Boolean);
            if (l.length) o.bad.push([z, msg, fx, fy, l.join(), [t.x, t.y, t.w, t.h].map(Math.round)]);
          }
          // (and at the very top of the picture, with nothing but the bar there)
          const away = [...document.querySelectorAll('.event-card, #objective, #plan-banner, #btn-goals, #btn-msgs')].map((e) => [e, e.style.display]); document.getElementById('toasts').textContent = ''; for (const [e] of away) e.style.display = 'none';
          const bar = Math.max(...box('#topbar .goods, #topbar .toprow').map((r) => r.bottom)); o.top = [Math.round(bar)]; for (const z of [36, 47]) { R.cam.z = z; R.cam.x = X - (0.3 * R.w) / z; R.cam.y = Y; clampCam(); R.linkTopAt = -1e9; render(0.03); const t = (R.linkHit || []).find((q) => q.c && q.c.deep); if (t) { o.top.push(Math.round(t.y)); if (t.y < bar) o.bad.push([z, 'top', t.y, bar]); } }
          for (const [e, d] of away) e.style.display = d; return o;
        });
        check(`${w} x ${h}${v.rows ? ', goods in two rows' : ''}: in ${v.n} views its name is never under a message, a card, the pause or the bar, nor on the mound`, v.n > 70 && !v.bad.length && v.top.length === 3 && (w > 1400 || v.rows), v); await wait(1500); await shot('names-' + w);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      // The way down one tile from the tunnel's portal, as when the Tunneler digs where it stands on coming in.
      let tried = 0; for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        if (tried > 1) break;
        await begin({ seed: 13, size: 3 });
        const g = await page.evaluate(([dx, dy]) => { const id = UCSET.mouth(S.ug.c[window._c - 1]), P = getE(S.tunnels.find((T) => T.id === id).b), u = getE(window._T); u.x = P.x + dx + 0.5; u.y = P.y + dy + 0.5; const near = ucDigNear; ucDigNear = () => tIdx(P.x + dx, P.y + dy); const ok = !tunEndWhy(tIdx(P.x + dx, P.y + dy)); try { if (ok) UCSET.open(window._T); } finally { ucDigNear = near; } UI.ucBeen = S.ug; if (!R.ug) ugFlip(true); R.cam.z = 40; centerOn(P.x + 0.5, P.y + 0.5); return ok && { id: P.id, x: P.x, y: P.y }; }, [dx, dy]);
        if (!g) continue; tried++; await run(0.5); await wait(900); await page.evaluate(() => { document.getElementById('toasts').textContent = ''; closeSheet(); }); await wait(500);
        await tile(g.x, g.y); const a = await page.evaluate(() => ({ k: UI.sheetKind, sel: R.selected })), t = (await text('sheet')).slice(0, 60); await shot(`names-portal${dx}${dy}`); await page.evaluate(() => closeSheet()); await wait(400);
        const m = await page.evaluate(() => { const q = (R.linkHit || []).find((e) => e.way && !e.up); return q && { x: q.x + q.w / 2, y: q.y + q.h / 2 }; }); if (m) await tap(m.x, m.y); const b = await page.evaluate(() => UI.sheetKind);
        check(`the way down right by the portal (${dx}, ${dy}): a click on the portal opens the portal's panel, one on the way's name the way's`, a.sel === g.id && a.k !== 'ucway' && m && b === 'ucway', { a, t, m, b }); await page.evaluate(() => closeSheet());
      }
      // Its panel after a waking that broke drills.
      await begin(); await page.evaluate(() => { UCSET.open(window._T); UI.ucBeen = S.ug; if (!R.ug) ugFlip(true); }); await base(6); await page.evaluate(() => { S.uc.wakes = 1; for (const b of ucDrills(ME).slice(0, 3)) b.armor = 1; UCSET.phase('rest'); UI.ucQ = null; openCaveSheet(ucCave()); }); await wait(900);
      const f = await page.evaluate(() => { const e = document.querySelector('#sh-cave .lk-foot .ev-desc'), r = e && e.getBoundingClientRect(), b = e && e.closest('.uc-box').getBoundingClientRect(); return e && { text: e.textContent, part: Math.round((100 * r.width) / b.width), lines: Math.round(r.height / parseFloat(getComputedStyle(e).lineHeight)), buttons: [...document.querySelectorAll('#sh-cave .lk-foot button')].map((q) => q.textContent), out: [...document.querySelectorAll('#sh-cave .lk-foot button')].some((q) => q.getBoundingClientRect().right > b.right) }; });
      check('the text on its panel beside Mend all and Stop drills has the width of the panel', f && f.buttons.length >= 2 && f.part > 80 && f.lines <= 4 && !f.out, f); await shot('names-panel'); await page.evaluate(() => closeSheet());
      // Go, and saved before a robot of yours has gone in.
      await begin({ seed: 13, size: 3 }); await page.evaluate(() => { UCSET.mouth(S.ug.c[window._c - 1]); UCSET.open(window._T); }); const load = () => page.evaluate(() => { const s = serializeGame(); deserializeGame(s); enterGame(true); UI.paused = true; UI.plan = true; for (const P of S.players) P.aiT = 1e9; return ucBeenIn(ME); });
      await load(); const t0 = await says('uc-card', 'The way down is open', 15000); await page.click('#uc-card [data-ucgo]', { timeout: 9000 }).catch(() => {}); await until(() => dlAt() && UI.ucBeen === S.ug, null, 20000); await wait(300); const been = await load(); const t1 = await says('uc-card', 'Next: build an Outpost', 15000);
      check('Go pressed, saved before anybody of yours is down there and loaded: the card goes on with the next step', t0 && !been && t1 && !/The way down is open/i.test(await text('uc-card')), { t0, been, t: await text('uc-card') });
      // The portal above lost with every Hauler down below: what a site at the base says.
      const hw = await page.evaluate(() => {
        const P = getE(S.tunnels.find((q) => q.o === ME && !q.nat).a), L = getE(S.players[ME].lander), e = UCSET.at().end, H = S.bots.filter((u) => !u.dead && u.owner === ME && u.type === 'hauler'); for (const u of H) { cancelTask(u); u.inside = 0; u.path = null; u.vel = 0; u.x = (e % S.W) + 0.5; u.y = ((e / S.W) | 0) + 0.5; }
        destroyBuilding(P); simStep(SIM_STEP); let at; for (let t = 0; t < S.W * S.H && !at; t++) if ([1, -1, S.W, -S.W].some((d) => S.road[t + d]) && dist2(t % S.W, (t / S.W) | 0, L.x, L.y) < 400 && canPlace(ME, 'depot', t % S.W, (t / S.W) | 0).ok) at = [t % S.W, (t / S.W) | 0];
        if (!at) return { n: H.length, roads: S.road.reduce((n, r) => n + !!r, 0) }; applyOrder(ME, 'place', ['depot', ...at]); const b = S.buildings.find((q) => !q.dead && q.type === 'depot' && q.x === at[0] && q.y === at[1]); return { n: H.length, cut: ucHaulersCut(ME), why: b && haulWhy('cement', b, 300, 'this building') };
      });
      check('the portal above lost with every Hauler below: a site at the base says that Workers carry its Cement by hand', hw.n > 0 && hw.cut && hw.why && /all below ground with no road up, so Workers carry your Cement by hand/.test(hw.why.text), hw);
    }

    /* ---------------------------------------------------------------- off */
    if (want('off')) {
      await begin({ murmur: 'off', seed: 7, biome: 'temperate' }); await wait(500);
      await robot();
      check('with the Murmur off nothing hums: the floor rings hollow', await says('sh-uc', 'hollow space', 8000), await text('sh-uc'));
      await page.evaluate(() => { closeSheet(); UCSET.open(window._T); UI.ucBeen = S.ug; getE(window._T).task = null; }); await base(6);
      await page.evaluate(() => { window._fr0 = DP.frame; if (!R.ug) ugFlip(true); R.cam.y = S.uc.y0 + window._post.tap[1] + 0.5; R.cam.z = 32; clampCam(); S.uc.stir = 60; UI.ucQ = null; }); await run(1);
      check('the bar is the strain on the roof, and it says when that gives way', await says('uc-card', 'Strain.*6 drills at work\\. At this pace rock falls in \\d+ minutes'), await text('uc-card'));
      await page.evaluate(() => { S.uc.stir = 99.8; }); await run(20, "S.uc.ph === 'hush'"); await run(3); await painted(); await wait(600);
      const r0 = await page.evaluate(() => ({ n: S.uc.rocks.length, hum: ucHum(ME), foes: S.bots.filter((u) => u.deep).length }));
      check('the roof groans: rings where rock will fall, by the drills and in two places more', await says('uc-card', 'Rockfall coming.*Strain.*rings.*Stop drills') && r0.n >= 3 && r0.hum === 0 && !r0.foes, { r0, t: await text('uc-card') });
      await shot('rings');
      await page.click('#uc-card [data-uchush]'); await run(25, "S.uc.ph === 'rest'"); await run(1); await wait(500);
      const r1 = await page.evaluate(() => ({ rocks: S.uc.rocks.length, hurt: ucDrills(ME).filter((b) => b.armor < BDEFS.tap.armor).length, up: ucDrills(ME).length }));
      check('it falls: drills are hurt, none is wrecked, and the rock settles', !r1.rocks && r1.up === 6 && await says('uc-card', 'The rockfall is over'), { r1, t: await text('uc-card') });
      await shot('fallen');
    }

    /* ---------------------------------------------------------------- army */
    if (want('army')) {
      await page.setViewportSize({ width: 1600, height: 900 });
      console.log('army: game', JSON.stringify(await begin()));
      const G = await page.evaluate(() => {
        for (const b of S.bots) if (b.owner === ME && isArmy(b)) killBot(b, true); S.bots = S.bots.filter((b) => !b.dead); // (only the robots of this part in the armies' column)
        UCSET.open(window._T); const p = UCSET.post(4); for (const b of S.bots) if (b.owner === ME && isArmy(b)) killBot(b, true); S.bots = S.bots.filter((b) => !b.dead); ucCave().kn[ME] = 3;
        const A = UCSET.at(), W = S.W, XY = (t) => [t % W, (t / W) | 0], c = S.ug.c[window._c - 1], z = (t) => S.zone[t];
        const put = (n, x, y) => { const l = []; for (let q = 0; q < 900 && l.length < n; q++) { const a = q * 2.399, r = 0.8 + 0.42 * Math.sqrt(q), i = Math.floor(x + Math.cos(a) * r), j = Math.floor(y + Math.sin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && z(tIdx(i, j)) === z(tIdx(Math.floor(x), Math.floor(y)))) { const u = addBot(ME, ['warbot', 'warbot', 'bulwark', 'railgunner'][l.length % 4], i, j); u.ammo = 10; l.push(u.id); } } return l; };
        const down = XY(A.from), up = put(12, ...XY(ugTiles(c).filter((t) => walkable(t) && !S.bAt[t] && z(t) === z(A.from) && dist2(t % W, (t / W) | 0, ...down) < 400).sort((a, b) => dist2(b % W, (b / W) | 0, ...down) - dist2(a % W, (a / W) | 0, ...down))[0])); const w = findPath(...XY(A.end), ...XY(ucFoot(0)[0]), undefined, { who: ME, noAir: true, noFerry: true, noRope: true }) || [];
        const far = XY(w[Math.min(w.length - 8, 16)]), free = (x, y) => { for (let r = 0; r < 6; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const t = tIdx(x + a, y + b); if (Math.max(Math.abs(a), Math.abs(b)) === r && ucAt(t) && walkable(t) && !S.bAt[t] && !S.road[t] && !S.res[t]) return [x + a, y + b]; } return [x, y]; };
        window._put = put; window._up = up; selectBots(up, false); R.cam.z = 30; centerOn(...XY(A.from)); FR.t = -1e9; refreshAgCards();
        return { from: XY(A.from), end: XY(A.end), way: w.map(XY), T: free(...far), post: [S.uc.x0 + p.mid[0], S.uc.y0 + p.mid[1]], x0: S.uc.x0, y0: S.uc.y0 };
      });
      const card = (n) => page.evaluate((n) => { const e = document.querySelector(`#agcards .agcard[data-g="${n}"]`); return e ? e.innerText.replace(/\s*\n\s*/g, ' | ') : ''; }, n);
      const at = () => page.evaluate(() => { const g = agByN(1), us = g ? agMembers(g) : []; return { tier: [0, 1, 2].map((t) => us.filter((u) => ugTier(u.y) === t).length), ph: g && cmdOn(g) ? g.ord.ph : '', goal: g && cmdOn(g) ? g.ord.goal : '', dr: g && g.ord.dr, dw: g && g.ord.dw, T: g && g.ord.pts, dlAt: dlAt(), ug: R.ug, sel: UI.sel.length, seen: us.filter((u) => { const p = worldToScreen(u.x, u.y); return ugSame(u.y, R.cam.y) && p.x > 0 && p.y > 0 && p.x < R.w && p.y < R.h; }).length }; });
      const see = async (x, y, z) => { await page.evaluate(([x, y, z]) => { R.cam.z = z; centerOn(x, y); }, [x, y, z]); await wait(500); };
      const where = (i, j) => page.evaluate(([x, y]) => { const q = worldToScreen(x + 0.5, y + 0.5); return [q.x, q.y]; }, [i, j]);
      const drag = async (list) => { let q = await where(...list[0]); await page.mouse.move(...q); await page.mouse.down(); for (const p of list.slice(1)) { q = await where(...p); await page.mouse.move(q[0], q[1], { steps: 14 }); } await wait(500); };
      // What the orders put on the canvas, on ground of theirs (alone, on a clear canvas): pixels on the floor, and pixels on the black round it, more than a tile from any of it.
      const ink = () => page.evaluate(() => {
        const c = document.createElement('canvas'); c.width = R.w; c.height = R.h; const x = c.getContext('2d', { willReadFrequently: true }), z = R.cam.z; warmapGround(x, R.w / 2 - R.cam.x * z, R.h / 2 - R.cam.y * z, z);
        const d = x.getImageData(0, 0, R.w, R.h).data, o = { floor: 0, black: 0, rock: 0, cave: 0, at: [] }, near = (i, j) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (inMap(i + a, j + b) && ucAt(tIdx(i + a, j + b))) return true; return false; };
        for (let q = 0; q < R.h; q += 2) for (let p = 0; p < R.w; p += 2) { if (d[(q * R.w + p) * 4 + 3] < 12) continue; const w = viewToWorldRaw(p, q), i = Math.floor(w.x), j = Math.floor(w.y), t = ugTier(j); if (t === 2 || j >= S.uc.y0 - UC.pad) { if (near(i, j)) o.floor++; else { o.black++; if (o.at.length < 3) o.at.push([i, j]); } } else if (t === 1) { if (inMap(i, j) && S.cave[tIdx(i, j)] === 1) o.cave++; else o.rock++; } else o.rock++; }
        return o;
      });
      const levs = () => page.evaluate(() => { const g = agByN(1), A = g && WM.g.get(g.id); return A && A.geo ? A.geo.arrows.filter((a) => a.C.len > 0.3).map((a) => { const y = []; for (let k = 0; k < a.C.n; k++) y.push(ugTier(a.C.y[k])); return [a.lev, [...new Set(y)].join('')]; }) : null; });

      // A commander for the robots in the cave, sent to a spot in the cavern with three clicks.
      await page.click('.ar-head [data-a="selcmd"]'); await page.click('#cmd-push'); await see(...G.T, 26);
      const p0 = await where(...G.T); await page.mouse.move(...p0); await wait(1500); const i0 = await ink();
      check('while the target is picked: the way to it is drawn from the way\'s foot, on the floor of the cavern alone', i0.floor > 300 && i0.black === 0, i0); await shot('army-pick');
      await page.mouse.click(...p0); await wait(700); await page.evaluate(() => { FR.t = -1e9; refreshAgCards(); }); await wait(300); const s0 = await at();
      check('Push at a spot down there, from the cave above: ordered in three clicks', s0.goal === 'push' && s0.T[0][0] === G.T[0] && s0.T[0][1] === G.T[1] && s0.tier[1] === 12, s0);
      check('its card says where they are and what for', /^1 \| 1st \| Cave \d+ \| Rally \| 12 \|/.test(await card(1)) && /Push/.test(await card(1)), await card(1));
      await wait(700); const l0 = await levs(); check('the arrow has a part on each side of the way, each on its own level', !!l0 && l0.some((a) => a[0] === 1 && a[1] === '1') && l0.some((a) => a[0] === 2 && a[1] === '2') && l0.every((a) => a[1] === String(a[0])), l0);
      const i1 = await ink(); check('its order over the cavern: on the floor alone', i1.floor > 300 && i1.black === 0, i1); await shot('army-push');
      await see((G.from[0] + G.end[0]) / 2, (G.from[1] + G.end[1]) / 2, 9); const i2 = await ink(); check('with caves and cavern both in the picture: on the floor of both, nothing on the rock and the black', i2.floor > 20 && i2.black === 0, i2); await shot('army-both');

      // Black ground is refused in words.
      await page.evaluate(() => { selectBots([], false); refreshAgCards(); }); await see(...G.T, 26);
      const black = await page.evaluate(() => { for (let j = S.uc.y0 + 6; j < S.ug.rows - 8; j++) for (let i = 1; i < S.W - 1; i++) if (cmdNowhere(i, j) && [[-5, 0], [5, 0], [0, -5], [0, 5], [4, 4], [-4, -4]].every(([a, b]) => !inMap(i + a, j + b) || cmdNowhere(i + a, j + b))) return [i, j]; return null; });
      if (black) {
        await see(black[0] + 12, black[1], 22); await page.click('#agcards .agcard[data-g="1"] [data-a="cmd"]'); await page.click('#cmd-push'); const b = await where(...black); await page.mouse.move(...b); await wait(300); await page.mouse.click(...b); await wait(400); const w = await text('banner');
        check('a click on the black is refused, and says why', /solid rock/i.test(w), { w, black }); await page.keyboard.press('Escape'); await wait(200);
      } else console.log('  (no black ground wide enough to click here)');

      // Down they go; the card and F take the view to them.
      const went = await run(420, 'agByN(1).ord.ph === "keep" && agMembers(agByN(1)).every((u) => ugTier(u.y) === 2)'), s1 = await at();
      check('they walk down the way, all of them, and keep the place', went && s1.tier[2] === 12 && s1.ph === 'keep', { s1, late: await page.evaluate(() => agMembers(agByN(1)).filter((u) => ugTier(u.y) < 2).map((u) => [u.type, u.x, u.y, u.task, u.bStat, Math.round(u.bat), u.ammo, u.hold, (u.path || []).length])) }); await page.evaluate(() => { FR.t = -1e9; refreshAgCards(); }); await wait(700);
      check('the card names the place', (await card(1)).split(' | ')[2] === NAME, await card(1));
      await page.evaluate(() => { const L = getE(S.players[ME].lander); selectBots([], false); R.cam.z = 26; centerOn(L.x, L.y); }); await wait(300); const v0 = await at(); await page.keyboard.press('f'); await wait(500); const v1 = await at();
      check('F, from the surface: the army selected and the view on it in the cavern', !v0.ug && v1.dlAt && v1.sel === s1.tier[2] && v1.seen >= 9, { v0, v1 });
      await page.evaluate(() => { const L = getE(S.players[ME].lander); selectBots([], false); AGK.at = 0; centerOn(L.x, L.y); }); await wait(300); const cc = async () => { const b = await page.evaluate(() => { const r = document.querySelector('#agcards .agcard[data-g="1"]').getBoundingClientRect(); return [r.left + 90, r.top + 12]; }); await page.mouse.click(...b); await wait(900); return at(); }, v2a = await cc(), v2 = await cc();
      check('a click on its card selects it, one more (with it selected) takes the view to it', v2a.sel === s1.tier[2] && v2.dlAt && v2.seen >= 9, { v2a, v2 }); await page.evaluate(() => armyFlash && refreshAgCards()); await shot('army-there');

      // A path drawn down there with the mouse, and one from a cave down the way.
      const mid = G.way[Math.min(G.way.length - 1, 5)]; await page.evaluate(() => selectBots([], false)); await see((G.T[0] + G.end[0]) / 2, (G.T[1] + G.end[1]) / 2, 20);
      await page.click('#agcards .agcard[data-g="1"] [data-a="cmd"]'); await page.click('#cmd-push'); await drag([G.T, mid, G.end]); const i3 = await ink(); await shot('army-drawing'); await page.mouse.up(); await wait(500); const s2 = await at();
      check('a path drawn in the cavern is taken, and drawn on the floor alone', s2.goal === 'push' && !!s2.dr && s2.dw === 1 && i3.floor > 100 && i3.black === 0, { s2, i3 });
      await page.evaluate(([x, y]) => { selectBots(window._put(10, x, y), false); refreshAgCards(); }, G.from); await see(G.from[0] + 24, G.from[1] + 8, 14);
      // (from the robots over the way's top, then held at the foot of the window: the map moves on under the mouse, as for any path, till the way's foot is there)
      await page.click('.ar-head [data-a="selcmd"]'); await page.click('#cmd-push'); let m0 = await where(...G.from); await page.mouse.move(...m0); await page.mouse.down(); await page.mouse.move(m0[0] + 10, m0[1] + 40, { steps: 6 }); await page.mouse.move(m0[0], 898, { steps: 6 });
      const low = await until((e) => worldToScreen(e[0], e[1]).y < 640, G.end, 90000); for (const p of [G.end, mid, G.T]) { m0 = await where(...p); await page.mouse.move(m0[0], m0[1], { steps: 14 }); } await wait(500); await shot('army-drawing-down'); await page.mouse.up(); await wait(600);
      const s3 = await page.evaluate(() => { const g = agByN(2); return g ? { goal: g.ord.goal, dr: g.ord.dr, dw: g.ord.dw, way: (g.ord.way || []).map((p) => ugTier(p[1])) } : null; });
      check('a path drawn from the cave to the way and on from its foot is taken as drawn', !!s3 && !!s3.dr && s3.dw === 1 && s3.way.includes(1) && s3.way.includes(2), { s3, low, banner: await text('banner') });
      const came = await run(420, 'agMembers(agByN(2)).every((u) => ugTier(u.y) === 2)'); check('and they go down by it', came, await page.evaluate(() => agMembers(agByN(2)).map((u) => [Math.round(u.x), Math.round(u.y)])));

      // A line to defend, two clicks across the floor; the other army sent to raid; the orders of both on the floor and on the minimap.
      const ln = await page.evaluate(([x, y]) => { const M = ucLay().mound, gx = S.uc.x0 + M.cx, gy = S.uc.y0 + M.cy, dx = gx - x, dy = gy - y, l = Math.hypot(dx, dy); const p = (s) => { let r = s; for (; Math.abs(r) > 1; r -= Math.sign(s)) { const i = Math.round(x - (dy / l) * r), j = Math.round(y + (dx / l) * r); if (inMap(i, j) && ucAt(tIdx(i, j))) return [i, j]; } return [x, y]; }; return [p(-6), p(6)]; }, G.T);
      await page.evaluate(() => selectBots([], false)); await see(...G.T, 24); await page.click('#agcards .agcard[data-g="2"] [data-a="cmd"]'); await page.click('#cmd-front'); for (const p of ln) { const q = await where(...p); await page.mouse.move(...q); await wait(500); await page.mouse.click(...q); await wait(300); } const i4 = await ink(); await page.keyboard.press('Enter'); await wait(800);
      const s4 = await page.evaluate(() => { const g = agByN(2), st = cmdOn(g) && g.ord.ln ? cmdSteps(cmdWays().m, g.ord.ln.c) : [], m = st[st.length >> 1], M = ucLay().mound; return { goal: g.ord.goal, faces: m ? m.nx * (S.uc.x0 + M.cx - m.x0) + m.ny * (S.uc.y0 + M.cy - m.y0) < 0 : null, side: WM.g.get(g.id) && WM.g.get(g.id).geo.front ? wmSide(g.ord.fit.parts) : 0 }; });
      check('Defend a line there in a few clicks, facing the mound; as it is drawn, on the floor alone', s4.goal === 'line' && s4.faces === true && i4.floor > 200 && i4.black === 0, { s4, i4, ln });
      await run(25); await see(G.T[0], G.T[1], 24); await shot('army-line'); const i5 = await ink(); check('both orders over the cavern: on the floor alone', i5.floor > 300 && i5.black === 0, i5);
      const mm = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = MM.w; c.height = MM.h; const x = c.getContext('2d'), M = ucxMini(); x.translate(-M.x * M.s, -M.y * M.s); drawCmdMinimap(x, M.s); const d = x.getImageData(0, 0, MM.w, MM.h).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 40) n++; return { n, calls: (() => { let q = 0; const f = drawCmdMinimap; drawCmdMinimap = (...a) => { q++; return f(...a); }; const g = document.createElement('canvas').getContext('2d'); ucMinimap(g); drawCmdMinimap = f; return q; })() }; });
      check('the minimap over the cavern shows the orders too', mm.n > 20 && mm.calls === 1, mm);

      // Everything at once on three screens: nothing over anything else, nothing jumps while time runs.
      await page.evaluate(([x, y]) => { window._put(5, x, y); refreshAgCards(); }, G.post); await page.evaluate(() => { UI.sheet = null; closeSheet(); });
      const boxes = () => page.evaluate(() => { const o = {}, add = (n, e) => { if (!e || e.hidden) return; const r = e.getBoundingClientRect(); if (r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden') o[n] = [r.left, r.top, r.right, r.bottom].map(Math.round); }; for (const n of ['callsign', 'goods', 'agcards', 'uc-card', 'minimap', 'mm-under', 'mm-orders', 'goal', 'objective', 'bottombar', 'btn-msgs']) add(n, document.getElementById(n)); add('toprow', document.querySelector('#topbar .toprow')); const t = (R.linkHit || []).find((h) => h.c && h.c.deep); if (t) o.name = [t.x, t.y, t.x + t.w, t.y + t.h].map(Math.round); return o; });
      const over = (o) => { const l = [], k = Object.keys(o), inside = (a, b) => /^mm-/.test(a) && b === 'minimap'; for (let a = 0; a < k.length; a++) for (let b = a + 1; b < k.length; b++) { if (inside(k[a], k[b]) || inside(k[b], k[a])) continue; const p = o[k[a]], q = o[k[b]], w = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), h = Math.min(p[3], q[3]) - Math.max(p[1], q[1]); if (w > 1 && h > 1) l.push([k[a], k[b], w, h]); } return l; };
      for (const [w, h] of [[1366, 768], [1600, 900], [2560, 1440]]) {
        await page.setViewportSize({ width: w, height: h }); await page.evaluate(([x, y]) => { R.cam.z = 26; centerOn(x, y); FR.t = -1e9; refreshAgCards(); }, G.T); await wait(2500);
        const seen = [], places = [[G.T, 26], [[G.x0 + 3, G.y0 + 3], 22], [G.end, 30], [[G.x0 + (await page.evaluate(() => DL.D.w)) - 3, G.T[1]], 24]];
        for (const [p, z] of places) { await see(...p, z); await wait(1300); const o = await boxes(); seen.push({ at: p, over: over(o), has: Object.keys(o).length, name: !!o.name, card: !!o['uc-card'], cards: !!o.agcards }); }
        check(`${w} x ${h}: the armies' cards, the cavern's card, the minimap with its switch and the name on the map, none over another, wherever you look`, seen.every((q) => !q.over.length && q.card && q.cards) && seen.some((q) => q.name), seen);
        await see(...G.T, 26); await wait(1300); const a = await boxes(), jump = []; // (the bar itself is as wide as its clock and its counts: as ever)
        for (let k = 0; k < 6; k++) { await run(1); await wait(350); const b = await boxes(); for (const n of Object.keys(a)) if (!['btn-msgs', 'callsign', 'goods', 'toprow'].includes(n) && (!b[n] || [0, 1].some((q) => Math.abs(a[n][q] - b[n][q]) > 1))) jump.push([n, a[n], b[n]]); }
        check(`${w} x ${h}: nothing jumps while time runs`, !jump.length, jump.slice(0, 4)); const labs = await page.evaluate(() => agList(ME).map((g) => { const A = WM.g.get(g.id), L = A && (cmdViewOn() ? A.ban : A.lab), t = L && L.to, r = L && L.r; if (!t || !r) return null; const p = worldToScreen(t[0], t[1]); return { n: g.n, floor: ucAt(tIdx(Math.floor(t[0]), Math.floor(t[1]))), off: Math.round(Math.hypot(Math.max(r[0] - p.x, 0, p.x - r[2]), Math.max(r[1] - p.y, 0, p.y - r[3]))) }; }));
        check(`${w} x ${h}: each order's label is by its own drawing on the floor (or has a line to it), not by a part that lies on the black`, labs.length === 2 && labs.every((q) => q && q.floor && q.off < 260), labs); await shot(`army-${w}`);
      }
      await page.setViewportSize({ width: 1600, height: 900 }); await wait(600);

      // Looking at all of it, and pointing with every order in hand, changes nothing in the game.
      const same = await page.evaluate(([T, end, from]) => {
        const c = document.createElement('canvas').getContext('2d'), h0 = hashState(), s0 = serializeGame(), was = [R.cam.x, R.cam.y, R.cam.z], o = { n: 0 }, g = agByN(1);
        for (const z of [9, 24, 40]) for (const p of [T, end, from]) { R.cam.z = z; centerOn(...p); for (let k = 0; k < 4; k++) { WM.lookAt = -1; warmapGround(c, R.w / 2 - R.cam.x * z, R.h / 2 - R.cam.y * z, z); warmapTop(c, z); drawFrontsCmd(c, R.w / 2 - R.cam.x * z, R.h / 2 - R.cam.y * z, z); wmBanners(c, R.w / 2 - R.cam.x * z, R.h / 2 - R.cam.y * z, z); ucMinimap(c); frontsCompute(ME); refreshAgCards(); frontFoes(ME, FR.list[0] || {}); o.n++; } }
        for (const cmd of ['push', 'front', 'adv', 'harass']) { UI.agPick = { cmd, g: g.id, ids: [], n: agMembers(g).length, st: 1, pts: [] }; R.mode = 'agpick'; for (const p of [T, end, from]) { R.hover = tIdx(...p); cmdPickHover(p[0], p[1]); for (let k = 0; k < 3; k++) { R.time += 0.2; warmapGround(c, R.w / 2 - R.cam.x * 24, R.h / 2 - R.cam.y * 24, 24); warmapTop(c, 24); } o.n++; } } setMode('normal');
        [R.cam.x, R.cam.y, R.cam.z] = was; o.hash = hashState() === h0; o.save = serializeGame() === s0; return o;
      }, [G.T, G.end, G.from]);
      check('drawing orders, cards, banners and what the mouse points at changes nothing in the game nor in a save', same.hash && same.save && same.n > 40, same);
      await page.setViewportSize({ width: 1440, height: 900 });
    }

    /* ---------------------------------------------------------------- ground */
    if (want('ground')) {
      await begin({ seed: 5 }); await page.evaluate(() => { UCSET.open(window._T); UI.ucBeen = S.ug; getE(window._T).task = null; ucCave().kn[ME] = 3; });
      // The nearest crossing of each kind, 2 to 7 tiles; road over it and track beside that, and fallen stone on the floor before it.
      const look = async (x, y, z) => { await page.evaluate(([x, y, z]) => { window._fr0 = DP.frame; if (!R.ug) ugFlip(true); R.cam.x = x; R.cam.y = y; R.cam.z = z; clampCam(); }, [x, y, z]); const ok = await painted(); await until(() => DL.veil && DL.veil.k >= 1 && !DP.fix.size, null, 200000); await wait(600); return ok; };
      const px = (l) => page.evaluate((l) => l.map((t) => { // (the picture of tile t in the ground's own pieces: its middle, on the average)
        const i = t % S.W, j = (t / S.W) | 0; let best = null; for (const p of DP.all.values()) if (i >= p.i0 && i < p.i1 && j >= p.j0 && j < p.j1 && (!best || p.lv > best.lv)) best = p; if (!best) return null;
        const d = best.c.getContext('2d').getImageData((i - best.i0 + 0.3) * best.lv, (j - best.j0 + 0.3) * best.lv, best.lv * 0.4, best.lv * 0.4).data, s = [0, 0, 0]; for (let k = 0; k < d.length; k += 4) for (let q = 0; q < 3; q++) s[q] += d[k + q]; return s.map((v) => Math.round((v * 4) / d.length)); }), l);
      const X = await page.evaluate(() => {
        const W = S.W, q = S.uc, [ex, ey] = [UCSET.at().end % W, (UCSET.at().end / W) | 0], out = [];
        for (const kind of [T_WATER, T_CHASM]) { let best = null; for (let y = q.y0 + 1; y < S.ug.rows - 2; y++) for (let x = q.x0 + 1; x < q.x0 + ucLay().w - 2; x++) for (const st of [1, W]) {
          const a = y * W + x, side = st === 1 ? W : 1, dry = (t) => S.terrain[t] === T_GROUND && S.cave[t] === 1; if (!dry(a) || S.terrain[a + st] !== kind) continue; let n = 1; while (n < 9 && S.terrain[a + st * (n + 1)] === kind) n++;
          let ok = n >= 2 && n <= 7 && dry(a + st * (n + 1)); for (let k = 1; k <= n && ok; k++) ok = S.terrain[a + st * k + side] === kind; const d = Math.hypot(x - ex, y - ey); if (ok && (!best || d < best.d)) best = { d, a, st, n, side, x, y, name: kind === T_WATER ? 'lake' : 'chasm' }; }
          if (best) out.push(best); }
        return out; });
      check('there is a lake and a chasm to cross', X.length === 2, X);
      for (const c of X) {
        const road = [], rail = []; for (let k = 1; k <= c.n; k++) { road.push(c.a + c.st * k); rail.push(c.a + c.st * k + c.side); }
        await look(c.x + 0.5, c.y + 0.5, 48); const a = await px([...road, ...rail]);
        await page.evaluate(([road, rail, a, st]) => { S.rail = S.rail || new Uint8Array(S.road.length); for (const t of [a, ...road, road.at(-1) + st]) { S.res[t] = 0; S.road[t] = 1; S.pave[t] = 1; S.wown[t] = ME; S.dirtyTiles.push(t); } for (const t of rail) { S.rail[t] = 1; S.wown[t] = ME; S.dirtyTiles.push(t); } S.roadVer = (S.roadVer || 0) + 1; S.railVer = (S.railVer || 0) + 1; }, [road, rail, c.a, c.st]);
        await wait(700); await look(c.x + 0.5, c.y + 0.5, 48); const b = await px([...road, ...rail]), far = a.map((p, k) => (p && b[k] ? Math.abs(p[0] - b[k][0]) + Math.abs(p[1] - b[k][1]) + Math.abs(p[2] - b[k][2]) : 0));
        check(`a bridge over the ${c.name} is seen, tile by tile: road, and track beside it`, far.every((d) => d > 25), { far, a: a.slice(0, 3), b: b.slice(0, 3) }); await shot('bridge-' + c.name);
      }
      // Fallen stone: the cavern's own dark, not the desert's.
      const st = await page.evaluate(() => { const l = []; for (let t = S.uc.y0 * S.W; t < S.zone.length && l.length < 1; t++) if (ucAt(t) && S.terrain[t] === T_GROUND && S.zone[t] === S.zone[UCSET.at().end] && !S.res[t] && !S.road[t] && !(S.rail && S.rail[t]) && !S.bAt[t] && dist2(t % S.W, (t / S.W) | 0, UCSET.at().end % S.W, (UCSET.at().end / S.W) | 0) > 16) l.push(t); S.res[l[0]] = R_BOULDER; S.amt[l[0]] = 5; S.dirtyTiles.push(l[0]); return l[0]; });
      await look((st % 50) + 0.5, await page.evaluate((t) => ((t / S.W) | 0) + 0.5, st), 48); const sp = (await px([st]))[0];
      check('stone fallen from the roof is dark like the rock down there', sp && Math.max(...sp) < 130, sp); await shot('stone');
      // The belt between a Rail Station and what it feeds (nearly black by night on the surface, with no light on it).
      const bl = await page.evaluate(() => { const keep = [TOD.active, TOD.state]; TOD.active = true; TOD.state = { f: 0, a: 'night', b: 'night', mul: keep[1] && keep[1].mul }; const one = (y) => { const c = document.createElement('canvas'); c.width = c.height = 100; const x = c.getContext('2d'); drawFeedLink(x, -950, -y * 100, 100, 9, y, 10, y, [], null, false); const d = x.getImageData(43, 33, 14, 10).data; let s = 0, n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { s += d[k] + d[k + 1] + d[k + 2]; n++; } return n ? Math.round(s / n / 3) : -1; }; const r = [one(9), one(S.uc.y0 + 9)]; [TOD.active, TOD.state] = keep; return r; });
      check('a conveyor down there is seen for what it is, no black box', bl[0] >= 0 && bl[1] > bl[0] * 1.8, bl);
      // A road drawn over a chasm to ground nobody can get to yet: called a bridge over a chasm, and it lands on the far side.
      const br = await page.evaluate(() => { const W = S.W, z = S.zone[UCSET.at().end]; let best = null; for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (ucAt(t) && S.zone[t] === z && S.terrain[t] === T_GROUND && !S.res[t] && !S.road[t]) for (const d of [1, -1, W, -W]) { let k = 1; while (S.terrain[t + d * k] === T_CHASM && k < 9) k++; const f = t + d * k, g = f + d, dry = (u) => ucAt(u) && S.terrain[u] === T_GROUND && S.zone[u] !== z && !S.road[u] && !S.res[u]; if (k > 1 && k < 9 && dry(f) && dry(g) && (!best || k < best.k)) best = { t, d, k }; }
        if (!best) return null; const { t, d, k } = best; for (let u = S.uc.y0 * W; u < S.ug.rows * W; u++) if (S.zone[u] === z && dist2(u % W, (u / W) | 0, t % W, (t / W) | 0) < 16) S.owner[u] = ME; return { a: [t % W, (t / W) | 0], b: [(t + d * (k + 1)) % W, ((t + d * (k + 1)) / W) | 0], k }; });
      if (br) {
        await look((br.a[0] + br.b[0]) / 2 + 0.5, (br.a[1] + br.b[1]) / 2 + 0.5, 48); await page.evaluate(() => { closeSheet(); setMode('road'); }); await wait(200);
        const at = (q) => page.evaluate(([x, y]) => worldToScreen(x + 0.5, y + 0.5), q), p0 = await at(br.a), p1 = await at(br.b); await page.mouse.move(p0.x, p0.y); await page.mouse.down(); for (let k = 1; k <= 8; k++) { await page.mouse.move(p0.x + ((p1.x - p0.x) * k) / 8, p0.y + ((p1.y - p0.y) * k) / 8); await wait(60); } await page.mouse.up(); await wait(500);
        const bn = await text('banner'), n = await page.evaluate(() => (UI.draft ? UI.draft.add.length : 0)); await shot('chasm-road');
        check('a road drawn over a chasm is called a bridge over it, and goes on on the far side', /crosses the chasm as a bridge/.test(bn) && !/water/i.test(bn.split('Road crew')[0]) && n >= br.k + 1, { br, bn, n }); await page.evaluate(() => setMode('normal'));
      } else console.log('no chasm to ground beyond on this seed');
      // A road drawn at a wall: why it goes no further.
      const wl = await page.evaluate(() => { const e = UCSET.at().end, W = S.W; for (const v of [1, -1, W, -W]) { let t = e, n = 0; while (S.terrain[t] === T_GROUND && n < 9) { t += v; n++; } if (S.terrain[t] === T_ROCK && n < 9 && n > 1) return [e % W, (e / W) | 0, t % W + Math.sign(v % W || 0) * 1, ((t / W) | 0) + (Math.abs(v) === W ? Math.sign(v) : 0)]; } return null; });
      if (wl) {
        await look(wl[0] + 0.5, wl[1] + 0.5, 40); await page.evaluate(() => { closeSheet(); setMode('road'); }); await wait(200);
        const at = (x, y) => page.evaluate(([x, y]) => worldToScreen(x + 0.5, y + 0.5), [x, y]), p0 = await at(wl[0], wl[1]), p1 = await at(wl[2], wl[3]);
        await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, { steps: 4 }); await page.mouse.move(p1.x, p1.y, { steps: 6 }); await wait(400); const bn = await text('banner'); await page.mouse.up(); await wait(200);
        check('a road drawn into the rock: it says so, and nothing of a border', /through this rock/.test(bn) && !/border|enemy/i.test(bn), bn); await page.evaluate(() => { setMode('normal'); });
      }
      // Under a map with lava in it (once the ground down here was painted again without end there).
      await begin({ seed: 5, biome: 'volcanic' }); await page.evaluate(() => { UCSET.open(window._T); UI.ucBeen = S.ug; getE(window._T).task = null; }); await look(...(await page.evaluate(() => [(UCSET.at().end % S.W) + 0.5, ((UCSET.at().end / S.W) | 0) + 0.5])), 40); await wait(2500);
      const q0 = await page.evaluate(() => { window._rp = 0; const f = dlRepaint; dlRepaint = (i, j) => { window._rp++; f(i, j); }; return [DP.fix.size, !!R.lavaRnd]; }); await wait(2500); const q1 = await page.evaluate(() => [DP.fix.size, window._rp, (R.scarLater && R.scarLater.q.size) || 0]);
      check('on a map with lava the ground down here is painted once, and then left alone', q0[1] && q1[0] === 0 && q1[1] === 0, { q0, q1 });
    }

    /* ---------------------------------------------------------------- read */
    if (want('read')) {
      await begin({ seed: 11 }); await page.evaluate(() => { UCSET.open(window._T); getE(window._T).task = null; }); await base(4); await run(5);
      const r = await page.evaluate(() => {
        const bad = [], T = getE(window._T), look = {
          card: () => { UI.ucQ = null; ucCard(); }, words: () => ucxWords(ucView(ME)), panel: () => { openBotSheet(T); ucPanel(T); closeSheet(); }, sheet: () => { openCaveSheet(ucCave()); refreshSheet(); closeSheet(); },
          plan: () => [ucDigPlan(ME, T.id), ucDigPlan(1, T.id), ucDigOf(ME), ucDigOf(1)], view: () => [ucView(0), ucView(1), ucHum(0), ucHum(1), ucLay(), ucCave(), ucxNear()], way: () => { const T = S.tunnels.find((t) => t.deep); for (const up of [true, false]) { ucxWaySheet(T, up); refreshSheet(); closeSheet(); } UI.ucRoad = null; ucxNext(); ucRoadPlan(ME, T.id); ucRoadPlan(1, T.id); ucxNest(getE(window._T)); ucHurt(ME); ucxTag(document.getElementById('mm-under')); }, mini: () => { ucxGo(); MM.overAt = -1e9; renderMinimap(); for (const k of ['crystal', 'crystal']) { rhlSet(k, true); MM.overAt = -1e9; renderMinimap(); } }, hum: () => updateHUD(),
          draw: () => { for (const [x, y, z] of [[20, 20, 12], [40, 20, 30], [20, 30, 60]]) { R.cam.x = S.uc.x0 + x; R.cam.y = S.uc.y0 + y; R.cam.z = z; clampCam(); render(0.03); } }, caves: () => { DL.back = null; ucxGo(); ugFlip(false); render(0.03); ugFlip(true); render(0.03); },
          rail: () => { hubPlan(ME, linkCaveTile(ucCave(), -1), linkCaveTile(S.ug.c[window._c - 1], -1)); }, place: () => { const p = window._post.mid; for (const t of ['tap', 'turret', 'outpost', 'wall', 'road']) if (BDEFS[t]) canPlace(ME, t, S.uc.x0 + p[0] + 1, S.uc.y0 + p[1] + 1); },
        };
        const sum = () => { const o = JSON.parse(serializeGame()); for (const u of o.bots) delete u.rface; return hashState() + JSON.stringify(o); }; // (all of it, but for which way a robot is drawn turned: every view of the game keeps that on it, and the rules never read it)
        for (const ph of ['calm', 'hush', 'wake', 'rest']) {
          if (ph === 'hush') { S.uc.stir = 99.9; for (let k = 0; k < 600 && S.uc.ph !== 'hush'; k++) simStep(SIM_STEP); } else if (ph !== 'calm') for (let k = 0; k < 7200 && S.uc.ph !== ph; k++) simStep(SIM_STEP);
          if (ph === 'wake') for (let k = 0; k < 90; k++) simStep(SIM_STEP);
          for (const k in look) { const a = sum(); for (let n = 0; n < 2; n++) look[k](); const b = sum(); if (b !== a) { let n = 0; while (a[n] === b[n]) n++; bad.push(`${ph}, ${k}: ${a.slice(n - 60, n + 20)} | ${b.slice(n, n + 20)}`); } }
        }
        return { bad, n: Object.keys(look).length };
      });
      check(`looking changes nothing in the game (${r.n} ways to look, in four moments of the hum)`, !r.bad.length, r.bad);
    }

    /* ---------------------------------------------------------------- seen */
    if (want('seen')) {
      await begin({ seed: 5, size: 3, players: 2 }); await page.evaluate(() => { UCSET.open(window._T); UI.ucBeen = S.ug; getE(window._T).task = null; }); await until(() => dlKnown()); await page.evaluate(() => { window._fr0 = DP.frame; ucxGo(); }); await painted();
      // The minimap under the view's frame, drawn now: how bright it is in the middle of tiles seen for 2 tiles round (floor), and of tiles with nothing seen within 3 (all of them; what stands or walks there left out).
      const map = () => page.evaluate(() => {
        MM.overAt = -1e9; renderMinimap(); const M = ucxMini(), k = MM.canvas.width / MM.w, D = DL.D, d = MM.over.getContext('2d').getImageData(0, 0, MM.over.width, MM.over.height), o = { lit: 0, litN: 0, dark: 0, darkN: 0, hot: 0, seen: 0, key: '' };
        const at = (x, y) => { const q = (Math.floor((y + 0.5 - M.y) * M.s * k) * d.width + Math.floor((x + 0.5 - M.x) * M.s * k)) * 4; return Math.max(d.data[q], d.data[q + 1], d.data[q + 2]); }, saw = (x, y) => x >= D.x0 && x < D.x0 + D.w && y >= D.y0 && y < D.y0 + D.h && ucxSaw(y * S.W + x);
        const round = (x, y, r, f) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (!f(saw(x + a, y + b))) return false; return true; }, own = (x, y) => S.owner[y * S.W + x] >= 0 || S.bots.some((u) => dist2(u.x, u.y, x, y) < 16) || S.buildings.some((b) => dist2(b.x, b.y, x, y) < 16) || S.tunnels.some((T) => T.deep && dist2(T.p[1] % S.W, (T.p[1] / S.W) | 0, x, y) < 16);
        for (let y = D.y0; y < D.y0 + D.h; y++) for (let x = D.x0; x < D.x0 + D.w; x++) { const t = y * S.W + x; if (S.cave[t] !== 1) continue; if (saw(x, y)) { o.seen++; o.key += t + ','; } if (S.terrain[t] === T_GROUND && round(x, y, 2, (v) => v)) { o.litN++; if (at(x, y) > 40) o.lit++; } else if (round(x, y, 3, (v) => !v) && !own(x, y)) { o.darkN++; if (at(x, y) <= 9) o.dark++; else o.hot++; } }
        const G = DL.D.mini.c, g = G.getContext('2d').getImageData(0, 0, G.width, G.height), lv = new Set(); let step = 0; for (let j = 0; j < g.height; j++) for (let i = 0; i + 1 < g.width; i++) { const a = g.data[(j * g.width + i) * 4 + 3], b = g.data[(j * g.width + i + 1) * 4 + 3]; if (a > 12 && a < 243) lv.add(a); }
        const F = DL.D.fog; if (F) { const f = F.c.getContext('2d').getImageData(0, 0, F.c.width, F.c.height).data; for (let t = 3; t < f.length - 4; t += 4) if ((t + 1) / 4 % F.c.width) step = Math.max(step, Math.abs(f[t] - f[t + 4])); } o.soft = lv.size; o.step = step; return o;
      });
      const a0 = await map(); await shot('seen-first'); const key0 = a0.key; delete a0.key; console.log('  just through', JSON.stringify(a0));
      check('just through: the minimap shows the ground by the way down and nothing else', a0.seen > 40 && a0.seen < 300 && a0.litN > 5 && a0.lit === a0.litN && a0.darkN > 1000 && a0.dark === a0.darkN, a0);
      check('its edge is soft, no steps', a0.soft > 20 && a0.step < 90, a0);
      const box = () => page.evaluate(() => { const r = document.getElementById('mm-canvas').getBoundingClientRect(), D = DL.D, M = ucxMini(); return { x: r.left, y: r.top, w: r.width, h: r.height, X: M.x, Y: M.y, s: M.s * (r.width / MM.w), x0: D.x0, y0: D.y0, mx: D.mound.cx, my: D.mound.cy, W: D.w }; }), press = async (x, y) => { const b = await box(); await tap(b.x + (x - b.X) * b.s, b.y + (y - b.Y) * b.s); return page.evaluate(() => [dlAt(), R.cam.x, R.cam.y]); }, b0 = await box();
      const far = await page.evaluate(() => { const l = []; for (let t = S.uc.y0 * S.W; t < S.ug.rows * S.W; t++) if (S.res[t] === R_CRYSTAL && !ucSaw(ME, t)) l.push(t); return { n: l.length, x: (l[0] % S.W) + 0.5, y: ((l[0] / S.W) | 0) + 0.5, sees: ucSaw(ME, tIdx(Math.floor(S.uc.x0 + ucLay().mound.cx), Math.floor(S.uc.y0 + ucLay().mound.cy))) }; });
      const c1 = await press(b0.x0 + b0.mx, b0.y0 + b0.my); check('a click where it is black goes there all the same', !far.sees && c1[0] && Math.abs(c1[1] - b0.x0 - b0.mx) < 5 && Math.abs(c1[2] - b0.y0 - b0.my) < 5, { far, c1 });
      // FIND, by its button; the cavern's own panel.
      await page.click('#mm-res'); await wait(300); await page.click('#rhl-pick [data-k="crystal"]'); await wait(400);
      const f1 = await page.evaluate(() => { const D = rhlData(), low = D.fields.filter((F) => F.y0 >= S.uc.y0), all = [], sum = (l) => l.reduce((s, t) => s + S.amt[t], 0); for (let t = S.uc.y0 * S.W; t < S.ug.rows * S.W; t++) if (S.res[t] === R_CRYSTAL) all.push(t); return { shown: low.reduce((s, F) => s + F.amt, 0), seen: sum(all.filter((t) => ucSaw(ME, t))), all: sum(all), dark: low.some((F) => F.tiles.some((t) => !ucSaw(ME, t))), n: low.length }; });
      check('FIND lights up only the Crystal that was seen', f1.shown === f1.seen && f1.shown < f1.all && !f1.dark, f1); await shot('seen-find');
      const c2 = await press(far.x, far.y); check('with FIND on, a click on the minimap still goes to the place under it', c2[0] && Math.abs(c2[1] - far.x) < 6 && Math.abs(c2[2] - far.y) < 6, { far, c2 });
      await page.evaluate(() => { rhlSet(RHL.on, true); rhlPickOpen(false); openCaveSheet(ucCave()); }); const p1 = await text('sh-cave'); check('its panel counts the deposits that were seen', new RegExp(`Deposits seen ${f1.seen ? f1.seen + ' Crystal' : 'none so far'}`, 'i').test(p1), { p1, f1 }); await page.evaluate(() => closeSheet());
      // The root they come along shows over the dark as well.
      const h = await page.evaluate(() => { const q = S.uc, o = [q.ph, q.root, q.phT, q.foe]; UCSET.phase('hush'); return o; }), a1 = await map(); await shot('seen-silence'); await page.evaluate(([ph, root, phT, foe]) => { Object.assign(S.uc, { ph, root, phT, foe }); UI.ucQ = null; }, h);
      check('in the silence the root they take shows over the dark too, and no more than that', a1.hot > 3 && a1.hot < 200 && a1.lit > 0, { ...a1, key: 0 });
      // A warbot walks across; then it is gone.
      await page.evaluate(() => { const e = UCSET.at().end, W = S.W, z = S.zone[e], l = [], d = (t) => dist2(t % W, (t / W) | 0, e % W, (e / W) | 0); for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (t !== e && ucAt(t) && S.zone[t] === z && walkable(t) && !S.bAt[t]) l.push(t); l.sort((a, b) => d(a) - d(b)); const u = addBot(ME, 'warbot', l[4] % W, (l[4] / W) | 0), g = l[l.length - 1]; window._w = u.id; window._g = g; applyOrder(ME, 'command', [[u.id], { i: g % W, j: (g / W) | 0 }]); });
      const there = await run(240, '(() => { const u = getE(_w); return dist2(u.x, u.y, _g % S.W, (_g / S.W) | 0) < 6; })()', true), a2 = await map(); await shot('seen-crossed'); await page.evaluate(() => { damageBot(getE(_w), 9999, null); }); await run(3); const a3 = await map(), k3 = a3.key;
      check('a warbot that walks across uncovers its way, and it stays when the warbot is gone', there && a2.seen > 4 * a0.seen && a2.lit === a2.litN && a2.dark === a2.darkN && a3.key === a2.key && key0.split(',').every((t) => k3.includes(t)), { there, a0, a2: { ...a2, key: 0 }, a3: a3.seen });
      // Saved and loaded, looked at before a step is made; the same save as if from before there was any of this.
      const back = async (old) => { const r = await page.evaluate((old) => { const s = serializeGame(), h = hashState(), o = JSON.parse(s); if (old) delete o.uc.seen; deserializeGame(JSON.stringify(o)); enterGame(true); UI.paused = true; UI.plan = true; return { same: h === hashState(), has: !!S.uc.seen }; }, old); await until(() => dlKnown() && DL.D.floor); await page.evaluate(() => { if (!R.ug) ugFlip(true); DL.back = null; ucxGo(S.uc.x0 + 20, S.uc.y0 + 20); }); await until(() => dlAt() && ucxPlan()); return { ...r, m: await map() }; };
      const s1 = await back(false), s2 = await back(true); await run(1); const s3 = await map();
      check('a save loaded shows the same ground', s1.same && s1.m.key === k3 && s1.m.lit === s1.m.litN, { s1: { ...s1, m: s1.m.seen }, was: a3.seen });
      check('one from before there was any of this shows what is in sight, at once and after', !s2.has && s2.m.seen >= a0.seen && s2.m.seen < a3.seen && s2.m.lit === s2.m.litN && s3.key === s2.m.key, { s2: { ...s2, m: { ...s2.m, key: 0 } }, s3: s3.seen });
      const all = await page.evaluate(() => { const t = []; for (let k = S.uc.y0 * S.W; k < S.ug.rows * S.W; k++) if (S.cave[k] === 1) t.push(k); const n = () => t.filter((k) => ucxSaw(k)).length, o = { of: t.length, me: n() }, w = [UI.watch, S.winner]; UI.watch = {}; o.watch = n(); UI.watch = w[0]; S.winner = 0; o.over = n(); MM.overAt = -1e9; renderMinimap(); o.fog = /all/.test(DL.D.mini.key); S.winner = w[1]; return o; });
      check('an Observer, and everyone once the game is over, sees all of it', all.me < all.of && all.watch === all.of && all.over === all.of && all.fog, all);
      // Out where it is black: an enemy, a creature of the Murmur, rock about to fall and a way down from a cave you don't know show nothing of themselves till that ground has been seen; your own army's order over it shows.
      const black = await page.evaluate(() => {
        const W = S.W, H = S.ug.rows, e = UCSET.at().end, z = S.zone[e], dark = (t, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const x = (t % W) + a, y = ((t / W) | 0) + b; if (x >= S.uc.x0 && x < S.uc.x0 + DL.D.w && y >= S.uc.y0 && y < H && (ucSaw(ME, y * W + x) || S.owner[y * W + x] >= 0)) return false; } return true; };
        const d = (t, u) => dist2(t % W, (t / W) | 0, u % W, (u / W) | 0), l = []; for (let t = S.uc.y0 * W; t < H * W; t++) if (ucAt(t) && S.zone[t] === z && walkable(t) && !S.bAt[t] && !S.res[t] && dark(t, 5)) l.push(t);
        l.sort((a, b) => d(b, e) - d(a, e)); const T = l[0], F = l.filter((t) => d(t, T) > 200).sort((a, b) => d(b, e) - d(a, e))[0], near = (n) => l.filter((t) => t !== F && d(t, F) <= 4)[n], XY = (t) => [t % W, (t / W) | 0], o = { n: l.length, T: XY(T), F: XY(F), saw: DL.D.w * DL.D.h };
        // (how bright the minimap is within r tiles of tile t)
        window._glow = (t, r) => { MM.overAt = -1e9; renderMinimap(); const M = ucxMini(), k = MM.canvas.width / MM.w, c = MM.over, x = ((t % W) + 0.5 - M.x) * M.s * k, y = (((t / W) | 0) + 0.5 - M.y) * M.s * k, q = Math.ceil(r * M.s * k), g = c.getContext('2d').getImageData(Math.round(x) - q, Math.round(y) - q, 2 * q + 1, 2 * q + 1).data; let m = 0; for (let k = 0; k < g.length; k += 4) m = Math.max(m, g[k], g[k + 1], g[k + 2]); return m; };
        const all = S.uc.seen[ME], seen = (f) => { S.uc.seen[ME] = all.map(() => -1); const v = f(); S.uc.seen[ME] = all; return v; }, two = (f) => [f(), seen(f)], one = (add) => { const b = S.buildings.length, u = S.bots.length, n = S.tunnels.length; S.buildings = S.buildings.slice(); S.bots = S.bots.slice(); add(); const v = two(() => _glow(F, 1)); S.buildings.length = b; S.bots.length = u; S.tunnels.length = n; S.uc.rocks = []; return v; };
        const fake = (l, o) => l.push({ ...l.find((q) => !q.dead), dead: false, inside: 0, ...o }); // (only to be looked at: taken away again before a step is made)
        o.bare = two(() => _glow(F, 1)); o.gun = one(() => fake(S.buildings, { id: 9e8, owner: 1, type: 'turret', x: F % W, y: (F / W) | 0 })); o.bot = one(() => fake(S.bots, { id: 9e8, owner: 1, type: 'warbot', x: (F % W) + 0.5, y: ((F / W) | 0) + 0.5 }));
        o.wild = one(() => fake(S.bots, { id: 9e8, owner: wildOwner(), type: 'scuttler', x: (F % W) + 0.5, y: ((F / W) | 0) + 0.5 })); o.rock = one(() => { S.uc.rocks = [{ x: F % W, y: (F / W) | 0, at: S.time + 9 }]; });
        const c = S.ug.c.find((q) => !q.deep && ugView(q) < 3), way = () => S.tunnels.push({ ...S.tunnels.find((q) => q.deep), id: 9e8, by: 1, p: [ugTiles(c)[0], F] }); o.way = c ? one(way) : null; if (c) { const k = c.kn[ME]; c.kn[ME] = 3; o.wayKnown = one(way)[0]; c.kn[ME] = k; }
        o.mine = one(() => fake(S.bots, { id: 9e8, owner: ME, type: 'warbot', x: (F % W) + 0.5, y: ((F / W) | 0) + 0.5 }))[0]; o.clean = _glow(F, 1); return o;
      });
      check('out in the black an enemy gun, an enemy warbot, a creature of the Murmur and a rock about to fall show nothing of themselves; on ground that was seen they do', black.bare[0] <= 9 && ['gun', 'bot', 'wild', 'rock'].every((k) => black[k][0] <= 9 && black[k][1] > black.bare[1] + 40) && black.clean <= 9, black);
      check('nor does the foot of a way down from a cave you don\'t know; one from a cave you know does, and so does a robot of yours', !black.way || (black.way[0] <= 9 && black.way[1] > 150 && black.wayKnown > 150 && black.mine > 150), black);
      const army = await page.evaluate(([T]) => {
        const W = S.W, e = UCSET.at(), put = (n, t0) => { const l = [], x0 = t0 % W, y0 = (t0 / W) | 0; for (let q = 0; q < 900 && l.length < n; q++) { const a = q * 2.399, r = 0.8 + 0.42 * Math.sqrt(q), i = Math.floor(x0 + Math.cos(a) * r), j = Math.floor(y0 + Math.sin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)] && S.zone[tIdx(i, j)] === S.zone[t0]) l.push(addBot(ME, 'warbot', i, j).id); } return l; };
        const c = ugTiles(S.ug.c[window._c - 1]).filter((t) => walkable(t) && !S.bAt[t] && S.zone[t] === S.zone[e.from]).sort((a, b) => dist2(b % W, (b / W) | 0, e.from % W, (e.from / W) | 0) - dist2(a % W, (a / W) | 0, e.from % W, (e.from / W) | 0))[0];
        const a = applyOrder(ME, 'cmdSet', [0, put(8, e.end), 'push', [T], 0, 1]), b = applyOrder(ME, 'cmdSet', [0, put(8, e.from), 'push', [[c % W, (c / W) | 0]], 0, 1]); return [a, b];
      }, [black.T]);
      await run(3); await page.evaluate(() => { selectBots([], false); }); await wait(1500);
      const arrow = await page.evaluate(([T, F]) => {
        const W = S.W, o = { aim: _glow(tIdx(...T), 2.6), foe: _glow(tIdx(...F), 1), over: 0, dark: 0, orders: agList(ME).filter((g) => WM.g.get(g.id) && WM.g.get(g.id).geo).map((g) => [g.ord.goal, g.ord.ph, WM.g.get(g.id).geo.arrows.map((a) => a.lev)]) }, M = ucxMini(), k = MM.canvas.width / MM.w, d = MM.over.getContext('2d').getImageData(0, 0, MM.over.width, MM.over.height);
        for (let y = 0; y < d.height; y++) for (let x = 0; x < d.width; x++) { const q = (y * d.width + x) * 4, v = Math.max(d.data[q], d.data[q + 1], d.data[q + 2]); if (v < 60) continue; const i = Math.floor(x / k / M.s + M.x), j = Math.floor(y / k / M.s + M.y); if (j < S.uc.y0 - 2) o.over++; else if (ucAt(tIdx(i, j)) && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => !ucSaw(ME, tIdx(i + a, j + b)))) o.dark++; } return o;
      }, [black.T, black.F]); await shot('seen-army');
      check('an army sent out into the black: its arrow and its target show over it, and nothing else', army.every((a) => a > 0) && arrow.orders.length === 2 && arrow.aim > 150 && arrow.dark > 30 && arrow.foe <= 9, { army, arrow });
      check('the order of an army up in a cave leaves nothing on the black above the cavern', arrow.over === 0, arrow);
    }

    /* ---------------------------------------------------------------- small */
    if (want('small')) {
      for (const [o, name] of [[{ size: 0, seed: 3, biome: 'jungle' }, 'small'], [{ size: 6, seed: 3, biome: 'desert', players: 3 }, 'largest']]) {
        const g = await begin(o), op = await page.evaluate(() => { const r = UCSET.open(window._T); UI.ucBeen = S.ug; getE(window._T).task = null; return r; }); await base(3);
        const e = await page.evaluate(() => { if (!R.ug) ugFlip(true); const D = [S.uc.x0, S.uc.y0, ucLay().w, ucLay().h], out = []; for (const z of [14, 34, 70]) for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) { R.cam.z = z; R.cam.x = D[0] + D[2] * fx; R.cam.y = D[1] + D[3] * fy; clampCam(); render(0.03); const p = worldToScreen(D[0] + D[2] * fx, D[1] + D[3] * fy); if (p.x < -1 || p.y < -1 || p.x > R.w + 1 || p.y > R.h + 1) out.push([z, fx, fy, Math.round(p.x), Math.round(p.y)]); } return out; });
        check(`${name} map (${g.W} x ${g.H}, the cavern ${op.w} x ${op.h}, ${op.floor} tiles of floor): the view reaches every corner of it`, !e.length, e);
        await page.evaluate(() => { window._fr0 = DP.frame; const L = ucLay(); R.cam.z = Math.min((R.w - 60) / L.w, (R.h - 60) / L.h); R.cam.x = S.uc.x0 + L.w / 2; R.cam.y = S.uc.y0 + L.h / 2; clampCam(); }); await painted(); await wait(800); await shot('map-' + name);
      }
      await begin({ seed: 9, size: 1, biome: 'jungle' }); await wait(1200); await page.keyboard.press('u'); await wait(800);
      const z = await page.evaluate(() => ({ card: document.getElementById('uc-card').hidden, tag: document.getElementById('mm-under').innerText.replace(/\s+/g, ' ').trim(), at: dlAt(), known: dlKnown(), uc: !!S.uc }));
      check('a new game starts clean: no card, two levels on the switch', z.card && z.tag === 'SURFACE CAVES' && !z.at && !z.known && !z.uc, z);
      await begin({ seed: 9, size: 2, victory: 'territories' }); await page.evaluate(() => { UCSET.open(window._T); UI.ucBeen = S.ug; ucxGo(); openCaveSheet(ucCave()); }); await wait(1500);
      const tt = [await text('sheet'), await page.evaluate(() => [...document.querySelectorAll('.win-note')].map((q) => q.textContent).join(' '))];
      check('in Territories it is said that only the surface counts, on its panel and by the count', /Territories none down here: only the surface counts/i.test(tt[0]) && /Only the surface counts/.test(tt[1]), tt); await page.evaluate(() => closeSheet());
      const hp = await page.evaluate(() => { const s = document.getElementById('hs-deep'); return { t: s && s.querySelector('h3').textContent, n: UC.name }; });
      check('How to play names it from the one constant', hp.t === hp.n, hp);
    }

    /* ---------------------------------------------------------------- two */
    if (want('two')) {
      const http = require('node:http'), root = path.join(__dirname, '..'), { world, connect } = await import('../relay/test/stand-in.mjs'), { Room, Board } = await import('../relay/src/index.js'), W = world(Room, Board), stop = W.run(), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
      const srv = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0])), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(e ? '' : d); })); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
      let opening = Promise.resolve(); // (one socket at a time: the stand-in's WebSocketPair is a global)
      const join = async (name, k) => {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage(); p.setDefaultTimeout(LONG); p.on('pageerror', (e) => errors.push(`${name}: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`));
        await ctx.addInitScript((n) => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('terrafall.name', n); localStorage.setItem('terrafall.welcomed', '1'); localStorage.setItem('terrafall.graphics', 'saver'); } catch (e) { /* none */ } }, name);
        await p.routeWebSocket(/relay\.test\//, async (ws) => {
          const u = new URL(ws.url()), code = u.pathname.split('/')[2], held = [], ip = '10.0.1.' + k, out = { push: (t) => { if (!gone) ws.send(t); } }; let D = null, gone = false;
          opening = opening.then(async () => { D = code ? await connect(W.room(code), Object.fromEntries(u.searchParams), { code, ip, out }) : await W.page({ ip, show: u.searchParams.get('show'), out }); D.server.room.ctx.getWebSocketAutoResponseTimestamp = (s) => s.pinged || null; for (const t of held) D.server.room.webSocketMessage(D.server, t); });
          ws.onMessage((t) => { if (t === '{"t":"ping"}') { if (D) D.server.pinged = new Date(); out.push('{"t":"pong"}'); } else if (D) D.server.room.webSocketMessage(D.server, t); else held.push(t); }); ws.onClose(() => { gone = true; if (D) D.drop(); });
        });
        await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?relay=ws://relay.test`, { waitUntil: 'domcontentloaded', timeout: LONG }); await p.waitForFunction(() => typeof NET === 'object' && !!NET.onLobby && window.TERRAFALL_UP === true, null, { polling: 500 }); await p.addScriptTag({ path: path.join(__dirname, 'deep-setup.js') }); return { ctx, p };
      };
      const A = await join('Ada', 1), B = await join('Bo', 2), a = A.p, b = B.p, on = async (p, f, x, ms) => { try { await p.waitForFunction(f, x, { timeout: ms || 120000, polling: 200 }); return true; } catch (e) { return false; } }, both = (f, x) => Promise.all([a.evaluate(f, x), b.evaluate(f, x)]);
      const card = (p) => p.evaluate(() => { const e = document.getElementById('uc-card'); return e.hidden ? '' : e.innerText.replace(/\s+/g, ' ').trim(); }), tells = (p, re, ms) => on(p, (re) => { const e = document.getElementById('uc-card'); return !e.hidden && new RegExp(re, 'i').test(e.innerText.replace(/\s+/g, ' ')); }, re, ms);
      await a.evaluate(() => { Object.assign(UI.menu, { mode: 'versus', players: 2, shape: 0, shapeRnd: 0, biomeRnd: 0, size: 2, seed: 29, caves: 1, murmur: 'active' }); document.getElementById('m-multi').click(); }); await a.click('#mp-host'); await on(a, () => NET.state === 'lobby' && !!NET.settings); const code = await a.evaluate(() => NET.code);
      await b.evaluate(() => document.getElementById('m-multi').click()); await b.fill('#mp-code', code); await b.click('#mp-join'); await on(b, () => NET.state === 'lobby'); await b.click('#mp-ready'); await on(a, () => NET.seats.length === 2 && NET.seats[1].ready); await a.click('#mp-start');
      const up = await Promise.all([a, b].map((p) => on(p, () => UI.inGame && MP.on && MP.turn > MP.t0 + 5, null, LONG))); check('two pages in one game with caves', up.every(Boolean) && (await both(() => !!S.ug && MP.humans.length === 2 && ME)).join() === '0,1', [up, await both(() => [!!S.ug, MP.humans.length, ME])]);
      // Each keeps the game's fingerprint every ten seconds. What takes an hour is set most of the way by both of them at one and the same step (`at`), as in the rest of this file.
      await both(() => { closeBriefing(); MP.speed = 3; window._fp = {}; window._at = {}; const f = simStep; simStep = (dt) => { const g = _at[S.tick]; if (g) { delete _at[S.tick]; const me = ME; ME = 0; try { g(); } finally { ME = me; } window._did = S.tick; } f(dt); if (S.tick % 300 === 0) _fp[S.tick] = hashState(); }; window._rare = 0; let n = 0; const draw = render; render = (...a) => { if (!_rare || ++n % 12 === 0) draw(...a); }; });
      // Until `f` holds on page p, `secs` of game at most (by the game's own clock: how long that takes is the computer's affair). Both pages draw one frame in twelve meanwhile, or two views of the cavern on a busy computer leave the game itself no time.
      const play = async (p, f, x, secs) => { await both(() => { window._rare = 1; }); const end = (await p.evaluate(() => S.tick)) + secs * 30, F = `(x) => (${f})(x)`; const ok = await on(p, ([F, x, end]) => { const r = (0, eval)(F)(x); return r || S.tick > end; }, [F, x, end], 900000) && await p.evaluate(([F, x]) => !!(0, eval)(F)(x), [F, x]); await both(() => { window._rare = 0; }); return ok; };
      const at = async (code) => { const t = Math.max(...await both(() => S.tick)) + 240; await both(([t, code]) => { window._did = 0; if (S.tick < t) _at[t] = new Function(code); }, [t, code]); const ok = await Promise.all([a, b].map((p) => on(p, (t) => window._did === t, t))); return ok.every(Boolean); };
      const T0 = await a.evaluate(() => S.tick), s0 = await at(`const c = UCSET.cave(), k = S.ug.k; for (const p of [0, 1]) { const L = getE(S.players[p].lander); for (const q in L.stock) L.stock[q] = 400; c.kn[p] = 3; } UCSET.mouth(c, 0); window._T = addBot(0, 'tunneler', c.x + 0.5, c.y + k + 0.5).id; window._c = c.id;`);
      const see = (p) => p.evaluate(() => { const u = getE(_T); if (!R.ug) ugFlip(true); centerOn(u.x + 2, u.y + 1); R.cam.z = 40; clampCam(); const q = worldToScreen(u.x, u.y); return [q.x, q.y]; }); await see(b); const q0 = await see(a); await a.mouse.click(...q0); await on(a, () => UI.sheetKind === 'bot' && UI.sheetFor === _T);
      await a.keyboard.press('v'); const heard = await on(a, () => S.uc && S.uc.heard[0] && /Dig down/i.test(document.getElementById('sh-uc').innerText)); await a.keyboard.press('g'); const dug = await on(a, () => !!ucDigOf(0) && ucDigOf(0).st === 'dig');
      check('one of them surveys and digs down, by the keys', s0 && heard && dug, { s0, heard, dug, t: await a.evaluate(() => document.getElementById('sheet').innerText.slice(0, 300)) });
      const s1 = await at('const d = ucDigBy(0); d.w = UC.digSecs - 5; d.pd = UC.digSecs / UC.digStep;'); await a.click('#sheet-close').catch(() => {}); const thru = await Promise.all([a, b].map((p) => on(p, () => ucWays().length === 1))), said = await tells(a, 'The way down is open'), other = await card(b);
      check('through, on both; the card says so to the one who dug, and not to the other', s1 && thru.every(Boolean) && said && !/The way down is open/i.test(other), { s1, thru, said, other });
      await a.click('#uc-card [data-ucgo]'); await tells(a, 'Next: build an Outpost'); await a.click('#uc-card [data-ucplace]'); const pt = await a.evaluate(() => { const e = UCSET.at().end, W = S.W, l = []; for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (ucAt(t) && S.zone[t] === S.zone[e] && canPlace(0, 'outpost', t % W, (t / W) | 0).ok) l.push(t); const d = (t) => Math.abs(dist2(t % W, (t / W) | 0, e % W, (e / W) | 0) - 14), t = l.sort((a, b) => d(a) - d(b) || a - b)[0], x = t % W, y = (t / W) | 0; centerOn(x + 2, y + 1); R.cam.z = 40; clampCam(); const q = worldToScreen(x + 0.5, y + 0.5); return { t, x: q.x, y: q.y }; });
      await a.mouse.move(pt.x, pt.y); await a.mouse.click(pt.x, pt.y); if (!(await on(a, (t) => S.bAt[t] || !document.getElementById('banner-ok').hidden, pt.t, 9000)) || !(await a.evaluate((t) => S.bAt[t], pt.t))) await a.click('#banner-ok').catch(() => {}); const put = await on(a, (t) => !!S.bAt[t], pt.t); await a.evaluate(() => { setMode('normal'); closeSheet(); });
      const want1 = await tells(a, 'Lay road: \\d+ tiles'), roadT = await card(a); await a.click('#uc-card [data-ucroad]'); const laid = await on(b, () => { const p = ucRoadPlan(0, ucWays()[0].id); return !p.list.length && p.pending > 0; });
      // The other one looks: down there, at its panel, with a warbot of its own picked, then at the surface: none of it may move the game on their side alone.
      await at('ucCave().kn[1] = 3; const u = addBot(1, "warbot", (UCSET.at().from % S.W) + 1.5, ((UCSET.at().from / S.W) | 0) + 0.5); window._w = u.id;'); const look = await b.evaluate(() => { ucxGo(); openCaveSheet(ucCave()); selectBots([_w], false); return [dlAt(), document.getElementById('sheet').innerText.replace(/\s+/g, ' ').slice(0, 200)]; });
      const built = await play(b, (t) => { const q = getE(S.bAt[t]); return !!q && q.built; }, pt.t, 420); check('an Outpost and the road to it, by the card\'s buttons; it is built, on the other page too', put && want1 && laid && built, { put, want1, roadT, laid, built }); if (out) { await a.screenshot({ path: `${out}/two-a.png` }); await b.screenshot({ path: `${out}/two-b.png` }); }
      // Beaten down to its last armor; Mend all.
      const s2 = await at(`getE(S.bAt[${pt.t}]).armor = 1;`), hurt = await tells(a, 'Repair: \\d+ Cement'), hurtT = await card(a); await a.click('#uc-card [data-ucmend]').catch(() => {}); const mended = await play(b, (t) => getE(S.bAt[t]).armor > 1, pt.t, 200); check('beaten down, it is mended by Mend all, on both', s2 && hurt && mended, { s2, hurt, hurtT, mended });
      await b.evaluate(() => { closeSheet(); ugFlip(false); }); const enough = await play(a, (t) => S.tick >= t + 5 * 60 * 30, T0, 300); await b.evaluate(() => ucxGo());
      const r = await both(() => ({ fp: _fp, des: MP.desyncs, snaps: MP.snaps, ai: MP.humans.some((q) => mpAINow(q)), broke: mpBroken(), state: NET.state, tick: S.tick })), same = Object.keys(r[0].fp).filter((t) => r[1].fp[t] !== undefined), bad = same.filter((t) => r[0].fp[t] !== r[1].fp[t]);
      console.log(`  ${Math.round((r[0].tick - T0) / 30)} seconds of game, ${same.length} fingerprints compared; the other one's look: ${JSON.stringify(look)}`);
      check('in step from the first to the last of it, nobody dropped or put right', enough && same.length >= 25 && !bad.length && r.every((q) => !q.des && !q.snaps && !q.ai && !q.broke && q.state === 'game'), { enough, n: same.length, bad: bad.slice(0, 4), r: r.map((q) => ({ ...q, fp: 0 })) });
      for (const q of [A, B]) { await q.p.goto('about:blank').catch(() => {}); await q.ctx.close(); } stop(); srv.close();
    }

    /* ---------------------------------------------------------------- mission */
    if (want('mission')) {
      await page.evaluate(() => { window._full = 0; });
      if (await page.evaluate(() => UI.inGame)) { await page.evaluate(() => { window.onbeforeunload = null; }); await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new') && window.TERRAFALL_UP === true, null, { polling: 500 }); await page.addScriptTag({ path: path.join(__dirname, 'deep-setup.js') }); await wait(800); }
      const K = await page.evaluate(() => { const k = MISSIONS.findIndex((m) => m.id === 'liesunder'), l = [...new Set(MISSIONS.map((m) => m.chapter))]; return { k, c: l.indexOf(MISSIONS[k].chapter), name: MISSIONS[k].name }; });
      await page.click('#m-campaigns'); await wait(400); await page.click('#m-missions'); await wait(500);
      await page.click(`.ms-chap[data-c="${K.c}"]`); await wait(300); await page.click(`.ms-item[data-k="${K.k}"]`); await wait(400); await shot('mission-brief');
      await page.click('#ms-start'); await wait(1500); await page.mouse.click(720, 200); await wait(500); // (a click anywhere starts it)
      await page.evaluate(() => closeBriefing()); await plan();
      const goals = () => page.evaluate(() => missionStates(S.mission).map((q) => (q.done ? 1 : 0)).join(''));
      check(`${K.name} starts from the menu`, await page.evaluate(() => !!S.mission && S.ug && S.uc && !S.uc.heard[0]), await goals());
      await page.keyboard.press('u'); await wait(500);
      await page.evaluate(() => { window._T = S.bots.find((b) => b.owner === 0 && b.type === 'tunneler').id; R.cam.z = 44; }); await robot();
      check('a click on its Tunneler', await says('sh-uc', 'Survey', 8000), await text('sheet'));
      await page.keyboard.press('v'); await wait(200); await run(20, 'S.uc.heard[0]'); await wait(400); await run(1);
      check('its Survey: the first goal, and the shaft someone left can be gone on with', (await goals())[0] === '1' && await says('sh-uc', 'stopped.*87%.*Dig on'), { g: await goals(), t: await text('sh-uc') });
      await page.click('#sh-uc [data-ucdig]'); await wait(300);
      check('Dig on: through in a minute and a half', await run(130, 'S.tunnels.some((T) => T.deep)'), await page.evaluate(() => ucDigOf(0))); await run(1);
      await page.click('#sheet-close').catch(() => {}); await says('uc-card', 'The way down is open'); await page.evaluate(() => { window._fr0 = DP.frame; }); await page.click('#uc-card [data-ucgo]'); await painted();
      check('Go looks at it; the second goal', (await goals())[1] === '1' && await page.evaluate(() => dlAt()), await goals());

      // What to put where: as a player would, near the way in, on ground that takes it.
      const clear = () => page.evaluate(() => { setMode('normal'); closeSheet(); }); // (Escape with nothing open would bring up the menu)
      const where = (type, x, y) => page.evaluate(([type, x, y]) => { let best = null, bd = 1e9; for (let j = S.uc.y0; j < S.ug.rows - 1; j++) for (let i = 1; i < S.W - 1; i++) { const d = dist2(i, j, x, y); if (d < bd && ucAt(tIdx(i, j)) && canPlace(0, type, i, j).ok) { bd = d; best = [i, j]; } } return best; }, [type, x, y]);
      const place = async (type, x, y) => { // (by its keys in the build menu, a click on the ground; then its panel's Lay road)
        const at = await where(type, x, y); if (!at) return null;
        const k = await page.evaluate((t) => { const q = buildKeyOf(t); return [BUILD_TAB_KEYS[q.tab], q.key.toLowerCase()]; }, type);
        await clear(); await page.keyboard.press('b'); await wait(300); await page.keyboard.press(k[0]); await wait(200); await page.keyboard.press(k[1]); await wait(300);
        const mode = await page.evaluate(() => [R.mode, UI.placeType]); await tile(...at);
        // (a mouse's click builds at once; where the ground asks for a second word there is a Build here)
        if (!(await until(([i, j]) => S.bAt[tIdx(i, j)] || !document.getElementById('banner-ok').hidden, at, 8000))) { await shot('mission-no-' + type); return { at, mode, banner: await text('banner') }; }
        if (await page.evaluate(([i, j]) => !S.bAt[tIdx(i, j)], at)) { await page.click('#banner-ok'); await wait(300); }
        const id = await page.evaluate(([i, j]) => { const b = getE(S.bAt[tIdx(i, j)]); return b ? b.id : 0; }, at); if (!id) return { at, mode, id };
        await clear(); await page.evaluate((id) => { openBuildingSheet(getE(id)); }, id); await wait(300);
        const road = await page.evaluate(() => { const b = document.getElementById('sh-layroad'); return b && !b.disabled; }); if (road) { await page.keyboard.press('r'); await wait(250); }
        await clear(); return { at, id, road };
      };
      const g = await page.evaluate(() => { const T = S.tunnels.find((t) => t.deep), e = T.p[1], W = S.W, XY = (t) => [t % W, (t / W) | 0], [ex, ey] = XY(e), z = S.zone[e], cr = []; for (let t = S.uc.y0 * W; t < S.ug.rows * W; t++) if (S.res[t] === R_CRYSTAL && S.zone[t] === z) cr.push(t); const [cx, cy] = XY(cr.sort((a, b) => dist2(...XY(a), ex, ey) - dist2(...XY(b), ex, ey))[0]), M = ucLay().mound, mx = S.uc.x0 + M.cx, my = S.uc.y0 + M.cy, l = Math.sqrt(dist2(cx, cy, mx, my)); return { ex, ey, cx, cy, gx: cx + ((mx - cx) / l) * 4, gy: cy + ((my - cy) / l) * 4 }; });
      const post = await place('outpost', (g.ex + g.cx) / 2, (g.ey + g.cy) / 2);
      check('an Outpost by the way in, with its keys and a click', !!post && post.id > 0, post);
      await run(300, post ? `getE(${post.id}) && getE(${post.id}).built` : '1'); await shot('mission-outpost');
      const taps = []; for (let k = 0; k < 4; k++) taps.push(await place('tap', g.cx + (k % 2), g.cy + (k >> 1)));
      const guns = [await place('turret', g.gx - 1, g.gy), await place('turret', g.gx + 1, g.gy)];
      check('four Crystal Taps and two Pulse Turrets, each with its road', [...taps, ...guns].every((b) => b && b.id > 0), { taps, guns });
      const army = await page.evaluate(() => { const l = S.bots.filter((b) => b.owner === 0 && b.type === 'warbot' && !b.dead).map((b) => b.id); selectBots(l, false); return l; }), free = await page.evaluate(([x, y]) => { let best = null, bd = 1e9; for (let j = y - 3; j <= y + 3; j++) for (let i = x - 3; i <= x + 3; i++) { const t = j * S.W + i, d = dist2(i, j, x, y); if (d < bd && S.terrain[t] === T_GROUND && S.cave[t] === 1 && !S.bAt[t] && !S.road[t] && !S.plan[t]) { bd = d; best = [i, j]; } } return best; }, [Math.round(g.gx), Math.round(g.gy) + 1]);
      await tile(...free, { button: 'right' }); const sent = await page.evaluate((l) => l.filter((id) => { const u = getE(id); return u && (u.task || u.path); }).length, army); await page.evaluate(() => selectBots([], false));
      check(`a right-click sends the ${army.length} warbots down there`, army.length > 0 && sent === army.length, { army, sent, free });
      let was = ''; const at = []; let shotW = false;
      for (let k = 0; k < 300; k++) {
        await run(5); const d = await goals(), ph = await page.evaluate(() => S.uc.ph); if (d !== was) { was = d; at.push([await page.evaluate(() => Math.round(S.time)), d]); if (d === '11110') { await page.evaluate(([x, y]) => { R.cam.x = x; R.cam.y = y; R.cam.z = 34; clampCam(); }, [g.cx, g.cy]); await wait(900); await shot('mission-taps'); } }
        if (ph === 'wake' && !shotW) { shotW = true; await run(9); await page.evaluate(([x, y]) => { R.cam.x = x; R.cam.y = y; R.cam.z = 34; clampCam(); }, [g.gx, g.gy]); await wait(900); await shot('mission-fight'); }
        if (d === '11111' || await page.evaluate(() => S.winner >= 0)) break;
      }
      const end = await page.evaluate((army) => ({ res: S.mission.result || null, left: S.bots.filter((b) => army.includes(b.id) && !b.dead).length, of: army.length, still: ucDrills(0).filter(ucBroken).length }), army);
      console.log('  goals met at', at.map(([t, d]) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} ${d}`).join(', '), JSON.stringify(end));
      check('played with clicks and keys, the mission is won: a waking lived through', was === '11111', { was, end });
      await wait(1500); await shot('mission-won');
    }
    check('no page errors', !errors.length, errors.slice(0, 4));
  } finally { await browser.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

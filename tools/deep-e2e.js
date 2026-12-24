// Browser check of the great cavern far under the caves (rules: js/deep.js; screen: js/deep-ui.js, js/deep-look.js), on index.html loaded from file:// (no server), played by its
// own rules with real clicks and keys. In parts; without names, all of them (some ten minutes, longer on a busy computer):
//   find     a Tunneler in a cave: Survey (V) hears it, the card with the price and the time, Later, and the same on the Tunneler's panel; Dig down (G), how far it is, Stop and
//            Dig on, what it says when storage runs short, a Bore that can't reach it; you are through; Go, the first look (painted ahead, dark until it is whole, how long its longest
//            frame is), the minimap, U, the switch, the way's own panel, what to do next
//   ground   bridges of road and track over a lake and a chasm are seen, fallen stone is dark, a conveyor no black box, no road through the rock and why; on a map with lava the drawing comes to rest
//   hum      drills at work: how many, how long; Stop drills and Start drills on the card and on the cavern's own panel (a click on its name); a press that a redraw falls into; then
//            too many for too long: loud, the silence, they come up at the mound, a save loaded in the middle of it, they are gone; Mend all, Start all
//   off      with the Murmur off: the strain, the roof groans, the rings, rock falls, it settles
//   read     looking changes nothing: every card, panel, picture and sound of it asked for over and over, and the game's hash and all that a save holds are the same
//   seen     the minimap: only the ground your robots have seen, black for the rest, its edge soft; a click in the dark goes there all the same; FIND and the panel's Deposits go by it;
//            a warbot that walks across uncovers it, for good; a save, one from before there was any of this, a finished game and an Observer
//   small    the smallest map, and a colony of two on the largest: the view reaches every edge of the cavern; a new game knows nothing of it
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
      check('with the panel shut the card says it', await says('uc-card', 'something vast.*48 Fuel.*Dig down.*Later'), await text('uc-card'));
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
      check('the card says that you are through', await says('uc-card', "You are through.*can't be shut again.*Leave guards at home"), await text('uc-card'));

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
      const part = async (q) => { await page.click(`#mm-under ${q}`); await wait(500); return page.evaluate(() => [R.ug, dlAt(), (document.querySelector('#mm-under .uc-t') || {}).textContent || '']); }, SF = 'span:nth-child(1)', CV = 'span:nth-child(2)', DN = '.uc-t';
      const t0 = await part(DN), t1 = await part(DN), t2 = await part(SF), t3 = await part(CV); let t4 = t3; if (!t3[1]) t4 = await part(DN);
      check('the line under the switch goes up to the caves and down again; SURFACE and CAVES do as ever, and on the surface there is no line', t0[0] === 1 && !t0[1] && /DOWN TO/.test(t0[2]) && t1[1] && /UP TO THE CAVES/.test(t1[2]) && !t2[0] && !t2[2] && t3[0] === 1 && !!t3[2] && t4[1], { t0, t1, t2, t3, t4 });

      // What to do next, and the way's own panel.
      check('the card says what comes next: an Outpost, and why there is no road yet', await says('uc-card', 'Next: a foothold.*Outpost.*(tunnel into the cave|Lay road)'), await text('uc-card'));
      await page.click('#uc-card [data-ucplace]'); await wait(300); const pm = await page.evaluate(() => [R.mode, UI.placeType, dlAt()]);
      check('its Outpost button has one in hand, over the cavern', pm[1] === 'outpost' && pm[2], pm); await page.evaluate(() => setMode('normal'));
      await page.evaluate(() => { const e = S.tunnels.find((T) => T.deep).p[1]; closeSheet(); selectBots([], false); R.cam.z = 36; centerOn((e % S.W) + 2.5, ((e / S.W) | 0) - 1.5); clampCam(); }); let wt = null;
      for (let k = 0; k < 40 && !wt; k++) { await wait(250); wt = await page.evaluate(() => { const h = (R.linkHit || []).find((q) => q.way), x = h && h.x + h.w / 2, y = h && h.y + h.h / 2, at = h && document.elementFromPoint(x, y); return at && at.id === 'game' ? { x, y } : null; }); }
      if (wt) await tap(wt.x, wt.y); const ws = await text('sheet');
      check('the way in is named on the map, and a click on it opens its panel', wt && /Way up to/i.test(ws) && /open to everyone/i.test(ws) && /Look at its top/i.test(ws), { wt, ws }); await shot('way-panel');
      await page.evaluate(() => { const b = document.querySelector('#sh-ucway [data-ucend]'); if (b) b.click(); }); await wait(500); const w2 = await page.evaluate(() => [R.ug, dlAt(), document.getElementById('sheet').innerText.replace(/\s+/g, ' ')]);
      check('and from there you see its other end, up in the cave', w2[0] === 1 && !w2[1] && /Way down to/i.test(w2[2]) && /Look down there/i.test(w2[2]), w2); await page.evaluate(() => { closeSheet(); ucxGo(); }); await wait(400);
      await page.click('#uc-card [data-ucnext]').catch(() => {}); await wait(400); check('Later puts the next step away', !/Next: a foothold/i.test(await text('uc-card')), await text('uc-card'));
      // A Bore doesn't reach it, and says so.
      await page.evaluate(() => { const T = S.tunnels.find((t) => t.deep); window._e = T.p[1]; openBotSheet(getE(window._T)); }); await wait(300);
      await page.keyboard.press('b'); await wait(300);
      const e = await page.evaluate(() => [window._e % S.W, (window._e / S.W) | 0]); await page.evaluate(() => { document.getElementById('toasts').textContent = ''; });
      await tile(e[0], e[1]);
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
      check(`the card: ${n0} drills at work, how long until they wake at this pace, and Stop drills`, await says('uc-card', `Hum.*${n0} drills at work\\. At this pace they wake in \\d+ minutes\\. Two can work in peace.*Stop drills`), await text('uc-card'));
      await shot('hum');
      const s1 = await page.evaluate(() => S.uc.stir); await run(60); const s2 = await page.evaluate(() => S.uc.stir);
      check('a minute on, the hum is up by what the rules say (6 more than 2 can feed)', Math.abs(s2 - s1 - 6) < 0.3, { s1, s2 });
      await page.click('#uc-card [data-uchush]'); await says('uc-card', 'Start drills');
      const h1 = { ...(await drills()), t: await text('uc-card') };
      check('Stop drills: every one of them stands still, the hum sinks, and the card offers Start drills', h1.still === n0 && /stand still\. The hum sinks/.test(h1.t), h1);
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
      check('loud: a message says so, the card turns amber', await until(() => document.getElementById('uc-card').classList.contains('amber') && UI.msgLog.some((m) => /is loud now/.test(m.text))) && await says('uc-card', 'they wake in'), { t: await text('uc-card'), m: await page.evaluate(() => [document.getElementById('uc-card').className, S.uc.ph, UI.msgLog.slice(-3).map((m) => m.text)]) });
      await page.evaluate(() => { S.uc.stir = 99.8; }); await run(20, "S.uc.ph === 'hush'"); await run(1);
      const q0 = await says('uc-card', 'The hum has stopped.*Your drilling woke them: they come up in .*, along the [a-z-]+ root.*Go'), q1 = await face();
      check('the silence: the card is red and says which root they come along; no hum at all', q0 && q1.red && q1.hum === 0, { t: await text('uc-card'), q1 });
      await page.click('#uc-card [data-ucgo]'); await wait(500);
      const q2 = await page.evaluate(() => { const D = DL.D, p = D.veins[S.uc.root].p; return { at: dlAt(), d: Math.min(...p.map((q) => Math.hypot(D.x0 + q[0] - R.cam.x, D.y0 + q[1] - R.cam.y))) }; });
      check('Go: the view is on that root', q2.at && q2.d < 6, q2);
      await page.evaluate(() => { const M = DL.D.mound; window._fr0 = DP.frame; R.cam.x = DL.D.x0 + M.cx; R.cam.y = DL.D.y0 + M.cy; R.cam.z = 30; clampCam(); }); await painted(); await wait(1500); await shot('silence');
      await run(30, "S.uc.ph === 'wake'"); await run(6); await wait(700);
      const k0 = await face();
      check('they are awake, and come up at the mound\'s foot', await says('uc-card', 'They are awake') && k0.foes >= 5, { k0, t: await text('uc-card') });
      await shot('awake');
      // A save in the middle of it, loaded: the same game, the same card, the same view.
      const sv = await page.evaluate(() => { const s = serializeGame(), h = hashState(); deserializeGame(s); enterGame(true); UI.paused = true; UI.plan = true; return { up: !R.ug, same: h === hashState(), kb: Math.round(s.length / 1024), ph: S.uc.ph, foes: S.bots.filter((u) => u.deep && !u.dead).length }; });
      await until(() => dlKnown()); if (await page.evaluate(() => !R.ug)) { await page.click('#mm-under span:nth-child(2)'); await wait(400); } if (!(await page.evaluate(() => dlAt()))) await page.click('#mm-under .uc-t'); await wait(400); await page.evaluate(() => { window._fr0 = DP.frame; });
      check('a save loaded in the middle of it is the same game, and is drawn again', sv.same && sv.up && sv.ph === 'wake' && sv.foes === k0.foes && await painted() && await says('uc-card', 'They are awake'), { sv, t: await text('uc-card') });
      await run(240, "S.uc.ph === 'rest'"); const g0 = await face();
      const beat = await page.evaluate(() => { const v = ucView(ME); return { still: ucDrills(ME).filter(ucBroken).length, broken: v.broken, mend: v.mend, up: ucDrills(ME).length, stir: S.uc.stir }; });
      check('they are gone, what they beat down stands, and the card says what is broken', g0.foes === 0 && beat.up === n0 && beat.stir === 0 && beat.still > 0 && await says('uc-card', `${beat.still} of your drills? (are|is) broken|${beat.still} of your drills are broken`), { g0, beat, t: await text('uc-card') });
      console.log('after the waking:', JSON.stringify(beat)); await shot('broken');
      const wide = await page.evaluate(() => { const d = document.querySelector('#uc-card .ev-desc').getBoundingClientRect(), c = document.getElementById('uc-card').getBoundingClientRect(); return [Math.round(d.width), Math.round(c.width)]; });
      check('with three buttons on the card its text keeps the whole width', wide[0] > 0.8 * wide[1], wide);
      await page.evaluate(() => { applyOrder(ME, 'ucHush', [false]); getE(S.players[ME].lander).stock.cement = 300; ucCard(); }); await run(3); const h5 = await page.evaluate(() => ucDrills(ME).filter(ucWorks).length);
      check('Start drills does nothing for a broken one', h5 === beat.up - beat.still, { h5, beat });
      await says('uc-card', 'Mend all: \\d+ Cement'); await page.click('#uc-card [data-ucmend]'); await wait(500); const m1 = await page.evaluate(() => ({ way: ucHeld(ME).filter((b) => b.armor <= 1 && b.fixLeft > 0).length, left: ucView(ME).mend }));
      check('Mend all has all of it mended', m1.way === beat.broken && m1.left === 0, { m1, beat, t: await text('uc-card') });
      await page.evaluate(() => { for (const b of ucHeld(ME)) { b.fixLeft = 0; b.armor = armorMax(b); } }); await run(4); const h6 = await page.evaluate(() => [ucDrills(ME).filter(ucBroken).length, ucDrills(ME).filter((b) => b.paused).length, ucView(ME).broken]);
      check('mended, none of them needs another click', h6.join() === '0,0,0', h6);
    }

    /* ---------------------------------------------------------------- off */
    if (want('off')) {
      await begin({ murmur: 'off', seed: 7, biome: 'temperate' }); await wait(500);
      await robot();
      check('with the Murmur off nothing hums: the floor rings hollow', await says('sh-uc', 'rings hollow', 8000), await text('sh-uc'));
      await page.evaluate(() => { closeSheet(); UCSET.open(window._T); UI.ucBeen = S.ug; getE(window._T).task = null; }); await base(6);
      await page.evaluate(() => { window._fr0 = DP.frame; if (!R.ug) ugFlip(true); R.cam.y = S.uc.y0 + window._post.tap[1] + 0.5; R.cam.z = 32; clampCam(); S.uc.stir = 60; UI.ucQ = null; }); await run(1);
      check('the bar is the strain on the roof, and it says when that gives way', await says('uc-card', 'Strain.*6 drills at work\\. At this pace the roof gives way in \\d+ minutes'), await text('uc-card'));
      await page.evaluate(() => { S.uc.stir = 99.8; }); await run(20, "S.uc.ph === 'hush'"); await run(3); await painted(); await wait(600);
      const r0 = await page.evaluate(() => ({ n: S.uc.rocks.length, hum: ucHum(ME), foes: S.bots.filter((u) => u.deep).length }));
      check('the roof groans: rings where rock will fall, by the drills and in two places more', await says('uc-card', 'The roof groans.*Strain.*rings.*Stop drills') && r0.n >= 3 && r0.hum === 0 && !r0.foes, { r0, t: await text('uc-card') });
      await shot('rings');
      await page.click('#uc-card [data-uchush]'); await run(25, "S.uc.ph === 'rest'"); await run(1); await wait(500);
      const r1 = await page.evaluate(() => ({ rocks: S.uc.rocks.length, hurt: ucDrills(ME).filter((b) => b.armor < BDEFS.tap.armor).length, up: ucDrills(ME).length }));
      check('it falls: drills are hurt, none is wrecked, and the rock settles', !r1.rocks && r1.up === 6 && await says('uc-card', 'The rock has settled'), { r1, t: await text('uc-card') });
      await shot('fallen');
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
      // A road drawn at a wall: why it goes no further.
      const wl = await page.evaluate(() => { const e = UCSET.at().end, W = S.W; for (const v of [1, -1, W, -W]) { let t = e, n = 0; while (S.terrain[t] === T_GROUND && n < 9) { t += v; n++; } if (S.terrain[t] === T_ROCK && n < 9 && n > 1) return [e % W, (e / W) | 0, t % W + Math.sign(v % W || 0) * 1, ((t / W) | 0) + (Math.abs(v) === W ? Math.sign(v) : 0)]; } return null; });
      if (wl) {
        await look(wl[0] + 0.5, wl[1] + 0.5, 40); await page.evaluate(() => { closeSheet(); setMode('road'); }); await wait(200);
        const at = (x, y) => page.evaluate(([x, y]) => worldToScreen(x + 0.5, y + 0.5), [x, y]), p0 = await at(wl[0], wl[1]), p1 = await at(wl[2], wl[3]);
        await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, { steps: 4 }); await page.mouse.move(p1.x, p1.y, { steps: 6 }); await wait(400); const bn = await text('banner'); await page.mouse.up(); await wait(200);
        check('a road drawn into the rock: it says so, and nothing of a border', /through the rock down here/.test(bn) && !/border|enemy/i.test(bn), bn); await page.evaluate(() => { setMode('normal'); });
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
      check('in Territories it is said that only the surface counts, on its panel and by the count', /Territories only the surface counts/i.test(tt[0]) && /Only the surface counts/.test(tt[1]), tt); await page.evaluate(() => closeSheet());
      const hp = await page.evaluate(() => { const s = document.getElementById('hs-deep'); return { t: s && s.querySelector('h3').textContent, n: UC.name }; });
      check('How to play names it from the one constant', hp.t === hp.n, hp);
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
      await page.click('#sheet-close').catch(() => {}); await says('uc-card', 'You are through'); await page.evaluate(() => { window._fr0 = DP.frame; }); await page.click('#uc-card [data-ucgo]'); await painted();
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

// Browser check of the deep cavern's screen (js/deep-ui.js, js/deep-look.js), on index.html loaded from file:// (no server), with real clicks and keys:
//  - a Tunneler in a cave: Survey (V) hears it, the card with the price and the time, Later, and the same on the Tunneler's panel; Dig down (G), how far it is,
//    Stop and Dig on; what it says when storage runs short;
//  - you are through: Go brings the view there, the switch by the minimap has a third part, a click on the minimap moves over the cavern, U and the switch go up and back;
//  - the hum: how many drills, how long; Stop drills and Start drills from the card and from the cavern's own panel (a click on its name); a press that a redraw falls into;
//  - the silence, the attack, the rest, and with the Murmur off the strain and the rings: the card's words;
//  - the ground is painted a little a frame (the longest frame of the first look), the sound runs, a new game starts clean, and there are no page errors.
// With js/deep.js in the game the rules play it; without, tools/deep-stub.js stands in for them. Pictures at 1440 x 900 go to outDir.
// Usage: node tools/deep-e2e.js [outDir]
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const out = process.argv[2] || '', url = 'file://' + path.join(__dirname, '..', 'index.html');
const layout = JSON.parse(fs.readFileSync(path.join(__dirname, 'deep-layout.json'), 'utf8'));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  if (out) fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'], timeout: 240000 });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
    page.setDefaultTimeout(240000);
    await page.addInitScript(() => { window.BOTFALL_NO_SW = true; try { localStorage.setItem('terrafall.welcomed', '1'); } catch (e) { /* none */ } });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new') && window.TERRAFALL_UP === true, null, { polling: 500 });
    await page.addScriptTag({ path: path.join(__dirname, 'deep-stub.js') });
    const wait = (ms) => page.waitForTimeout(ms), shot = async (n) => { if (out) await page.screenshot({ path: `${out}/deep-${n}.png` }); };
    const text = (id) => page.evaluate((id) => { const e = document.getElementById(id); return e && !e.hidden ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, id);
    const until = async (f, a, ms) => { try { await page.waitForFunction(f, a, { timeout: ms || 60000, polling: 200 }); return true; } catch (e) { return false; } };
    const says = (id, re, ms) => until(([id, re]) => { const e = document.getElementById(id); return e && !e.hidden && new RegExp(re, 'i').test(e.innerText.replace(/\s+/g, ' ')); }, [id, re], ms);

    // A game with caves, one of them open, a Tunneler down in it.
    const g = await page.evaluate((layout) => {
      startNewGame({ seed: 5, difficulty: 'normal', mode: 'versus', size: 2, rough: 1, rich: DEFAULT_RICH, shape: 0, nuke: true, mega: true, biome: 'desert', players: 2, style: 'balanced', murmur: 'active', caves: true });
      closeBriefing(); DEEP_STUB.layout = layout; UI.paused = true;
      const L = getE(S.players[ME].lander), c = S.ug.c.slice().sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
      c.kn[ME] = 3; c.op = 1; for (const q in L.stock) L.stock[q] = 300;
      const u = addBot(ME, 'tunneler', c.x + 0.5, c.y + S.ug.k + 0.5); window._T = u.id; window._c = c.id; centerOn(u.x, u.y); R.cam.z = 40; openBotSheet(u);
      return { real: DEEP_STUB.real, W: S.W, H: S.H, rows: S.ug.rows };
    }, layout);
    console.log('game', JSON.stringify(g));
    const NAME = await page.evaluate(() => UC.name); // (its name, wherever it is said: from the one constant)
    const run = (s, f) => page.evaluate(([s, u]) => { if (!DEEP_STUB.real) return true; const f = u ? new Function('return ' + u) : null; for (let k = 0; k < 30 * s && !(f && f()); k++) simStep(SIM_STEP); return f ? !!f() : true; }, [s, f]);
    await wait(1200);
    const p0 = await text('sh-uc');
    check('a Tunneler in a cave: its panel says that something hums below, and to Survey', /hum/i.test(p0) && /Survey/i.test(p0), p0);
    await page.keyboard.press('v'); await wait(300);
    await run(40, 'S.uc && S.uc.heard[ME]');
    const f0 = await says('sh-uc', 'Dig down.*48 Fuel.*24 Cement.*12:00');
    check('Survey hears it: the panel has the dig, with 48 Fuel, 24 Cement and 12:00', f0, await text('sh-uc'));
    await shot('found-panel');
    await page.click('#sheet-close');
    const f1 = await says('uc-card', 'something vast.*48 Fuel.*Dig down.*Later');
    check('with the panel shut the card says it', f1, await text('uc-card'));
    await shot('found-card');
    await page.click('#uc-card [data-uclater]'); await wait(400);
    const f2 = await text('uc-card');
    await page.evaluate(() => openBotSheet(getE(window._T))); await wait(500);
    check('Later puts the card away, the panel still offers it', !f2 && /Dig down/i.test(await text('sh-uc')), { f2, p: await text('sh-uc') });

    // The dig, by its key.
    await page.keyboard.press('g'); await wait(600);
    await run(20);
    const d0 = await page.evaluate(() => ({ d: ucDigOf(ME), task: getE(window._T).task && getE(window._T).task.type }));
    check('G digs', d0.d && d0.d.st === 'dig' && (!g.real || d0.task === 'ucdig'), d0);
    await page.evaluate(() => { S.uc.digs[0].w = 290; if (S.uc.digs[0].pd != null) S.uc.digs[0].pd = 10; });
    check('the panel says how far it is', await says('sh-uc', 'Digging down 40%.*7:1\\d to go'), await text('sh-uc'));
    await shot('dig-panel');
    await page.evaluate(() => closeSheet()); await says('uc-card', 'Digging down 40%');
    await shot('dig-card');
    await page.click('#uc-card [data-ucstop]'); await run(2);
    const d2 = await says('uc-card', 'stopped.*40%.*Dig on');
    check('Stop on the card: stopped at 40%, and Dig on is there', d2, await text('uc-card'));
    await page.click('#uc-card [data-ucdig]'); await wait(400); await run(8);
    const d3 = await page.evaluate(() => ucDigOf(ME));
    check('Dig on goes on from there', d3 && d3.st === 'dig' && (d3.pct >= 40 || !g.real), d3);
    if (g.real) {
      await page.evaluate(() => { const L = getE(S.players[ME].lander); window._f = L.stock.fuel; for (const b of S.buildings) if (b.owner === ME && b.stock) b.stock.fuel = 0; });
      await run(70, "ucDigOf(ME).st === 'wait'");
      const w = await says('uc-card', 'It waits.*fuel');
      check('out of Fuel: the card says what it waits for', w, await text('uc-card'));
      await page.evaluate(() => { getE(S.players[ME].lander).stock.fuel = 300; }); await run(5, "ucDigOf(ME).st === 'dig'");
      await page.evaluate(() => { S.uc.digs[0].w = UC.digSecs - 2; });
      const o = await run(20, 'S.tunnels && S.tunnels.some((T) => T.deep)');
      check('it breaks through', o, await page.evaluate(() => S.uc));
      await page.evaluate(() => { DEEP_STUB.layout = ucLay(); const T = S.tunnels.find((t) => t.deep); DEEP_STUB.AT = { x0: S.uc.x0, y0: S.uc.y0, from: T.p[0], end: T.p[1] }; ucCave().kn[ME] = 3; });
    } else await page.evaluate(() => { const u = getE(window._T); u.task = null; S.uc.digs = []; DEEP_STUB.open({}); });
    const o0 = await says('uc-card', "You are through.*can't be shut again");
    check('the card says that you are through', o0, await text('uc-card'));
    await shot('through');

    // The first look: how long the longest frame of it is.
    await page.evaluate(() => { window._fr0 = DP.frame; window._long = []; let t = performance.now(); window._w = true; const f = () => { const n = performance.now(); window._long.push(n - t); t = n; if (window._w) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await page.click('#uc-card [data-ucgo]');
    const seen = await until(() => dlAt() && DL.D && DK.ready(DL.D) && DP.all.size && DP.frame > window._fr0 + 2 && !DP.want.some((w) => !DP.all.has(dpKey(w.lv, w.a, w.b))), null, 200000); // (DP.want: what the last frame missed)
    const fr = await page.evaluate(() => { window._w = false; const l = window._long.slice().sort((a, b) => b - a); return { n: l.length, top: l.slice(0, 5).map(Math.round), mid: Math.round(l[l.length >> 1]), s: Math.round(l.reduce((a, b) => a + b, 0) / 1000) }; });
    console.log('first look: frames', JSON.stringify(fr));
    const v0 = await page.evaluate(() => ({ at: dlAt(), y: R.cam.y, top: dlTop(), tag: document.getElementById('mm-under').innerText.replace(/\s+/g, ' ').trim() }));
    check('Go: the view is over the cavern, painted whole, and the switch has a third part', seen && v0.at && v0.y > v0.top && v0.tag === `SURFACE CAVES ${NAME.replace(/^The /, '').toUpperCase()}`, { seen, v0 });
    await shot('first-look');
    const mm = await page.evaluate(() => { const r = document.getElementById('mm-canvas').getBoundingClientRect(), D = DL.D, M = ucxMini(); return { x: r.left, y: r.top, w: r.width, h: r.height, fx: ((D.x0 + D.mound.cx - M.x) * M.s) / MM.w, fy: ((D.y0 + D.mound.cy - M.y) * M.s) / MM.h }; });
    await page.mouse.click(mm.x + mm.w * mm.fx, mm.y + mm.h * mm.fy); await wait(600);
    const v1 = await page.evaluate(() => ({ at: dlAt(), dx: R.cam.x - DL.D.x0 - DL.D.mound.cx, dy: R.cam.y - DL.D.y0 - DL.D.mound.cy }));
    check('a click on the mound on the minimap brings the view to it', v1.at && Math.abs(v1.dx) < 5 && Math.abs(v1.dy) < 5, v1);
    await page.keyboard.press('u'); await wait(500); const u0 = await page.evaluate(() => [R.ug, dlAt()]);
    await page.keyboard.press('u'); await wait(500); const u1 = await page.evaluate(() => [R.ug, dlAt(), R.cam.y > S.H]);
    check('U goes up to the surface and back down', !u0[0] && !u0[1] && u1[0] === 1 && u1[2], { u0, u1 });
    await page.click('#mm-under span:nth-child(2)'); await wait(400); const t0 = await page.evaluate(() => [R.ug, dlAt()]);
    await page.click('#mm-under span:nth-child(3)'); await wait(400); const t1 = await page.evaluate(() => [R.ug, dlAt()]);
    await page.click('#mm-under span:nth-child(1)'); await wait(400); const t2 = await page.evaluate(() => [R.ug, dlAt()]);
    await page.click('#mm-under span:nth-child(3)'); await wait(400); const t3 = await page.evaluate(() => [R.ug, dlAt()]);
    check('each part of the switch goes to its own level', t0[0] === 1 && !t0[1] && t1[1] && !t2[0] && t3[1], { t0, t1, t2, t3 });

    // The hum: drills there, and both buttons.
    await page.evaluate(() => { DEEP_STUB.foothold(); for (let k = 0, n = 0; k < S.W * S.ug.rows && n < 4; k++) if (ucAt(k) && S.terrain[k] === T_GROUND && S.res[k] === R_CRYSTAL && !S.bAt[k]) { S.res[k] = 0; const b = addBuilding(ME, 'tap', k % S.W, (k / S.W) | 0, true); b.staff = 2; n++; } S.uc.stir = 41; UI.ucQ = null; });
    const n0 = await page.evaluate(() => S.buildings.filter((b) => b.owner === ME && ucAt(tIdx(b.x, b.y)) && ['tap', 'mine', 'quarry'].includes(b.type)).length);
    if (g.real) await page.evaluate(() => { for (const b of S.buildings) if (ucAt(tIdx(b.x, b.y))) b.bat = 100; });
    await says('uc-card', 'Hum.*Stop drills'); const h0 = await text('uc-card');
    check(`the card: the drills at work (${n0} there), at this pace`, /drills at work/.test(h0) && (g.real || new RegExp(`${n0} drills at work\\. At this pace they wake in \\d+ minutes`).test(h0)), h0);
    await shot('hum');
    await page.click('#uc-card [data-uchush]'); await says('uc-card', 'Start drills');
    const h1 = await page.evaluate(() => ({ p: S.buildings.filter((b) => b.owner === ME && b.paused && ucAt(tIdx(b.x, b.y))).length, t: document.getElementById('uc-card').innerText.replace(/\s+/g, ' ') }));
    check('Stop drills: every one of them stands still, and the card offers Start drills', h1.p === n0 && /stand still/.test(h1.t), h1);
    // (pressed on the button, the card changes under the mouse, let go: the click still counts)
    const bt = await page.evaluate(() => { const r = document.querySelector('#uc-card [data-uchush]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.move(bt.x, bt.y); await page.mouse.down(); await page.evaluate(() => { S.uc.stir = 37; UI.ucQ = null; ucCard(); }); await wait(300); await page.mouse.up(); await wait(500);
    const h2 = await page.evaluate(() => S.buildings.filter((b) => b.owner === ME && b.paused && ucAt(tIdx(b.x, b.y))).length);
    check('a press that a redraw falls into still counts: Start drills', h2 === 0, h2);
    // Its own panel, by a click on its name.
    let nm = null; await page.evaluate(() => { R.cam.z = 26; clampCam(); });
    for (let k = 0; k < 40 && !nm; k++) { await wait(250); nm = await page.evaluate(() => { const h = (R.linkHit || []).find((q) => q.c && q.c.deep), x = h && h.x + h.w / 2, y = h && h.y + h.h / 2, at = h && document.elementFromPoint(x, y); return at && at.tagName === 'CANVAS' ? { x, y } : null; }); }
    if (nm) { await page.evaluate(() => { UI.plan = true; }); await page.mouse.click(nm.x, nm.y); await wait(600); await page.evaluate(() => { UI.plan = false; }); } // (paused for good the map takes no clicks; paused to plan it does)
    const s0 = await text('sheet');
    check('a click on its name opens its panel: the hum, the deposits, the ways down, yours there', nm && s0.toLowerCase().includes(NAME.toLowerCase()) && /Hum/i.test(s0) && /Deposits/i.test(s0) && /Ways down/i.test(s0) && /Yours there/i.test(s0), { nm, s0: s0.slice(0, 400) });
    if (!s0) await page.evaluate(() => openCaveSheet(ucCave())); await wait(300);
    await shot('panel');
    const c1 = await text('uc-card');
    await page.click('#sh-cave [data-uchush]'); await wait(500);
    const s1 = await text('sh-cave'), h3 = await page.evaluate(() => S.buildings.filter((b) => b.owner === ME && b.paused && ucAt(tIdx(b.x, b.y))).length);
    check('Stop drills on the panel (and the card does not say it twice)', h3 === n0 && /Start drills/i.test(s1) && !/HUM/i.test(c1), { h3, s1, c1 });
    await page.click('#sh-cave [data-uchush]'); await wait(300); await page.evaluate(() => closeSheet());

    // The silence and what follows, in words.
    const state = (ph, o) => page.evaluate(([ph, o]) => { DEEP_STUB.state(ph, o || {}); UI.ucQ = null; }, [ph, o]);
    await state('hush', { root: 1 }); const q0 = await says('uc-card', 'The hum has stopped.*Your drilling woke them: they come along the [a-z-]+ root.*Go'); const qt = await text('uc-card');
    const q1 = await page.evaluate(() => ({ hum: ucHum(ME), red: document.getElementById('uc-card').classList.contains('red') }));
    check('the silence: the card is red and says which root they come along; no hum', q0 && q1.red && q1.hum === 0, { qt, q1 });
    await wait(1500); await shot('silence');
    await page.click('#uc-card [data-ucgo]'); await wait(500);
    const q2 = await page.evaluate(() => { const D = DL.D, p = D.veins[1].p; return { at: dlAt(), d: Math.min(...p.map((q) => Math.hypot(D.x0 + q[0] - R.cam.x, D.y0 + q[1] - R.cam.y))) }; });
    check('Go there: the view is on that root', q2.at && q2.d < 6, q2);
    await state('wake', { root: 1 }); check('they are awake', await says('uc-card', 'They are awake'), await text('uc-card'));
    await state('rest'); check('they are gone, the hum is back', await says('uc-card', 'They are gone\\. The hum is back, low'), await text('uc-card'));
    await page.evaluate(() => { S.murmur = undefined; window._won = wildOn; wildOn = () => false; }); // (the Murmur off)
    await page.evaluate(() => { const c = ucCave(), D = DL.D, t = [...ugTiles(c)].filter((q) => S.terrain[q] === T_GROUND).slice(400, 403); DEEP_STUB.state('hush', { off: 1, left: 15, rocks: t.map((q) => [(q % S.W) - D.x0, ((q / S.W) | 0) - D.y0, 15]) }); if (DEEP_STUB.real) S.uc.root = -1; UI.ucQ = null; centerOn((t[1] % S.W) + 0.5, ((t[1] / S.W) | 0) + 0.5); });
    check('with the Murmur off: the roof groans, rock falls where the rings are', await says('uc-card', 'The roof groans.*Strain.*rings'), await text('uc-card'));
    await wait(1200); await shot('rock');
    await state('calm', { off: 1, stir: 50 }); check('and the bar is the strain on the roof', await says('uc-card', 'Strain.*(give way|gives way|in peace|stand still|strain eases)'), await text('uc-card'));
    await page.evaluate(() => { wildOn = window._won; });
    if (g.real) { // the rules go on with the screen up: half a minute
      await page.evaluate(() => { DEEP_STUB.state('calm', { stir: 60 }); UI.paused = false; }); await wait(4000);
      check('the game runs on with the view down there', await page.evaluate(() => S.uc.stir >= 0 && dlAt()), 0);
      await page.evaluate(() => { UI.paused = true; });
      const sv = await page.evaluate(() => { const o = JSON.stringify(S.uc); return { same: o === (() => { for (let k = 0; k < 5; k++) { UI.ucQ = null; ucCard(); render(0.03); } return JSON.stringify(S.uc); })() }; });
      check('drawing and the card change nothing in the game', sv.same, sv);
    }
    // How to play has its page, and a new game knows nothing of it.
    const hp = await page.evaluate(() => { const s = document.getElementById('hs-deep'); return { t: s && s.querySelector('h3').textContent, n: UC.name }; });
    check('How to play names it from the one constant', hp.t === hp.n, hp);
    await page.evaluate(() => { startNewGame({ seed: 9, difficulty: 'normal', mode: 'versus', size: 1, rough: 1, rich: DEFAULT_RICH, shape: 0, nuke: true, mega: true, biome: 'jungle', players: 2, style: 'balanced', murmur: 'active', caves: true }); closeBriefing(); });
    await wait(1500); await page.keyboard.press('u'); await wait(1500);
    const z = await page.evaluate(() => ({ ug: R.ug, card: document.getElementById('uc-card').hidden, tag: document.getElementById('mm-under').innerText.replace(/\s+/g, ' ').trim(), at: dlAt(), known: dlKnown() }));
    check('a new game starts clean: no card, two levels on the switch', z.card && z.tag === 'SURFACE CAVES' && !z.at && !z.known, z);
    check('no page errors', !errors.length, errors.slice(0, 4));
  } finally { await browser.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

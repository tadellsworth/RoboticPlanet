// Browser check of the caves under the map (js/caves-ui.js, js/tunnel.js), on index.html loaded from file:// (no server):
//  - the Custom Game's Caves switch: there on a map with ground to dig in, gone on one without, off keeps the game without
//    caves; the same in Observer mode's setup and in a multiplayer game's settings.
//  - the Tunneler: Survey (V) shows a rough patch, a Bore planned from the surface ends down in the hollow ground, breaks
//    in, and U shows the cave; planning from the view below, back up to the surface and into another cave.
//  - the view below: the minimap's click moves over the caves, a warning's Go and a robot followed bring the view to their
//    level, a mine is placed there; the same view in Observer mode and in a replay; and no page errors.
// Pictures at 1440 x 900 go to outDir. Usage: node tools/caves-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.setDefaultTimeout(240000); // (a shared, busy machine takes long over a new game)
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.waitForTimeout(1200);
  const shot = async (n) => { if (out) await page.screenshot({ path: `${out}/caves-${n}.png` }); };
  const wait = (ms) => page.waitForTimeout(ms);

  // The switch.
  await page.click('#m-customise');
  await wait(600);
  if (await page.evaluate(() => document.getElementById('m-adv-body').getClientRects().length === 0 || document.getElementById('m-caves-row').getClientRects().length === 0)) await page.click('#m-adv-toggle');
  await wait(300);
  const idx = await page.evaluate(() => ({ ring: SHAPE_PRESETS.findIndex((p) => p.name === 'The Ring'), hollow: SHAPE_PRESETS.findIndex((p) => p.hollow || p.name === 'The Hollow'), why: ['The Ring', 'The Hollow', 'Hollowgate'].map((n) => ugOffered(SHAPE_PRESETS.findIndex((p) => p.name === n))) }));
  const row = () => page.evaluate(() => { const e = document.getElementById('m-caves-row'); return { shown: !e.hidden && e.getClientRects().length > 0, na: e.classList.contains('na'), why: e.querySelector('.m-why').textContent, on: document.getElementById('m-caves').checked, sum: (document.getElementById('m-more-sum') || {}).textContent || '' }; });
  const setShape = (n) => page.evaluate((n) => { UI.menu.shapeRnd = false; UI.menu.shape = n; UI.menu.biome = 'desert'; syncMenu(); }, n);
  await setShape(0);
  const r0 = await row();
  await page.evaluate(() => document.getElementById('m-caves-row').scrollIntoView({ block: 'center' }));
  await wait(200); await page.hover('#m-caves-row'); await wait(300);
  await shot('switch');
  await setShape(idx.hollow);
  const r1 = await row();
  check('the Caves switch is there and on, and greyed, off, with the reason on The Hollow', r0.shown && r0.on && !r0.na && !r0.why && r1.shown && r1.na && !r1.on && r1.why === 'Not on this map' && !/The Rust/.test(r1.sum) && idx.why.every((v) => !v), { r0, r1, idx });
  await setShape(0);
  await page.evaluate(() => { UI.menu.size = 2; UI.menu.shapeRnd = false; syncMenu(); });
  await page.click('#m-caves-row');
  const r2 = await row();
  await page.evaluate(() => startNewGame());
  await wait(900);
  const g0 = await page.evaluate(() => ({ ug: !!S.ug, opt: S.opts && S.opts.caves }));
  check('switched off: the summary says so, and the game has none', !r2.on && /no caves/i.test(r2.sum) && !g0.ug, { r2, g0 });

  // A game with them, a Tunneler by the Command Base, over (or near) the nearest cave: Survey, then a Bore.
  const cv = await page.evaluate(() => {
    let c = null;
    for (let seed = 3; seed < 40 && !c; seed++) {
      startNewGame({ seed, difficulty: 'normal', mode: 'versus', size: 2, rough: 1, rich: DEFAULT_RICH, shape: 0, nuke: true, mega: true, biome: 'desert', players: 2, style: 'balanced', murmur: 'off', victory: 'capture', scars: 'full', caves: true });
      const L = getE(S.players[ME].lander);
      c = S.ug.c.filter((q) => !q.nat && dist2(q.x, q.y, L.x, L.y) < 30 * 30).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0] || null;
      if (c && !S.ug.c.some((q) => q !== c && q.g === c.g + 0 && dist2(q.x, q.y, c.x, c.y) < 60 * 60)) c = null;
    }
    closeBriefing();
    window._c = c.id;
    // (a clear strip of level ground beside it, to come down from)
    const L = getE(S.players[ME].lander), side = L.x < c.x ? -1 : 1, ex = Math.max(3, Math.min(S.W - 4, c.x + side * (c.r + 6))), ey = c.y;
    for (let j = ey - 3; j <= ey + 3; j++) for (let i = ex - 3; i <= ex + 3; i++) if (inMap(i, j) && j < S.H) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.res[t] = 0; S.amt[t] = 0; S.terrain[t] = T_GROUND; S.elev[t] = S.elev[tIdx(L.x, L.y)]; S.ramp[t] = 0; markDirty(i, j); }
    terrainChanged();
    L.stock.fuel = 400; L.stock.cement = 200; L.stock.alloy = 300;
    const u = addBot(ME, 'tunneler', ex + 0.5, ey + 1.5);
    window._T = u.id;
    centerOn(ex, ey); R.cam.z = 30;
    return { x: c.x, y: c.y, r: c.r, ex, ey, k: S.ug.k };
  });
  const scr = (i, j) => page.evaluate(([i, j]) => worldToScreen(i + 0.5, j + 0.5), [i, j]);
  const run = (s, until) => page.evaluate(([s, u]) => { const f = u ? new Function('return ' + u) : null; for (let k = 0; k < 30 * s && !(f && f()); k++) { for (const b of S.bots) if (b.owner === ME) b.bat = 100; simStep(SIM_STEP); } return f ? !!f() : true; }, [s, until]);
  await wait(800);
  await page.mouse.move(700, 450);
  await page.evaluate(() => openBotSheet(getE(window._T)));
  await wait(300);
  const s0 = await page.evaluate(() => ({ btn: !!document.getElementById('sh-survey'), tag: document.getElementById('mm-under').textContent.replace('SURFACE', 'SURFACE | '), hid: document.getElementById('mm-under').hidden }));
  await shot('tunneler-panel');
  await page.keyboard.press('v');
  await wait(300);
  const s1 = await page.evaluate(() => getE(window._T).task && getE(window._T).task.type);
  await run(40, `S.ug.c[window._c - 1].kn[ME] >= 1`);
  await wait(500);
  const s2 = await page.evaluate(() => ({ kn: S.ug.c[window._c - 1].kn.slice(), toast: document.getElementById('toasts').innerText }));
  check(`V surveys, and the rough patch shows (the switch by the minimap reads "${s0.tag.replace(/\s+/g, ' ')}")`, s0.btn && !s0.hid && s1 === 'survey' && s2.kn[0] === 1 && s2.kn[1] === 0, { s0, s1, s2 });
  await page.evaluate((c) => { closeSheet(); centerOn((c.x + c.ex) / 2, c.y); R.cam.z = 30; }, cv);
  await wait(500);
  await shot('rough-patch');

  // The Bore, planned on the surface: its exit on the hollow ground.
  await page.evaluate(() => openBotSheet(getE(window._T)));
  await wait(200);
  await page.keyboard.press('b');
  await wait(300);
  await page.evaluate((c) => { centerOn((c.x + c.ex) / 2, c.y); R.cam.z = 30; }, cv);
  await wait(200);
  const tgt = await page.evaluate(() => { const c = S.ug.c[window._c - 1]; for (let r = 0; r < c.r; r++) for (let j = c.y - r; j <= c.y + r; j++) for (let i = c.x - r; i <= c.x + r; i++) if (S.terrain[tIdx(i, j + S.ug.k)] === T_GROUND && ugBoreWhy(ME, tIdx(i, j + S.ug.k)) === '') return [i, j]; return null; });
  for (const [i, j] of [[cv.ex, cv.ey], tgt]) { const p = await scr(i, j); await page.mouse.move(p.x, p.y); await wait(80); await page.mouse.click(p.x, p.y); await wait(200); }
  const b0 = await page.evaluate(() => ({ mode: R.mode, ug: R.ug, text: document.getElementById('banner-text').innerText, ok: !document.getElementById('banner-ok').disabled }));
  await shot('bore-to-the-patch');
  check('a Bore onto the patch: the banner says its exit is down in the hollow ground', b0.mode === 'bore' && !b0.ug && /down in the hollow/i.test(b0.text) && b0.ok, b0);
  await page.keyboard.press('Enter');
  await wait(300);
  const b1 = await page.evaluate(() => ({ mode: R.mode, task: getE(window._T).task && getE(window._T).task.type, toast: document.getElementById('toasts').innerText }));
  check('Enter sends it, and says that it opens the cave', b1.mode === 'normal' && b1.task === 'bore' && /opens the cave/i.test(b1.toast), b1);
  const open = await run(500, 'S.tunnels && S.tunnels.some((T) => T.o === ME && T.op)');
  await wait(600);
  const b2 = await page.evaluate(() => ({ kn: S.ug.c[window._c - 1].kn.slice(), toast: document.getElementById('toasts').innerText, ug: R.ug, T: S.tunnels.filter((T) => T.o === ME).map((T) => [T.op, T.p[T.p.length - 1] >= S.W * S.H]) }));
  check('it breaks into the cave', open && b2.kn[0] === 3 && b2.kn[1] === 0 && b2.T[0][1], b2);

  // Below: U, the minimap, placing, a warning's Go, a robot followed.
  await page.evaluate((c) => { centerOn(c.x, c.y); }, cv);
  await page.keyboard.press('u');
  await wait(1500);
  const v0 = await page.evaluate(() => ({ ug: R.ug, y: R.cam.y, k: S.ug.k, low: document.getElementById('mm-under').classList.contains('low') }));
  await shot('below');
  check('U shows the cave below the same spot', v0.ug === 1 && v0.y > v0.k && v0.low, v0);
  const mm = await page.evaluate(() => { const r = document.getElementById('mm-canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.mouse.click(mm.x + mm.w * 0.5, mm.y + mm.h * 0.5);
  await wait(300);
  const v1 = await page.evaluate(() => ({ ug: R.ug, x: R.cam.x, y: R.cam.y - S.ug.k, W: S.W, H: S.H }));
  check('a click in the middle of the minimap moves the view there, still below', v1.ug === 1 && Math.abs(v1.x - v1.W / 2) < 6 && Math.abs(v1.y - v1.H / 2) < 6, v1);
  const mine = await page.evaluate(() => {
    const c = S.ug.c[window._c - 1]; let at = null;
    for (const t of ugTiles(c)) if (S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t] && [1, -1, S.W, -S.W].some((d) => S.res[t + d] === R_ORE)) { at = t; break; }
    if (at == null) return null;
    const f = (u) => { if (S.terrain[u] === T_GROUND) S.owner[u] = ME; };
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) f(at + a + b * S.W);
    centerOn((at % S.W) + 0.5, ((at / S.W) | 0) + 0.5); R.cam.z = 44; terrainChanged(); enterPlaceMode('mine');
    return [at % S.W, (at / S.W) | 0];
  });
  await wait(500);
  let pl = null;
  if (mine) {
    const p = await scr(mine[0], mine[1]); await page.mouse.move(p.x, p.y); await wait(200);
    await shot('placing');
    await page.mouse.click(p.x, p.y); await wait(300);
    pl = await page.evaluate(([i, j]) => { const b = S.bAt[tIdx(i, j)] ? getE(S.bAt[tIdx(i, j)]) : null; return { type: b && b.type, mode: R.mode, toast: document.getElementById('toasts').innerText }; }, mine);
    await page.evaluate(() => { setMode('normal'); closeSheet(); });
  }
  check('an Ore Mine is placed by a deposit down there', pl && pl.type === 'mine', { mine, pl });
  await page.evaluate(() => { const L = getE(S.players[ME].lander); setMode('normal'); goToAlert(L.x, L.y); });
  await wait(700);
  const a0 = await page.evaluate(() => ({ ug: R.ug, y: R.cam.y, H: S.H }));
  await page.evaluate(([i, j]) => { closeSheet(); goToAlert(i, j); }, mine || [cv.x, cv.y + cv.k]);
  await wait(700);
  const a1 = await page.evaluate(() => ({ ug: R.ug, y: R.cam.y, H: S.H }));
  check('a warning\'s Go brings the view to its level, up and down', !a0.ug && a0.y < a0.H && a1.ug === 1 && a1.y > a1.H, { a0, a1 });

  // Planned from below: up out of the cave on the surface, and into the next cave.
  const pb = await page.evaluate(() => {
    closeSheet();
    const c = S.ug.c[window._c - 1], u = getE(window._T), t = ugTiles(c).find((q) => S.terrain[q] === T_GROUND && !S.bAt[q] && !S.res[q] && !S.road[q] && boreWhy(ME, u, [q, q + 1, q + 2]) !== 'x' && [1, -1, S.W, -S.W].every((d) => S.terrain[q + d] === T_GROUND && !S.bAt[q + d]));
    return { t: [t % S.W, (t / S.W) | 0], x: c.x, y: c.y, r: c.r };
  });
  const up = await page.evaluate(({ t, x, y, r }) => { // (open level ground beside the cave, above, with no tunnel of yours below: a click there joins that one)
    for (let d = r + 2; d < r + 12; d++) for (const [a, b] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) { const i = x + a, j = y + b; if (i < 3 || j < 3 || i >= S.W - 3 || j >= S.H - 3) continue; if (!tunEndWhy(tIdx(i, j)) && !ugCaveAt(tIdx(i, j + S.ug.k)) && !wkOn(tIdx(i, j + S.ug.k))) return [i, j]; }
    return null;
  }, pb);
  await page.evaluate(() => { const u = getE(window._T); boreStart(u); });
  await page.evaluate(({ x, y }) => { centerOn(x, y + S.ug.k); R.cam.z = 24; }, pb);
  await wait(400);
  for (const [i, j] of [pb.t, [up[0], up[1] + cv.k]]) { const p = await scr(i, j); await page.mouse.move(p.x, p.y); await wait(80); await page.mouse.click(p.x, p.y); await wait(200); }
  const p0 = await page.evaluate(() => ({ ug: R.ug, text: document.getElementById('banner-text').innerText, ok: !document.getElementById('banner-ok').disabled, ends: (() => { const l = boreRoute(UI.bore, -1); return [l[0] >= S.W * S.H, l[l.length - 1] >= S.W * S.H]; })() }));
  await shot('bore-from-below');
  check('planned from the view below: it starts on the cave\'s floor and comes up on the surface', p0.ug === 1 && p0.ends[0] && !p0.ends[1] && /up on the surface/i.test(p0.text) && p0.ok, { p0, up });
  await page.keyboard.press('Escape'); await wait(200);
  await page.evaluate(() => setMode('normal'));

  // A robot followed down and up.
  const fw = await page.evaluate(() => {
    const T = S.tunnels.find((q) => q.o === ME && q.op), a = T.p[0], z = T.p[T.p.length - 1], w = addBot(ME, 'warbot', (a % S.W) + 0.5, ((a / S.W) | 0) + 2.5);
    window._w = w.id; centerOn(w.x, w.y);
    applyOrder(ME, 'command', [[w.id], { i: z % S.W, j: ((z / S.W) | 0) }]);
    return { ug: R.ug };
  });
  await page.evaluate(() => followToggle(getE(window._w)));
  await run(90, 'getE(window._w).y > S.H');
  await wait(400);
  const f1 = await page.evaluate(() => ({ ug: R.ug, on: followOn(getE(window._w)), w: getE(window._w).y, y: R.cam.y, H: S.H }));
  check('a robot followed through the portal: the view goes down with it', !fw.ug && f1.on && f1.w > f1.H && f1.ug === 1 && Math.abs(f1.y - f1.w) < 8, { fw, f1 });
  // Observer mode: the switch in its setup, every cave seen whole, U between the levels, and Follow the action down there.
  await page.evaluate(() => { followStop(); toMenu(); });
  await wait(800);
  await page.click('#m-extras'); await wait(400);
  await page.click('#m-watch');
  await wait(500);
  const w0 = await page.evaluate(() => { const e = document.getElementById('w-caves-row'); return { shown: !e.hidden && e.getClientRects().length > 0, on: document.getElementById('w-caves').checked }; });
  await page.click('#w-start');
  await wait(1200);
  await page.evaluate(() => { for (let k = 0; k < 1800; k++) simStep(SIM_STEP); });
  await page.keyboard.press('u');
  await wait(400);
  const w1 = await page.evaluate(() => { const c = S.ug && S.ug.c[0]; if (!c) return { none: SHAPE_PRESETS[S.settings.shape || 0].name }; watchFollow(false); R.cam.x = c.x; R.cam.y = c.y + S.ug.k; R.cam.z = 26; clampCam(); return { ug: R.ug, all: S.ug.c.every((q) => ugView(q) === 3), kn: S.ug.c.some((q) => q.kn.some((v) => v)) }; });
  await wait(1500);
  await shot('observer');
  await page.keyboard.press('u');
  await wait(300);
  const w2 = await page.evaluate(() => ({ ug: R.ug, y: R.cam.y < S.H }));
  check('Observer mode: the switch in its setup, U shows every cave whole, and U again the surface', w0.shown && w0.on && w1.ug === 1 && w1.all && !w2.ug && w2.y, { w0, w1, w2 });
  // A replay: U goes below there too, and the view stays down when the bar jumps back and on.
  await page.evaluate(() => { window._st = { ...S.settings }; toMenu(); });
  await wait(800);
  await page.evaluate(() => { startNewGame({ ...window._st, seed: 21, mode: 'versus', shape: 0, size: 3, players: 2, biome: 'desert', biome2: null, difficulty: 'normal', caves: true }); closeBriefing(); });
  await wait(500);
  const rc = await page.evaluate(async () => { for (let k = 0; S.tick < 100 * 30; k++) { playStep(); if (k % 600 === 0) await new Promise((r) => setTimeout(r, 0)); } const o = { rec: REC.on, ug: !!S.ug }; toMenu(); await REC.saving; return o; });
  await page.evaluate(() => document.getElementById('m-replays').click());
  await page.waitForSelector('#rp-list .rp-row', { timeout: 20000 });
  await page.click('#rp-list .rp-row button[data-a="watch"]');
  await page.waitForFunction(() => RP.on && !RP.busy && !document.getElementById('replay-bar').hidden && S.tick > RP.r.t0 + 5, null, { timeout: 60000 });
  await page.keyboard.press('u'); await wait(500);
  await page.evaluate(() => { RP.playing = false; });
  const seek = async (d) => { await page.evaluate((d) => { const r = document.getElementById('rp-range'); r.value = String(RP.r.t0 + d); r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); }, d); await page.waitForFunction((d) => !RP.busy && RP.seek < 0 && Math.abs(S.tick - RP.r.t0 - d) < 200, d, { timeout: 90000 }); await wait(600); return page.evaluate(() => ({ ug: R.ug, y: R.cam.y > S.H, tick: S.tick, desync: RP.desync, all: S.ug.c.every((q) => ugView(q) === 3) })); };
  const j1 = await seek(2400), j2 = await seek(300);
  await shot('replay');
  check('a replay: U goes below, and jumping about in it leaves the view there', rc.rec && rc.ug && j1.ug === 1 && j1.y && j2.ug === 1 && j2.y && j1.desync < 0 && j2.desync < 0 && j2.all, { rc, j1, j2 });
  // The land's bottom edge keeps its ground when something changes there (it was painted as rock below ground until Dec 26 2026).
  await page.evaluate(() => { toMenu(); startNewGame({ ...window._st, seed: 7202, mode: 'colony', shape: 0, size: 2, players: 2, biome: 'jungle', biome2: null, caves: true }); closeBriefing(); UI.paused = true; });
  await wait(500);
  const edge = await page.evaluate(() => { // (one sharp piece of the ground, painted by hand, so that no frame comes in between)
    const i = 34, j = S.H - 1, ch = hdBake(TP, i / HD_CHUNK | 0, j / HD_CHUNK | 0), was = R.hd;
    const pic = () => { const d = ch.ctx.getImageData(0, 0, ch.c.width, ch.c.height).data, o = [0, 0, 0, 0]; for (let k = 0; k < d.length; k++) o[k & 3] += d[k]; return o.map((v) => Math.round(v * 40 / d.length) / 10); };
    ugShapes(); R.hd = { ...(was || {}), chunks: new Map([[1, ch]]) };
    const a = pic(); for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) repaintTile(tIdx(i + x, j + y)); const b = pic();
    R.hd = was; return { rows: S.H, under: !!S.ug, a, b };
  });
  check("the land's bottom edge keeps its ground when a tile there changes", edge.under && edge.a[3] > 100 && edge.a.every((v, n) => Math.abs(v - edge.b[n]) < 1), edge);
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll cave interface checks passed');
  process.exit(fails ? 1 : 0);
})();

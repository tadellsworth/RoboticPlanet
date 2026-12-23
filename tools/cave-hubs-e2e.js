// Browser check of Link by rail (js/hubs-ui.js, the rules in js/hubs.js), on index.html loaded from file:// (no server), with real clicks and keys:
//  1. the hints when it can't be done: no cave known, no Tunneler, each with its button; Esc leaves.
//  2. from a Rail Station's panel: the plan is there at once with its price and time, on both levels, and nothing is spent; a right-click takes the
//     choice back; one click on the cave plans it, a second orders it.
//  3. the card while it is built: how far it is, Go, and Call off (asked once more), which gives the goods back.
//  4. linked: the chain by the cave's name, the cave's panel (a click on its name), the train.
//  5. on to a second cave from the cave's panel, by the key and Enter: linked under the ground all the way; a train in a tunnel is seen running.
//  6. a cave-in: cut off, on the map and the panel; the same order mends it for the price of the repair.
//  7. Territories: a plan that comes out on land not held says so; a supply line through a cave is drawn below ground along the tunnels.
//  8. watching a game: a cave's panel, but no button; and no page errors.
// Pictures at 1600 x 900 go to outDir. Usage: NODE_PATH=... node tools/cave-hubs-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x).slice(0, 1500))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.setDefaultTimeout(240000); // (a shared, busy machine takes long over a new game)
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (n) => { if (out) await page.screenshot({ path: `${out}/hubs-${n}.png` }); };
  await page.evaluate(() => {
    window.run = (n, f) => { for (let k = 0; k < n * 30; k++) { for (const b of S.bots) if (b.owner === ME) b.bat = 100; simStep(SIM_STEP); if (f && k % 10 === 0 && f()) return true; } return !f; };
    window.game = (o) => {
      startNewGame({ seed: 11, difficulty: 'normal', mode: 'versus', size: 2, rough: 1, rich: DEFAULT_RICH, shape: 0, nuke: false, mega: true, biome: 'desert', players: 2, style: 'balanced', murmur: 'off', victory: 'capture', scars: 'full', caves: true, ...o });
      closeBriefing(); for (const P of S.players) P.aiT = 1e9;
      const L = getE(S.players[ME].lander); Object.assign(L.stock, { fuel: 300, cement: 900, alloy: 500, chip: 90, fiber: 200, stone: 60 });
      for (let k = 0; k < 8; k++) addBot(ME, 'worker', L.x + 1, L.y + 2);
      return L;
    };
    window.mid = (c) => (c.y + S.ug.k) * S.W + c.x;
  });
  // What the screen shows: the mode, the level, the banner's words and whether Link can be pressed.
  const ban = () => page.evaluate(() => ({ mode: R.mode, ug: !!ugOn(), up: !document.getElementById('banner').hidden, text: document.getElementById('banner-text').innerText.replace(/\s+/g, ' '), off: document.getElementById('banner-ok').disabled, fix: [...document.querySelectorAll('#banner-text [data-fx]')].map((b) => b.textContent), chips: [...document.querySelectorAll('.lk-chip')].map((b) => b.textContent), on: (document.querySelector('.lk-chip.on') || {}).textContent || '' }));
  const card = () => page.evaluate(() => { const e = document.getElementById('hub-card'); return e.hidden ? '' : e.innerText.replace(/\s+/g, ' '); });
  // A real click on an element that is on the screen and not covered; on a map tile; on a cave's name.
  const press = async (sel) => { const p = await page.evaluate((sel) => { const e = document.querySelector(sel), r = e && e.getBoundingClientRect(); if (!r || !r.width) return null; const x = r.x + r.width / 2, y = r.y + r.height / 2, at = document.elementFromPoint(x, y); return { x, y, ok: !!at && (at === e || e.contains(at)) }; }, sel); if (!p || !p.ok) return false; await page.mouse.click(p.x, p.y); await wait(500); return true; };
  const tile = async (t, o) => { const p = await page.evaluate((t) => worldToScreen((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5), t); await page.mouse.click(p.x, p.y, o); await wait(600); };
  const name = async (id) => { for (let k = 0; k < 40; k++) { const p = await page.evaluate((id) => { const h = (R.linkHit || []).find((q) => q.c.id === id), x = h && h.x + h.w / 2, y = h && h.y + h.h / 2, at = h && document.elementFromPoint(x, y); return at && at.tagName === 'CANVAS' ? { x, y } : null; }, id); if (p) { await page.mouse.click(p.x, p.y); await wait(700); return true; } await wait(150); } return false; };
  const look = (x, y, z, ug) => page.evaluate(([x, y, z, ug]) => { ugFlip(ug); R.cam.z = z; centerOn(x, y); closeSheet(); }, [x, y, z, ug]);

  /* ---- 1. The hints */
  const g = await page.evaluate(() => {
    const L = game({}), near = S.ug.c.slice().sort((a, c) => dist2(a.x, a.y, L.x, L.y) - dist2(c.x, c.y, L.x, L.y)), A = near[0];
    const B = S.ug.c.filter((c) => c !== A).sort((p, q) => dist2(p.x, p.y, A.x, A.y) - dist2(q.x, q.y, A.x, A.y))[0];
    for (const c of S.ug.c) c.kn[ME] = 0;
    const at = [[4, 4], [5, 3], [-4, 4], [3, 5], [6, 0], [-5, 0], [0, 6]].map(([a, b]) => [L.x + a, L.y + b]).find(([x, y]) => canPlace(ME, 'station', x, y).ok), st = addBuilding(ME, 'station', ...at, true);
    run(1); return { A: A.id, B: B.id, st: st.id, t: tIdx(st.x, st.y), sx: st.x, sy: st.y, ax: A.x, ay: A.y, k: S.ug.k, midA: mid(A) };
  });
  await look(g.sx, g.sy - 6, 24, false); await wait(600);
  await tile(g.t);
  const b1 = await press('#sh-linkrail'), h1 = await ban();
  check('a Rail Station\'s panel has Link by rail in sight; with no cave known it says so, with a button', b1 && h1.mode === 'hublink' && h1.ug && h1.off && /You know no cave yet/.test(h1.text) && h1.fix.length === 1, { b1, h1 });
  await page.keyboard.press('Escape'); await wait(300);
  const h1b = await ban();
  await page.evaluate((A) => { S.ug.c[A - 1].kn[ME] = 2; R.linkN = null; }, g.A);
  await look(g.sx, g.sy - 6, 24, false); await wait(400); await tile(g.t); await page.keyboard.press('l'); await wait(700);
  const h2 = await ban();
  check('Esc leaves it; with no Tunneler the plan shows all the same, and says what is missing, with a button', h1b.mode === 'normal' && h2.mode === 'hublink' && h2.off && /no Tunneler/.test(h2.text) && /about \d+:\d\d/.test(h2.text) && h2.fix.length === 1, { h1b, h2 });
  await page.keyboard.press('Escape'); await wait(300);

  /* ---- 2. The plan, from the station */
  await page.evaluate(() => { const L = getE(S.players[ME].lander); addBot(ME, 'tunneler', L.x + 1, L.y + 2); run(1); });
  await look(g.sx, g.sy - 6, 24, false); await wait(400); await tile(g.t); await page.keyboard.press('l'); await wait(700);
  const p1 = await ban(), was = await page.evaluate(() => ({ hubs: !!S.hubs, goods: { ...getE(S.players[ME].lander).stock }, P: UI.link.P.cost, n: UI.link.P.bore.length }));
  const costs = Object.values(was.P).every((n) => p1.text.includes(String(n)));
  check('the nearest cave is planned at once: the tunnel, the price and the time in the banner, and nothing ordered', p1.mode === 'hublink' && !p1.off && /A new tunnel of \d+ tiles?/.test(p1.text) && costs && /about \d+:\d\d/.test(p1.text) && p1.on.includes(`Cave ${g.A}`) && !was.hubs, { p1, was });
  await wait(1200); await shot('plan');
  await page.keyboard.press('u'); await wait(900);
  const up = await ban(); await shot('plan-above');
  await page.keyboard.press('u'); await wait(700);
  check('U shows the plan from the surface too, still choosing', up.mode === 'hublink' && !up.ug && (await ban()).ug, up);
  await tile(g.midA, { button: 'right' });
  const p2 = await ban();
  await tile(g.midA); const p3 = await ban(), one = await page.evaluate(() => !!S.hubs);
  await tile(g.midA); await wait(500);
  const p4 = await ban(), two = await page.evaluate(() => S.hubs && S.hubs.length);
  check('a right-click takes the choice back; a click on the cave plans it, a second one orders it', p2.mode === 'hublink' && p2.off && !p2.on && p3.on.includes(`Cave ${g.A}`) && !p3.off && !one && p4.mode === 'normal' && two === 1, { p2, p3, one, p4: p4.mode, two });

  /* ---- 3. The card, and Call off */
  await page.evaluate(() => run(400, () => S.tunnels && S.tunnels.some((T) => T.o === ME && !T.op && T.d >= Math.max(2, T.p.length >> 1)))); await wait(900);
  for (let k = 0; k < 20 && !/Boring/.test(await card()); k++) await wait(300);
  const c1 = await card(); await shot('building');
  await look(8, 8, 24, false); const go = await press('#hub-card [data-lkgo]'); await wait(500);
  const near = await page.evaluate(() => { const T = S.tunnels.find((q) => q.o === ME), t = T.p[T.p.length >> 1]; const p = worldToScreen(t % S.W, ((ugFold(t) / S.W) | 0) + (ugOn() ? S.ug.k : 0)); return { ug: !!ugOn(), x: p.x, y: p.y, seen: p.x > 0 && p.x < R.w && p.y > 60 && p.y < R.h - 80 }; });
  check('the card at the top left tells how far it is, and Go shows it', /Linking your base to Cave \d+/.test(c1) && /Boring \d+ of \d+ tiles/.test(c1) && go && near.seen, { c1, go, near });
  const g0 = await page.evaluate(() => playerGoods(ME)), o1 = await press('#hub-card [data-lkoff]'), c2 = await card(), still = await page.evaluate(() => !!S.hubs), o2 = await press('#hub-card [data-lkoff]'); await wait(500);
  const c3 = await card(), g1 = await page.evaluate(() => ({ hubs: !!S.hubs, goods: playerGoods(ME) }));
  check('Call off asks once more, then it is off, and no goods are lost by it', o1 && /Sure\?/i.test(c2) && still && o2 && !c3 && !g1.hubs && g1.goods.cement >= g0.cement && g1.goods.alloy >= g0.alloy, { o1, c2, still, o2, c3, g0, g1 });

  /* ---- 4. Linked */
  await look(g.sx, g.sy - 6, 24, false); await wait(400); await tile(g.t); await page.keyboard.press('l'); await wait(700); const again = await ban(); await press('#banner-ok');
  const ok1 = await page.evaluate(() => !!S.hubs && run(700, () => !S.hubs)); await wait(800);
  for (let k = 0; k < 20 && await card(); k++) await wait(300); // (a frame can take long on a busy machine)
  const left = await card();
  const n1 = await page.evaluate((A) => { R.linkN = null; const q = linkNet().c[A]; return { to: q.to.map((v) => v[0]), st: q.st.length, hubs: S.players[ME].stats.hubs, train: S.bots.filter((b) => b.owner === ME && b.type === 'freight').length }; }, g.A);
  check('ordered again, it goes on with the tunnel begun, and it is built: stations at both ends, a train, linked', /Your tunnel there/.test(again.text) && ok1 && n1.to.includes(0) && n1.st === 1 && n1.hubs === 1 && n1.train === 1 && !left, { again, ok1, n1, left });
  await look(g.ax, g.ay + g.k, 26, true); const nm = await name(g.A);
  const s1 = await page.evaluate(() => ({ kind: UI.sheetKind, open: !document.getElementById('sheet').hidden, text: document.getElementById('sheet').innerText.replace(/\s+/g, ' ') })); await shot('cave-panel');
  check('a click on the cave\'s name opens its panel: linked with your base', nm && s1.open && s1.kind === 'cave' && /linked with your base/.test(s1.text), { nm, s1 });

  /* ---- 5. On to the next cave */
  await page.evaluate((B) => { S.ug.c[B - 1].kn[ME] = 2; R.linkN = null; }, g.B);
  await page.keyboard.press('l'); await wait(800);
  const q1 = await ban();
  await page.evaluate((B) => { const b = [...document.querySelectorAll('.lk-chip')].find((q) => q.textContent.includes(`Cave ${B}`)); b.id = 'chip-b'; }, g.B);
  await press('#chip-b'); const q2 = await ban(); await wait(1000); await shot('second');
  await page.keyboard.press('Enter'); await wait(500);
  const ok2 = await page.evaluate(() => !!S.hubs && run(900, () => !S.hubs)); await wait(800);
  const n2 = await page.evaluate(([A, B]) => { R.linkN = null; const N = linkNet(), T = S.tunnels[S.tunnels.length - 1]; window._cut = T.id; return { a: N.c[A].to.map((v) => v[0]), b: N.c[B].to.map((v) => v[0]), deep: [T.p[0], T.p[T.p.length - 1]].every((t) => !!ugRow((t / S.W) | 0)) }; }, [g.A, g.B]);
  check('from the cave\'s panel (L) to a second cave, picked in the banner, agreed with Enter: linked under the ground all the way', q1.mode === 'hublink' && q2.on.includes(`Cave ${g.B}`) && ok2 && n2.a.includes(g.B) && n2.b.includes(g.A) && n2.deep, { q1, q2, ok2, n2 });
  await look((g.ax + (await page.evaluate((B) => S.ug.c[B - 1].x, g.B))) / 2, g.ay + g.k - 6, 20, true); await wait(1500); await shot('network');

  // (a train on its way through a tunnel: drawn along the bore on the caves' level, and nothing of it over the rock)
  const tr = await page.evaluate((A) => {
    const c = S.ug.c[A - 1], s = S.buildings.find((q) => q.type === 'station' && q.y >= S.H && ugCaveAt(tIdx(q.x, q.y)) === c), at = ugTiles(c).map((t) => [t % S.W, (t / S.W) | 0]).filter(([x, y]) => canPlace(ME, 'mine', x, y).ok).sort((p, q) => dist2(...p, s.x, s.y) - dist2(...q, s.x, s.y))[0];
    if (!at) return { at }; addBuilding(ME, 'mine', ...at, true);
    const f = () => S.bots.find((q) => q.owner === ME && q.type === 'freight' && q.tnR), ok = run(500, f); if (!ok) return { ok }; run(0.4);
    const u = f(), all = [{ x: -1e6, y: -1e6 }, { x: 1e6, y: 1e6 }], items = []; if (!u) return { gone: 1 }; ugFlip(true); linkTrains(items, 24, ...all);
    const T = tunById(u.tnR), e = items[0], near = e && Math.min(...T.p.map((t) => Math.hypot((t % S.W) + 0.5 - e.x, ((ugFold(t) / S.W) | 0) + S.ug.k + 0.5 - e.y)));
    return { n: items.length, near, glow: railTrainsInView(...all).some(([q]) => q === u) };
  }, g.A);
  check('a train in a tunnel is drawn running along it on the caves\' level', tr.n === 1 && tr.near < 0.75 && !tr.glow, tr);

  /* ---- 6. Cut, and mended */
  const cut = await page.evaluate((B) => { tunCaveIn(tunById(_cut), 3, 1, 'a Quake'); run(1); R.linkN = null; const q = linkNet().c[B]; return { to: q.to.length, why: q.cut }; }, g.B); await wait(1200); await shot('cut');
  const nb = await page.evaluate((B) => { const c = S.ug.c[B - 1]; R.cam.z = 20; centerOn(c.x, c.y + S.ug.k); return true; }, g.B) && await name(g.B);
  const s2 = await page.evaluate(() => document.getElementById('sheet').innerText.replace(/\s+/g, ' '));
  const lb = await press('#sh-linkrail'), r1 = await ban(), cost = await page.evaluate(() => UI.link.P.cost);
  await press('#banner-ok'); const ok3 = await page.evaluate(() => !!S.hubs && run(600, () => !S.hubs)), n3 = await page.evaluate((B) => { R.linkN = null; return linkNet().c[B].to.length; }, g.B);
  check('a cave-in cuts it off, on the map and in the panel', cut.to === 0 && /cave-in/.test(cut.why) && nb && /cut off: a cave-in/.test(s2), { cut, nb, s2 });
  check('Link by rail to the same place mends it, for the price of the repair alone', lb && /still to bore/.test(r1.text) && Object.keys(cost).join() === 'fuel' && ok3 && n3 > 0, { lb, r1, cost, ok3, n3 });

  /* ---- 7. Territories */
  const t1 = await page.evaluate(() => {
    const L = game({ seed: 10, size: 3, victory: 'territories', supply: true }); addBot(ME, 'tunneler', L.x + 1, L.y + 2);
    const M = S.terr.m, far = 6, F = M[far], map = ttyMap(), C = S.ug.c[2]; C.kn[ME] = 3; for (const m of M) if (m.h < 0) { m.o = -1; supNew(m); } F.o = ME;
    let at = null; for (let y = F.y - 9; y < F.y + 9; y++) for (let x = F.x - 9; x < F.x + 9; x++) { const t = inMap(x, y) ? tIdx(x, y) : -1; if (t >= 0 && map[t] === far && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t]) { const d = dist2(x, y, F.x, F.y); if (!at || d < at[0]) at = [d, x, y]; } }
    addBuilding(ME, 'outpost', at[1], at[2], true); run(2);
    applyOrder(ME, 'hubLink', [tIdx(L.x + 3, L.y + 3), mid(C)]); const ok = run(600, () => !S.hubs), sp = [];
    for (let t = 0; t < S.W * S.H; t++) if (map[t] === far && !S.bAt[t] && S.owner[t] === ME) sp.push([dist2(t % S.W, (t / S.W) | 0, F.x, F.y), t]);
    sp.sort((p, q) => p[0] - q[0]); const inn = (sp.find(([, t]) => { const P = hubPlan(ME, mid(C), t); return !P.why && P.ends.every((e) => e >= S.W * S.H || map[e] === far); }) || [0, -1])[1], near = sp.slice(0, 40).filter(([, t]) => { const P = hubPlan(ME, mid(C), t); return !P.why; }), own = near.filter(([, t]) => hubPlan(ME, mid(C), t).ends.every((e) => e >= S.W * S.H || map[e] === far)).length;
    F.o = -1; const b = S.buildings.find((q) => q.type === 'station' && q.y >= S.H); centerOn(b.x, b.y); R.cam.z = 14;
    return { ok, inn, near: near.length, own, far: F.id, st: tIdx(b.x, b.y), mx: F.x, my: F.y, cx: C.x, cy: C.y };
  });
  await page.evaluate((t) => linkStart(t), t1.st); await wait(500);
  await look((t1.cx + t1.mx) / 2, (t1.cy + t1.my) / 2 + 4, 16, false); await wait(500);
  check('the plan looks for a way up on a territory you hold', t1.near > 5 && t1.own / t1.near > 0.7, t1);
  await tile(t1.inn);
  const w1 = await ban();
  check('a link that comes out on a territory you don\'t hold: the plan says that no supply line runs', t1.ok && t1.inn >= 0 && w1.mode === 'hublink' && /which you don't hold/.test(w1.text), { t1, w1 });
  await tile(t1.inn, { button: 'right' }); await page.evaluate((id) => { S.terr.m.find((q) => q.id === id).o = ME; }, t1.far); await tile(t1.inn);
  const w2 = await ban(); await press('#banner-ok');
  const ok4 = await page.evaluate(() => !!S.hubs && run(700, () => !S.hubs) && run(8)), sup = await page.evaluate((id) => { const m = S.terr.m.find((q) => q.id === id), l = supLinesNow().out.find((q) => q.m === m); return { st: supState(m), how: l && l.how, n: l && l.pts.length, ways: S.tunnels.filter((T) => T.o === ME).reduce((n, T) => n + T.p.length, 0) }; }, t1.far);
  await look((t1.cx + t1.mx) / 2 - 4, (t1.cy + t1.my) / 2 + 8 + (await page.evaluate(() => S.ug.k)), 15, true); await wait(1500); await shot('supply');
  const drawn = await page.evaluate(() => { let n = 0; const o = supDraw; window.supDraw = supDraw = function (...a) { if (a[4] === 4 && !a[3]) n++; return o.apply(this, a); }; return new Promise((d) => setTimeout(() => { window.supDraw = supDraw = o; d(n); }, 1500)); });
  check('on land you hold it doesn\'t; built, the front is supplied through the cave, and the line is drawn below ground along the tunnels', !/which you don't hold/.test(w2.text) && ok4 && sup.st === 0 && sup.how === 4 && sup.n >= sup.ways && drawn > 0, { w2: w2.text, ok4, sup, drawn });

  /* ---- 8. Watching */
  const sees = await page.evaluate(() => { S.watch = true; R.linkN = null; openCaveSheet(S.ug.c[2]); const r = { open: UI.sheetKind, btn: !!document.getElementById('sh-linkrail'), text: document.getElementById('sheet').innerText }; closeSheet(); linkStart(mid(S.ug.c[2])); r.mode = R.mode; return r; }); await wait(800);
  check('watching a game: a cave\'s panel, but nothing to order', sees.open === 'cave' && !sees.btn && sees.mode === 'normal' && /Ways in/i.test(sees.text), sees);
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll Link by rail checks passed');
  process.exit(fails ? 1 : 0);
})();

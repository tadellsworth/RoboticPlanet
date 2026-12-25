// Browser check that every unit on the map can be clicked, on index.html loaded from file:// (no server): a Lakes game
// (water for a ship, the Murmur on), with one of each kind put out round the Command Base: robots and vehicles of yours,
// a rival's warbot and truck, Murmur creatures and a Harrow, a Freight Train on its track, a Road Train, a ship on the
// water, aircraft and an Airship in flight; then parked ones (a plane at the head of its runway, a Troop Carrier in its
// Barracks' bay, an Airship moored at its Mast, a ship at its Port's dock). A click where each is drawn (its middle, and
// out along its body: a train's wagons, a ship's hull, a plane's wing, the Harrow's bulk) opens its panel; a parked one's
// after its building's (a second click there). Units you can't command (a rival's, the Murmur) get the panel only, with
// the read-only line, and a click never sends an order. A moving rival's panel shows its speed and heading. A box drag
// over yours and a rival's selects only yours. No page errors. Screenshots go to outDir.
// Usage: node tools/unit-pick-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    Object.assign(UI.menu, { mode: 'versus', shapeRnd: false, biomeRnd: false, murmur: 'active', shape: SHAPE_PRESETS.findIndex((p) => p.name === 'Lakes') });
    startNewGame();
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  // Count the orders sent while clicking: none should be.
  await page.evaluate(() => { window._acts = 0; const a = window.act; window.act = function (...x) { window._acts++; return a.apply(this, x); }; });

  // Where a unit is drawn (the middle), and a point out along its body.
  const spotOf = (id, far) => page.evaluate(([id, far]) => {
    const u = getE(id), bt = BOTS[u.type], at = u.inside ? parkedSpot(u) : u;
    const f = at.face ?? u.face ?? 0, y = at.y - (bt.craft ? (u.alt || 0) * 0.35 : 0);
    let x = at.x, yy = y;
    if (far && (bt.rail || bt.train)) { const P = trainBodyLine(u), q = P[P.length - 1]; x = q[0] + (P[P.length - 2][0] - q[0]) * 0.15; yy = q[1] + (P[P.length - 2][1] - q[1]) * 0.15; }
    else if (far) { const k = bt.sea ? 0.7 : bt.airship ? 0.9 : bt.air ? 0.55 : bt.behemoth ? 1.3 : 0; x -= Math.cos(f) * k; yy -= Math.sin(f) * k; if (bt.air && !bt.airship) { x -= Math.sin(f) * 0.4; yy += Math.cos(f) * 0.4; } }
    return worldToScreen(x, yy);
  }, [id, !!far]);
  const look = async (id) => {
    await page.evaluate((id) => { const u = getE(id), at = u.inside ? parkedSpot(u) : u; closeSheet(); UI.lastTap = null; selectBots([], false); R.cam.z = 40; centerOn(at.x - 6, at.y); }, id);
    await page.waitForTimeout(120);
  };
  const panel = (id) => page.evaluate((id) => ({ kind: UI.sheetKind, mine: UI.sheetFor === id, sel: UI.sel.slice(), ro: !!document.querySelector('#sheet-body .hint') && /you can't give it orders/.test($('sheet-body').textContent),
    move: $('sh-move') ? $('sh-move').textContent : '', home: $('sh-home') && !$('sh-home').hidden ? $('sh-home').textContent : '' }), id);
  const clickAt = async (p) => { await page.mouse.click(p.x, p.y); await page.waitForTimeout(140); };

  // 1. On the move: a rival's warbot far from home (it marches back to its garrison) and a Murmur Scuttler sent out from a
  // nest on a raid at your base, the game running.
  const mv = await page.evaluate(() => {
    const L = getE(S.players[ME].lander), nest = S.buildings.find((b) => !b.dead && b.type === 'nest');
    const sc = nest ? spawnCritter(nest, 'scuttler', { type: 'raid', x: Math.floor(L.x), y: Math.floor(L.y), until: S.time + 600, night: 1 }) : null;
    const home = S.zone[tIdx(L.x, L.y)]; // (ground it can walk home from. addBot puts it in the middle of the tile itself: given the middle, it stood on the corner, which on 2 planets of 6 was a cliff's)
    let w = null;
    for (let d = 8; d < 30 && !w; d++) for (const [dx, dy] of [[d, 0], [0, d], [-d, 0], [0, -d]]) if (!w && inMap(Math.floor(L.x + dx), Math.floor(L.y + dy)) && walkable(tIdx(Math.floor(L.x + dx), Math.floor(L.y + dy))) && S.zone[tIdx(Math.floor(L.x + dx), Math.floor(L.y + dy))] === home && !S.bAt[tIdx(Math.floor(L.x + dx), Math.floor(L.y + dy))]) { w = addBot(1, 'warbot', Math.floor(L.x + dx), Math.floor(L.y + dy)); w.ammo = 10; w.bat = 100; }
    for (let n = 0; n < 90; n++) simStep(SIM_STEP);
    return { w: w && w.id, sc: sc && sc.id };
  });
  check('set up: a rival unit on the move and a Murmur Scuttler on a raid', mv.w && mv.sc, mv);
  for (const [id, nm] of [[mv.w, 'rival-moving'], [mv.sc, 'murmur']]) {
    if (!id || !(await page.evaluate((id) => !!getE(id) && !getE(id).dead, id))) continue;
    await look(id);
    await clickAt(await spotOf(id));
    for (let k = 0; k < 3; k++) await page.evaluate(() => { for (let n = 0; n < 20; n++) simStep(SIM_STEP); refreshSheet(); });
    await page.evaluate((id) => { const u = getE(id); centerOn(u.x - 6, u.y); }, id);
    await page.waitForTimeout(200);
    const p = await panel(id);
    check(`${nm}: a click opens its panel, read-only, nothing selected; speed and heading: "${p.move}"`, p.kind === 'bot' && p.mine && p.ro && !p.sel.length && /Speed/.test(p.move) && /Heading/.test(p.move), p);
    await page.screenshot({ path: `${out}/unit-pick-${nm}.png` });
  }

  // 2. Paused (Plan), one of each out on the map.
  const kinds = await page.evaluate(() => {
    planPause();
    const L = getE(S.players[ME].lander), made = [];
    const free = (i, j) => inMap(i, j) && S.terrain[tIdx(i, j)] === T_GROUND && !S.bAt[tIdx(i, j)] && !S.res[tIdx(i, j)];
    const clear = (i, j) => { for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (inMap(i + di, j + dj) && S.bAt[tIdx(i + di, j + dj)]) return false; return true; }; // (nothing built within 2 tiles: a click there would be the building's)
    const spots = [];
    for (let r = 5; r < 50 && spots.length < 30; r += 3) for (let a = 0; a < 16; a++) { const i = Math.round(L.x + r * Math.cos(a / 2.5)), j = Math.round(L.y + r * Math.sin(a / 2.5)); if (free(i, j) && clear(i, j) && !spots.some((s) => Math.abs(s[0] - i) + Math.abs(s[1] - j) < 6)) spots.push([i, j]); }
    let water = null;
    for (let r = 3; r < 60 && !water; r++) for (let a = 0; a < 64 && !water; a++) { const i = Math.round(L.x + r * Math.cos(a / 10)), j = Math.round(L.y + r * Math.sin(a / 10)); let ok = true; for (let dj = -1; dj <= 1; dj++) for (let di = -2; di <= 2; di++) if (!inMap(i + di, j + dj) || S.terrain[tIdx(i + di, j + dj)] !== T_WATER) ok = false; if (ok) water = [i, j]; }
    // a straight run of track for the Freight Train
    let run = null;
    for (let r = 6; r < 40 && !run; r++) for (let a = 0; a < 32 && !run; a++) { const i = Math.round(L.x + r * Math.cos(a / 5)), j = Math.round(L.y + r * Math.sin(a / 5)); let ok = true; for (let k = 0; k < 10; k++) if (!free(i + k, j) || S.road[tIdx(i + k, j)]) ok = false; if (ok) run = [i, j]; }
    if (run) { for (let k = 0; k < 10; k++) setRail(tIdx(run[0] + k, run[1]), true, ME); spots.unshift([run[0] + 8, run[1]]); }
    let k = 0;
    const put = (owner, type, at, extra) => { if (!at) return; const u = addBot(owner, type, at[0], at[1]); u.face = 0; u.rface = 0; u.bat = 100; Object.assign(u, extra || {}); made.push({ id: u.id, type, owner, cmd: owner === ME && (isArmy(u) || BOTS[type].craft || BOTS[type].grader || BOTS[type].tunneler) }); };
    put(ME, 'freight', spots[k++]);
    for (const [o, t] of [[ME, 'warbot'], [ME, 'worker'], [ME, 'hauler'], [ME, 'truck'], [ME, 'roadtrain'], [1, 'truck'], [wildOwner(), 'brute'], [wildOwner(), 'harrow'], [ME, 'carrier'], [ME, 'crawler'], [ME, 'grader']]) put(o, t, spots[k++], t === 'warbot' ? { ammo: 10 } : null);
    for (const [o, t] of [[ME, 'bomber'], [ME, 'cargoplane'], [1, 'cargoplane'], [ME, 'airship'], [1, 'airship']]) put(o, t, spots[k++], { flight: { ph: 'cruise' }, alt: 1 });
    put(ME, 'cargoship', water);
    put(1, 'ferry', water && [water[0], water[1] + 1]);
    return { made, water: !!water, run: !!run };
  });
  check(`set up: ${kinds.made.length} units (water for a ship: ${kinds.water}, a run of track: ${kinds.run})`, kinds.made.length >= 18 && kinds.water && kinds.run, kinds);
  const shots = { freight: 1, cargoplane: 1, airship: 1, ferry: 1, harrow: 1 };
  for (const m of kinds.made) {
    for (const far of [false, true]) {
      await look(m.id);
      await clickAt(await spotOf(m.id, far));
      const p = await panel(m.id);
      const ok = p.kind === 'bot' && p.mine && (m.cmd ? p.sel.includes(m.id) : !p.sel.length) && (m.owner === 0 && !BOTS_WILD(m.type) ? !p.ro : p.ro);
      check(`${m.owner === 0 ? 'your' : m.owner === 1 ? 'rival' : 'Murmur'} ${m.type}: a click on its ${far ? 'body' : 'middle'} opens its panel${m.cmd ? ' and selects it' : ''}`, ok, { m, p });
      if (!far && shots[m.type] && m.owner === (m.type === 'ferry' || m.type === 'harrow' ? m.owner : m.type === 'airship' ? 1 : 0)) await page.screenshot({ path: `${out}/unit-pick-${m.type}${m.owner === 1 ? '-rival' : ''}.png` });
    }
  }

  // 3. Parked: the building first, the unit with a second click on the same spot.
  const parked = await page.evaluate(() => {
    const L = getE(S.players[ME].lander), outp = [];
    for (const g of ['cement', 'alloy', 'chip', 'fuel']) L.stock[g] = (L.stock[g] || 0) + 300;
    const near = (type) => { let b = null; for (let d = 5; d < 40 && !b; d += 2) for (const [dx, dy] of [[d, -6], [-d, -6], [-6, d], [-6, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) if (!b) b = preBuild(ME, type, Math.floor(L.x) + dx, Math.floor(L.y) + dy, { road: true }); return b; };
    const one = (type, kind, fix) => { const b = near(type); if (!b) return; const u = addBot(ME, kind, b.x + 0.5, b.y + 0.5); u.bat = 100; enterBuilding(u, b); u.home = b.id; if (fix) fix(u, b); outp.push({ id: u.id, b: b.id, type: kind }); };
    one('airfield', 'cargoplane');
    one('barracks', 'carrier');
    one('mast', 'airship', (u, b) => { const q = shipMooring(u, b); u.x = q.x; u.y = q.y; u.face = q.face; });
    one('port', 'cargoship');
    return outp;
  });
  for (const m of parked) {
    const p0 = await page.evaluate((m) => { const u = getE(m.id), sp = parkedSpot(u); closeSheet(); UI.lastTap = null; R.cam.z = 34; centerOn(sp.x + 15, sp.y); return !!sp; }, m);
    await page.waitForTimeout(150);
    const at = await spotOf(m.id);
    const seq = [];
    for (let k = 0; k < 3 && p0; k++) {
      // (the building's panel is wide on a desktop: where it covers the spot, the same tap is made on the map itself)
      if (await page.evaluate((p) => document.elementFromPoint(p.x, p.y).id === 'game', at)) await clickAt(at);
      else { await page.evaluate((p) => { const w = screenToWorld(p.x, p.y); INPUT.mouse = true; INPUT.shift = false; onMapTap(Math.floor(w.x), Math.floor(w.y), w.x, w.y); }, at); await page.waitForTimeout(140); }
      seq.push(await page.evaluate((m) => (UI.sheetKind === 'bot' && UI.sheetFor === m.id ? 'unit' : UI.sheetKind === 'bld' && UI.sheetFor === m.b ? 'building' : String(UI.sheetKind)), m));
      if (seq[k] === 'unit') break;
    }
    check(`parked ${m.type}: clicks where it's drawn open ${seq.join(', then ')}`, seq.includes('unit'), { m, seq });
    if (m.type === 'airship' && seq.includes('unit')) await page.screenshot({ path: `${out}/unit-pick-parked-airship.png` });
  }
  check('no click sent an order', await page.evaluate(() => window._acts) === 0, await page.evaluate(() => window._acts));

  // 4. A box drag still selects only yours.
  const box = await page.evaluate(() => {
    closeSheet(); selectBots([], false); setMode('normal');
    const L = getE(S.players[ME].lander), a = addBot(ME, 'warbot', L.x - 3.5, L.y - 8.5), b = addBot(1, 'warbot', L.x - 2.5, L.y - 8.5), c = addBot(wildOwner(), 'scuttler', L.x - 3, L.y - 8);
    a.ammo = b.ammo = 10; R.cam.z = 40; centerOn(L.x - 3, L.y - 8.5);
    const p = worldToScreen(L.x - 5, L.y - 10), q = worldToScreen(L.x - 1, L.y - 7);
    return { p, q, a: a.id };
  });
  await page.waitForTimeout(150);
  await page.mouse.move(box.p.x, box.p.y); await page.mouse.down(); await page.mouse.move((box.p.x + box.q.x) / 2, (box.p.y + box.q.y) / 2, { steps: 4 }); await page.mouse.move(box.q.x, box.q.y, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(150);
  const sel = await page.evaluate(() => UI.sel.slice());
  check('a box over yours, a rival\'s and a Murmur selects only yours', sel.length === 1 && sel[0] === box.a, sel);

  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
function BOTS_WILD(t) { return ['scuttler', 'brute', 'leech', 'spitter', 'sapper', 'harrow'].includes(t); }

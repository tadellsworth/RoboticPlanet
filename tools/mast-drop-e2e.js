// Browser check for an Airship deploying a Mooring Mast, on index.html loaded from file:// (no server): a free Mast by
// the Command Base with an Airship moored at it, a Drop Outpost some 16 to 26 tiles out. The Airship's panel shows Deploy a
// Mooring Mast; T starts picking; a click beside the Outpost, a second click there: the order goes out, paid from
// storage, and the Mast goes up there, linked to the home Mast, the Airship moored at it. No page errors. Screenshots
// go to outDir.
// Usage: node tools/mast-drop-e2e.js [outDir]
const path = require('node:path');
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const url = 'file://' + path.join(__dirname, '..', 'index.html');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--allow-file-access-from-files'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  page.setDefaultTimeout(240000); // (a loaded machine is slow to open the page)
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 240000 });
  await page.evaluate(() => { UI.menu.seed = 21; }); // (the same planet every time: on some, what is set up below finds no room or no way)
  await page.waitForTimeout(1200);
  // The game played on until f(x) holds, or for so many seconds of its own time: on a loaded machine the page runs it at a tenth of the pace, and a wait by the clock on the wall ends too soon.
  const play = (secs, f, x) => page.evaluate(async ([n, f, x]) => { const g = new Function('return ' + f)(); for (let k = 0; k < n * 30; k++) { if (k % 30 === 0) { if (g(x)) return true; await new Promise((r) => setTimeout(r, 0)); } simStep(SIM_STEP); } return !!g(x); }, [secs, String(f), x]);
  await page.click('#m-new');
  await page.waitForTimeout(800);
  await page.evaluate(() => { const b = document.getElementById('briefing'); if (b && !b.hidden) b.click(); });
  await page.waitForTimeout(300);
  await page.mouse.move(700, 450);
  const set = await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    for (const g of ['cement', 'alloy', 'fuel']) L.stock[g] = (L.stock[g] || 0) + 40;
    let HM = null;
    for (let d = 4; d < 12 && !HM; d++) for (const [dx, dy] of [[d, 2], [-d, 2], [2, d], [2, -d]]) if (!HM) HM = preBuild(ME, 'mast', Math.floor(L.x) + dx, Math.floor(L.y) + dy, { road: true });
    if (!HM) return { err: 'no home Mast' };
    HM.stock.fuel = 8;
    const SH = addBot(ME, 'airship', HM.x + 0.5, HM.y + 0.5); SH.bat = 100; enterBuilding(SH, HM);
    const p = shipMooring(SH, HM); SH.x = p.x; SH.y = p.y; SH.face = p.face;
    // A Drop Outpost on open ground nobody holds, 16 to 26 tiles out (as a Cargo Plane drops one).
    let DO = null;
    for (let k = 0; k < 64 * 6 && !DO; k++) {
      const a = (k % 64) * 0.1, rr = 16 + 2 * Math.floor(k / 64), i = Math.round(L.x + rr * Math.cos(a)), j = Math.round(L.y + rr * Math.sin(a));
      if (!inMap(i, j) || i < 3 || j < 3 || i > S.W - 4 || j > S.H - 4) continue;
      let ok = true;
      for (let dj = -1; dj <= 1 && ok; dj++) for (let di = -1; di <= 1; di++) { const t = tIdx(i + di, j + dj); if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.res[t] || S.ramp[t] || S.owner[t] >= 0 || S.elev[t] !== S.elev[tIdx(i, j)]) { ok = false; break; } }
      if (ok) { DO = addBuilding(ME, 'dropost', i, j, true); DO.airSupply = true; }
    }
    if (!DO) return { err: 'no Drop Outpost spot' };
    computeTerritory(); computeZones();
    let spot = null; const whys = [];
    for (const [di, dj] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2]]) { const w = mastDropWhy(ME, SH, DO.x + di, DO.y + dj); whys.push(w); if (!spot && !w) spot = { i: DO.x + di, j: DO.y + dj }; }
    window._SH = SH.id; window._HM = HM.id;
    centerOn((HM.x + DO.x) / 2, (HM.y + DO.y) / 2);
    openBotSheet(SH);
    return { spot, whys, hm: [HM.x, HM.y], do: [DO.x, DO.y], cement: L.stock.cement };
  });
  check('set up: a free Mast with an Airship moored, a Drop Outpost out there, a spot beside it', !!set.spot, set);
  if (!set.spot) { await browser.close(); process.exit(1); }
  await page.waitForTimeout(600);
  const p0 = await page.evaluate(() => { const b = document.getElementById('sh-smast'); b.scrollIntoView({ block: 'center' }); return { text: b.textContent, key: b.dataset.key, disabled: b.disabled, hint: document.getElementById('sh-smast-hint').textContent }; });
  check(`the Airship's panel: "${p0.text}" (key ${p0.key})`, /Deploy a Mooring Mast/.test(p0.text) && p0.key === 'T' && !p0.disabled && /linked at once/.test(p0.hint), p0);
  await page.screenshot({ path: `${out}/mast-drop-1-panel.png` });
  await page.keyboard.press('t');
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => ({ mode: R.mode, kind: UI.dropKind, banner: (document.getElementById('banner') || {}).textContent }));
  check(`T: picking the spot ("${(m.banner || '').slice(0, 80)}…")`, m.mode === 'airdrop' && m.kind === 'mast', m);
  const at = await page.evaluate((s) => worldToScreen(s.i + 0.5, s.j + 0.5), set.spot);
  await page.mouse.move(at.x, at.y);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(400);
  const m2 = await page.evaluate(() => ({ at: R.dropAt, banner: (document.getElementById('banner') || {}).textContent }));
  check(`a click picks it: "${(m2.banner || '').slice(0, 110)}"`, m2.at && /Deploy a Mooring Mast here/.test(m2.banner) && /linked to your Mast/.test(m2.banner), m2);
  await page.screenshot({ path: `${out}/mast-drop-2-pick.png` });
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(500);
  const o = await page.evaluate(() => { const u = getE(window._SH); return { drop: u.mastDrop, mode: R.mode, cement: getE(S.players[ME].lander).stock.cement }; });
  check(`a second click orders it, paid now (${set.cement - o.cement} Cement)`, !!o.drop && o.mode !== 'airdrop' && set.cement - o.cement >= 6, o);
  await play(300, (s) => { const id = S.bAt[tIdx(s.i, s.j)]; const b = id && getE(id); return b && b.type === 'mast' && getE(window._SH).inside === b.id; }, set.spot);
  const r = await page.evaluate((s) => { const b = getE(S.bAt[tIdx(s.i, s.j)]); const u = getE(window._SH); return { mast: !!b && b.type === 'mast' && b.built, line: !!b && mastPartner(b) === getE(window._HM), home: !!b && u.home === b.id && u.inside === b.id, id: b && b.id }; }, set.spot);
  check('the Mast is up beside the Outpost, linked to the home Mast, the Airship moored there serving the line', r.mast && r.line && r.home, r);
  await page.evaluate((id) => { const b = getE(id); centerOn(b.x + 4, b.y + 4); R.selected = id; }, r.id);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/mast-drop-3-up.png` });
  await page.evaluate((id) => openBuildingSheet(getE(id)), r.id);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/mast-drop-4-panel.png` });
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

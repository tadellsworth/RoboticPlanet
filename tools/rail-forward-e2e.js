// Browser check for the Track Layer's panel (a forward base planted by rail), on index.html loaded from file://: a
// Freight Train with a Track Layer in a Rail Station by the Command Base, its line running 6 tiles east and track planned
// on 6 tiles past its end. Its panel shows Fit a Track Layer gone (fitted), the Track Layer section with Lay track and
// Deploy station; Lay track (G) sets it off, it lays the track; Deploy station (H) and a click on the end of the track
// puts up a Rail Station there. A station's panel has Haulers, Freight Trucks and Tankers based here. No page errors. Screenshots go to outDir.
// Usage: node tools/rail-forward-e2e.js [outDir]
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
  const setup = await page.evaluate(() => {
    const L = getE(S.players[ME].lander);
    let st = null;
    for (let d = 4; d < 14 && !st; d++) for (const [dx, dy] of [[d, 2], [-d, 2], [2, d], [2, -d]]) if (!st) st = preBuild(ME, 'station', Math.floor(L.x) + dx, Math.floor(L.y) + dy, { road: true });
    let n = 0;
    const E0 = S.elev[tIdx(st.x, st.y)];
    for (let k = 1; k <= 16; k++) for (let dj = -1; dj <= 1; dj++) { const t = tIdx(st.x + k, st.y + dj); if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== st && b.type !== 'lander') destroyBuilding(b, false, true); } if (!S.bAt[t]) { S.terrain[t] = T_GROUND; S.elev[t] = E0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; if (S.road[t]) S.road[t] = 0; S.owner[t] = ME; } }
    computeZones();
    for (let k = 1; k <= 6; k++) setRail(tIdx(st.x + k, st.y), true, ME);
    const T = addBot(ME, 'freight', st.x + 1.5, st.y + 0.5); T.bat = 100; enterBuilding(T, st); T.cars = { layer: 1 };
    L.stock.cement = 200; L.stock.alloy = 60;
    for (let k = 7; k <= 12; k++) if (!queueRail(ME, tIdx(st.x + k, st.y))) n++;
    window._T = T.id; window._st = st.id;
    centerOn(st.x + 6, st.y);
    openBotSheet(T);
    return { n, x: st.x, y: st.y };
  });
  await page.waitForTimeout(600);
  const p0 = await page.evaluate(() => {
    const q = (id) => { const b = document.getElementById(id); return b ? { hidden: b.hidden, disabled: b.disabled, text: b.textContent } : null; };
    document.getElementById('sh-tlay').scrollIntoView({ block: 'center' });
    return { fit: q('sh-tlayer'), lay: q('sh-tlay'), dep: q('sh-tdeploy'), hint: document.getElementById('sh-tlay-hint').textContent, rows: document.getElementById('sh-dyn').textContent };
  });
  check('panel: a fitted Track Layer: Fit a Track Layer hidden, Lay track and Deploy station live', p0.fit && p0.fit.hidden && p0.lay && !p0.lay.hidden && p0.dep && !p0.dep.hidden && /Paths/.test(p0.hint), p0);
  check(`panel: ${setup.n} tiles planned on from its line are left for it`, setup.n === 6, setup);
  await page.screenshot({ path: `${out}/rail-forward-1-panel.png` });
  // (The game stands still for it, taking orders: on a loaded machine the six tiles were laid before the button was read.)
  await page.evaluate(() => { UI.paused = UI.plan = true; });
  const laying = () => page.waitForFunction(() => { const T = getE(window._T); return T.task && T.task.type === 'lay' && document.getElementById('sh-tlay').textContent === 'Stop laying'; }, null, { timeout: 30000 }).then(() => true, () => false);
  await page.keyboard.press('g');
  if (!(await laying())) { const T0 = await page.evaluate(() => getE(window._T).task?.type); if (T0 !== 'lay') { await page.keyboard.press('g'); await laying(); } }
  const p1 = await page.evaluate(() => { const T = getE(window._T); return { task: T.task && T.task.type, label: document.getElementById('sh-tlay').textContent, why: layWhy(ME, T), msgs: (S.msgs || []).slice(-2) }; });
  check(`G: Lay track sets it off (${p1.task}), the button reads "${p1.label}"`, p1.task === 'lay' && p1.label === 'Stop laying', p1);
  await page.evaluate(() => { UI.paused = UI.plan = false; });
  await play(180, (x) => S.rail[tIdx(x + 12, getE(window._st).y)], setup.x);
  const laid = await page.evaluate((x) => { let n = 0; const y = getE(window._st).y; for (let k = 7; k <= 12; k++) if (S.rail[tIdx(x + k, y)]) n++; return n; }, setup.x);
  check(`it lays the planned track (${laid} of 6)`, laid === 6, laid);
  await page.screenshot({ path: `${out}/rail-forward-2-laid.png` });
  await page.evaluate(() => openBotSheet(getE(window._T)));
  await page.waitForTimeout(300);
  await page.keyboard.press('h');
  await page.waitForTimeout(300);
  const mode = await page.evaluate(() => R.mode);
  check(`H: Deploy station picks a spot on the map (mode ${mode})`, mode === 'deploy', mode);
  const why = await page.evaluate((x) => { const y = getE(window._st).y; deployPickAt(x + 12, y); return new Promise((r) => setTimeout(() => r({ mode: R.mode, task: getE(window._T).task, banner: (document.getElementById('banner') || {}).textContent, dry: deployWhy(ME, getE(window._T), x + 12, y) }), 500)); }, setup.x);
  check('a click on the end of the track: the train goes to put up a station', why.mode === 'normal' && why.task && why.task.ph === 'build', why);
  await play(240, (x) => { const s = getE(S.bAt[tIdx(x + 13, getE(window._st).y)]); return s && s.built; }, setup.x);
  const st = await page.evaluate((x) => { const s = getE(S.bAt[tIdx(x + 13, getE(window._st).y)]); return s ? { type: s.type, built: s.built, id: s.id } : null; }, setup.x);
  check('the station is put up at the end of the line', st && st.type === 'station' && st.built, st);
  if (st) {
    await page.evaluate((id) => { openBuildingSheet(getE(id)); document.getElementById('sh-hl-plus').scrollIntoView({ block: 'center' }); }, st.id);
    await page.waitForTimeout(300);
    await page.click('#sh-hl-plus');
    await page.waitForTimeout(400);
    const hl = await page.evaluate((id) => ({ keep: getE(id).keepHl, n: document.getElementById('sh-hl-n').textContent, hint: document.getElementById('sh-hl-hint').textContent }), st.id);
    check(`its panel: Haulers based here + keeps ${hl.keep}`, hl.keep === 1 && hl.n === '1', hl);
    await page.click('#sh-tk-plus');
    await page.waitForFunction((id) => getE(id).keepTk === 1 && document.getElementById('sh-tk-n').textContent === '1', st.id, { timeout: 30000 }).catch(() => {});
    const tk = await page.evaluate((id) => ({ keep: getE(id).keepTk, n: document.getElementById('sh-tk-n').textContent, tn: !!document.getElementById('sh-tn-plus'), hint: document.getElementById('sh-van-hint').textContent }), st.id);
    check(`its panel: Freight Trucks based here + keeps ${tk.keep}; Tankers based here there too`, tk.keep === 1 && tk.n === '1' && tk.tn && /20 tiles/.test(tk.hint), tk);
    await page.screenshot({ path: `${out}/rail-forward-3-station.png` });
  }
  check('no page errors', !errors.length, errors);
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();

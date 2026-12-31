// A building going up (js/buildsite-ui.js) in the browser: every building with a pad of its own is drawn rising at five stages without an error, from its
// pictures; the Worker there goes through all its jobs, never in the middle of the site; none of it changes the game; by day and by night, under the sea
// and in space. Usage: node tools/buildsite-e2e.js [outDir] [land|night|sea|space ...]        (outDir: screenshots)
'use strict';
const path = require('node:path'), { chromium } = require('playwright');
const out = process.argv[2] || '', which = process.argv.slice(3); let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x).slice(0, 900))); if (!ok) fails++; };
const MAPS = { land: { shape: '', tod: '' }, night: { shape: '', tod: 'night' }, sea: { shape: 'The Gray Sound', tod: '' }, space: { shape: 'The Ring', tod: '' } };
(async () => {
  const br = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const k of which.length ? which : Object.keys(MAPS)) {
    const M = MAPS[k], p = await br.newPage({ viewport: { width: 1500, height: 900 } }), errs = [];
    p.setDefaultTimeout(60000); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && /frame failed|Uncaught/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    await p.addInitScript(() => { window.BOTFALL_NO_SW = true; window.BOTFALL_BRIEF = true; try { localStorage.setItem('botfall.tutAsked', '1'); } catch (e) { /* */ } });
    await p.goto(process.env.PAGE || 'file://' + path.join(__dirname, '..', 'index.html') + '?relay=ws://127.0.0.1:1', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
    const shape = await p.evaluate((n) => { const i = n ? SHAPE_PRESETS.findIndex((s) => s.name === n) : 0; Object.assign(UI.menu, { mode: 'versus', shape: Math.max(0, i), shapeRnd: false, biomeRnd: false, biome: 1, seed: 31, titan: 1 }); syncMenu(); startNewGame(); return i; }, M.shape);
    await p.waitForFunction(() => UI.inGame && S && ART['site-base@0'] && ART['scaf-3'] && ART['crane-1-f9'] && ART['worker@0-f0']); await p.waitForTimeout(1500);
    const sheet = await p.evaluate(async (night) => {
      if (UI.briefing) closeBriefing(); UI.paused = true;
      if (night) { for (let n = 0; n < 400 && !(TOD.active && TOD.state.a === 'night' && TOD.state.f < 0.01); n++) { S.time += 5; await new Promise((ok) => (n % 8 ? ok() : requestAnimationFrame(ok))); if (n % 8 === 0) await new Promise((ok) => setTimeout(ok, 20)); } await new Promise((ok) => setTimeout(ok, 3000)); }
      const types = Object.keys(BDEFS).filter((t) => BUILD_MENU.includes(t) && !BSITE.not.has(t) && !BDEFS[t].foot), z = 92, per = 14, c = document.createElement('canvas'), no = [];
      c.width = per * z * 1.15; c.height = Math.ceil(types.length / per) * z * 1.5; c.id = 'bs-sheet'; const g = c.getContext('2d'); g.fillStyle = '#59633f'; g.fillRect(0, 0, c.width, c.height); const h = hashState();
      types.forEach((ty, i) => { const x = (i % per + 0.55) * z * 1.15, y = (Math.floor(i / per) + 0.62) * z * 1.5; for (const pr of [0, 0.02, 0.3, 0.97, 0.62]) { const last = pr === 0.62; if (!last) { g.save(); g.globalAlpha = 0; } if (!bsSite(g, ty, x, y, z, i % 3, { id: 9000 + i, type: ty, owner: i % 3, x: 5, y: 5, progress: pr, stock: {}, built: false })) no.push(ty); if (!last) g.restore(); } });
      c.style = 'position:fixed;left:0;top:0;z-index:99999'; document.body.appendChild(c); return { n: types.length, no, same: hashState() === h, tod: TOD.active ? TOD.state.a : 'day' };
    }, M.tod === 'night');
    check(`${k}: map found, every building drawn rising (${sheet.n})`, shape >= 0 && sheet.n > 25 && !sheet.no.length && sheet.same && (k !== 'night' || sheet.tod === 'night'), { shape, ...sheet });
    if (out) await p.locator('#bs-sheet').screenshot({ path: path.join(out, `site-${k}-all.png`) });
    const r = await p.evaluate(async () => {
      document.getElementById('bs-sheet').remove(); const L = getE(S.players[0].lander); let at = null;
      for (let d = 2; d < 14 && !at; d++) for (let y = L.y - d; y <= L.y + d && !at; y++) for (let x = L.x - d; x <= L.x + d; x++) if (inMap(x, y) && canPlace(0, 'smelter', x, y).ok) { at = [x, y]; break; }
      if (!at) return 'no room'; const b = addBuilding(0, 'smelter', at[0], at[1], false); Object.assign(b.stock, siteCost(b)); const acts = {}, u = addBot(0, 'worker', L.x + 0.5, L.y + 1.5); let near = 9, n = 0, shot = 0;
      assignBuild(u, b); while (!b.built && n++ < 6000) { simStep(SIM_STEP); if (u.task && u.task.type === 'build' && u.task.phase === 'work') { if (b.progress > 0.55 && !shot) { shot = 1; break; } } }
      for (let t = 0; t < 60; t += 0.1) { const T = R.time; R.time = t; const q = workPose(u); R.time = T; if (q) { acts[q.act] = (acts[q.act] || 0) + 1; near = Math.min(near, Math.hypot(u.x + q.dx - b.x - 0.5, u.y + q.dy - b.y - 0.5)); } }
      R.cam.x = b.x + 0.5; R.cam.y = b.y + 0.3; window.HOLD = setInterval(() => { R.cam.z = 170; R.cam.x = b.x + 0.5; R.cam.y = b.y + 0.3; }, 10); window.SITE = b.id; return { acts, near, pr: b.progress };
    });
    check(`${k}: a Worker does every job, never standing in the building`, r.acts && ['grab', 'carry', 'set', 'weld', 'hammer', 'walk'].every((a) => r.acts[a] > 5) && r.near > 0.3, r);
    await p.waitForTimeout(1500); if (out) await p.screenshot({ path: path.join(out, `site-${k}.png`), clip: { x: 500, y: 200, width: 500, height: 450 } });
    const end = await p.evaluate(() => { const b = getE(SITE); clearInterval(HOLD); let n = 0; while (!b.built && n++ < 3000) simStep(SIM_STEP); return b.built; });
    check(`${k}: it gets built; no errors`, end && !errs.length, { end, errs }); await p.close();
  }
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); await br.close(); process.exit(fails ? 1 : 0);
})();

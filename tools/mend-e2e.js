// Repairs, taking down, and Walls going up (js/buildsite-ui.js) in the browser: holes close one at a time as armor comes back, the Worker stands outside the
// building at the hole it mends and never jumps; a building taken down shows for BSITE.down s and not where something new stands; a Wall and a Gate rise both
// ways; none of it changes the game. Usage: node tools/mend-e2e.js [outDir] [land|sea|space ...]
'use strict';
const path = require('node:path'), { chromium } = require('playwright');
const out = process.argv[2] || '', which = process.argv.slice(3); let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x).slice(0, 900))); if (!ok) fails++; };
const MAPS = { land: '', sea: 'The Gray Sound', space: 'The Ring' };
(async () => {
  const br = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all((which.length ? which : Object.keys(MAPS)).map(async (k) => {
    const p = await br.newPage({ viewport: { width: 1200, height: 800 } }), errs = [];
    p.setDefaultTimeout(90000); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && /frame failed|Uncaught/.test(m.text())) errs.push(m.text().slice(0, 300)); });
    await p.addInitScript(() => { window.BOTFALL_NO_SW = true; window.BOTFALL_BRIEF = true; try { localStorage.setItem('botfall.tutAsked', '1'); } catch (e) { /* */ } });
    await p.goto(process.env.PAGE || 'file://' + path.join(__dirname, '..', 'index.html') + '?relay=ws://127.0.0.1:1', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
    await p.evaluate((n) => { const i = n ? SHAPE_PRESETS.findIndex((s) => s.name === n) : 0; Object.assign(UI.menu, { mode: 'versus', shape: Math.max(0, i), shapeRnd: false, biomeRnd: false, biome: 1, seed: 31, titan: 1 }); syncMenu(); startNewGame(); }, MAPS[k]);
    await p.waitForFunction(() => UI.inGame && S && ART['site-base@0'] && ART['scaf-3'] && ART['wall-post@0'] && ART['gate-ew-closed@0'] && ART['gate-ns-closed@0'] && ART['wall-n@0'] && ART['worker@0-f0']); await p.waitForTimeout(1000);
    const r = await p.evaluate(() => {
      if (UI.briefing) closeBriefing(); UI.paused = true; const L = getE(S.players[0].lander), spots = (type, n) => { const at = []; for (let d = 2; d < 16 && at.length < n; d++) for (let y = L.y - d; y <= L.y + d && at.length < n; y++) for (let x = L.x - d; x <= L.x + d && at.length < n; x++) if (inMap(x, y) && canPlace(0, type, x, y).ok && !at.some((a) => Math.abs(a[0] - x) + Math.abs(a[1] - y) < 2)) at.push([x, y]); return at; };
      const c = document.createElement('canvas'); c.width = c.height = 300; const g = c.getContext('2d'), R0 = {}, TY = 'keep'; // (thick walls: a long repair)
      { // mending, step by step
        const [[x, y]] = spots(TY, 1), b = addBuilding(0, TY, x, y, true), u = addBot(0, 'worker', L.x + 0.5, L.y + 1.5); b.armor = armorMax(b) * 0.1; b.fixLeft = armorMax(b) - b.armor; assignFix(u, b);
        let n = 0; while (!(u.task && u.task.phase === 'work') && n++ < 4000) simStep(SIM_STEP); R0.at = u.task && u.task.phase;
        const T0 = R.time; let last = null, holes = [], jump = 0, near = 9, acts = {}, T = T0, same = true, plates = 0; n = 0;
        while (b.fixLeft > 0 && n++ < 9000) {
          simStep(SIM_STEP); T += SIM_STEP; R.time = T; const h = hashState(), q = workPose(u); g.clearRect(0, 0, 300, 300); drawBuilding(g, TY, 150, 170, 100, 0, b); same = same && h === hashState();
          if (q && q.act) { acts[q.act] = (acts[q.act] || 0) + 1; const px = u.x + q.dx - x - 0.5, py = u.y + q.dy - y - 0.5; near = Math.min(near, Math.max(Math.abs(px), Math.abs(py))); if (last) jump = Math.max(jump, Math.hypot(px - last[0], py - last[1])); last = [px, py]; }
          const H = bsHoles(b); if (H !== holes[holes.length - 1]) holes.push(H); const M = BSITE.mend.get(b.id); if (M) plates = Math.max(plates, Object.keys(M.at).length);
        }
        const was = BSITE.mend.has(b.id); R.time = T + 8; g.clearRect(0, 0, 300, 300); drawBuilding(g, TY, 150, 170, 100, 0, b); R0.fix = { n, holes, jump, near, acts, same, plates, was, clean: !BSITE.mend.has(b.id), done: b.armor >= armorMax(b) - 0.02 }; R.time = T0;
        // taken down
        demolish(b); const f = S.fx.find((q) => q.type === 'collapse' && q.btype === TY); const pic = (t) => { f.t = t; g.clearRect(0, 0, 300, 300); const y1 = bsDown(g, f, 150, 170, 100), d = g.getImageData(0, 0, 300, 300).data; let m = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) m++; return [y1, m]; };
        if (f) { const full = pic(0.05), mid = pic(2.2), end = pic(3.58); f.t = 1; const id = S.bAt[tIdx(x, y)]; S.bAt[tIdx(x, y)] = L.id; const hid = pic(1); S.bAt[tIdx(x, y)] = id; R0.down = { life: f.life, full, mid, end, hid, burn: f.burn }; }
      }
      { // Walls and Gates, along both ways, and mended
        const at = spots('wall', 6), h0 = [], bs = at.map(([x, y], i) => addBuilding(0, i % 2 ? 'gate' : 'wall', x, y, false)); if (at[0]) { const [x, y] = at[0]; for (const [dx, dy] of [[0, 1], [0, -1]]) if (inMap(x + dx, y + dy) && canPlace(0, 'wall', x + dx, y + dy).ok) bs.push(addBuilding(0, 'wall', x + dx, y + dy, false)); }
        const h = hashState(); for (const b of bs) { const row = []; for (const q of [0, 0.2, 0.5, 0.8, 0.99]) { const was = b.progress; b.progress = q; g.clearRect(0, 0, 300, 300); row.push(bsWall(g, b.type, 150, 170, 100, 0, b)); const d = g.getImageData(0, 0, 300, 300).data; let m = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) m++; row.push(m); b.progress = was; } h0.push(row); }
        const same = h === hashState(), ways = [...new Set(bs.map((b) => bsAlong(b.type, 0, b)))]; R0.wall = { n: bs.length, h0, same, ways };
        const b = bs[0]; if (b) { completeBuilding(b); b.armor = armorMax(b) * 0.3; b.fixLeft = armorMax(b) - b.armor; const u = addBot(0, 'worker', b.x + 0.5, b.y + 1.2); u.task = { type: 'fix', bld: b.id, phase: 'work' }; u.busy = 1; const q = workPose(u); R0.wfix = { kind: q && q.kind, plate: q && q.plate, holes: bsHoles(b) }; }
      }
      return R0;
    }).catch((e) => ({ err: String(e).slice(0, 500) }));
    const f = r.fix || {}, d = r.down || {}, w = r.wall || {};
    check(`${k}: holes close one at a time to none`, f.done && f.holes && f.holes[0] >= 4 && f.holes.every((h, i) => !i || h === f.holes[i - 1] - 1) && f.holes[f.holes.length - 1] === 0, r.err || r);
    check(`${k}: the Worker sets, welds and hammers outside the building, never jumping`, f.acts && ['carry', 'set', 'weld', 'hammer'].every((a) => f.acts[a] > 3) && f.near > 0.39 && f.jump < 0.35 && f.acts.carry < f.n / 3 && f.plates >= 3 && f.was && f.clean, f);
    check(`${k}: drawing it changes nothing`, f.same && w.same, { f: f.same, w: w.same });
    check(`${k}: taken down piece by piece, and hidden by anything new there`, d.life > 3 && !d.burn && d.full[0] && d.full[1] > d.mid[1] && d.mid[1] > d.end[1] && d.hid[1] === 0, d);
    check(`${k}: Walls and Gates go up panel by panel`, w.n >= 4 && w.h0.every((q) => q[0] && q[9] > q[1]) && w.ways.length > 0 && r.wfix && r.wfix.kind === 'build' && r.wfix.plate && r.wfix.holes > 0, { w, x: r.wfix });
    await p.waitForTimeout(800); if (out) await p.screenshot({ path: path.join(out, `mend-${k}.png`) }); check(`${k}: no errors`, !errs.length, errs); await p.close();
  }));
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); await br.close(); process.exit(fails ? 1 : 0);
})();

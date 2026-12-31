// The carts of Machine Parts (js/parts.js, partsCart) in the browser: an Ore Mine, a Quarry, a Harvester and a Crystal Tap that run by
// themselves each send out a cart with their own tool, which stops short of the deposit, comes back with its own load, and is out of sight
// at its building; every picture is there, by day and by night, for all teams; drawing changes nothing in the game.
// Usage: node tools/digcart-e2e.js [outDir]        (outDir: screenshots)
'use strict';
const path = require('node:path'), { chromium } = require('playwright');
const out = process.argv[2] || ''; let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
(async () => {
  const br = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await br.newPage({ viewport: { width: 1400, height: 800 } }), errs = [];
  p.setDefaultTimeout(60000); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && /frame failed|Uncaught/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; window.BOTFALL_BRIEF = true; try { localStorage.setItem('botfall.tutAsked', '1'); } catch (e) { /* */ } });
  await p.goto(process.env.PAGE || 'file://' + path.join(__dirname, '..', 'index.html') + '?relay=ws://127.0.0.1:1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await p.evaluate(() => { Object.assign(UI.menu, { mode: 'versus', shape: 0, shapeRnd: false, biomeRnd: false, biome: 1, seed: 31, titan: 1 }); syncMenu(); startNewGame(); });
  await p.waitForFunction(() => UI.inGame && S && ART['digcart@0-f0'] && ART['digcart-load-crystal'] && ART['digcart-laser-f3']); await p.waitForTimeout(1500);
  const set = await p.evaluate(() => {
    if (UI.briefing) closeBriefing(); UI.paused = true; const L = getE(S.players[0].lander), made = [];
    for (const [ty, r] of [['mine', R_ORE], ['quarry', R_BOULDER], ['harvester', R_STALK], ['tap', R_CRYSTAL]]) {
      const ts = []; for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === r) ts.push(t);
      ts.sort((a, b) => dist2(a % S.W, (a / S.W) | 0, L.x, L.y) - dist2(b % S.W, (b / S.W) | 0, L.x, L.y));
      let b = null;
      for (const t of ts) { for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, 2]]) { const x = (t % S.W) + dx, y = ((t / S.W) | 0) + dy, q = y * S.W + x; if (x < 1 || y < 1 || x >= S.W - 1 || y >= S.H - 1 || S.terrain[q] !== T_GROUND || S.res[q] || S.bAt[q] || !findPath(x, y, t % S.W, (t / S.W) | 0, 0, { who: 0 })) continue; b = addBuilding(0, ty, x, y, true); break; } if (b) break; }
      if (!b) return ty; b.mpT = 290; b.mpOn = 0; b.stock.mparts = 2; made.push(b.id);
    }
    window.CB4 = made; return made;
  });
  check('four buildings stand', Array.isArray(set), set);
  const seen = await p.evaluate(() => {
    const o = {}; for (const id of CB4) o[getE(id).type] = { ph: {}, near: 9, good: '', jump: 0 };
    const last = {};
    for (let k = 0; k < 30 * 60; k++) {
      simStep(SIM_STEP);
      for (const id of CB4) { const b = getE(id), q = o[b.type], c = partsCartAt(b), t = b.mpDig; if (!t) continue; q.ph[t.phase] = 1; if (t.phase === 'back' && t.good) q.good = t.good; if (c && last[id]) q.jump = Math.max(q.jump, Math.sqrt(dist2(c.x, c.y, last[id].x, last[id].y))); last[id] = c && c.out > 0 ? c : null; if (t.phase === 'work') { const n = t.path[t.path.length - 1]; q.near = Math.min(q.near, Math.sqrt(dist2(c.x, c.y, (n % S.W) + 0.5, ((n / S.W) | 0) + 0.5))); q.out = c.out; } }
    }
    return o;
  });
  const want = { mine: 'ore', quarry: 'stone', harvester: 'fiber', tap: 'crystal' };
  for (const k in want) check(`${k}: out, at work and back with ${want[k]}; it stops short of the deposit and never jumps`, seen[k] && seen[k].ph.toNode && seen[k].ph.work && seen[k].ph.back && seen[k].good === want[k] && seen[k].near > 0.35 && seen[k].near < 0.8 && seen[k].out === 1 && seen[k].jump < 0.2, seen[k]);
  // Each in turn, at work and coming back, by day and by night, as each team
  const shots = [];
  for (const [i, k] of Object.keys(want).entries()) for (const ph of ['work', 'back']) {
    const r = await p.evaluate(([i, ph]) => {
      const b = getE(CB4[i]); let n = 0; const mid = () => { const t = b.mpDig; return t && t.phase === ph && (ph === 'work' ? t.timer < t.timer + 1 && partsCartAt(b) : t.good && t.timer < t.walk * 0.6 && t.timer > t.walk * 0.4); };
      b.mpT = 290; b.stock = { mparts: 2 }; while (!mid() && n++ < 4000) simStep(SIM_STEP);
      const c = partsCartAt(b); if (!c) return null; R.cam.x = c.x; R.cam.y = c.y; R.cam.z = 130; const h = hashState(), used = [], D = drawArt; drawArt = (x, art, ...a) => { if (art && /^digcart/.test(art.key || '')) used.push(art.key); return D(x, art, ...a); };
      return new Promise((ok) => setTimeout(() => { drawArt = D; ok({ used: [...new Set(used)], same: hashState() === h }); }, 700));
    }, [i, ph]);
    if (out) await p.screenshot({ path: path.join(out, `cart-${k}-${ph}.png`), clip: { x: 400, y: 150, width: 600, height: 500 } });
    shots.push([k, ph, r]);
  }
  const tool = { mine: 'drill', quarry: 'drum', harvester: 'reaper', tap: 'laser' };
  check('each is drawn with its body, its tool, and its load on the way back; the game stays as it is', shots.every(([k, ph, r]) => r && r.same && r.used.some((u) => /^digcart@0-f/.test(u)) && r.used.some((u) => u.startsWith(`digcart-${tool[k]}-f`)) && r.used.includes('digcart-load-' + want[k]) === (ph === 'back')), shots);
  const teams = await p.evaluate(() => [0, 1, 2, 3, 5, 6].map((t) => { const a = ART[`digcart@${t}-f0`]; if (!a) return ''; const c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d'); g.drawImage(a.img, 0, 0); return [...g.getImageData(60, 26 + 39, 1, 1).data].join(); }));
  check('a different color for every team', new Set(teams).size === 6 && !teams.includes(''), teams);
  const miss = await p.evaluate(async () => { const L = []; for (const n of ['', 'tod/morning/', 'tod/evening/', 'tod/night/']) for (const k of Object.keys(ART_MANIFEST).filter((q) => /^digcart/.test(q))) L.push(`art/${n}bots/${k}.webp`); const r = await Promise.all(L.map((s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(''); i.onerror = () => ok(s); i.src = s; }))); return [L.length, r.filter(Boolean)]; });
  check('every picture is there, at all four times of day', miss[0] === 120 && !miss[1].length, miss);
  check('no errors', !errs.length, errs);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); await br.close(); process.exit(fails ? 1 : 0);
})();

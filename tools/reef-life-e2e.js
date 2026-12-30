// The Sunlit Reef's own animals (js/ocean-reef-life-ui.js), in the real game: node tools/reef-life-e2e.js [folder for pictures]
// They are there and keep out of the domes; the whale shark and the mantas come at high tide and are gone before the
// water is down; dolphins keep your submarine company; an explosion sends them off; the game itself is never touched.
'use strict';
const path = require('node:path'), { chromium } = require('playwright'), PICS = process.argv[2];
let bad = 0; const say = (ok, what, more) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (more ? ': ' + more : '')); };
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const game = async (reef) => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(), errs = []; p.setDefaultTimeout(90000); p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
    await p.goto('file://' + path.join(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
    await p.evaluate((reef) => { UI.menu.shape = SHAPE_PRESETS.findIndex((s) => (reef ? s.reef : s.ocean && !s.ice && !s.reef)); UI.menu.size = 1; UI.menu.seed = 5; UI.menu.murmur = 'off'; document.getElementById('m-new').click(); }, reef);
    await p.waitForFunction(() => S && S.ocean && LIFE.of === S && LIFE.shoals.length > 0 && LIFE.t > 0); await p.evaluate(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) closeBriefing(); }); return { p, errs };
  };
  const A = await game(true), p = A.p, snap = async (name) => { if (PICS) { await p.waitForTimeout(2500); await p.screenshot({ path: `${PICS}/${name}.png` }); } };
  const look = (x, y, z) => p.evaluate(([x, y, z]) => { R.cam.x = x; R.cam.y = y; R.cam.zoom = z; }, [x, y, z]);
  const n = await p.evaluate(() => { UI.paused = true; const L = REEF_LIFE; return Object.fromEntries(['sharks', 'turtles', 'octos', 'jellies', 'clams', 'crabs', 'homes', 'dolphins'].map((k) => [k, L[k].length]).concat([['kinds', new Set(LIFE.shoals.map((G) => G.kind)).size], ['schools', LIFE.shoals.length], ['others', LIFE.sharks.length + LIFE.bigs.length]])); });
  say(n.sharks >= 2 && n.turtles >= 4 && n.octos >= 2 && n.jellies >= 8 && n.clams >= 6 && n.crabs >= 8 && n.homes >= 6 && n.dolphins === 3 && n.kinds >= 6 && !n.others, 'everyone is on the reef', JSON.stringify(n));
  const r = await p.evaluate(() => {
    const L = REEF_LIFE, out = { n: 0, dome: 0, who: {}, whale: 0, manta: 0, lateWhale: 0, lateManta: 0, crabHigh: 0, graze: 0, ms: 0, steps: 0 }, t0 = S.time, before = hashState();
    for (let t = 0; t < 640; t += 0.1) { // (one whole tide)
      S.time = t; LIFE.t += 0.1; const a = performance.now(); reefLifeTick(0.1); out.ms += performance.now() - a; out.steps++; if (out.steps % 10) continue; const T = reefTide();
      for (const k of ['sharks', 'turtles', 'octos', 'jellies', 'dolphins', 'mantas', 'crabs']) for (const o of L[k]) { out.n++; if (LIFE.domes.some((D) => ((o.x - D.x) / D.rx) ** 2 + ((o.y - D.y) / D.ry) ** 2 < 0.94)) { out.dome++; out.who[k] = (out.who[k] || 0) + 1; } if (!(o.x === o.x) || (k !== 'mantas' && reefOut(o) > 1)) out.lost = k; }
      if (L.whale) { out.whale++; if (T.ph === 'low') out.lateWhale++; } if (L.mantas.length) { out.manta++; if (T.ph === 'low') out.lateManta++; } if (T.ph === 'high' && T.lvl > 0.9 && T.left < 100 && L.dry > 0) out.crabHigh++; out.graze += L.turtles.filter((o) => o.graze > 0).length;
    }
    S.time = t0; out.same = before === hashState(); return out;
  });
  say(r.dome <= r.n * 0.01 && !r.lost, 'they keep out of the domes and on the map', `${r.dome} of ${r.n} ${JSON.stringify(r.who)} ${r.lost || ''}`);
  say(r.whale > 60 && !r.lateWhale, 'the whale shark crosses at high tide and is gone by low tide', `${r.whale} s, ${r.lateWhale} s too late`);
  say(r.manta > 60 && r.lateManta < 15, 'manta rays come at high tide', `${r.manta} s, ${r.lateManta} s into low tide`);
  say(r.crabHigh === 0 && r.graze > 300, 'crabs hide from high water, turtles graze', `${r.graze}`);
  say(r.same, 'the game itself is untouched'); say(r.ms / r.steps < 0.4, 'and they cost next to nothing', `${(r.ms / r.steps).toFixed(3)} ms a step`);
  if (PICS) {
    await p.evaluate(() => { S.time = 440; REEF_LIFE.whaleAt = -1; REEF_LIFE.whale = null; REEF_LIFE.mantas = []; for (let t = 0; t < 55; t += 0.1) { S.time = 440 + t; LIFE.t += 0.1; reefLifeTick(0.1); } }); const w = await p.evaluate(() => REEF_LIFE.whale && [REEF_LIFE.whale.x, REEF_LIFE.whale.y]); if (w) { await look(w[0], w[1], 60); await snap('whale'); }
    const m = await p.evaluate(() => REEF_LIFE.mantas[0] && [REEF_LIFE.mantas[0].x, REEF_LIFE.mantas[0].y]); if (m) { await look(m[0], m[1], 60); await snap('manta'); }
  }
  const d = await p.evaluate(() => {
    S.time = 100; const L = REEF_LIFE, D = L.dolphins[0], u = addBot(ME, 'pike', D.x, D.y); let near = 0, n = 0; L.away = 0; LIFE.subs = [u];
    for (let k = 0; k < 900; k++) { LIFE.t += 0.05; reefLifeTick(0.05); if (k > 400) { n++; if (L.dolphins.every((o) => Math.hypot(o.x - u.x, o.y - u.y) < 4.5)) near++; } } return { near: near / n, x: u.x, y: u.y };
  });
  say(d.near > 0.8, 'dolphins keep your submarine company', `${Math.round(d.near * 100)}% of the time`); await look(d.x, d.y, 70); await snap('dolphins');
  const f = await p.evaluate(() => { const L = REEF_LIFE, s = L.sharks[0], c = L.clams[0], x = s.x, y = s.y; reefLifeHear(x, y, 5); reefLifeHear(c.x, c.y, 5); for (let k = 0; k < 60; k++) { LIFE.t += 0.05; reefLifeTick(0.05); } return { off: Math.hypot(s.x - x, s.y - y), shut: c.shut, cx: c.x, cy: c.y }; });
  say(f.off > 1.2 && f.shut > 0.9, 'an explosion sends a shark off and shuts a clam', `${f.off.toFixed(1)} tiles, ${f.shut.toFixed(2)}`);
  await p.evaluate(() => setGfxStep('saver')); await p.waitForTimeout(900); say(await p.evaluate(() => !LIFE.shoals.length && !LIFE.k), 'none on Saver'); await snap('saver');
  say(!A.errs.length, 'no errors', A.errs.slice(0, 2).join(' | '));
  await b.close(); console.log(bad ? `${bad} FAILED` : 'All passed'); process.exit(bad ? 1 : 0);
})();

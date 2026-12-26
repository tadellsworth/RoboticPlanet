// Under the Ice's own animals (js/ocean-ice-life-ui.js), in the real game: node tools/ice-life-e2e.js
// They are there, keep to open water, and the seals come up in the daylight; they never touch the game itself; an
// explosion sends them off; none on Saver, and none on The Grey Sound.
'use strict';
const path = require('node:path'), { chromium } = require('playwright');
const PAGE = 'file://' + path.join(__dirname, '..', 'index.html');
let bad = 0; const say = (ok, what, more) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + what + (more ? ': ' + more : '')); };
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const game = async (find) => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(), errs = []; p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
    await p.goto(PAGE, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
    await p.evaluate((find) => { UI.menu.shape = SHAPE_PRESETS.findIndex((s) => (find === 'ice' ? s.ice : s.ocean && !s.ice)); UI.menu.size = 1; UI.menu.seed = 5; UI.menu.murmur = 'off'; }, find);
    await p.click('#m-new'); await p.waitForFunction(() => S && S.ocean && typeof LIFE !== 'undefined' && LIFE.shoals.length > 0 && LIFE.t > 0);
    await p.evaluate(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) closeBriefing(); });
    return { p, errs };
  };
  const [A, B] = await Promise.all([game('ice'), game('sea')]);
  const n = await A.p.evaluate(() => [ICE_LIFE.of === S, ICE_LIFE.seals.length, ICE_LIFE.jellies.length]);
  say(n[0] && n[1] >= 2 && n[2] >= 6, 'seals and jellyfish on Under the Ice', `${n[1]} and ${n[2]}`);
  const r = await A.p.evaluate(() => {
    S.speed = 0; const before = hashState(), up = new Set(), out = { inRock: 0, far: 0, n: 0, day: 0, ups: 0, jellyDay: 0 }, L = ICE_LIFE; let ms = 0;
    for (let k = 0; k < 180 * 20; k++) { // (three minutes of theirs)
      LIFE.t += 0.05; const t0 = performance.now(); iceLifeTick(0.05); ms += performance.now() - t0; if (k % 10) continue;
      for (const o of L.seals.concat(L.jellies)) { out.n++; const i = Math.floor(o.x), j = Math.floor(o.y); if (!inMap(i, j) || S.terrain[tIdx(i, j)] !== T_GROUND || S.cave[tIdx(i, j)] || LIFE.domes.some((D) => ((o.x - D.x) / D.rx) ** 2 + ((o.y - D.y) / D.ry) ** 2 < 1)) { out.inRock++; const q = (L.seals.includes(o) ? 'seal' : 'jelly') + (o.scare ? ' scared' : '') + (o.float > 0 ? ' floating' : ''), e = (S.cave[tIdx(i, j)] ? 'cave' : S.terrain[tIdx(i, j)] === T_ROCK ? 'rock' : 'dome'); (out.who = out.who || {})[q + ' ' + e] = (out.who[q + ' ' + e] || 0) + 1; } }
      for (const o of L.jellies) if (iceDay(tIdx(Math.floor(o.x), Math.floor(o.y)))) out.jellyDay++;
      for (const o of L.seals) if (o.up > 0.6) { up.add(o); out.ups++; if (iceDay(tIdx(Math.floor(o.x), Math.floor(o.y)))) out.day++; }
    }
    out.up = up.size; out.of = L.seals.length; out.ms = ms / 3600; out.same = before === hashState();
    const s = L.seals[0], j = L.jellies[0]; iceLifeHear(s.x, s.y, 4); iceLifeHear(j.x, j.y, 4); const x = s.x, y = s.y; out.dim = j.dim; for (let k = 0; k < 60; k++) { LIFE.t += 0.05; iceLifeTick(0.05); } out.off = Math.hypot(s.x - x, s.y - y);
    return out;
  });
  say(r.inRock <= r.n * 0.01, 'they keep out of the rock, the ice walls and the domes', `${r.inRock} of ${r.n} places looked at were not ${JSON.stringify(r.who || '')}`);
  say(r.up === r.of && r.day >= r.ups * 0.95, 'every seal comes up to breathe, in the daylight', `${r.up} of ${r.of}, ${r.day} of ${r.ups}`);
  say(r.jellyDay <= r.n * 0.1, 'jellyfish keep to the dark', `${r.jellyDay} times in daylight`);
  say(r.same, 'the game itself is untouched');
  say(r.off > 1.6 && r.dim > 0, 'an explosion sends a seal off and dims a jellyfish', `${r.off.toFixed(1)} tiles in 3 s`);
  say(r.ms < 0.25, 'and they cost next to nothing', `${r.ms.toFixed(3)} ms a step`);
  await A.p.evaluate(() => { S.speed = 1; setGfxStep('saver'); });
  await A.p.waitForFunction(() => gfxStep() === 'saver' && LIFE.k === 0 && ![...SEA_BED.shine].some(([k, l]) => String(k).startsWith('jelly') && R.time - l.t < 0.5), null, { timeout: 15000 }).then(() => say(true, 'none on Saver graphics'), () => say(false, 'none on Saver graphics'));
  const g = await B.p.evaluate(() => [ICE_LIFE.of === S, lifeHunters() === LIFE.sharks]); say(!g[0] && g[1], 'none on The Grey Sound');
  say(!A.errs.length && !B.errs.length, 'no page errors', A.errs.concat(B.errs).slice(0, 2).join(' | '));
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message.slice(0, 500)); process.exit(1); });

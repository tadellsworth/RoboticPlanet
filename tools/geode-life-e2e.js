// The Geode's own animals (js/geode-life-ui.js), in the real game: node tools/geode-life-e2e.js
// They are there; the moths keep to the beams and the crabs to open floor; they never touch the game itself; a beam turned
// away takes the moths with it; an explosion sends both off, a robot the crabs; none on Saver, and none on The Giant Forest.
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
    await p.evaluate((find) => { UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s[find]); UI.menu.size = 1; UI.menu.seed = 5; UI.menu.murmur = 'off'; }, find);
    await p.click('#m-new'); await p.waitForFunction((find) => S && S[find] && UI.inGame && R.time > 1, find);
    await p.evaluate(() => { const g = document.getElementById('briefing'); if (g && !g.hidden) closeBriefing(); });
    return { p, errs };
  };
  const [A, B] = await Promise.all([game('geode'), game('forest')]);
  await A.p.waitForFunction(() => GEM_LIFE.of === S && GEM_LIFE.t > 0 && gemPic('life-moth') && gemPic('life-walk') && gemPic('life-eat') && gemPic('life-moth-shade') && gemPic('life-walk-shade') && gemPic('life-eat-shade'));
  const n = await A.p.evaluate(() => [GEM_LIFE.moths.length, GEM_LIFE.crabs.length]);
  say(n[0] >= 15 && n[1] >= 8, 'moths and crabs on The Geode, and their pictures', `${n[0]} and ${n[1]}`);
  const r = await A.p.evaluate(() => {
    UI.paused = true; const L = GEM_LIFE; LIFE.seed = 7; L.of = null; gemLifeStart(1); // (the same every time)
    const before = hashState(), out = { rock: 0, n: 0, lit: 0, m: 0, sat: 0, ate: 0, walked: 0, side: 0, sides: 0, stuck: 0, behind: 0, eats: 0 }; let ms = 0;
    const step = (s) => { const beams = gemLifeBeams(); for (let k = 0; k < s * 20; k++) { const t0 = performance.now(); L.t += 0.05; gemLifeFood(); gemLifeLands(beams); gemSwarms(0.05, beams); for (const o of L.moths) gemMoth(o, 0.05); for (const o of L.crabs) gemCrab(o, 0.05); ms += performance.now() - t0; if (step.each) step.each(k); } };
    const was = L.crabs.map((o) => [o.x, o.y]), far = was.map(() => 0), sat = new Set(), last = was.map((p) => [...p]);
    step.each = (k) => {
      L.crabs.forEach((o, i) => { const dx = o.x - last[i][0], dy = o.y - last[i][1], d = Math.hypot(dx, dy); if (d > 0.008) { out.sides++; if (Math.abs(Math.cos(o.a) * dx + Math.sin(o.a) * dy) < d * 0.6) out.side++; } far[i] += d; last[i] = [o.x, o.y]; });
      if (k % 10) return;
      for (const o of L.crabs) { out.n++; if (!gemLifeOpen(o.x, o.y)) out.rock++; if (o.wait > 0) { out.eats++; if (gemLifeBehind(o.x, o.y)) out.behind++; } }
      for (const o of L.moths) { out.m++; if (o.sit > 0) sat.add(o); if (GEM_V.list.some((q) => gemLifeOff(q, o.x, o.y)[0] < 2.6)) out.lit++; }
    };
    step(180); // (three minutes of theirs)
    out.ms = ms / 3600; out.sat = sat.size; out.stay = far.filter((d) => d < 0.5).length; out.same = before === hashState();
    // An explosion beside a moth and a crab.
    step.each = null; const run = (o) => { const x = o.x, y = o.y, f = { type: 'boom', x: x + 0.5, y, t: 0, life: 1, r: 1, seed: 3 }; S.fx.push(f); gemLifeHear(); S.fx.pop(); step(2); return Math.hypot(o.x - x, o.y - y); };
    out.moth = run(L.moths.find((o) => !(o.sit > 0))); out.crab = run(L.crabs[0]);
    // A robot walks up to a crab.
    step(12); const c = L.crabs[1], u = { x: c.x + 0.5, y: c.y, type: 'worker' }; S.bots.push(u); const x = c.x, y = c.y; step(2); S.bots.pop(); out.shy = Math.hypot(c.x - x, c.y - y);
    // A heap by the south's base has blown up (as this screen would see it): crabs come to eat there.
    LIFE.seed = 11; const G = S.geode, h = 4, [hx, hy] = G.burst[h], n0 = G.n; L.crabs.slice(0, 3).forEach((o, i) => { Object.assign(o, { x: hx - 4 - i, y: hy + 1.5 + i, to: null, via: null, spot: null, go: null, scare: 0, wait: 20 }); }); G.open[h] = 1; G.n++; let most = 0, at = 0; const by = () => L.crabs.filter((o) => o.wait > 0 && Math.hypot(o.x - hx, o.y - hy) < 2.2).length; for (let k = 0; k < 90; k++) { step(1); if (by() > most) { most = by(); at = k; } } out.come = most; const E = L.crabs.filter((o) => o.wait > 0); out.close = E.filter((o, i) => E.some((q, j) => j > i && Math.hypot(q.x - o.x, q.y - o.y) < 0.6)).length; out.when = at; out.in = L.crabs.filter((o) => !gemLifeOpen(o.x, o.y)).length; G.open[h] = 0; G.n = n0;
    out.same2 = before === hashState(); return out;
  });
  say(r.rock === 0, 'the crabs keep to open floor', `${r.rock} of ${r.n} places looked at were not`); say(r.behind <= r.eats * 0.02, 'and out from behind the crystals to eat', `${r.behind} of ${r.eats}`);
  say(r.side >= r.sides * 0.85, 'they walk sideways', `${r.side} of ${r.sides} steps`); say(r.stay === 0, 'and all of them get about', `${r.stay} stayed where they were`);
  say(r.lit >= r.m * 0.85, 'the moths keep to the beams', `${r.lit} of ${r.m}`); say(r.sat >= 3, 'some settle on a crystal', String(r.sat));
  say(r.moth > 1 && r.crab > 1, 'an explosion sends both off', `${r.moth.toFixed(1)} and ${r.crab.toFixed(1)} tiles in 2 s`); say(r.shy > 0.3, 'a crab gets out of a robot\'s way', `${r.shy.toFixed(1)} tiles`);
  say(r.close === 0, 'they eat side by side, not on top of each other', String(r.close)); say(r.come === 3 && r.in === 0, 'crabs come to eat where a heap has blown up', `${r.come} there after ${r.when} s`);
  say(r.same && r.same2, 'the game itself is untouched'); say(r.ms < 0.25, 'and they cost next to nothing', `${r.ms.toFixed(3)} ms a step`);
  // The first crystal of the south's three turned away: the beams behind it go out, and the moths leave them.
  const t = await A.p.evaluate(async () => {
    UI.paused = false; const L = GEM_LIFE, k = 0, G = S.geode, b = GEM_V.list.find((q) => q.from === k), W = L.swarms[0]; W.x = (b.x + b.x1) / 2; W.y = (b.y + b.y1) / 2; W.till = L.t + 500; const s = [W.x, W.y];
    G.a[k] = 2; G.n++; const t0 = performance.now(); while (performance.now() - t0 < 20000 && Math.hypot(W.x - s[0], W.y - s[1]) < 0.5) await new Promise((q) => setTimeout(q, 200));
    return { moved: Math.hypot(W.x - s[0], W.y - s[1]), lit: gemLifeBeams().some((q) => gemLifeOff(q, W.x, W.y)[0] < 1) };
  });
  say(t.moved > 0.5 && t.lit, 'when a beam goes out its moths make for another', `${t.moved.toFixed(1)} tiles away, lit: ${t.lit}`);
  await A.p.evaluate(() => setGfxStep('saver'));
  await A.p.waitForFunction(() => gfxStep() === 'saver' && GEM_LIFE.k === 0 && !GEM_LIFE.moths.length && !GEM_LIFE.crabs.length, null, { timeout: 15000 }).then(() => say(true, 'none on Saver graphics'), () => say(false, 'none on Saver graphics'));
  say(await B.p.evaluate(() => GEM_LIFE.of !== S), 'none on The Giant Forest');
  say(!A.errs.length && !B.errs.length, 'no page errors', A.errs.concat(B.errs).slice(0, 2).join(' | '));
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message.slice(0, 500)); process.exit(1); });

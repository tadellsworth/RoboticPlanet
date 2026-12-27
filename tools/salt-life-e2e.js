// The Salt Mirror's own animals (js/salt-life-ui.js), in the real game: node tools/salt-life-e2e.js
// They are there; the flamingos keep to shallow water and the shrimp to the brine; they never touch the game itself; a robot within
// 5 tiles sends a flock up, a hidden one too, and one farther off doesn't; so does an explosion; they come down clear of robots; with
// a robot at every place they leave the map, and come back; none on Saver, and none on The Geode. Their voices are ready before they are
// needed, a little work at a time, all about as loud, and a flock that goes up is heard.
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
  const [A, B] = await Promise.all([game('salt'), game('geode')]);
  await A.p.waitForFunction(() => SALT_LIFE.of === S && SALT_LIFE.t > 0 && ['life-stand', 'life-stand-far', 'life-go', 'life-go-far', 'life-fly', 'life-shade', 'life-shrimp', 'life-shrimp-shade'].every((n) => saltPic(n)));
  const n = await A.p.evaluate(() => [SALT_LIFE.flocks.length, SALT_LIFE.birds.length, SALT_LIFE.shrimp.length]);
  say(n[0] >= 3 && n[1] >= 15 && n[2] >= 6, 'flamingos and shrimp on The Salt Mirror, and their pictures', `${n[1]} in ${n[0]} flocks, and ${n[2]}`);
  await A.p.waitForFunction(() => FLAMINGO.wait.length === FLAMINGO.keep, null, { timeout: 25000 }).then(() => say(true, 'two takeoffs are ready to be heard'), () => say(false, 'two takeoffs are ready to be heard'));
  const v = await A.p.evaluate(() => {
    UI.paused = true; const F = FLAMINGO, ms = [], loud = [], all = []; let top = 0, odd = 0;
    for (const s of F.seeds) { const w = flamingoFlock(s); let q; do { const t = performance.now(); q = w.next(); ms.push(performance.now() - t); } while (!q.done); let e = 0; for (const x of q.value) { e += x * x; top = Math.max(top, Math.abs(x)); if (!Number.isFinite(x)) odd++; } loud.push(Math.sqrt(e / q.value.length)); all.push(q.value); }
    ms.sort((a, b) => a - b); const again = F.wait[0].every((x, k) => x === all[0][k]), G = SALT_LIFE.flocks[0], next = F.wait[0]; AUDIO.last.flamingos = -9; centerOn(G.birds[0].x, G.birds[0].y); const on = sfxReady(); saltFlockScare(G, G.birds[0].x - 3, G.birds[0].y);
    return { n: all.length, piece: ms[Math.floor(ms.length * 0.95)], top, odd, even: Math.max(...loud) / Math.min(...loud), again, on, heard: F.last === next };
  });
  say(v.odd === 0 && v.top < 1 && v.even < 1.45, `${v.n} takeoffs, none too loud and all about as loud`, `peak ${v.top.toFixed(2)}, the loudest ${v.even.toFixed(2)} times the softest`); say(v.again, 'and a takeoff is the same every time it is made');
  say(v.piece < 12, 'made in short pieces between frames', `19 in 20 under ${v.piece.toFixed(1)} ms`); say(v.on && v.heard, 'a flock that goes up is heard');
  const r = await A.p.evaluate(() => {
    UI.paused = true; const L = SALT_LIFE, again = () => { LIFE.seed = 7; L.of = null; L.t = L.look = 0; saltLifeStart(1); }; again();
    const twin = L.places.filter(([x, y]) => L.places.some(([u, v]) => Math.abs(u - (S.W - x)) < 0.01 && Math.abs(v - (S.H - y)) < 0.01)).length, places = L.places.map(String).join(' ');
    const before = hashState(), out = { twin, places: L.places.length, dry: 0, wet: 0, jump: 0, top: 0, on: 0, out: 0, in: 0, up: 0, did: new Set() }; let ms = 0, n = 0;
    const step = (s, each) => { for (let k = 0; k < s * 20; k++) { const was = L.birds.map((o) => [o.x, o.y, o.F.st]), t0 = performance.now(); saltLifeStep(0.05); ms += performance.now() - t0; n++; L.birds.forEach((o, i) => { const d = Math.hypot(o.x - was[i][0], o.y - was[i][1]); if (was[i][2] === 'gone' || o.F.st === 'gone') return; out.top = Math.max(out.top, d); if (d > 0.27) out.jump++; }); // (one off the map comes back at another edge)
      if (each && each()) break; } };
    step(180, () => { // (three minutes of theirs, with nobody near)
      for (const F of L.flocks) if (F.st !== 'stand') out.up++;
      for (const o of L.birds) { out.did.add(o.st); if (o.h > 0) continue; out.wet++; if (!saltLifeWater(o.x, o.y)) out.dry++; for (const c of o.F.birds) if (c !== o && c.h === 0 && Math.hypot(c.x - o.x, (c.y - o.y) * 1.6) < 0.45) out.on++; }
      for (const o of L.shrimp) { out.in++; if (!saltShrimpIn(o.x, o.y, 0.2)) out.out++; }
    });
    out.did = [...out.did];
    // A hidden robot of the rival's walks up: nothing at 6 tiles, all of them up within 5.
    const F = L.flocks[0], u = addBot(1, 'warbot', 3, 3), S0 = S.bots.length; S.bots.splice(S.bots.indexOf(u), 1); u.inside = 0; u.kh = 1;
    const by = (d) => { let x = 1e9, y = 0; for (const o of F.birds) if (o.x < x) { x = o.x; y = o.y; } u.x = x - d; u.y = y; }, with1 = (fn) => { S.bots.push(u); try { fn(); } finally { S.bots.splice(S.bots.indexOf(u), 1); } };
    by(6.2); with1(() => step(2)); out.far = F.st; by(4.6); let t = 0; with1(() => step(6, () => { t += 0.05; return F.birds.every((o) => o.h > 0.3); })); out.st = F.st; out.t = t; out.all = F.birds.every((o) => o.h > 0.3); const from = [u.x, u.y];
    t = 0; with1(() => step(120, () => { t += 0.05; return F.st === 'stand'; })); out.down = F.st; out.after = t; out.away = Math.min(...F.birds.map((o) => Math.hypot(o.x - from[0], o.y - from[1]))); out.home = F.birds.every((o) => o.h === 0 && saltLifeWater(o.x, o.y));
    // An explosion near a flock, and near a shrimp.
    const boom = (x, y) => { const f = { type: 'boom', x, y, t: 0, life: 1, r: 1, seed: 3 }; S.fx.push(f); saltLifeHear(); S.fx.pop(); }, G = L.flocks[1]; boom(G.birds[0].x + 3, G.birds[0].y); out.boom = G.st;
    const q = L.shrimp.find((o) => o.T.length > 3), x = q.x, y = q.y; boom(x + 0.6, y); let d = 0; step(1.5, () => { d = Math.max(d, Math.hypot(q.x - x, q.y - y)); }); out.dart = d;
    // A robot at every place: off the map. Then nobody: back.
    again(); const all = L.places.map(([x, y]) => ({ x, y, type: 'warbot', owner: 1 })); S.bots.push(...all); t = 0; step(90, () => { t += 0.05; return L.flocks.every((f) => f.st === 'gone'); }); out.gone = L.flocks.map((f) => f.st).join(); out.goneT = t;
    S.bots.splice(S.bots.length - all.length, all.length); t = 0; step(200, () => { t += 0.05; return L.flocks.every((f) => f.st === 'stand'); }); out.back = L.flocks.map((f) => f.st).join(); out.backT = t;
    again(); out.same2 = L.places.map(String).join(' ') === places; S.nextId = u.id; out.ms = ms / n; out.before = before; out.now = hashState(); return out;
  });
  say(r.places >= 6 && r.twin === r.places, 'their places are the same for both colonies', `${r.twin} of ${r.places} have a twin`); say(r.same2, 'and the same every time');
  say(r.dry === 0, 'the flamingos stand in shallow water', `${r.dry} of ${r.wet} times not`); say(r.on <= r.wet * 0.002, 'not in each other', `${r.on} of ${r.wet}`); say(r.up === 0, 'and stay while nobody comes');
  say(['look', 'down', 'feed', 'walk', 'wade', 'rest', 'turn'].every((s) => r.did.includes(s)), 'they look, feed, walk, wade, sleep and turn', r.did.join(' ')); say(r.out === 0, 'the shrimp stay in the brine', `${r.out} of ${r.in} times not`);
  say(r.far === 'stand', 'a robot 6 tiles away leaves them be'); say(r.st === 'fly' && r.all, 'a hidden one within 5 tiles sends the whole flock up', `all in the air after ${r.t.toFixed(1)} s`);
  say(r.down === 'stand' && r.home && r.away > 7, 'they come down somewhere else, on water', `${r.away.toFixed(1)} tiles from it, after ${r.after.toFixed(0)} s`);
  say(r.boom === 'fly' && r.dart > 0.4, 'an explosion sends both off', `a shrimp ${r.dart.toFixed(1)} tiles`);
  say(/^(gone,?)+$/.test(r.gone), 'with a robot at every place they leave the map', `after ${r.goneT.toFixed(0)} s: ${r.gone}`); say(/^(stand,?)+$/.test(r.back), 'and come back when the robots have gone', `after ${r.backT.toFixed(0)} s: ${r.back}`);
  say(r.jump === 0, 'no bird jumps from one spot to another', `the most in a step ${r.top.toFixed(2)} tiles`);
  say(r.ms < 0.25, 'and they cost next to nothing', `${r.ms.toFixed(3)} ms a step`);
  // The game itself, with them on the screen and without.
  const same = await A.p.evaluate(() => { const h = hashState(); for (let k = 0; k < 100; k++) saltLifeStep(0.05); saltFlockScare(SALT_LIFE.flocks[0], 5, 5); for (let k = 0; k < 100; k++) saltLifeStep(0.05); return h === hashState(); }); say(same, 'the game itself is untouched');
  // Drawn flying, landing and on the water, by day and by night, without an error.
  const drew = await A.p.evaluate(async () => { UI.paused = true; const L = SALT_LIFE, F = L.flocks[0], wait = () => new Promise((q) => setTimeout(q, 150)); let k = 0; for (const m of ['day', 'night']) { TOD.mode = m; saltFlockScare(F, F.x - 3, F.y); for (let q = 0; q < 30; q++) { for (let s = 0; s < 12; s++) saltLifeStep(0.05); R.cam.z = q % 2 ? 60 : 24; centerOn(F.x, F.y); await wait(); k++; } } return k; }); say(drew === 60 && !A.errs.length, 'drawn by day and by night', A.errs.slice(0, 2).join(' | '));
  await A.p.evaluate(() => setGfxStep('saver'));
  await A.p.waitForFunction(() => gfxStep() === 'saver' && SALT_LIFE.k === 0 && !SALT_LIFE.birds.length && !SALT_LIFE.shrimp.length, null, { timeout: 15000 }).then(() => say(true, 'none on Saver graphics'), () => say(false, 'none on Saver graphics'));
  say(await B.p.evaluate(() => SALT_LIFE.of !== S), 'none on The Geode');
  say(!A.errs.length && !B.errs.length, 'no page errors', A.errs.concat(B.errs).slice(0, 2).join(' | '));
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message.slice(0, 500)); process.exit(1); });

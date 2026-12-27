// The Ring eclipse (ECLIPSE in js/defs.js, eclTick and friends in js/sim.js), the owner's spec of Dec 12 2026: its clock
// from the seed (from 15 minutes, every 20 to 25), only at midday and never near dusk or night (it waits), only with
// Planetary events and its own switch on a map under the sky, the 30-second warning, 60 seconds of dark (Bio Farms' crops
// stop growing, the Murmur's night rules), one small pack for every colony alike out of its nearest nest with the Murmur
// on, and a save that loads with the same hash and plays on in step. Run: node tools/ring-eclipse-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam'];
const script = new vm.Script(modules.map((m) => fs.readFileSync(path.join(ROOT, 'js', m + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  vm.runInContext('globalThis.runFor = (s) => { const T = S.time + s; while (S.time < T && S.winner < 0) simStep(SIM_STEP); }; globalThis.toWarn = () => { S.ecl.next = S.time; while (!(S.ecl.t1 > 0) && S.winner < 0) simStep(SIM_STEP); };', c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
const J = (c, code) => JSON.parse(run(c, `return JSON.stringify((() => { ${code} })());`));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const shapeOf = (c, name) => run(c, `return SHAPE_PRESETS.findIndex((p) => p.name === ${JSON.stringify(name)});`);
const START = (seed, extra = '') => `newGame({ shape: 0, seed: ${seed}, players: 2, mode: 'versus', difficulty: 'normal', events: true, murmur: 'active'${extra} });`;

// 1. The clock, and where it comes: only at midday.
{
  const a = mk(), b = mk(), c = mk();
  run(a, START(11)); run(b, START(11)); run(c, START(12));
  const t = (x) => J(x, 'return [S.ecl.next, eclGap(1), eclGap(2), eclGap(3)];');
  const ta = t(a), tb = t(b), tc = t(c);
  check('timing: the same seed, the same clock', JSON.stringify(ta) === JSON.stringify(tb));
  check('timing: the first due from 15 minutes', [ta[0], tc[0]].every((v) => v >= 900 && v <= 960), [ta[0], tc[0]]);
  check('timing: gaps of 20 to 25 minutes', [...ta.slice(1), ...tc.slice(1)].every((g) => g >= 1200 && g <= 1500), [ta, tc]);
  const fit = J(a, `const out = []; for (let t = 0; t < 3 * TOD_LEN; t += 7) { const f = eclFit(t), names = [];
      for (let s = f - 30; s <= f + ECLIPSE.dur + 30; s += 5) names.push(todNameAt(s));
      out.push({ t, f, ok: f >= t && f - t < TOD_LEN && names.every((n) => n === 'day') && !murmurNight(f) && !murmurNight(f + ECLIPSE.dur) }); }
    return out.filter((o) => !o.ok);`);
  check('it only comes at midday, the dark and half a minute round it in full day (else it waits)', fit.length === 0, fit.slice(0, 3));
  const off = mk(); run(off, START(11, ', eclipse: false'));
  const noEv = mk(); run(noEv, `newGame({ shape: 0, seed: 11, players: 2, mode: 'versus', murmur: 'off' });`);
  const hollow = mk(); run(hollow, `newGame({ shape: ${shapeOf(hollow, 'The Hollow')}, seed: 11, players: 2, mode: 'versus', events: true });`);
  const ring = mk(); run(ring, `newGame({ shape: ${shapeOf(ring, 'The Ring')}, seed: 11, players: 2, mode: 'versus', events: true });`);
  check('only with Planetary events and its switch on, under the sky (not the Hollow, not open space)',
    !run(off, 'return !!S.ecl;') && !run(noEv, 'return !!S.ecl;') && !run(hollow, 'return !!S.ecl;') && !run(ring, 'return !!S.ecl;'));
}

// 2. The warning, the dark, the crops, the packs, the light again.
{
  const c = mk();
  run(c, START(21) + 'S.players[1].ai = false; runFor(60); toWarn();');
  const w = J(c, 'return { t: S.time, t0: S.ecl.t0, t1: S.ecl.t1, msg: S.msgs.some((m) => /Shadow of the Ring/.test(m.text) && Number.isFinite(m.x)) };');
  check('the warning half a minute ahead, with a place to jump to', w.msg && w.t0 - w.t >= 29 && w.t0 - w.t <= 31 && w.t1 - w.t0 === 60, w);
  // A crop tile, half grown, to watch.
  run(c, `const L = getE(S.players[0].lander); let t = -1;
    for (let d = 3; d < 20 && t < 0; d++) for (let j = L.y - d; j <= L.y + d && t < 0; j++) for (let i = L.x - d; i <= L.x + d && t < 0; i++) { const u = tIdx(i, j); if (inMap(i, j) && S.terrain[u] === T_GROUND && !S.res[u] && !S.bAt[u] && !S.road[u]) t = u; }
    S.res[t] = R_CROP; S.amt[t] = 1; S.grow[t] = 0.3; globalThis.CROP = t;`);
  run(c, 'runFor(S.ecl.t0 - S.time + 2);');
  // (cityNight goes by the hour where a building stands: night moves across the map, localT.)
  const d = J(c, `return { dark: eclDark(), g: S.grow[CROP], packs: S.ecl.pack.length, owners: S.ecl.pack.map((id) => getE(id)).filter(Boolean).map((u) => u.task && u.task.x),
    msg: S.msgs.some((m) => /The Ring is blocking the sun/.test(m.text)), stir: S.msgs.some((m) => /attacking during the Ring's shadow/.test(m.text) && Number.isFinite(m.x)), city: cityNight(getE(S.players[0].lander)) };`);
  check('night at midday', d.dark && d.msg && d.city, d);
  check('a small pack for each colony alike (2 or 3 each), with a message where', d.packs >= 4 && d.packs <= 6 && d.packs % 2 === 0 && d.stir, d);
  run(c, 'runFor(30);');
  const g2 = run(c, 'return S.grow[CROP];');
  check('Bio Farms\' crops stop growing in the dark', g2 === d.g, [d.g, g2]);
  run(c, 'runFor(S.ecl.t1 - S.time + 1);');
  const e = J(c, `return { dark: eclDark(), pack: S.ecl.pack.length, msg: S.msgs.some((m) => /shadow has passed/.test(m.text)), g0: S.grow[CROP] };`);
  run(c, 'runFor(10);');
  check('the light comes back, the packs go home, the crops grow on', !e.dark && e.pack === 0 && e.msg && run(c, 'return S.grow[CROP];') > e.g0, e);
  // Without the Murmur: the dark, but no pack.
  const q = mk();
  run(q, START(22, ", murmur: 'off'").replace("murmur: 'active', murmur: 'off'", "murmur: 'off'") + 'runFor(30); toWarn(); runFor(S.ecl.t0 - S.time + 2);');
  check('without the Murmur, no pack', run(q, 'return eclDark() && S.ecl.pack.length === 0;'));
}

// 3. A save: the same hash on load, in step through the dark.
{
  const a = mk();
  run(a, `newGame({ shape: 0, seed: 41, players: 2, mode: 'versus', difficulty: 'normal', events: true, murmur: 'active', humans: [] }); runFor(400); toWarn(); runFor(S.ecl.t0 - S.time + 5);`);
  const json = run(a, 'return serializeGame();');
  const b = mk(); b.SAVE = json; run(b, 'deserializeGame(SAVE);');
  check('save: the same hash on load', run(a, 'return hashState();') === run(b, 'return hashState();'));
  run(a, 'runFor(90);'); run(b, 'runFor(90);');
  check('save: in step through the dark and after', run(a, 'return hashState();') === run(b, 'return hashState();'));
  const old = mk(); old.SAVE = (() => { const o = JSON.parse(json); delete o.ecl; return JSON.stringify(o); })();
  run(old, 'deserializeGame(SAVE); runFor(30);');
  check('an older save without it loads and plays', run(old, 'return S.time > 0 && !S.ecl;'));
  const bad = mk(); bad.SAVE = (() => { const o = JSON.parse(json); o.ecl = { next: 1, n: 'x' }; return JSON.stringify(o); })();
  let threw = false; try { run(bad, 'checkSave(JSON.parse(SAVE));'); } catch (e) { threw = true; }
  check('a damaged one is refused', threw);
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

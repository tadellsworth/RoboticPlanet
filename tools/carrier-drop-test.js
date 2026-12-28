// The Carrier drop (CARRIER_DROP in js/defs.js, cdTick and friends in js/sim.js), the owner's spec of Dec 12 2026: its
// clock from the seed, only with Planetary events and its own switch on a map with a surface, a fair spot (as far on foot
// from every Command Base, never in a base or on a building) on maps for two, three and four, who takes it (any robot of
// a colony, not with an armed enemy close), the goods to the taker's nearest storage, the rival racing for it, and a save
// that loads with the same hash and plays on in step. Run: node tools/carrier-drop-test.js   (about two minutes)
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
  vm.runInContext('globalThis.runFor = (s) => { const T = S.time + s; while (S.time < T && S.winner < 0) simStep(SIM_STEP); };', c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
const J = (c, code) => JSON.parse(run(c, `return JSON.stringify((() => { ${code} })());`));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const shapeOf = (c, name) => run(c, `return SHAPE_PRESETS.findIndex((p) => p.name === ${JSON.stringify(name)});`);
const START = (shape, seed, extra = '') => `newGame({ shape: ${shape}, seed: ${seed}, players: 2, mode: 'versus', difficulty: 'normal', events: true, murmur: 'off'${extra} });`;

// 1. The clock: from the seed, the first at about 18 minutes, then every 20 to 25; off without the switch, Planetary
//    events or a surface.
{
  const a = mk(), b = mk(), c = mk();
  run(a, START(0, 11)); run(b, START(0, 11)); run(c, START(0, 12));
  const t = (x) => J(x, 'return [S.cd.next, cdGap(1), cdGap(2), cdGap(3)];');
  const ta = t(a), tb = t(b), tc = t(c);
  check('timing: the same seed, the same clock', JSON.stringify(ta) === JSON.stringify(tb), [ta, tb]);
  check('timing: the first at about 18 minutes', [ta[0], tc[0]].every((v) => v >= 1050 && v <= 1110), [ta[0], tc[0]]);
  check('timing: gaps of 20 to 25 minutes', [...ta.slice(1), ...tc.slice(1)].every((g) => g >= 1200 && g <= 1500), [ta, tc]);
  check('timing: another seed, another clock', JSON.stringify(ta) !== JSON.stringify(tc));
  const off = mk(); run(off, START(0, 11, ', carrierDrop: false'));
  const noEv = mk(); run(noEv, `newGame({ shape: 0, seed: 11, players: 2, mode: 'versus', murmur: 'off' });`);
  const ring = mk(); run(ring, START(shapeOf(ring, 'The Ring'), 11));
  const hollow = mk(); run(hollow, START(shapeOf(hollow, 'The Hollow'), 11));
  check('only with Planetary events and the switch on, never in open space or the Hollow',
    !run(off, 'return !!S.cd;') && !run(noEv, 'return !!S.cd;') && !run(ring, 'return !!S.cd;') && !run(hollow, 'return !!S.cd;'));
}

// 2. Fair ground: as far on foot from every Command Base, out of every base, on open ground, on many maps and counts.
{
  const cases = [['Standard', 2, 3], ['Standard', 2, 9], ['Long haul', 2, 4], ['The Narrows', 2, 5], ['The Vale', 2, 5], ['Crossroads', 4, 6], ['Standard', 3, 7],
['Volcano', 2, 2], ['The Dam', 2, 10], ['River delta', 2, 11], ['Grand Canyon', 2, 12], ['Hollowgate', 2, 13], ['Islands', 2, 14]];
  for (const [map, players, seed] of cases) {
    const c = mk();
    run(c, `newGame({ shape: ${shapeOf(c, map)}, seed: ${seed}, players: ${players}, mode: 'versus', difficulty: 'normal', events: true, murmur: 'active' }); S.cd.next = 200; runFor(170);`);
    const r = J(c, `const p = S.cd.pod; if (!p) return null;
      const Ls = S.players.filter((P) => !P.absent && !isWild(P.id)).map((P) => getE(P.lander));
      const t = tIdx(p.x, p.y), foot = Ls.map((L) => cdWalk(L)[t]), eff = Ls.map((L) => travelCost(tIdx(L.x, L.y))[t]);
      const shared = foot.every((v) => v >= 0) && Math.max(...foot) - Math.min(...foot) <= CARRIER_DROP.fairMax, d = shared ? foot : eff;
      let near = 99; for (const b of S.buildings) if (!b.dead && b.owner >= 0 && !isWild(b.owner)) near = Math.min(near, Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)));
      return { p, d, shared, near, bAt: S.bAt[tIdx(p.x, p.y)], owner: S.owner[tIdx(p.x, p.y)], ground: S.terrain[tIdx(p.x, p.y)] === T_GROUND, cave: !!(S.cave && S.cave[tIdx(p.x, p.y)]) };`);
    const ok = r && r.ground && !r.bAt && !r.cave && r.near >= 6 && Math.max(...r.d) - Math.min(...r.d) <= (r.shared ? 12 : 24) && Math.min(...r.d) >= 14;
    check(`fair spot: ${map} for ${players} (seed ${seed}): ${r ? (r.shared ? 'steps ' : 'effort ') + r.d.map((v) => Math.round(v)).join('/') : 'none'}`, ok, r);
  }
  // Twin Valleys for four: a mountain between the two valleys. A pod fair by the effort it takes to get there, or none
  // (it breaks up, and says so).
  const c = mk();
  run(c, `newGame({ shape: ${shapeOf(c, 'Twin Valleys')}, seed: 8, players: 4, mode: 'versus', difficulty: 'normal', events: true, murmur: 'active' }); S.cd.next = 200; runFor(170);`);
  const tv = J(c, `const p = S.cd.pod; if (!p) return { broke: S.msgs.some((m) => /No Carrier drop this time/.test(m.text)) };
    const d = S.players.filter((P) => !P.absent && !isWild(P.id)).map((P) => getE(P.lander)).map((L) => travelCost(tIdx(L.x, L.y))[tIdx(p.x, p.y)]);
    return { d, unfair: Math.max(...d) - Math.min(...d) };`);
  check('Twin Valleys for four: a pod fair by effort, or none and said so', tv.broke || tv.unfair <= 24, tv);
}

// 3. Taking it: a Worker counts; an armed enemy within 3 tiles blocks; the goods go to the nearest storage; the warning
//    and the take come with a place to jump to; the next drop waits.
{
  const c = mk();
  run(c, START(0, 21) + 'S.players[1].ai = false; S.cd.next = 200; runFor(170);');
  const p = J(c, 'return S.cd.pod;');
  check('the warning 45 s ahead, with the spot', !!p && !p.down && run(c, 'return S.msgs.some((m) => /Carrier drop in 4[0-9]s/.test(m.text) && m.x === S.cd.pod.x && m.y === S.cd.pod.y);'), p);
  check('nothing can be built on its spot', !run(c, 'return canPlace(0, "smelter", S.cd.pod.x, S.cd.pod.y).ok;'));
  run(c, 'runFor(35);');
  check('it comes down on time', run(c, 'return S.cd.pod && S.cd.pod.down === 1;'));
  // An armed rival warbot by it and a Worker of colony 0 on it: blocked.
  const before = J(c, `const p = S.cd.pod;
    const w = addBot(0, 'worker', p.x, p.y); w.x = p.x + 0.5; w.y = p.y + 0.5; w.task = { type: 'hold-test' };
    const e = addBot(1, 'warbot', p.x, p.y); e.x = p.x + 2.5; e.y = p.y + 0.5; e.ammo = 10; e.task = { type: 'hold-test' };
    globalThis.W0 = w; globalThis.E1 = e;
    const g = {}; for (const k of ['alloy', 'chip', 'ammo']) g[k] = goodTotal(0, k);
    return g;`);
  run(c, 'for (let k = 0; k < 15; k++) { W0.x = S.cd.pod ? S.cd.pod.x + 0.5 : W0.x; W0.y = S.cd.pod ? S.cd.pod.y + 0.5 : W0.y; E1.x = S.cd.pod ? S.cd.pod.x + 2.5 : E1.x; simStep(SIM_STEP); }');
  check('an armed enemy within 3 tiles blocks the take', run(c, 'return !!S.cd.pod;'));
  run(c, 'E1.dead = true; for (let k = 0; k < 15; k++) { if (S.cd.pod) { W0.x = S.cd.pod.x + 0.5; W0.y = S.cd.pod.y + 0.5; } simStep(SIM_STEP); }');
  const after = J(c, `const g = {}; for (const k of ['alloy', 'chip', 'ammo']) g[k] = goodTotal(0, k); return { g, pod: S.cd.pod, n: S.players[0].stats.carriers, next: S.cd.next - S.time,
    msg: S.msgs.some((m) => /took the Carrier pod/.test(m.text) && Number.isFinite(m.x)) };`);
  check('a Worker takes it alone', !after.pod && after.n === 1, after);
  check('20 Alloy, 10 Chips and 20 Ammo to its storage', after.g.alloy - before.alloy === 20 && after.g.chip - before.chip === 10 && after.g.ammo - before.ammo === 20, [before, after.g]);
  check('a message with a place to jump to', after.msg);
  check('the next drop is still 20 to 25 minutes off', after.next >= 1100, after.next);
}

// 4. The rival races for it (computer against computer), and someone takes it in good time.
{
  let taken = 0, ai = 0;
  for (const seed of [31, 33, 34]) {
    const c = mk();
    run(c, `newGame({ shape: 0, seed: ${seed}, players: 2, mode: 'versus', difficulty: 'normal', events: true, murmur: 'off', humans: [] }); S.cd.next = 600; runFor(570);`);
    const sent = J(c, 'return S.players.map((P) => !!P.cdRally);');
    run(c, 'runFor(240);');
    const r = J(c, 'return { pod: S.cd.pod, got: S.players.map((P) => P.stats.carriers || 0) };');
    if (sent.some(Boolean)) ai++;
    if (!r.pod && r.got.some(Boolean)) taken++;
    console.log(`  seed ${seed}: sent ${JSON.stringify(sent)}, taken by ${JSON.stringify(r.got)}`);
  }
  check('the rivals send warbots at the warning', ai === 3, ai);
  check('the pod is taken within four minutes', taken === 3, taken);
}

// 5. A save: the same hash on load, and the two play on in step through the drop and the take.
{
  const a = mk();
  run(a, `newGame({ shape: 0, seed: 41, players: 2, mode: 'versus', difficulty: 'normal', events: true, murmur: 'off', humans: [] }); S.cd.next = 700; runFor(670);`);
  const json = run(a, 'return serializeGame();');
  const b = mk(); b.SAVE = json; run(b, 'deserializeGame(SAVE);');
  check('save: the same hash on load', run(a, 'return hashState();') === run(b, 'return hashState();'));
  check('save: the pod and the clock kept', JSON.stringify(J(a, 'return S.cd;')) === JSON.stringify(J(b, 'return S.cd;')));
  run(a, 'runFor(200);'); run(b, 'runFor(200);');
  check('save: in step through the drop', run(a, 'return hashState();') === run(b, 'return hashState();'), J(a, 'return S.cd;'));
  const old = mk(); old.SAVE = (() => { const o = JSON.parse(json); delete o.cd; return JSON.stringify(o); })();
  run(old, 'deserializeGame(SAVE); runFor(60);');
  check('an older save without it loads and plays', run(old, 'return S.time > 0 && !S.cd;'));
  const bad = mk(); bad.SAVE = (() => { const o = JSON.parse(json); o.cd = { next: 'x' }; return JSON.stringify(o); })();
  let threw = false; try { run(bad, 'checkSave(JSON.parse(SAVE));'); } catch (e) { threw = true; }
  check('a damaged one is refused', threw);
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

// Long haul 1 vs 2 (SHAPE_PRESETS v12: Long haul with three players; see vs12Map and generateMap's split of the far end):
//  1. the map: the 1 vs 1 width and height, three landing sites (yours at the south end, the two rivals' at the far end,
//     far enough apart that their landing zones don't meet), teams [0, 1, 1], every colony's starter Ore and Crystal,
//     and every landing site reachable from every other on foot (levels and ramps);
//  2. a computer game of 11 minutes: both rivals build, and neither ever hits the other (allies), nor does yours;
//  3. the same game twice hashes the same, and a save loaded mid-game plays on to the same hash;
//  4. the endings: your Command Base taken ends it for the team; one rival's taken leaves it down while its ally
//     stands, and the second ends it for you; a rival's surrender with its ally standing is no win yet, the last
//     one's is (its colony kept, as Keep playing has it); Domination is still a Victory you can pick.
// Run: node tools/long-haul-1v2-test.js   (about two minutes)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const script = new vm.Script(modules.map((m) => fs.readFileSync(path.join(ROOT, 'js', m + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const LH = (c) => run(c, "return SHAPE_PRESETS.findIndex((P) => P.name === 'Long haul');");

// 1. The map, at every size and a few seeds.
{
  const c = mk(), shape = LH(c);
  for (let size = 0; size <= 5; size++) for (const seed of [1, 7, 42]) {
    const r = JSON.parse(run(c, `
      newGame({ shape: ${shape}, seed: ${seed}, size: ${size}, players: 3, humans: [0], mode: 'versus', murmur: 'off' });
      const one = mapDims({ ...S.settings, players: 2 });
      const Ls = S.players.map((P) => getE(P.lander));
      const walk = Ls.map((L) => walkFrom(L, true));
      const home = (L, r) => { let o = 0, k = 0; for (let j = L.y - 12; j <= L.y + 12; j++) for (let i = L.x - 12; i <= L.x + 12; i++) { if (!inMap(i, j) || dist2(i, j, L.x, L.y) > 144) continue; const t = tIdx(i, j); if (S.res[t] === R_ORE) o++; if (S.res[t] === R_CRYSTAL) k++; } return [o, k]; };
      return JSON.stringify({ W: S.W, H: S.H, one, teams: S.teams, n: S.players.length,
        at: Ls.map((L) => [L.x, L.y]), walk: Ls.map((L, a) => Ls.every((M) => walk[a][tIdx(M.x, M.y)])), home: Ls.map((L) => home(L)) });`));
    const tag = `size ${size} seed ${seed}`;
    const [s, a, b] = r.at, d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const ok = r.n === 3 && JSON.stringify(r.teams) === '[0,1,1]' && (size === 5 || (r.W === r.one.W && r.H === r.one.H))
      && s[1] > r.H * 0.8 && a[1] < r.H * 0.3 && b[1] < r.H * 0.3 && d(a, b) >= 13 && a[0] < b[0]
      && r.walk.every(Boolean) && r.home.every(([o, k]) => o >= 3 && k >= 3);
    check(`map ${tag}: ${r.W}x${r.H}, bases ${JSON.stringify(r.at)}`, ok, r);
  }
}

// 2 and 3. A computer game (all three colonies the computer's), 11 minutes, twice; a save at 5.5 minutes played on.
const START = (shape) => `newGame({ shape: ${shape}, seed: 5, size: 1, players: 3, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'active', styles: ['builder', 'raider'] }); S.watch = true;`;
const play = (c, min) => run(c, `const T = Math.round(${min} * 60 / SIM_STEP); while (S.tick < T && S.winner < 0) simStep(SIM_STEP); return S.tick;`);
{
  const A = mk(), B = mk(), shape = LH(A);
  run(A, START(shape)); run(B, START(shape));
  play(A, 5.5); play(B, 5.5);
  const save = run(A, 'return serializeGame();');
  const C = mk(); C.SAVE = save; run(C, 'deserializeGame(SAVE); S.watch = true;');
  check('save at 5.5 min loads to the same hash', run(C, 'return hashState() >>> 0;') === run(A, 'return hashState() >>> 0;'));
  play(A, 11); play(B, 11); play(C, 11);
  const h = [A, B, C].map((c) => run(c, 'return hashState() >>> 0;'));
  check('the same game twice: the same hash at 11 min', h[0] === h[1], h);
  check('the loaded save plays on to the same hash', h[0] === h[2], h);
  const r = JSON.parse(run(A, `return JSON.stringify({ t: S.time, w: S.winner, built: S.players.map((P) => P.stats.built), bld: S.players.map((P) => S.buildings.filter((b) => !b.dead && b.owner === P.id).length),
    hit: S.players.map((P) => Object.keys(P.hitBy || {}).map(Number)), out: S.players.map((P) => !!P.out) });`));
  console.log('  after 11 min:', JSON.stringify(r));
  check('both rivals built (10+ buildings each)', r.bld[1] >= 10 && r.bld[2] >= 10, r);
  check('the rivals never hit each other', !r.hit[1].includes(2) && !r.hit[2].includes(1), r.hit);
  check('allies and foes as teams say', run(A, 'return allies(1, 2) && foes(0, 1) && foes(0, 2) && !foes(1, 2);'));
}

// 4. The endings (you playing colony 0; the rivals the computer's).
const ending = (code, opts = '') => {
  const c = mk(), shape = LH(c);
  run(c, `newGame({ shape: ${shape}, seed: 9, size: 1, players: 3, humans: [0], mode: 'versus', murmur: 'off' ${opts} });`);
  play(c, 0.5);
  return JSON.parse(run(c, code));
};
{
  const r = ending(`captureBuilding(getE(S.players[0].lander), 1); return JSON.stringify({ w: S.winner, how: S.endHow });`);
  check('your Command Base taken: the rivals\' team wins', r.w === 1 || r.w === 2, r);
  const q = ending(`captureBuilding(getE(S.players[1].lander), 0); const mid = { w: S.winner, down: isDown(1) };
    captureBuilding(getE(S.players[2].lander), 0); return JSON.stringify({ mid, w: S.winner, how: S.endHow });`);
  check('one rival taken: down while its ally stands, no winner yet', q.mid.w < 0 && q.mid.down, q);
  check('both rivals taken: you win', q.w === 0 && q.how === 'capture', q);
  const s = ending(`surrender(1, 0); const mid = { w: S.winner, out: !!S.players[1].out };
    surrender(2, 0); return JSON.stringify({ mid, w: S.winner, how: S.endHow, kept: !S.players[2].out && S.buildings.some((b) => !b.dead && b.owner === 2) });`);
  check('a rival surrenders with its ally standing: no winner yet', s.mid.w < 0 && s.mid.out, s);
  check('the last rival surrenders: you win, its colony kept (Keep playing)', s.w === 0 && s.how === 'surrender' && s.kept, s);
  const v = ending(`return JSON.stringify({ v: S.victory || 'capture' });`, ", victory: 'domination'");
  check('Domination can be picked for 1 vs 2', v.v === 'domination', v);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

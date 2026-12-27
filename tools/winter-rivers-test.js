// The Hard Crossing (SHAPE_PRESETS frost; FROST in js/defs.js, the rivers in generateMap, updateSeason and friends in
// js/sim.js), the owner's pick of Dec 18 2026: wide rivers between the colonies' banks, a few fords, frozen over in
// winter. Covers the map (2 to 4 colonies, several sizes and seeds: each colony on its own bank, joined only by the
// fords in summer and anywhere over the ice, the same map from the same settings, the twins of every river and ford
// tile with two and four), every ford leading from one colony's bank to its neighbour's on 300 more maps (some once
// ended on an islet or in crags) with a warbot's way from base to base over them, a way at low tide on Tidal flats,
// the clock (from the seed, the first freeze 10.5 to 11.5 minutes in), a freeze and a thaw (the warnings, the ice
// walkable and unbuildable, a bridge only over open water, the closing, a robot left on the ice thrown ashore and
// hurt but alive, a rival's rally moved off the ice), and a save made in winter that loads with the same hash and
// plays on in step through the thaw.
// Run: node tools/winter-rivers-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam'];
const script = new vm.Script(modules.map((m) => fs.readFileSync(path.join(ROOT, 'js', m + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  vm.runInContext('globalThis.runFor = (s) => { const T = S.time + s; while (S.time < T && S.winner < 0) simStep(SIM_STEP); };', c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
const J = (c, code) => JSON.parse(run(c, `return JSON.stringify((() => { ${code} })());`));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const START = (players, seed, size = 1, extra = '') => `newGame({ shape: SHAPE_PRESETS.findIndex((p) => p.frost), seed: ${seed}, size: ${size}, rough: 2, players: ${players}, mode: 'versus', difficulty: 'normal', murmur: 'off'${extra} });`;

// 1. The map.
{
  const c = mk();
  check('a map type for two to four', J(c, 'const k = SHAPE_PRESETS.findIndex((p) => p.frost); return [k > 0, minPlayers(k), maxPlayers(k), !SHAPE_PRESETS[k].naval];').join() === 'true,2,4,true');
  for (const players of [2, 3, 4]) for (const size of [0, 1, 3]) for (const seed of [3, 17, 58]) {
    if (run(c, `return mapSizeForPlayers(${size}, ${players});`) !== size) continue;
    run(c, START(players, seed, size));
    const r = J(c, `const W = S.W, H = S.H, N = W * H, Ls = S.players.filter((P) => !P.absent).map((P) => getE(P.lander));
      let river = 0, ford = 0, near = 0;
      for (let t = 0; t < N; t++) { if (S.tidal && S.tidal[t]) river++; if (S.ford && S.ford[t]) ford++; }
      for (const L of Ls) for (let t = 0; t < N; t++) if ((S.tidal[t] || S.ford[t]) && dist(t % W, (t / W) | 0, L.x, L.y) < 7) near++;
      // (the banks: ground only; then over the fords too; then over the ice as well)
      const fill = (from, ok) => { const m = new Uint8Array(N), q = [from]; m[from] = 1; for (let h = 0; h < q.length; h++) { const t = q[h], i = t % W; for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && !m[u] && ok(u)) { m[u] = 1; q.push(u); } } return m; };
      const ground = (u) => S.terrain[u] === T_GROUND, wade = (u) => ground(u) || S.ford[u] === 1, ice = (u) => wade(u) || S.tidal[u] === 1;
      const at = (L) => tIdx(L.x, L.y), banks = Ls.map((L) => fill(at(L), ground)), wades = fill(at(Ls[0]), wade), ices = fill(at(Ls[0]), ice);
      let apart = true;
      for (let a = 0; a < Ls.length; a++) for (let b = 0; b < Ls.length; b++) if (a !== b && banks[a][at(Ls[b])]) apart = false;
      // (two and four: every river and ford tile has its twins)
      let twin = 0, tiles = 0;
      if (Ls.length !== 3) for (let t = 0; t < N; t++) if (S.tidal[t] || S.ford[t]) {
        tiles++;
        const i = t % W, j = (t / W) | 0, tw = Ls.length === 2 ? [N - 1 - t] : [N - 1 - t, i * W + (W - 1 - j), (W - 1 - i) * W + j];
        if (tw.every((u) => S.tidal[u] === S.tidal[t] && S.ford[u] === S.ford[t])) twin++;
      }
      return { river, ford, near, apart, wade: Ls.every((L) => wades[at(L)]), ice: Ls.every((L) => ices[at(L)]), twin, tiles, water: Ls.every((L) => S.terrain[at(L)] === T_GROUND) };`);
    const label = `${players}p size ${size} seed ${seed}`;
    check(`${label}: rivers (${r.river} tiles) and fords (${r.ford})`, r.river > 100 && r.ford >= players * 6, r);
    check(`${label}: no river by a landing site, each colony on its own bank`, r.near === 0 && r.apart && r.water, r);
    check(`${label}: the fords join every colony, and so does the ice`, r.wade && r.ice, r);
    if (players !== 3) check(`${label}: every river and ford tile has its twins`, r.twin === r.tiles, r);
    const snap = run(c, 'return [S.terrain, S.tidal, S.ford, S.res, S.amt].map((a) => Array.from(a).join("")).join("|");');
    run(c, START(players, seed, size));
    check(`${label}: the same map from the same settings`, run(c, 'return [S.terrain, S.tidal, S.ford, S.res, S.amt].map((a) => Array.from(a).join("")).join("|");') === snap);
  }
}

// 1b. Every ford leads across: from each end of it a robot walks on, over open ground alone, to the landing site of the
// colony on that side, and each pair of neighbours has one. First the maps where some did not (seed, size, players, terrain).
{
  const c = mk();
  run(c, `globalThis.fordsOf = (seed, size, players, rough) => {
    const st = { shape: SHAPE_PRESETS.findIndex((p) => p.frost), size, players, rough, rich: 2 }, { W, H } = mapDims(st), N = W * H, m = generateMap(seed, W, H, st);
    const fill = (from, ok) => { const a = new Uint8Array(N), q = from.slice(); for (const t of q) a[t] = 1; for (let h = 0; h < q.length; h++) { const t = q[h], i = t % W; for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && !a[u] && ok(u)) { a[u] = 1; q.push(u); } } a.q = q; return a; };
    const ground = (t) => m.terrain[t] === T_GROUND, at = m.bases.slice(0, players).map((b) => b.y * W + b.x), homes = at.map((t) => fill([t], ground));
    const seen = new Uint8Array(N), pairs = new Set(); let fords = 0, dead = 0;
    for (let t = 0; t < N; t++) if (m.ford[t] && !seen[t]) {
      const f = fill([t], (u) => m.ford[u] === 1); for (const u of f.q) seen[u] = 1;
      if (f.q.length < 4) continue; // (a loose tile at a slanting ford's corner)
      const out = fill(f.q, ground), to = at.map((b, k) => (out[b] ? k : -1)).filter((k) => k >= 0);
      fords++; if (to.length === 2) pairs.add(to.join('')); else dead++;
    }
    // (four colonies are numbered round the planet, so neighbours are one apart; with two and three every pair is)
    let missing = 0; for (let k = 0; k < (players === 2 ? 1 : players); k++) { const n = (k + 1) % players; if (!pairs.has(Math.min(k, n) + '' + Math.max(k, n))) missing++; }
    const flat = m.elev.every((e) => e === m.elev[0]), apart = homes.every((h, k) => at.every((t, n) => n === k || !h[t]));
    return { fords, dead, missing, ok: flat && apart };
  };`);
  const F = (a) => J(c, `return fordsOf(${a.join(', ')});`), good = (r) => r.fords >= 2 && !r.dead && !r.missing && r.ok;
  for (const a of [[4531, 2, 2, 3], [11, 1, 2, 2], [14, 2, 2, 2], [30, 5, 2, 2], [14, 1, 3, 2], [11, 2, 3, 2], [2, 3, 3, 2], [4, 2, 4, 4]]) { const r = F(a); check(`seed ${a[0]}, size ${a[1]}, ${a[2]} colonies: every ford leads across`, good(r), r); }
  let n = 0; const bad = [];
  for (const players of [2, 3, 4]) for (const size of [0, 1, 2, 3, 4]) for (let k = 0; k < 20; k++) { const a = [900 + 37 * k + size, size, players, k % 5], r = F(a); n++; if (!good(r)) bad.push([a, r]); }
  check(`${n} more maps: every ford leads across, one between each pair of neighbours`, !bad.length, bad.slice(0, 4));
  for (const [seed, size, rough] of [[4531, 2, 3], [11, 1, 2], [14, 2, 2]]) {
    run(c, START(2, seed, size).replace('rough: 2', `rough: ${rough}`));
    check(`seed ${seed}: a warbot has a way from base to base in summer, over a ford`, J(c, 'const [a, b] = S.players.map((P) => getE(P.lander)), p = findPath(a.x, a.y, b.x, b.y, undefined, { who: 0 }); return !!p && p.some((t) => S.ford[t] === 1) && !p.some((t) => S.tidal[t] === 1);'));
  }
  // Tidal flats, the other map with a `tidal` layer: at low tide its sandbars join the two landing sites (on the first
  // three maps a crag once stood in a sandbar's way).
  const tb = J(c, `const bad = [], shape = SHAPE_PRESETS.findIndex((p) => p.name === 'Tidal flats'), at = [[4, 1, 2], [45, 1, 2], [55, 3, 2]];
    for (let k = 0; k < 40; k++) at.push([700 + 31 * k, k % 4, k % 5]);
    for (const [seed, size, rough] of at) {
      const st = { shape, size, players: 2, rough, rich: 2 }, { W, H } = mapDims(st), N = W * H, m = generateMap(seed, W, H, st), a = new Uint8Array(N), q = [m.bases[0].y * W + m.bases[0].x];
      a[q[0]] = 1;
      for (let h = 0; h < q.length; h++) { const t = q[h], i = t % W; for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && !a[u] && (m.terrain[u] === T_GROUND || m.tidal[u])) { a[u] = 1; q.push(u); } }
      if (!a[m.bases[1].y * W + m.bases[1].x]) bad.push([seed, size, rough]);
    }
    return bad;`);
  check('Tidal flats: a way between the landing sites at low tide on 43 maps', !tb.length, tb);
}

// 2. The clock.
{
  const a = mk(), b = mk(), c = mk();
  run(a, START(2, 11)); run(b, START(2, 11)); run(c, START(2, 12));
  const t = (x) => J(x, 'return [S.sn.next, seasonLen(1, 1), seasonLen(2, 0), seasonLen(3, 1)];');
  const ta = t(a), tb = t(b), tc = t(c);
  check('clock: the same seed, the same seasons', JSON.stringify(ta) === JSON.stringify(tb));
  check('clock: the first freeze 10.5 to 11.5 minutes in', [ta[0], tc[0]].every((v) => v >= 630 && v <= 690), [ta[0], tc[0]]);
  check('clock: winters of 195 to 225 s, summers of 400 to 440 s', [ta, tc].every((x) => x[1] >= 195 && x[1] <= 225 && x[3] >= 195 && x[3] <= 225 && x[2] >= 400 && x[2] <= 440), [ta, tc]);
  const d = mk(); run(d, "newGame({ shape: SHAPE_PRESETS.findIndex((p) => p.name === 'Tidal flats'), seed: 4, players: 2, mode: 'versus', murmur: 'off' });");
  check('not on other maps (Tidal flats keeps its tide)', run(d, 'return !S.sn && !!S.tide;'));
  check('no Flood season on it', run(a, 'return !S.fs;'));
}

// 3. A freeze and a thaw, a save in winter.
{
  const a = mk();
  run(a, START(2, 21) + 'S.players[1].ai = false; runFor(20); S.sn.next = S.time + 61; runFor(2);');
  check('freeze: the warning a minute ahead', J(a, 'return S.msgs.some((m) => /rivers are freezing/.test(m.text)) && !S.sn.w;'));
  check('summer: a bridge can go over the open water, nothing built on it', J(a, `const t = S.tidal.findIndex((v) => v), was = S.owner[t]; S.owner[t] = 0;
    const ok = canRoad(0, t % S.W, (t / S.W) | 0) && !canPlace(0, 'smelter', t % S.W, (t / S.W) | 0).ok && !walkable(t); S.owner[t] = was; return ok;`));
  run(a, 'runFor(S.sn.next - S.time + 1);');
  const w = J(a, `const T = []; for (let t = 0; t < S.W * S.H; t++) if (S.tidal[t]) T.push(t);
    const t = T[Math.floor(T.length / 2)], was = S.owner[t]; S.owner[t] = 0; const road = canRoad(0, t % S.W, (t / S.W) | 0); S.owner[t] = was;
    return { w: S.sn.w, n: S.sn.n, ice: T.every((u) => S.terrain[u] === T_GROUND && walkable(u)), build: canPlace(0, 'smelter', t % S.W, (t / S.W) | 0).ok, road,
      msg: S.msgs.some((m) => /rivers are frozen/.test(m.text)), left: S.sn.next - S.time, zones: new Set(S.players.slice(0, 2).map((P) => S.zone[tIdx(getE(P.lander).x, getE(P.lander).y)])).size };`);
  check('winter: the rivers are ice, walkable', w.w === 1 && w.n === 1 && w.ice && w.msg, w);
  check('winter: nothing built on the ice, no road started on it', !w.build && !w.road, w);
  check('winter: both colonies on one stretch of ground', w.zones === 1, w);
  check('winter: as long as its span', w.left >= 194 && w.left <= 225, w);
  // A warbot of each colony out on the ice, the rival's rally there too.
  run(a, `const T = []; for (let t = 0; t < S.W * S.H; t++) if (S.tidal[t]) T.push(t);
    const t = T[Math.floor(T.length / 2)], x = t % S.W + 0.5, y = ((t / S.W) | 0) + 0.5;
    globalThis.U0 = addBot(0, 'warbot', x - 0.5, y - 0.5).id;
    S.players[1].ai = true; globalThis.RY = { id: S.nextId++, owner: 1, x, y }; S.rallies.push(globalThis.RY);`);
  const save = run(a, 'runFor(30); return serializeGame();');
  const b = mk(); b.SAVE = save; run(b, `deserializeGame(SAVE); globalThis.U0 = ${run(a, 'return U0;')}; globalThis.RY = { id: ${run(a, 'return RY.id;')} };`);
  check('save in winter: the same hash on load', run(a, 'return hashState();') === run(b, 'return hashState();'));
  check('save in winter: still winter, the ice still ground', J(b, 'return S.sn.w === 1 && S.tidal.every((v, t) => !v || S.terrain[t] === T_GROUND);'));
  // To the thaw's warning, its closing, the thaw.
  for (const x of [a, b]) run(x, 'S.sn.next = S.time + 62; runFor(4);');
  check('thaw: the warning a minute ahead', J(a, 'return S.msgs.some((m) => /river ice breaks up in/.test(m.text));'));
  for (const x of [a, b]) run(x, `const u = getE(U0); if (u) { u.task = { type: 'idle' }; u.path = null; } runFor(S.sn.next - S.time - 25);`);
  check('thaw: the rival\'s rally moved off the ice to the bank', J(a, 'const r = S.rallies.find((q) => q.id === RY.id); return !r || (!S.tidal[tIdx(Math.floor(r.x), Math.floor(r.y))] && walkable(tIdx(Math.floor(r.x), Math.floor(r.y))));'));
  run(a, 'runFor(6);'); run(b, 'runFor(6);');
  check('thaw closing: routes keep off the ice', J(a, 'return flatsClosing();'));
  check('thaw closing: player 0\'s warbot, on the ice with nowhere to go, went on its way (or is gone)', J(a, 'const u = getE(U0); return !u || !u.path || !u.path.slice(u.pi).some((v) => iceAt(v));'));
  // A fresh warbot of player 0's left standing on the ice, as the thaw comes.
  for (const x of [a, b]) run(x, `runFor(S.sn.next - S.time - 0.2);
    const t = S.tidal.findIndex((q, k) => q && S.terrain[k] === T_GROUND && !S.road[k]), v = addBot(0, 'warbot', t % S.W, (t / S.W) | 0); globalThis.U0 = v.id; runFor(1);`);
  const th = J(a, `const u = getE(U0), t = u ? tIdx(Math.floor(u.x), Math.floor(u.y)) : -1;
    return { w: S.sn.w, n: S.sn.n, water: S.tidal.every((v, k) => !v || S.terrain[k] === T_WATER), alive: !!u && !u.dead, ashore: t >= 0 && !S.tidal[t] && walkable(t), hp: u ? u.hp / u.maxHp : 0,
      msg: S.msgs.some((m) => /river ice has melted/.test(m.text)), left: S.sn.next - S.time, stranded: S.bots.filter((q) => !q.dead && !q.inside && !BOTS[q.type].air && !walkable(tIdx(Math.floor(q.x), Math.floor(q.y)))).length };`);
  check('thaw: the rivers are water again', th.w === 0 && th.n === 2 && th.water && th.msg, th);
  check('thaw: the robot left on the ice thrown ashore, alive, a third down', th.alive && th.ashore && th.hp > 0.6 && th.hp < 0.72, th);
  check('thaw: no ground robot left on open water', th.stranded === 0, th);
  check('thaw: summer as long as its span', th.left >= 399 && th.left <= 440, th);
  check('save in winter: in step through the thaw', run(a, 'return hashState();') === run(b, 'return hashState();'));
  const old = mk(); old.SAVE = (() => { const o = JSON.parse(save); delete o.sn; return JSON.stringify(o); })();
  run(old, 'deserializeGame(SAVE); runFor(10);');
  check('a save without the seasons still loads and plays', run(old, 'return S.time > 0 && !S.sn;'));
  const bad = mk(); bad.SAVE = (() => { const o = JSON.parse(save); o.sn.w = 'x'; return JSON.stringify(o); })();
  let threw = false; try { run(bad, 'checkSave(JSON.parse(SAVE));'); } catch (e) { threw = true; }
  check('a damaged one is refused', threw);
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

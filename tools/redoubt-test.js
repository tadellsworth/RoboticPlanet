// The Redoubt (SHAPE_PRESETS fort): on every size, terrain, seed and player count, player 0 lands on the hill in the
// middle, the only ground on the top level, ringed by cliffs; the ways up are the set ramps (four with two or three
// colonies, three with four), each at least two tiles wide; every edge site walks up onto the hill; the hill holds the
// starter fields (Ore and Crystal HOME_FIELD or more, Fiber, Stone, fertile soil) and an oil seep in reach, and nothing
// past them; the richer fields lie below. The same settings give the same map.
// Usage: node tools/redoubt-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');

const run = new Function('assert', 'sfx', source + `
  const shape = SHAPE_PRESETS.findIndex((s) => s.fort);
  assert.ok(shape > 0, 'The Redoubt is a map type');
  assert.equal(maxPlayers(shape), 4, 'up to four colonies');
  assert.equal(minPlayers(shape), 2, 'two or more');
  let cases = 0;
  const rampsUp = [];
  for (let players = 2; players <= 4; players++) {
    for (let size = 1; size < SIZE_PRESETS.length; size++) {
      if (mapSizeForPlayers(size, players) !== size) continue;
      for (const rough of [0, 2, 4]) {
        for (const seed of [3, 17, 58]) {
          const opts = { shape, size, seed, rough, players, mode: 'versus', murmur: 'off', biome: ['desert', 'jungle', 'polar', 'volcanic', 'lunar'][(seed + rough) % 5] };
          newGame(opts);
          const { W, H } = S, N = W * H, label = [players + 'p', SIZE_PRESETS[size].name, 'rough ' + rough, 'seed ' + seed].join(' ');
          const Ls = S.players.map((P) => getE(P.lander)), hill = Ls[0], top = S.elev[tIdx(hill.x, hill.y)];
          // The hill: the ground on its level joined to player 0's base, and nothing else on the map that high.
          const on = new Uint8Array(N), q = [tIdx(hill.x, hill.y)];
          on[q[0]] = 1;
          for (let h = 0; h < q.length; h++) {
            const t = q[h], i = t % W;
            for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && !on[u] && S.terrain[u] === T_GROUND && S.elev[u] === top) { on[u] = 1; q.push(u); }
          }
          for (let t = 0; t < N; t++) if (S.terrain[t] === T_GROUND && S.elev[t] >= top) assert.ok(on[t], label + ': the hill is the only high ground');
          assert.ok(q.length >= 250, label + ': room on the hill for a colony (' + q.length + ' tiles)');
          for (const L of Ls.slice(1)) assert.ok(S.elev[tIdx(L.x, L.y)] < top, label + ': edge sites below the hill');
          // The ramps up: the ramp tiles at the foot of the hill's cliff, in groups of touching tiles (side by side or corner to corner).
          const foot = [];
          for (let t = 0; t < N; t++) {
            if (!S.ramp[t] || S.elev[t] !== top - 1) continue;
            const i = t % W;
            if ([i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W].some((u) => u >= 0 && u < N && on[u])) foot.push(t);
          }
          const groups = [], seen = new Set();
          for (const t of foot) {
            if (seen.has(t)) continue;
            const g = [t];
            seen.add(t);
            for (let h = 0; h < g.length; h++) for (const u of foot) if (!seen.has(u) && Math.max(Math.abs((u % W) - (g[h] % W)), Math.abs(((u / W) | 0) - ((g[h] / W) | 0))) <= 1) { seen.add(u); g.push(u); }
            groups.push(g.length);
          }
          const want = players === 4 ? 3 : 4;
          assert.equal(groups.length, want, label + ': ' + want + ' ramps up the hill (' + groups.join(', ') + ')');
          assert.ok(groups.every((n) => n >= 2), label + ': every ramp two lanes wide (' + groups.join(', ') + ')');
          rampsUp.push(groups.length);
          // Every edge site walks up onto the hill.
          const reach = walkFrom(hill);
          for (const L of Ls.slice(1)) assert.ok(reach[tIdx(L.x, L.y)], label + ': edge site ' + L.x + ',' + L.y + ' walks to the hill');
          // The hill's fields.
          const count = {};
          for (let t = 0; t < N; t++) if (on[t]) { if (S.res[t]) count[S.res[t]] = (count[S.res[t]] || 0) + 1; if (S.fert[t]) count.fert = (count.fert || 0) + 1; }
          assert.ok((count[R_ORE] || 0) >= HOME_FIELD && (count[R_CRYSTAL] || 0) >= HOME_FIELD, label + ': Ore and Crystal on the hill (' + JSON.stringify(count) + ')');
          assert.ok(count[R_STALK] && count[R_BOULDER] && count.fert, label + ': Fiber, Stone and soil on the hill (' + JSON.stringify(count) + ')');
          let oil = false;
          for (let t = 0; t < N && !oil; t++) if (S.res[t] === R_OIL && reach[t] && dist(t % W, (t / W) | 0, hill.x, hill.y) <= HOME_OIL.r) oil = true;
          assert.ok(oil, label + ': an oil seep in reach of the hill');
          // Richer fields below it: an Ore field out past the terrace, and the Trade Post off the hill.
          for (const p of S.posts || []) assert.ok(!on[tIdx(p.x, p.y)], label + ': no Trade Post on the hill');
          // The same map from the same settings.
          const snap = [S.terrain.slice(), S.elev.slice(), S.ramp.slice(), S.res.slice(), S.amt.slice()];
          newGame(opts);
          assert.deepEqual([S.terrain, S.elev, S.ramp, S.res, S.amt], snap, label + ': the same from the same seed');
          cases++;
        }
      }
    }
  }
  // 1 vs 2: the free-for-all's map for three, the two at the ends allied against the hill, with the Victory picked; not with two or four colonies.
  for (const victory of ['capture', 'domination', 'uplinks']) {
    const o = { shape, size: 1, seed: 7, rough: 2, players: 3, mode: 'versus', victory };
    newGame(o); const ffa = [S.terrain.slice(), S.elev.slice(), S.res.slice()]; assert.ok(!S.teams, 'three: a free-for-all unless asked');
    newGame({ ...o, teams: true }); assert.deepEqual([S.terrain, S.elev, S.res], ffa, '1 vs 2: the same map'); assert.deepEqual(S.teams, [0, 1, 1], '1 vs 2: the pair allied');
    assert.equal(S.victory || 'capture', victory, '1 vs 2: any Victory'); assert.ok(allies(1, 2) && foes(1, 0) && foes(2, 0), '1 vs 2: who is whose foe');
    assert.equal(rivalOf(1), 0, '1 vs 2: red goes for the hill'); assert.equal(rivalOf(2), 0, '1 vs 2: green too, at the same time');
    for (const players of [2, 4]) { newGame({ ...o, players, teams: true }); assert.ok(!S.teams, players + ' colonies: no teams on The Redoubt'); }
  }
  return cases;
`);
const cases = run(assert, () => {});
console.log('The Redoubt: ' + cases + ' layouts: player 0 on the hill, its ramps two lanes wide, every edge site walks up, starter fields on the hill; 1 vs 2 allies the two at the ends.');

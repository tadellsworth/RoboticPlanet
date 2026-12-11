// The Spine (SHAPE_PRESETS spine): on every size, seed and terrain, the range is crossed on foot only by its three
// crossings (the wide pass, the high pass and the bore), every mouth is reached from its colony, the high pass has a
// one-tile neck, and the map is the same turned half round.
// Usage: node tools/spine-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');

const cases = new Function('assert', 'sfx', source + `
  const shape = SHAPE_PRESETS.findIndex((s) => s.spine);
  assert.ok(shape > 0, 'The Spine is a map type');
  let cases = 0;
  for (let size = 0; size < SIZE_PRESETS.length; size++) {
    for (const seed of [1, 7, 13, 42, 99]) {
      for (const rough of [0, 2, 4]) {
        newGame({ shape, size, seed, rough, players: 2, nuke: true, murmur: 'off' });
        const { W, H } = S, N = W * H, label = [SIZE_PRESETS[size].name, seed, rough].join(' ');
        assert.ok(S.spine, label + ' laid');
        const [a, b] = S.players.slice(0, 2).map((p) => getE(p.lander)), A = tIdx(a.x, a.y), B = tIdx(b.x, b.y);
        for (let t = 0; t < N; t++) {
          const u = N - 1 - t;
          assert.ok(S.terrain[t] === S.terrain[u] && S.elev[t] === S.elev[u] && S.ramp[t] === S.ramp[u] && S.road[t] === S.road[u], label + ' mirrored');
        }
        // On foot (roads, ramps, the bore), with some tiles shut: which tiles a colony's robots reach.
        const walk = (from, shut) => {
          const seen = new Uint8Array(N), q = [from];
          seen[from] = 1;
          for (let h = 0; h < q.length; h++) {
            const t = q[h], i = t % W;
            for (const v of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) {
              if (v < 0 || v >= N || seen[v] || shut[v] || !walkable(v) || !canStep(t, v)) continue;
              seen[v] = 1; q.push(v);
            }
          }
          return seen;
        };
        const none = new Uint8Array(N), wide = new Uint8Array(N), bore = new Uint8Array(N), neck = new Uint8Array(N);
        for (const t of S.spine.mouths[0]) wide[t] = wide[N - 1 - t] = 1;
        for (const t of S.spine.bore) bore[t] = 1;
        for (const t of S.spine.neck) neck[t] = 1;
        const or = (x, y) => x.map((v, t) => v | y[t]);
        assert.ok(walk(A, none)[B], label + ' the colonies reach each other');
        assert.ok(walk(A, or(bore, neck))[B], label + ' through the wide pass');
        assert.ok(walk(A, wide)[B], label + ' through the high pass and the bore');
        assert.ok(walk(A, or(wide, bore))[B] === 0, label + ' nowhere else across (the bore shut)');
        assert.ok(walk(A, or(wide, neck))[B] === 0, label + ' nowhere else across (the neck shut)');
        const home = walk(A, none);
        for (const m of S.spine.mouths) for (const t of m) assert.ok(home[t] || S.terrain[t] === T_ROCK, label + ' mouth reached');
        // The neck: one tile wide, on the crest.
        for (const t of S.spine.neck) {
          let open = 0;
          for (const v of [t - 1, t + 1]) if (S.terrain[v] === T_GROUND) open++;
          assert.equal(open, 0, label + ' one-tile neck');
        }
        cases++;
      }
    }
  }
  return cases;
`)(assert, () => {});
console.log('spine-test: ' + cases + ' maps OK');

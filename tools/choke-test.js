// The Narrows (narrowsPlan, narrowsShape): on every size, over many seeds and the Terrain settings, the planet is crossed on
// foot only by its five ways (the two lanes, the hill between them, the two shelf roads), each as wide as NARROWS says and
// open by itself; the hill and the shelves are climbed only by their own ramps; every way is reached from its colony; no
// ground near the shape is shut in; its fields lie where they should, and the map is the same turned half round.
// Usage: node tools/choke-test.js [seeds, default 60]
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');

const cases = new Function('assert', 'sfx', 'SEEDS', source + `
  const shape = SHAPE_PRESETS.findIndex((s) => s.choke);
  assert.equal(shape, 2, 'The Narrows keeps the index Chokepoint had (saves, weekly planets and the Contingency store it)');
  let cases = 0;
  const bad = [], check = (ok, what) => { if (!ok) bad.push(what); };
  for (let size = 0; size < SIZE_PRESETS.length; size++) {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rough = [0, 2, 4, 2][seed % 4], nuke = seed % 3 === 0;
      newGame({ shape, size, seed: seed * 7919, rough, players: 2, nuke, murmur: 'off' });
      const { W, H } = S, N = W * H, label = [SIZE_PRESETS[size].name, 'seed', seed * 7919, 'terrain', rough].join(' ');
      const plan = narrowsPlan(seed * 7919, W, H), P = NARROWS, z = plan.z;
      assert.equal(z, size, label + ' size');
      assert.ok(S.choke && S.choke.length === 2 && S.chokeWide && S.chokeWide.length === 3, label + ' laid');
      const [a, b] = S.players.slice(0, 2).map((p) => getE(p.lander)), A = tIdx(a.x, a.y), B = tIdx(b.x, b.y);
      let same = true;
      for (let t = 0; t < N; t++) { const u = N - 1 - t; if (S.terrain[t] !== S.terrain[u] || S.elev[t] !== S.elev[u] || S.ramp[t] !== S.ramp[u] || S.res[t] !== S.res[u] || S.amt[t] !== S.amt[u] || S.fert[t] !== S.fert[u]) same = false; }
      check(same, label + ' mirrored');
      const next = (t) => { const i = t % W; return [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W].filter((v) => v >= 0 && v < N); };
      // On foot, with some tiles shut: the steps from a tile.
      const walk = (from, shut) => {
        const d = new Int32Array(N).fill(-1), q = [from];
        d[from] = 0;
        for (let h = 0; h < q.length; h++) for (const v of next(q[h])) if (d[v] < 0 && !(shut && shut[v]) && walkable(v) && canStep(q[h], v)) { d[v] = d[q[h]] + 1; q.push(v); }
        return d;
      };
      // Does a block k x k tiles slide (a road, a track and a file of robots beside each other) from one colony's ground to
      // the other's? (near: only from the open ground before one end of the neck to the other end's, k wide and 4 deep.)
      const slides = (k, shut, near) => {
        const d = near ? 4 : k;
        const fits = (i, j) => {
          if (i < 0 || j < 0 || i + k > W || j + d > H) return false;
          for (let y = j; y < j + d; y++) for (let x = i; x < i + k; x++) {
            const t = y * W + x;
            if (shut[t] || !walkable(t) || (x > i && !canStep(t - 1, t)) || (y > j && !canStep(t - W, t))) return false;
          }
          return true;
        };
        const seen = new Uint8Array(N), q = [], put = (i, j) => { if (i >= 0 && j >= 0 && i < W && j < H && !seen[j * W + i] && fits(i, j)) { seen[j * W + i] = 1; q.push([i, j]); } };
        if (near) for (let i = 0; i < W; i++) put(i, H / 2 + P.hl[z] + 1);
        else for (let i = a.x - 1; i <= a.x + 1; i++) for (let j = a.y - k - 3; j <= a.y; j++) put(i, j);
        for (const [i, j] of q) {
          if (near ? j + d <= H / 2 - P.hl[z] - 1 : j <= b.y + 3 && Math.abs(i - b.x) < k + 2) return true;
          put(i - 1, j); put(i + 1, j); put(i, j - 1); put(i, j + 1);
        }
        return false;
      };
      const [ll, rl, hill] = S.chokeWide, [ls, rs] = S.choke;
      const ways = [[ll, 'a lane', P.lane[z]], [rl, 'the other lane', P.lane[z]], [hill, 'the hill', P.ramp[z]], [ls, 'a shelf road', P.side[z]], [rs, 'the other shelf road', P.side[z]]];
      // (Each lane's and shelf's far half is the other's twin: a way is its own tiles on this half and, on the other, the
      // tiles that lead on from them.)
      const all = new Uint8Array(N);
      for (const [ts] of ways) for (const t of ts) all[t] = all[N - 1 - t] = 1;
      const home = walk(A);
      check(home[B] > 0, label + ' the colonies reach each other');
      check(walk(A, all)[B] < 0, label + ' no other way across');
      ways.forEach(([ts, name, w], k) => {
        const shut = all.slice(), far = [1, 0, 2, 4, 3][k]; // (this side's left lane goes on as the twin of the right one)
        for (const t of ts) shut[t] = 0;
        for (const t of ways[far][0]) shut[N - 1 - t] = 0;
        check(ts.length > 0 && ts.every((t) => home[t] >= 0), label + ' ' + name + ' is reached');
        check(slides(w, shut, k < 2), label + ' ' + name + ' is open by itself, ' + w + ' wide');
        if (k !== 2 || w > 2) check(slides(Math.max(3, Math.min(w, 4)), shut), label + ' ' + name + ' takes a road and a track');
      });
      // The hill and the shelves: climbed by their own ramps only.
      for (let t = 0; t < N; t++) {
        const k = plan.kind[t];
        if (k === NK_SHELF || k === NK_HILL) for (const v of next(t)) if (S.terrain[v] === T_GROUND && plan.kind[v] !== k && plan.kind[v] !== NK_RAMP) check(!canStep(t, v), label + ' climbed off its ramp at ' + (t % W) + ',' + ((t / W) | 0));
        if (S.terrain[t] === T_GROUND && home[t] < 0 && plan.dz[t] <= 6) check(false, label + ' shut in at ' + (t % W) + ',' + ((t / W) | 0));
      }
      // Its fields.
      for (const [f, res, name] of [[plan.crystal, R_CRYSTAL, 'the hill\\'s Crystal'], [plan.ore, R_ORE, 'the forecourt\\'s Ore'], [plan.oil, R_OIL, 'the forecourt\\'s Oil']]) {
        let n = 0, m = 0, r = 0;
        for (let t = 0; t < N; t++) if (dist2(t % W, (t / W) | 0, f[0], f[1]) <= f[2] * f[2]) { m++; if (S.res[t] === res && home[t] >= 0) { n++; if (richRes(t)) r++; } }
        check(n >= m / 2 && n >= 2, label + ' ' + name + ': ' + n + ' of ' + m);
        if (res !== R_OIL) check(r === n, label + ' ' + name + ' is rich');
      }
      if (nuke) check(S.res[plan.balcony] === R_URANIUM && S.res[N - 1 - plan.balcony] === R_URANIUM, label + ' Uranium on the balconies');
      const far = walk(B), post = S.posts[0], pt = post && tIdx(post.x, post.y);
      check(S.posts.length === 1 && plan.kind[pt] === NK_HILL && Math.abs(home[pt] - far[pt]) <= 4, label + ' the Trade Post stands on the hill, as near both: ' + (post && home[pt] + ' ' + far[pt]));
      const again = generateMapAgain(S.seed);
      check(again, label + ' the same again');
      cases++;
    }
  }
  function generateMapAgain(seed) {
    const st = S.settings, was = S, sum = () => { let h = 7; for (const k of ['terrain', 'elev', 'ramp', 'res', 'amt', 'fert']) for (let t = 0; t < S[k].length; t++) h = (Math.imul(h, 31) + S[k][t]) | 0; return h; };
    const one = sum();
    newGame({ ...st, seed });
    return sum() === one;
  }
  if (bad.length) { console.log(bad.slice(0, 40).join('\\n') + (bad.length > 40 ? '\\n... ' + bad.length + ' in all' : '')); }
  assert.equal(bad.length, 0, bad.length + ' wrong');
  return cases;
`)(assert, () => {}, +(process.argv[2] || 60));
console.log('choke-test: ' + cases + ' maps OK');

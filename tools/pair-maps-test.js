// 2 vs 2 on The Narrows and The Vale (SHAPE_PRESETS pair4, pairMap in js/world.js): on every size, seed and Terrain two allies
// land side by side at each end, the half turn holds tile for tile (so the teams are alike), every colony walks to every
// other by each of the map's ways alone, and each has its own fields at home.
// Usage: node tools/pair-maps-test.js [seeds a size (default 24; Huge and up a third of it)] [first seed] [map: narrows, vale]
const { readFileSync } = require('node:fs');
const path = require('node:path');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs', 'territories', 'titanium'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');
const SEEDS = +process.argv[2] || 24, FIRST = +process.argv[3] || 1, ONLY = process.argv[4] || '';

const out = new Function('sfx', 'SEEDS', 'FIRST', 'ONLY', source + `
  const sum = [], bad = [];
  let cases = 0;
  for (const shape of SHAPE_PRESETS.map((s, k) => k).filter((k) => SHAPE_PRESETS[k].pair4 && (!ONLY || SHAPE_PRESETS[k].name.toLowerCase().includes(ONLY)))) for (let size = 0; size < SIZE_PRESETS.length - 1; size++) {
    const P = SHAPE_PRESETS[shape], st = { apart: 0, near: [1e9, 0], far: [1e9, 0], lean: 0, field: {}, ups: {}, ms: 0, n: 0 };
    for (let k = 0; k < (size > 2 ? Math.ceil(SEEDS / 3) : SEEDS); k++) for (const rough of [0, 2, 4]) {
      const seed = FIRST + k, label = [P.name, SIZE_PRESETS[size].name, 'seed', seed, 'terrain', rough].join(' ');
      const ok = (c, what) => { if (!c) bad.push(label + ': ' + what); };
      const t0 = Date.now(), v = ['capture', 'uplinks', 'territories'][k % 3];
      const go = () => newGame({ shape, size, seed, rough, players: 4, teams: v !== 'uplinks', nuke: k % 2 === 1, caves: true, advanced: true, murmur: k % 4 === 3 ? 'active' : 'off', mode: 'versus', victory: v });
      go(); st.ms = Math.max(st.ms, Date.now() - t0); st.n++; cases++;
      const { W, H } = S, N = W * H, Ls = S.players.filter((p) => p.lander).map((p) => getE(p.lander)), at = Ls.map((L) => tIdx(L.x, L.y));
      ok(Ls.length === 4 && at[2] === N - 1 - at[0] && at[3] === N - 1 - at[1] && Ls[0].y === Ls[1].y && Ls[0].x < Ls[1].x, 'four landing sites, in order');
      if (v !== 'uplinks') ok(S.teams && S.teams.join() === '0,0,1,1', 'two teams');
      for (const a of ['terrain', 'elev', 'ramp', 'res', 'amt', 'fert']) for (let t = 0; t < N / 2; t++) if (S[a][t] !== S[a][N - 1 - t] && S.res[t] !== R_TITANIUM && S.res[N - 1 - t] !== R_TITANIUM) { ok(false, a + ' differs at ' + (t % W) + ',' + ((t / W) | 0)); break; }
      // (Titanium goes down last, evened out by the walks to it: its twin within two tiles.)
      for (let t = 0; t < N; t++) if (S.res[t] === R_TITANIUM) { const u = N - 1 - t; let on = false; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const x = (u % W) + di, y = ((u / W) | 0) + dj; if (inMap(x, y) && S.res[tIdx(x, y)] === R_TITANIUM) on = true; } if (!on) { ok(false, 'Titanium with no twin'); break; } }
      const near = (t, f) => { const i = t % W; if (i > 0) f(t - 1); if (i < W - 1) f(t + 1); if (t >= W) f(t - W); if (t + W < N) f(t + W); };
      const walk = (from, shut) => {
        const d = new Int32Array(N).fill(-1), q = [from]; d[from] = 0;
        for (let h = 0; h < q.length; h++) near(q[h], (u) => { if (d[u] < 0 && !(shut && shut[u]) && walkable(u) && canStep(q[h], u)) { d[u] = d[q[h]] + 1; q.push(u); } });
        return d;
      };
      const D = at.map((t) => walk(t));
      ok(at.every((t) => D[0][t] >= 0 && D[1][t] >= 0), 'all four reach each other');
      const ally = D[0][at[1]], foe = [Math.min(D[0][at[2]], D[0][at[3]]), Math.min(D[1][at[2]], D[1][at[3]])];
      st.near = [Math.min(st.near[0], ally), Math.max(st.near[1], ally)]; st.far = [Math.min(st.far[0], ...foe), Math.max(st.far[1], ...foe)]; st.lean = Math.max(st.lean, Math.abs(foe[0] - foe[1]));
      ok(ally < Math.min(...foe), 'allies are nearer each other (' + ally + ') than the foes (' + foe + ')');
      ok(ally <= (Ls[1].x - Ls[0].x) * 1.6 + 6, 'a short way between allies: ' + ally + ' steps');
      // Each way across alone lets both through; with all of them shut nobody gets across.
      const ways = [...S.choke, ...S.chokeWide], tw = (ts) => ts.map((t) => N - 1 - t), all = new Uint8Array(N);
      for (const w of ways) for (const t of [...w, ...tw(w)]) all[t] = 1;
      ok(at.slice(0, 2).every((t) => { const d = walk(t, all); return d[at[2]] < 0 && d[at[3]] < 0; }), 'no other way across');
      const onlyBy = P.vale ? [[S.choke[0], S.choke[0]], [S.chokeWide[0], S.chokeWide[0]], [S.choke[0], S.chokeWide[0]]] : [[S.chokeWide[0], S.chokeWide[1]], [S.chokeWide[1], S.chokeWide[0]], [S.chokeWide[2], S.chokeWide[2]], [S.choke[0], S.choke[1]], [S.choke[1], S.choke[0]]];
      onlyBy.forEach(([a, b], n) => { const m = all.slice(); for (const t of [...a, ...tw(b)]) m[t] = 0; if (!P.vale && n < 3) for (const t of [...S.chokeWide[2]]) if (n < 2) m[t] = m[N - 1 - t] = 1; const d = walk(at[0], m); ok(d[at[2]] >= 0 && d[at[3]] >= 0 && d[at[1]] >= 0, 'way ' + n + ' alone'); });
      // Each colony's own fields: on its own half, nearer it than its ally, and walked to.
      for (const p of [0, 1]) for (const [nm, r, least] of [['ore', R_ORE, size ? 5 : 4], ['crystal', R_CRYSTAL, size ? 5 : 4], ['oil', R_OIL, 1], ['stone', R_BOULDER, 3], ['fiber', R_STALK, 8]]) {
        let n = 0, start = 0;
        for (let t = N / 2; t < N; t++) if (S.res[t] === r && D[p][t] >= 0) { const [d, e] = [p, 1 - p].map((q) => dist(t % W, (t / W) | 0, Ls[q].x, Ls[q].y)); if (d <= e && d <= 17 + size * 3) n++; if (d <= HOME_FIELD_R) start++; }
        const f = st.field[nm] || (st.field[nm] = [1e9, 1e9]); f[p] = Math.min(f[p], n);
        ok(n >= least, 'colony ' + p + ' has ' + n + ' tiles of ' + nm + ' near home');
        if (nm === 'ore' || nm === 'crystal') ok(start >= HOME_FIELD, 'colony ' + p + "'s starter " + nm + ': ' + start);
      }
      const p = S.posts[0]; ok(S.posts.length === 1 && dist(p.x, p.y, (W - 1) / 2, (H - 1) / 2) < 6, 'a Trade Post in the middle');
      if (v === 'uplinks') {
        const n = (S.uplinks || []).length; st.ups[n] = (st.ups[n] || 0) + 1; ok(n >= 2, n + ' Uplinks');
        // (as near one team as the other, as a set)
        const c = [0, 2].map((a) => S.uplinks.map((u) => Math.min(D[a][tIdx(u.x, u.y)], D[a + 1][tIdx(u.x, u.y)])).sort((x, y) => x - y)); ok(c[0].every((x, i) => Math.abs(x - c[1][i]) <= 6), 'Uplinks even: ' + JSON.stringify(c));
      }
      if (v === 'territories') { const m = S.terr ? S.terr.m : []; ok(S.victory === 'territories' && m.length >= 8, m.length + ' territories'); ok(m.every((a) => m.some((b) => Math.abs(a.x + b.x - W + 1) <= 2 && Math.abs(a.y + b.y - H + 1) <= 2)), 'territories in twins'); }
      if (k % 8 === 0) { const h = () => [...S.terrain, ...S.elev, ...S.ramp, ...S.res, ...S.amt, ...S.fert].join(); const a = h(); go(); ok(a === h(), 'the same planet from the same seed'); }
    }
    sum.push([P.name, SIZE_PRESETS[size].name.padEnd(8), st.n + ' maps', 'slowest ' + st.ms + ' ms', 'to the ally ' + st.near.join('-'), 'to the nearest foe ' + st.far.join('-') + ' (allies differ by up to ' + st.lean + ')', 'least fields ' + JSON.stringify(st.field), 'Uplinks ' + JSON.stringify(st.ups)].join(', '));
  }
  return { sum, bad, cases };
`)(() => {}, SEEDS, FIRST, ONLY);
for (const l of out.sum) console.log(l);
if (out.bad.length) { console.log(out.bad.slice(0, 40).join('\n')); console.log('pair-maps-test: ' + out.bad.length + ' faults on ' + out.cases + ' maps'); process.exit(1); }
console.log('pair-maps-test: ' + out.cases + ' maps OK');

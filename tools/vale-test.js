// The Vale (SHAPE_PRESETS vale, valePlan and valeShape in js/world.js): on every size, seed and Terrain, two ridges
// part the colonies from the vale between them, and each has its wide gate and its narrow one and no other way through.
// Usage: node tools/vale-test.js [seeds a size (default 60; Immense and Planetary a quarter of it)] [first seed]
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');
const SEEDS = +process.argv[2] || 60, FIRST = +process.argv[3] || 1;

const out = new Function('assert', 'sfx', 'SEEDS', 'FIRST', source + `
  const shape = SHAPE_PRESETS.findIndex((s) => s.vale);
  const sum = [], bad = [];
  let cases = 0;
  for (let size = 0; size < SIZE_PRESETS.length; size++) {
    const st = { n: 0, ms: [], wide: [], slim: [], ww: [], wn: [], nn: [], post: [], lost: 0, shut: [], home: {}, vale: {} };
    for (let k = 0; k < (size > 3 ? Math.ceil(SEEDS / 4) : SEEDS); k++) for (const rough of [0, 2, 4]) {
      const seed = FIRST + k, label = [SIZE_PRESETS[size].name, 'seed', seed, 'terrain', rough].join(' ');
      const ok = (c, what) => { if (!c) bad.push(label + ': ' + what); };
      const t0 = Date.now();
      newGame({ shape, size, seed, rough, players: 2, nuke: k % 2 === 1, murmur: 'off', mode: 'versus' });
      st.ms.push(Date.now() - t0); st.n++; cases++;
      const { W, H } = S, N = W * H, half = H / 2, [a, b] = S.players.slice(0, 2).map((p) => getE(p.lander)), A = tIdx(a.x, a.y), B = tIdx(b.x, b.y);
      let twin = true;
      for (let t = 0; t < N && twin; t++) { const u = N - 1 - t; twin = S.terrain[t] === S.terrain[u] && S.elev[t] === S.elev[u] && S.ramp[t] === S.ramp[u] && S.res[t] === S.res[u] && S.amt[t] === S.amt[u] && S.fert[t] === S.fert[u]; }
      if (!twin) for (const k of ['terrain', 'elev', 'ramp', 'res', 'amt', 'fert']) for (let t = 0; t < N / 2; t++) if (S[k][t] !== S[k][N - 1 - t]) { bad.push(label + ': ' + k + ' differs at ' + (t % W) + ',' + ((t / W) | 0) + ' (' + S[k][t] + ', ' + S[k][N - 1 - t] + ')'); break; }
      ok(S.choke && S.choke.length === 1 && S.chokeWide && S.chokeWide.length === 1 && S.vale && S.vale.gates.length === 2, 'its gates are listed');
      const near = (t, f) => { const i = t % W; if (i > 0) f(t - 1); if (i < W - 1) f(t + 1); if (t >= W) f(t - W); if (t + W < N) f(t + W); };
      const walk = (from, shut) => {
        const d = new Int32Array(N).fill(-1), q = [from]; d[from] = 0;
        for (let h = 0; h < q.length; h++) near(q[h], (v) => { if (d[v] < 0 && !(shut && shut[v]) && walkable(v) && canStep(q[h], v)) { d[v] = d[q[h]] + 1; q.push(v); } });
        return d;
      };
      const slim = S.choke[0], wide = S.chokeWide[0], tw = (ts) => ts.map((t) => N - 1 - t), shut = (...ls) => { const m = new Uint8Array(N); for (const l of ls) for (const t of l) m[t] = 1; return m; };
      const V = VALE, need = { wide: V.wide[size], slim: V.slim[size] };
      // Every row of each gate, from the ramp up, is open and as wide as said; the ramp's row climbs all the way across.
      for (const g of S.vale.gates) {
        const w = g.wide ? need.wide : need.slim;
        let least = 99;
        for (let j = g.y0; j <= g.y1; j++) {
          // (the open tiles round the gate's middle in this row)
          let best = 0, run = 0;
          for (let i = g.x - 5; i <= g.x + g.w + 5; i++) { const t = tIdx(i, j), on = i >= 0 && i < W && S.terrain[t] === T_GROUND && S.elev[t] === (j === g.y0 ? S.vale.lv : S.vale.lv + 1); run = on ? run + 1 : 0; best = Math.max(best, run); }
          least = Math.min(least, best);
        }
        ok(least >= w, (g.wide ? 'the wide' : 'the narrow') + ' gate is ' + least + ' wide, not ' + w);
        st[g.wide ? 'wide' : 'slim'].push(least);
        for (let i = g.x; i < g.x + g.w; i++) { const t = tIdx(i, g.y0); ok(S.ramp[t] === 1 && S.elev[t] === S.vale.lv && canStep(t, t + W) && canStep(t, t - W), 'a ramp right across the gate'); }
        // A road or track three tiles wide goes through it, from the vale to the landing site's level ground.
      }
      const open = walk(A);
      ok(open[B] >= 0, 'the colonies reach each other');
      ok(walk(A, shut(slim, wide))[B] < 0, 'nowhere else through my ridge');
      const ways = [['ww', [slim, tw(slim)]], ['wn', [slim, tw(wide)]], ['nn', [wide, tw(wide)]]].map(([nm, l]) => { const d = walk(A, shut(...l))[B]; ok(d >= 0, 'by ' + nm + ' alone'); st[nm].push(d); });
      st.shut.push(slim.length + wide.length);
      // Three abreast, all the way from base to base, by each pair of gates: a robot three tiles wide (its middle tile), on ramps straight up or down.
      const fat = new Uint8Array(N), clear3 = (t) => { const i = t % W, j = (t / W) | 0; if (i < 1 || j < 1 || i > W - 2 || j > H - 2) return false; for (let y = j - 1; y <= j + 1; y++) for (let x = i - 1; x <= i + 1; x++) if (!walkable(tIdx(x, y))) return false; return true; };
      for (let t = 0; t < N; t++) fat[t] = clear3(t) ? 0 : 1;
      const step3 = (t, u) => { const o = Math.abs(u - t) === 1 ? W : 1; return [0, o, -o].every((q) => canStep(t + q, u + q)); };
      const walk3 = (from, no) => { const d = new Int32Array(N).fill(-1), q = [from]; d[from] = 0; for (let h = 0; h < q.length; h++) near(q[h], (v) => { if (d[v] < 0 && !fat[v] && !no[v] && step3(q[h], v)) { d[v] = d[q[h]] + 1; q.push(v); } }); return d; };
      const d1 = walk3(A, shut(slim, tw(slim))), d2 = walk3(A, shut(wide, tw(wide)));
      ok(d1[B] >= 0, 'three abreast by the wide gates'); ok(d2[B] >= 0, 'three abreast by the narrow gates');
      // No ground that can't be walked to within 6 tiles of the shape; no scrap of rock by a gate.
      const zone = valePlan(seed, W, H).zone;
      let lost = 0;
      for (let t = half * W; t < N; t++) if (S.terrain[t] === T_GROUND && open[t] < 0) { const i = t % W, j = (t / W) | 0; let by = false; for (let y = Math.max(half, j - 6); y <= Math.min(H - 1, j + 6) && !by; y++) for (let x = Math.max(0, i - 6); x <= Math.min(W - 1, i + 6); x++) if (zone[(y - half) * W + x] !== VZ_HOME) { by = true; break; } if (by) lost++; st.lost++; }
      ok(!lost, lost + ' tiles nobody can reach by the ridge');
      const seen = new Uint8Array(N);
      for (let t = 0; t < N; t++) { if (S.terrain[t] !== T_ROCK || seen[t]) continue; const q = [t]; seen[t] = 1; for (let h = 0; h < q.length; h++) near(q[h], (u) => { if (!seen[u] && S.terrain[u] === T_ROCK) { seen[u] = 1; q.push(u); } }); if (q.length < 6 && !S.landmarks) ok(false, 'a scrap of ' + q.length + ' rock at ' + (q[0] % W) + ',' + ((q[0] / W) | 0)); }
      // The vale is low and level, all of it, and the fields lie where they should, at least half their tiles, in reach.
      const cx = (W - 1) / 2, cy = (H - 1) / 2, f = S.vale.gates[0].x + S.vale.gates[0].w / 2 > W / 2 ? 1 : -1, e = 0.8 * W / 2, deep = (u) => S.vale.edge[clamp(Math.round(cx + f * u), 0, W - 1)];
      const lu = V.block.u[size] * 0.36, lv = (u) => Math.max(3 + 0.6 * size, deep(u) - V.soil[size] - 0.6);
      // From Medium up two rocks part it into three lanes: along the middle rows (one rock may stand a little above the other) three stretches of open ground, each four tiles or wider.
      if (size) { const runs = []; for (let i = 0, n = 0; i <= W; i++) { if (i < W && [-2, -1, 0, 1].every((r) => S.terrain[(half + r) * W + i] === T_GROUND)) n++; else { if (n) runs.push(n); n = 0; } } ok(runs.length === 3 && Math.min(...runs) >= 4 || V.tors[size] + V.tarns[size] > 0 && runs.length >= 3, 'three lanes: ' + runs); }
      for (const [nm, u, v, r, kind] of [['Ore', e, 0.45 * deep(e), V.ore[size], R_ORE], ['Crystal', -e, 0.45 * deep(-e), V.crystal[size], R_CRYSTAL], ...(size ? [['Oil', lu, lv(lu), V.oil[size], R_OIL], ['soil', -lu, lv(-lu), V.soil[size], 0]] : [['Oil', 4, 1, V.oil[size], R_OIL], ['soil', -4, V.mid[size] / 2, V.soil[size], 0]])]) {
        let all = 0, on = 0;
        for (let j = Math.floor(cy + v - r); j <= Math.ceil(cy + v + r); j++) for (let i = Math.floor(cx + f * u - r); i <= Math.ceil(cx + f * u + r); i++) if (dist2(i, j, cx + f * u, cy + v) <= r * r) { all++; const t = tIdx(i, j); if (open[t] >= 0 && (kind ? S.res[t] === kind : S.fert[t])) on++; }
        ok(on * 2 >= all, 'the vale has its ' + nm + ' (' + on + ' of ' + all + ')');
      }
      if (S.settings.nuke) { let n = 0; for (let t = 0; t < N; t++) if (S.res[t] === R_URANIUM) n++; ok(n >= 2, 'Uranium in the vale'); }
      for (const [nm, kind] of [['ore', R_ORE], ['crystal', R_CRYSTAL], ['stone', R_BOULDER], ['fiber', R_STALK], ['oil', R_OIL]]) {
        let h = 0, v = 0; for (let t = half * W; t < N; t++) if (S.res[t] === kind) { if (valeTile(t) || zone[t - half * W] === VZ_VALE) v += S.amt[t]; else h += S.amt[t]; if (open[t] < 0) ok(false, nm + ' nobody can reach'); }
        st.home[nm] = (st.home[nm] || 0) + h; st.vale[nm] = (st.vale[nm] || 0) + v;
        if (nm !== 'stone' && nm !== 'fiber') ok(h > 0 && v > 0, nm + ' at home and in the vale');
      }
      const p = S.posts[0]; ok(S.posts.length === 1 && p, 'a Trade Post');
      if (p) { const d = Math.abs(open[tIdx(p.x, p.y)] - walk(B)[tIdx(p.x, p.y)]); st.post.push(d); ok(d <= 4, 'the Trade Post is ' + d + ' steps nearer one colony'); }
      // The same planet from the same seed.
      if (k % 10 === 0) { const h = [...S.terrain, ...S.elev, ...S.ramp, ...S.res, ...S.amt, ...S.fert].join(); newGame({ shape, size, seed, rough, players: 2, nuke: k % 2 === 1, murmur: 'off', mode: 'versus' }); ok(h === [...S.terrain, ...S.elev, ...S.ramp, ...S.res, ...S.amt, ...S.fert].join(), 'the same from the same seed'); }
    }
    const rg = (l) => Math.min(...l) + '-' + Math.max(...l), md = (l) => l.slice().sort((x, y) => x - y)[l.length >> 1];
    sum.push([SIZE_PRESETS[size].name.padEnd(9), st.n + ' maps', 'ms ' + md(st.ms) + ' (most ' + Math.max(...st.ms) + ')', 'wide gate ' + rg(st.wide), 'narrow ' + rg(st.slim), 'steps wide-narrow ' + rg(st.wn), 'wide-wide ' + rg(st.ww), 'narrow-narrow ' + rg(st.nn), 'to shut ' + rg(st.shut), 'post off by ' + rg(st.post),
      'home/vale ' + Object.keys(st.home).map((k) => k + ' ' + Math.round(st.home[k] / st.n) + '/' + Math.round(st.vale[k] / st.n)).join(' '), 'unreached ' + st.lost].join(', '));
  }
  return { cases, sum, bad };
`)(assert, () => {}, SEEDS, FIRST);
for (const l of out.sum) console.log(l);
if (out.bad.length) { console.log(out.bad.slice(0, 40).join('\n')); console.log('vale-test: ' + out.bad.length + ' faults on ' + out.cases + ' maps'); process.exit(1); }
console.log('vale-test: ' + out.cases + ' maps OK');

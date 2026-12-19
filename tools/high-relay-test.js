// High Relay (SHAPE_PRESETS summit): on every size, terrain, seed and player count, the peak stands in the middle, its top
// the only ground on the top level, PEAK.climbs levels above its foot; the one Uplink stands on its top, with Uplinks
// Victory and with Capture; the only ways up are the switchback roads, one facing each colony, each a one-lane ramp per
// climb, alternating ends; every colony walks up its road to the Uplink, and every road is as long as the others (tile for
// tile with two or four colonies; within a step or two, rounded the same way, with three); the slopes hold rich Ore and
// Crystal; no Trade Post on the peak. The same settings give the same map.
// Usage: node tools/high-relay-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');

const run = new Function('assert', 'sfx', source + `
  const shape = SHAPE_PRESETS.findIndex((s) => s.summit);
  assert.ok(shape > 0, 'High Relay is a map type');
  assert.equal(maxPlayers(shape), 4, 'up to four colonies');
  assert.equal(minPlayers(shape), 2, 'two or more');
  assert.equal(SHAPE_PRESETS[shape].victoryDefault, 'uplinks', 'Uplinks is its Victory');
  let cases = 0;
  const lengths = [];
  for (let players = 2; players <= 4; players++) {
    for (let size = 1; size < SIZE_PRESETS.length; size++) {
      if (mapSizeForPlayers(size, players) !== size) continue;
      for (const rough of [0, 2, 4]) {
        for (const seed of [3, 17, 58]) {
          const victory = seed === 17 ? 'capture' : 'uplinks';
          const opts = { shape, size, seed, rough, players, victory, mode: 'versus', murmur: 'off', biome: ['desert', 'jungle', 'polar', 'volcanic', 'lunar'][(seed + rough) % 5] };
          newGame(opts);
          const { W, H } = S, N = W * H, P = S.summit, label = [players + 'p', SIZE_PRESETS[size].name, 'rough ' + rough, 'seed ' + seed, victory].join(' ');
          assert.ok(P, label + ': the peak');
          const Ls = S.players.map((Q) => getE(Q.lander)), top = P.top, cx = (W - 1) / 2, cy = (H - 1) / 2;
          // The one Uplink, on the top.
          assert.equal((S.uplinks || []).length, 1, label + ': one Uplink');
          const U = S.uplinks[0], ut = tIdx(U.x, U.y);
          assert.ok(S.terrain[ut] === T_GROUND && S.elev[ut] === top && dist(U.x, U.y, cx, cy) <= 1, label + ': the Uplink on the top, in its middle');
          // The top: the ground on its level joined to the Uplink, and nothing else on the map that high; the peak PEAK.climbs above the colonies.
          const on = new Uint8Array(N), q = [ut];
          on[ut] = 1;
          for (let h = 0; h < q.length; h++) {
            const t = q[h], i = t % W;
            for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && !on[u] && S.terrain[u] === T_GROUND && S.elev[u] === top) { on[u] = 1; q.push(u); }
          }
          for (let t = 0; t < N; t++) if (S.terrain[t] === T_GROUND && S.elev[t] >= top) assert.ok(on[t], label + ': the top is the only high ground');
          assert.ok(q.length >= 70, label + ': room on the top for the Uplink and its guns (' + q.length + ' tiles)');
          for (const L of Ls) assert.ok(S.elev[tIdx(L.x, L.y)] <= top - PEAK.climbs, label + ': every colony below the peak\\'s foot');
          // The roads: one a colony, PEAK.climbs ramps each, the only ramps on the peak.
          assert.equal(P.roads.length, players, label + ': a road for each colony');
          const rampsOn = [];
          for (let t = 0; t < N; t++) if (S.ramp[t] && dist(t % W, (t / W) | 0, cx, cy) < P.rd - 0.5) rampsOn.push(t);
          const roadTiles = new Set(P.roads.flat());
          assert.equal(roadTiles.size, players * PEAK.climbs, label + ': ' + PEAK.climbs + ' ramps a road (' + P.roads.map((r) => r.length).join(', ') + ')');
          for (const t of rampsOn) assert.ok(roadTiles.has(t), label + ': no other ramp on the peak (' + (t % W) + ',' + ((t / W) | 0) + ')');
          for (const t of roadTiles) assert.ok(S.ramp[t], label + ': each road tile a ramp');
          // Each road faces its colony; its ramps switch ends (across the road's middle line).
          P.roads.forEach((road, k) => {
            const L = Ls[k], a = Math.atan2(L.y - cy, L.x - cx), side = (t) => Math.sign(Math.sin(Math.atan2(((t / W) | 0) - cy, (t % W) - cx) - a));
            const ft = road[0], fa = Math.atan2(((ft / W) | 0) - cy, (ft % W) - cx);
            assert.ok(Math.cos(fa - a) > 0.7, label + ': road ' + k + ' faces its colony');
            for (let n = 1; n < road.length; n++) assert.equal(side(road[n]), -side(road[n - 1]), label + ': road ' + k + ' switches back at each ramp');
          });
          // Every colony walks up, and each road is as long as the others: steps from its foot ramp onto the top.
          for (const L of Ls) assert.ok(walkFrom(L)[ut], label + ': colony at ' + L.x + ',' + L.y + ' walks to the Uplink');
          const steps = (from) => {
            const d = new Int32Array(N).fill(-1), qq = [from];
            d[from] = 0;
            for (let h = 0; h < qq.length; h++) {
              const t = qq[h], i = t % W;
              for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && d[u] < 0 && walkable(u) && canStep(t, u) && dist(u % W, (u / W) | 0, cx, cy) < P.rd) { d[u] = d[t] + 1; qq.push(u); }
            }
            let best = Infinity;
            for (const t of q) if (d[t] >= 0) best = Math.min(best, d[t]);
            return best;
          };
          const len = P.roads.map((r) => steps(r[0]));
          assert.ok(len.every((n) => n > 0 && n < Infinity), label + ': each road reaches the top (' + len.join(', ') + ')');
          assert.ok(Math.max(...len) - Math.min(...len) <= (players === 3 ? 2 : 0), label + ': the roads as long as each other (' + len.join(', ') + ')');
          lengths.push(len[0]);
          // Rich fields on the slopes, round the peak's foot; no Trade Post on the peak or at its foot.
          let ore = 0, crystal = 0;
          for (let t = 0; t < N; t++) { const r = dist(t % W, (t / W) | 0, cx, cy); if (r >= P.rd && r <= P.rd + 4.5) { if (S.res[t] === R_ORE) ore++; if (S.res[t] === R_CRYSTAL) crystal++; } }
          assert.ok(ore >= players * 4 && crystal >= players * 4, label + ': Ore and Crystal on the slopes (' + ore + ', ' + crystal + ')');
          for (const p of S.posts || []) assert.ok(dist(p.x, p.y, cx, cy) > P.rd + 2, label + ': no Trade Post on the peak');
          // The same map from the same settings.
          const snap = [S.terrain.slice(), S.elev.slice(), S.ramp.slice(), S.res.slice(), S.amt.slice(), JSON.stringify(S.uplinks), JSON.stringify(S.summit)];
          newGame(opts);
          assert.deepEqual([S.terrain, S.elev, S.ramp, S.res, S.amt, JSON.stringify(S.uplinks), JSON.stringify(S.summit)], snap, label + ': the same from the same seed');
          cases++;
        }
      }
    }
  }
  return { cases, lo: Math.min(...lengths), hi: Math.max(...lengths) };
`);
const { cases, lo, hi } = run(assert, () => {});
console.log('High Relay: ' + cases + ' layouts: one Uplink on the top, a switchback road for each colony (' + lo + ' to ' + hi + ' steps from its foot to the top), all as long as each other, every colony walks up.');

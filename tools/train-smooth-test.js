// Headless check that trains are drawn moving smoothly along their track (railGlide, drawFreightTrain): a Freight Train
// and a Streamliner run, with the real game code, a line of straight track over a level crossing, a 90° curve, a long
// staircase of curves (track laid on a diagonal), another curve and straight track to a Rail Station. Each step the
// drawn locomotive (railGlide) and its wagons (following the trail of where it was drawn, as the renderer does) are
// measured:
//  1. Straight track (level crossing included): no sideways offset from the track's centre line, heading unchanged.
//  2. The diagonal: the locomotive runs along the straight diagonal line (no zig-zag), turned at 45° throughout, and
//     so are its wagons (no swinging from side to side).
//  3. Curves: the heading turns by small steps only (no snapping), and the drawn point never jumps.
//  4. Drawing only: the simulation still runs from tile centre to tile centre, the same as before.
// The old drawing (the locomotive at its simulated point, turned at most 11 rad/s toward the way it heads, with an
// off-road bot's scatter and a road's lane offset) is measured too, for comparison.
// Run: node tools/train-smooth-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const runLine = (stream) => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return JSON.parse(vm.runInContext(`JSON.stringify((() => {
    newGame({ seed: 5, mode: 'versus', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
    for (const P of S.players) P.aiT = 1e9;
    for (const u of S.bots) if (BOTS[u.type].rail || BOTS[u.type].tanker) u.dead = true;
    for (let j = 1; j <= 60; j++) for (let i = 1; i <= 60; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
    // East along row 5 (a road crosses at column 12), a curve at (20, 5), down the diagonal to (40, 25), a curve, south to a station.
    const tiles = [];
    for (let i = 5; i <= 20; i++) tiles.push([i, 5]);
    let i = 20, j = 5;
    while (i < 40) { j++; tiles.push([i, j]); i++; tiles.push([i, j]); }
    for (let jj = 26; jj <= 35; jj++) tiles.push([40, jj]);
    for (const [a, b] of tiles) setRail(tIdx(a, b), true, 0);
    for (let jj = 2; jj <= 9; jj++) setRoad(12, jj, true, 0);
    addBuilding(0, 'station', 4, 5, true);
    const B = addBuilding(0, 'station', 40, 36, true);
    const T = addBot(0, 'freight', 5, 5); T.bat = 100; ${stream ? 'T.stream = 1;' : ''}
    T.task = { type: 'home', bld: B.id };
    const ok = goTo(T, B.x, B.y);
    // The renderer's way, per frame (two to a step at 60 fps): old and new.
    const F = 1 / 60, turn = 11 * F, lane = S.road[tIdx(12, 5)] === 1 ? LANE_OFFSET : 0;
    const hx = (hash2(T.id, 1, 9) - 0.5) * 0.25, hy = (hash2(T.id, 2, 9) - 0.5) * 0.25;
    let rface, tr = null;
    const at = (d) => {
      if (d < 0) return railGlide(T, -d);
      let acc = 0;
      for (let k = 1; k < tr.length; k++) {
        const a = tr[k - 1], b = tr[k], l = Math.sqrt(dist2(a.x, a.y, b.x, b.y));
        if (acc + l >= d && l > 0) { const f = (d - acc) / l; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
        acc += l;
      }
      return tr[tr.length - 1];
    };
    const ang = (d) => { const f = at(d - 0.25), b = at(d + 0.25); return Math.atan2(f.y - b.y, f.x - b.x); };
    // (The old way: its wagons along the trail of its simulated point.)
    let to = null;
    const atO = (d) => {
      let acc = 0;
      for (let k = 1; k < to.length; k++) {
        const a = to[k - 1], b = to[k], l = Math.sqrt(dist2(a.x, a.y, b.x, b.y));
        if (acc + l >= d && l > 0) { const f = (d - acc) / l; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
        acc += l;
      }
      return to[to.length - 1];
    };
    const angO = (d) => { const f = atO(Math.max(0, d - 0.25)), b = atO(d + 0.25); return Math.atan2(f.y - b.y, f.x - b.x); };
    const log = [];
    for (let k = 0; k < 30 * 40 && T.path; k++) {
      simStep(SIM_STEP);
      if (!T.path || T.inside) break; // (in at the far station)
      for (let fr = 0; fr < 2; fr++) {
        const want = T.face || 0;
        rface = rface === undefined ? want : rface + clamp(wrapAngle(want - rface), -turn, turn);
        const onRoad = S.road[tIdx(Math.floor(T.x), Math.floor(T.y))] && T.path;
        const ox = onRoad ? -Math.sin(rface) * lane : hx, oy = onRoad ? Math.cos(rface) * lane : hy;
        const g = railGlide(T, 0);
        if (!tr) { tr = [{ x: g.x, y: g.y }]; for (let n = 1; n <= 12; n++) tr.push({ x: g.x - Math.cos(want) * n * 0.3, y: g.y - Math.sin(want) * n * 0.3 }); }
        if (dist2(tr[0].x, tr[0].y, g.x, g.y) > 0.0025) tr.unshift({ x: g.x, y: g.y });
        if (!to) { to = [{ x: T.x, y: T.y }]; for (let n = 1; n <= 12; n++) to.push({ x: T.x - Math.cos(want) * n * 0.3, y: T.y - Math.sin(want) * n * 0.3 }); }
        if (dist2(to[0].x, to[0].y, T.x, T.y) > 0.0025) to.unshift({ x: T.x, y: T.y });
        if (to.length > 120) to.length = 120;
        let len = 0;
        for (let n = 1; n < tr.length; n++) { len += Math.sqrt(dist2(tr[n - 1].x, tr[n - 1].y, tr[n].x, tr[n].y)); if (len > 3.6) { tr.length = n + 1; break; } }
        log.push({ sx: T.x, sy: T.y, old: [T.x + ox, T.y + oy, rface], nw: [g.x, g.y, ang(0)], cars: [1, 2, 3, 4].map((n) => ang(n * 0.62)), carsO: [1, 2, 3, 4].map((n) => angO(n * 0.62)) });
      }
    }
    return { ok, arrived: !T.path, log };
  })())`, c));
};

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const measure = (log, which) => {
  const r = { straightLat: 0, straightTurn: 0, diagLat: 0, diagSpread: 0, carSpread: 0, maxTurn: 0, maxJump: 0, simJump: 0 };
  const diag = [];
  for (let k = 0; k < log.length; k++) {
    const e = log[k], [x, y, a] = e[which];
    if (k > 0) {
      const p = log[k - 1][which];
      r.maxTurn = Math.max(r.maxTurn, Math.abs(wrap(a - p[2])));
      r.maxJump = Math.max(r.maxJump, Math.sqrt((x - p[0]) ** 2 + (y - p[1]) ** 2));
      r.simJump = Math.max(r.simJump, Math.sqrt((e.sx - log[k - 1].sx) ** 2 + (e.sy - log[k - 1].sy) ** 2)); // (how far it runs in a step)
    }
    // Straight east along row 5 (well clear of the curve at column 20): the centre line is y = 5.5, heading 0.
    if (e.sx > 6.5 && e.sx < 18.5 && e.sy === 5.5) { r.straightLat = Math.max(r.straightLat, Math.abs(y - 5.5)); r.straightTurn = Math.max(r.straightTurn, Math.abs(wrap(a))); }
    // Down the diagonal (well clear of its two ends): the line through the middles of the edges it crosses, x - y = 14.5.
    if (e.sx > 26 && e.sx < 37) {
      r.diagLat = Math.max(r.diagLat, Math.abs(x - y - 14.5) / Math.SQRT2);
      diag.push(a);
      for (const ca of which === 'nw' ? e.cars : e.carsO) r.carSpread = Math.max(r.carSpread, Math.abs(wrap(ca - Math.PI / 4)));
    }
  }
  r.diagSpread = Math.max(...diag.map((a) => Math.abs(wrap(a - Math.PI / 4))));
  for (const k of Object.keys(r)) r[k] = +r[k].toFixed(3);
  return r;
};

for (const stream of [0, 1]) {
  const name = stream ? 'Streamliner' : 'Freight Train';
  const run = runLine(stream);
  check(`${name}: runs the whole line`, run.ok && run.arrived, { ok: run.ok, arrived: run.arrived });
  const o = measure(run.log, 'old'), n = measure(run.log, 'nw');
  console.log(`  ${name} before: ${JSON.stringify(o)}`);
  console.log(`  ${name} after:  ${JSON.stringify(n)}`);
  check(`${name}: on straight track it stays on the centre line, heading unchanged (level crossing included)`, n.straightLat < 1e-6 && n.straightTurn < 1e-6, n);
  check(`${name}: down the diagonal it runs along the diagonal line (off it by ${n.diagLat} tiles, was ${o.diagLat})`, n.diagLat < 0.02, { n, o });
  check(`${name}: down the diagonal the locomotive keeps to 45° (within ${n.diagSpread} rad, was ${o.diagSpread})`, n.diagSpread < 0.05, { n, o });
  check(`${name}: down the diagonal its wagons keep to 45° too (within ${n.carSpread} rad, was ${o.carSpread})`, n.carSpread < 0.05, { n, o });
  check(`${name}: it turns by small steps only (at most ${n.maxTurn} rad a frame) and never jumps (${n.maxJump} tiles a frame, its step ${n.simJump})`, n.maxTurn < 0.3 && n.maxJump <= n.simJump + 0.005, n);
  // Drawing only: the simulated point is still on the tile-centre lines.
  const onLines = run.log.every((e) => Math.abs(e.sx - Math.round(e.sx - 0.5) - 0.5) < 2e-3 || Math.abs(e.sy - Math.round(e.sy - 0.5) - 0.5) < 2e-3);
  check(`${name}: the simulation still runs it along tile centres (drawing only)`, onLines, run.log.find((e) => !(Math.abs(e.sx - Math.round(e.sx - 0.5) - 0.5) < 2e-3 || Math.abs(e.sy - Math.round(e.sy - 0.5) - 0.5) < 2e-3)));
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);

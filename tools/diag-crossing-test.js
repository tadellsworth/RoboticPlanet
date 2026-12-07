// Headless check of level crossings on track laid on a diagonal (the owner's report of Dec 7 2026: "I had a train hit
// haulers here at this angled section"). Two lines of track, each a staircase of curve tiles (track dragged on a
// diagonal), cross a street grid with traffic lights, busy with Haulers and Freight Trucks; a train runs each line, the
// two in opposite directions, for several minutes. Layouts:
//   flat   straight double track crossing the streets at right angles (the control);
//   dr, dl two staircases a gap apart, running down-right and down-left: every street runs along the track a tile;
//   dr2, dl2 two staircases side by side (they join all along: a ladder of junctions), the streets on them for 2-4 tiles;
//   along  the control with a street laid lengthways over one line for 25 tiles.
// Pass: no train ever hits a road vehicle, the trains keep running and the road traffic still gets about.
// (Before the fix, 8 minutes with 120 vehicles: flat 0 hits, dr 0, dl 0, dr2 8, dl2 1, along 5.)
// Run: node tools/diag-crossing-test.js [minutes] [layouts,comma,separated]   (NCAR=n: vehicles; prints each layout's
// hits, vehicle trips and train trips)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const MINS = Number(process.argv[2]) || 3, NCAR = Number(process.env.NCAR) || 72;

const SCENE = (layout, mins, lights = 1, ncar = 72) => `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 3, events: false, murmur: 'off' });
  if (S.players[1]) S.players[1].aiT = 1e9;
  for (const u of S.bots) u.dead = true;
  for (let j = 2; j <= 66; j++) for (let i = 1; i <= 58; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = 0; S.road[t] = 0; }
  // Two lines, each from (x0, y0) for n steps: a staircase (a step across, then a step down) or a straight run.
  const lines = [];
  const lay = (x0, y0, sx, n) => {
    const ts = [];
    let i = x0, j = y0;
    ts.push(tIdx(i, j));
    for (let k = 0; k < n; k++) {
      if (sx === 0) i++; else { if (k % 2 === 0) i += sx; else j++; }
      ts.push(tIdx(i, j));
    }
    for (const t of ts) setRail(t, true, 0);
    lines.push(ts);
    return ts;
  };
  if ('${layout}' === 'dr') { lay(6, 4, 1, 92); lay(6, 7, 1, 92); }
  else if ('${layout}' === 'dr2') { lay(6, 4, 1, 92); lay(5, 5, 1, 86); }
  else if ('${layout}' === 'dl2') { lay(53, 4, -1, 92); lay(54, 5, -1, 86); }
  else if ('${layout}' === 'dl') { lay(53, 4, -1, 92); lay(53, 7, -1, 92); }
  else { lay(4, 29, 0, 50); lay(4, 31, 0, 50); } // ('flat', 'along')
  // A street grid over it: every road tile that meets the track is a level crossing.
  const roads = [];
  for (let x = 9; x <= 51; x += 6) for (let j = 3; j <= 62; j++) setRoad(x, j, true, 0);
  for (let y = 9; y <= 60; y += 6) for (let i = 3; i <= 56; i++) setRoad(i, y, true, 0);
  for (let x = 9; x <= 51; x += 6) for (let y = 9; y <= 60; y += 6) roads.push([x, y]);
  if ('${layout}' === 'along') for (let i = 15; i <= 39; i++) setRoad(i, 29, true, 0); // (a road laid over the track, lengthways)
  computeZones();
  if (${lights}) for (const [x, y] of roads) { const t = tIdx(x, y); if (isJunction(t) && !S.rail[t]) S.lights[t] = { owner: 0, ph: 0, tm: 0, clr: 0 }; }
  // A Rail Station beside each end of each line (off the roads), one train on each line, the two going opposite ways.
  const sts = [];
  for (const ts of lines) {
    const end = [];
    for (const t of [ts[0], ts[ts.length - 1]]) {
      const i = t % S.W, j = (t / S.W) | 0;
      let put = null;
      for (let pass = 1; pass <= 2 && !put; pass++) for (const [di, dj] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const q = tIdx(i + di, j + dj);
        if (S.rail[q] || S.road[q] || S.bAt[q]) continue;
        if (railPlatforms(i + di, j + dj).length > pass) continue;
        put = addBuilding(0, 'station', i + di, j + dj, true); if (put) break;
      }
      end.push(put);
    }
    if (!end[0] || !end[1]) throw new Error("no station at " + [ts[0] % S.W, (ts[0] / S.W) | 0, ts[ts.length - 1] % S.W, (ts[ts.length - 1] / S.W) | 0, !!end[0], !!end[1]]);
    sts.push(end);
  }
  const trains = sts.map((end, k) => { const st = end[k % 2]; const u = addBot(0, 'freight', st.x, st.y + 1); u.bat = 100; enterBuilding(u, st); return { u, end, at: k % 2 }; });
  const sep = railNet().comp[lines[0][0]] !== railNet().comp[lines[1][0]];
  // The road traffic: Haulers and Freight Trucks, each driving from one street corner to another, over and over.
  let seed = 11;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const cars = [];
  for (let k = 0; k < ${ncar}; k++) {
    const [x, y] = roads[Math.floor(rnd() * roads.length)];
    const v = addBot(0, k % 3 === 2 ? 'truck' : 'hauler', x, y);
    v.bat = 100; cars.push({ v, goal: null });
  }
  let trips = 0, ttrips = 0;
  for (let s = 0; s < 30 * 60 * ${mins}; s++) {
    for (const c of cars) {
      const v = c.v;
      if (v.dead) continue;
      v.bat = 100;
      if (c.goal && !v.path) { if (Math.abs(v.x - c.goal[0] - 0.5) < 0.6 && Math.abs(v.y - c.goal[1] - 0.5) < 0.6) trips++; c.goal = null; }
      if (!c.goal) { const g = roads[Math.floor(rnd() * roads.length)]; v.task = { type: 'cover' }; if (goTo(v, g[0], g[1])) c.goal = g; }
    }
    for (const T of trains) {
      const u = T.u;
      if (u.dead || u.task) continue;
      const st = T.end[1 - T.at];
      if (u.inside === st.id) { ttrips++; T.at = 1 - T.at; continue; }
      u.bat = 100; u.task = { type: 'home', bld: st.id }; if (!goTo(u, st.x, st.y)) u.task = null;
    }
    simStep(SIM_STEP);
  }
  return { hits: S.railHits || 0, trips, ttrips, sep, dead: cars.filter((c) => c.v.dead).length, tdead: trains.filter((T) => T.u.dead).length,
    crossings: S.road.reduce((n, r, t) => n + (r && S.rail[t] ? 1 : 0), 0) };
`;

const res = {};
for (const lay of (process.argv[3] || 'flat,dr,dl,dr2,dl2,along').split(',')) {
  const r = run(mk(), SCENE(lay, MINS, 1, NCAR));
  res[lay] = r;
  console.log(lay, JSON.stringify(r));
}
for (const lay of Object.keys(res)) {
  const r = res[lay];
  check(`${lay}: the layout is as meant (two lines${/2$/.test(lay) ? ' joined' : ' apart'}), with level crossings on each`, r.sep === !/2$/.test(lay) && r.crossings >= 8, r);
  check(`${lay}: no train hits a road vehicle in ${MINS} minutes (both lines, both ways)`, r.hits === 0 && r.dead === 0, r);
  check(`${lay}: the trains keep running, and the road traffic gets about`, !r.tdead && r.ttrips >= 2 * MINS && r.trips >= 2.5 * NCAR * MINS, r);
}
console.log(fails ? `${fails} check(s) failed` : 'all passed');
process.exit(fails ? 1 : 0);

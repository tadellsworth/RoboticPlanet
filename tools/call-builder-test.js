// Call a builder and Call a worker (callBuilder, callWorker in sim.js) with an enemy gun over the only way in. The press used
// to take each Worker off its job first and look for a safe way after: all of them lost their jobs and nobody went. Now the
// way is looked for first, as the Worker would walk it on the new job (wayFor), and only the one who goes leaves its job.
// On a flat field with one gap through a cliff, the site or building beyond it, a rival's Pulse Turret by the gap:
//  1. Call a builder: nobody goes, everyone keeps their job, the answer names the guns, and nothing in the game changes.
//  2. The same for a Worker whose own building has Work under fire: that is for its old job, not for the new one.
//  3. Work under fire on the site: a Worker goes through.
//  4. No gun: the nearest free Worker goes; with none free, the nearest one running a building, and the rest stay.
//  5. The gap closed: nobody goes, everyone keeps their job, and the answer says there is no way in.
//  6. A Ramp site: a builder goes without the gun; with it nobody does, and the answer names the guns.
//  7. Call a worker, for a building beyond the gap: 1, 3 and 4 again.
//  8. The same game twice gives the same hash (lockstep).
// Run: node tools/call-builder-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, mk()));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// The field: flat ground north of player 0's Command Base, shut in by cliffs, with a cliff across it from 12 to 20 tiles
// up and one gap through that, one tile wide. Four Smelters near home, each with its Worker in; `gun`: a rival's loaded
// Pulse Turret beside the gap; `gap` false: the gap is closed. Call(b) is the order the button gives.
const FIELD = ({ gun, gap = true }) => `
  newGame({ seed: 7, mode: 'versus', players: 2, humans: [0], difficulty: 'normal', size: 3, rough: 0, rich: 2, events: false, murmur: 'off' });
  const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)], GX = L0.x;
  const X0 = Math.max(1, L0.x - 8), X1 = Math.min(S.W - 2, L0.x + 8), Y1 = L0.y + 2, Y0 = L0.y - 32;
  if (Y0 < 1) throw new Error('field off the map ' + L0.y);
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    const t = tIdx(i, j), inF = i >= X0 && i <= X1 && j >= Y0 && j <= Y1;
    if (inF) {
      if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L0) destroyBuilding(b, false, true); }
      S.terrain[t] = T_GROUND; S.res[t] = 0; S.road[t] = 0; S.ramp[t] = 0; S.owner[t] = 0;
      S.elev[t] = j >= L0.y - 20 && j <= L0.y - 12 && !(${gap} && i === GX) ? E + 3 : E;
    } else if (i === X0 - 1 || i === X1 + 1 || j === Y0 - 1 || j === Y1 + 1) S.elev[t] = E + 3;
  }
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  for (const b of S.buildings) if (b.owner === 0 && b !== L0 && !b.dead) destroyBuilding(b, false, true);
  S.players[1].ai = false; S.players[1].out = true;
  computeZones();
  const worker = (x, y) => { const u = addBot(0, 'worker', x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
  const step = (s) => { for (let k = 0; k < s * 30; k++) { simStep(SIM_STEP); for (const u of S.bots) if (!u.dead && u.owner === 0) u.bat = 100; } };
  const mills = [[-5, -3], [-3, -6], [3, -6], [5, -3]].map(([dx, dy]) => { const b = addBuilding(0, 'smelter', L0.x + dx, L0.y + dy, true); b.keepStaff = true; return b; });
  computeZones();
  for (const b of mills) assignStaff(worker(b.x, b.y + 1), b);
  step(4);
  const crew = mills.map((b) => getE(b.staff));
  if (crew.some((u) => !u || !u.inside)) throw new Error('a Smelter has no Worker in it');
  if (${gun}) { const T = addBuilding(1, 'turret', GX + 1, L0.y - 16, true); T.stock.crystal = 9; T.shots = 9; step(1); }
  const ready = (type, x, y) => { const s = addBuilding(0, type, x, y, false), c = siteCost(s); for (const g in c) s.stock[g] = c[g]; computeZones(); return s; };
  const jobs = () => mills.map((b, k) => b.staff === crew[k].id && crew[k].inside === b.id && crew[k].task && crew[k].task.type === 'staff' && crew[k].task.bld === b.id);
  const call = (b) => { const h = hashState(), r = applyOrder(0, 'callWorker', [b.id]); return { uid: r.uid, why: r.why || '', same: hashState() === h, kept: jobs().filter((k) => k).length, builder: b.builder || b.staffInc || 0, noSafe: b.noSafe !== undefined }; };
  const FX = GX - 2, FY = L0.y - 28;
  Object.assign(globalThis, { L0, E, GX, FX, FY, worker, step, mills, crew, ready, jobs, call });
`;
const guns = (r) => /[Ee]nemy guns/.test(r.why), roads = (r) => /needs a way in/.test(r.why);

{
  const r = run(FIELD({ gun: true }) + `return call(ready('turret', FX, FY));`);
  check('1. a gun over the only way: nobody is sent and all four Workers keep their jobs', !r.uid && !r.builder && r.kept === 4, r);
  check('1. ...the answer names the guns', guns(r) && !roads(r), r);
  check('1. ...and the press changes nothing in the game', r.same && !r.noSafe, r);
}
{
  const r = run(FIELD({ gun: true }) + `for (const b of mills) applyOrder(0, 'uf', [b.id, true]); return call(ready('turret', FX, FY));`);
  check('2. Workers whose own buildings have Work under fire keep their jobs too', !r.uid && r.kept === 4 && guns(r) && r.same, r);
}
{
  const r = run(FIELD({ gun: true }) + `const s = ready('turret', FX, FY); applyOrder(0, 'uf', [s.id, true]); const c = call(s); return { ...c, on: !!c.uid && getE(c.uid).task.type === 'build' && !!getE(c.uid).path };`);
  check('3. Work under fire on the site: a Worker goes, and the other three stay', r.uid && r.builder === r.uid && r.on && r.kept === 3, r);
}
{
  const r = run(FIELD({ gun: false }) + `const far = worker(L0.x - 7, L0.y + 1), near = worker(GX, L0.y - 9); const c = call(ready('turret', FX, FY)); return { ...c, near: near.id, far: far.id };`);
  check('4. no gun: the nearest free Worker goes and nobody else moves', r.uid === r.near && r.kept === 4, r);
  const q = run(FIELD({ gun: false }) + `const s = ready('turret', FX, FY); const c = call(s); step(60); return { ...c, want: crew.map((u, k) => [Math.abs(mills[k].x - FX) + Math.abs(mills[k].y - FY), u.id]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][1], built: !!s.built };`);
  check('4. ...none free: the nearest one running a building goes, the other three stay, and it is built', q.uid === q.want && q.kept === 3 && q.built, q);
}
{
  const r = run(FIELD({ gun: false, gap: false }) + `return call(ready('turret', FX, FY));`);
  check('5. no way in at all: everyone keeps their job and the answer says so', !r.uid && r.kept === 4 && roads(r) && !guns(r) && r.same, r);
}
{
  // (the Ramp goes on the step up to a shelf beyond the gap)
  const RAMP = `const rx = FX, ry = FY; for (let i = L0.x - 8; i <= L0.x + 8; i++) for (let j = L0.y - 32; j < ry; j++) S.elev[tIdx(i, j)] = E + 1; computeZones(); const s = ready('ramp', rx, ry);`;
  const r = run(FIELD({ gun: false }) + RAMP + `const c = call(s); return { ...c, ready: siteReady(s) };`);
  check('6. a Ramp site gets a builder', r.ready && r.uid && r.builder === r.uid && r.kept === 3, r);
  const q = run(FIELD({ gun: true }) + RAMP + `return call(s);`);
  check('6. ...and with a gun over the way nobody goes, all keep their jobs, and the answer names the guns', !q.uid && q.kept === 4 && guns(q) && q.same, q);
}
{
  const POST = `const s = addBuilding(0, 'smelter', FX, FY, true); s.keepStaff = true; computeZones();`;
  const r = run(FIELD({ gun: true }) + POST + `return call(s);`);
  check('7. Call a worker with a gun over the only way: nobody goes, all keep their jobs, the answer names the guns', !r.uid && r.kept === 4 && guns(r) && r.same, r);
  const q = run(FIELD({ gun: true }) + POST + `applyOrder(0, 'uf', [s.id, true]); return call(s);`);
  check('7. ...with Work under fire on it: a Worker goes, and the other three stay', q.uid && q.builder === q.uid && q.kept === 3, q);
  const n = run(FIELD({ gun: false }) + POST + `const near = worker(GX, L0.y - 9); const c = call(s); let got = 0; for (let k = 0; k < 90 && !got; k++) { step(1); got = s.staff; } return { ...c, near: near.id, in: got };`);
  check('7. ...no gun: the nearest free Worker goes and runs it', n.uid === n.near && n.kept === 4 && n.in === n.near, n);
}
{
  const code = FIELD({ gun: true }) + `const s = ready('turret', FX, FY); call(s); step(5); applyOrder(0, 'uf', [s.id, true]); call(s); step(30); return hashState();`;
  const a = run(code), b = run(code);
  check('8. the same game twice gives the same hash', a === b, { a, b });
}

console.log(fails ? `${fails} failed` : 'All passed');
process.exit(fails ? 1 : 0);

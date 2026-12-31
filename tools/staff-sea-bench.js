// What the Sea commander is worth (staffSea in js/sim.js): five Destroyers and a Port each, on a map with islands. `led`: under the Sea commander; `hand`: the same
// ships sent once by hand at the same thing, all together, and left to it. Jobs: guard (four enemy Destroyers come at our Port; raid: two), hunt (four wait off theirs),
// shell (a coast with a Coastal Battery, two turrets and three factories), block (Ferries and Container Ships sail in and out of their Port, two Destroyers there).
// Run: node tools/staff-sea-bench.js <seed> <guard|raid|hunt|shell|block> <led|hand> [seconds]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, 'staff-test.js'), 'utf8'), files = eval(/const files = (\[.*?\]);/.exec(src)[1]), NEW = eval(/const NEW = (`[\s\S]*?`);/.exec(src)[1]);
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const run = (code) => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${NEW} ${code} })())`, c)); };
const seed = +process.argv[2] || 21, job = process.argv[3] || 'hunt', how = process.argv[4] || 'led', secs = +process.argv[5] || 300;
console.log(JSON.stringify({ seed, job, how, ...run(`mkGame({ seed: ${seed}, shape: SHAPE_PRESETS.findIndex((s) => s.name === 'Islands'), size: 2 }); step(1);
  const A = base(0), B = base(1), comp = seaNet().comp, big = {}; for (let t = 0; t < S.W * S.H; t++) if (comp[t] >= 0) big[comp[t]] = (big[comp[t]] || 0) + 1; const C = +Object.keys(big).sort((a, b) => big[b] - big[a])[0];
  const wet = (x, y, not = new Set()) => { let best = -1, bd = Infinity; for (let t = 0; t < S.W * S.H; t++) { if (comp[t] !== C || not.has(t)) continue; const d = dist2(t % S.W, (t / S.W) | 0, x, y); if (d < bd) { bd = d; best = t; } } not.add(best); return [best % S.W, (best / S.W) | 0]; };
  const by = (i, j) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inMap(i + a, j + b) && comp[tIdx(i + a, j + b)] === C), used = new Set();
  const ship = (p, x, y, type = 'destroyer') => { const [i, j] = wet(x, y, used), u = addBot(p, type, i, j); u.bat = 100; return u; };
  const P = put(0, 'port', A.x, A.y, by), Q = put(1, 'port', B.x, B.y, by), keep = () => { for (const b of [P, Q]) { b.stock.ammo = 30; b.stock.fuel = 40; } }; keep();
  const mx = P.x + (Q.x - P.x) * 0.12, my = P.y + (Q.y - P.y) * 0.12, ex = Q.x + (P.x - Q.x) * 0.12, ey = Q.y + (P.y - Q.y) * 0.12;
  const us = []; for (let k = 0; k < 5; k++) us.push(ship(0, mx, my)); const N = { guard: 4, raid: 2, hunt: 4, shell: 0, block: 2 }['${job}'], them = []; for (let k = 0; k < N; k++) them.push(ship(1, ex, ey));
  const marks = [], ids = us.map((u) => u.id), th = them.map((u) => u.id), up = (l) => l.filter((u) => !u.dead).length;
  if ('${job}' === 'shell') for (const t of ['coastal', 'turret', 'turret', 'smelter', 'foundry', 'fab']) { const b = put(1, t, Q.x, Q.y, t === 'coastal' ? by : undefined); b.stock.ammo = 40; marks.push(b); }
  if (N) orderNavy(1, th, /guard|raid/.test('${job}') ? 'attack' : 'hold', /guard|raid/.test('${job}') ? P.id : 0);
  const why = '${how}' === 'led' ? (O('staff', 's', 'on', 1), /guard|raid/.test('${job}') || '${job}' === 'hunt' ? O('staffSea', '${job}' === 'raid' ? 'guard' : '${job}') : '${job}' === 'shell' ? O('staffSea', 'shell', marks[3].x, marks[3].y) : O('staffSea', 'block', Q.x, Q.y))
    : orderNavy(0, ids, /guard|raid/.test('${job}') ? 'hold' : 'attack', /guard|raid/.test('${job}') ? 0 : '${job}' === 'hunt' ? th[0] : '${job}' === 'shell' ? marks[0].id : Q.id);
  const says = {}; let first = 0, over = 0, traffic = [], sunk = 0; const t0 = S.time;
  step(${secs}, () => {
    if (S.tick % 30) return; keep(); const F = S.players[0].staff && S.players[0].staff.s, sec = Math.round(S.time - t0); if (F) says[F.say] = (says[F.say] || 0) + 1;
    if ('${job}' === 'block' && sec % 30 === 5 && sec < ${secs} - 60) { const u = ship(1, Q.x + (sec % 60 ? 1 : -1), Q.y, sec % 60 ? 'ferry' : 'cargoship'); traffic.push(u); O; applyOrder(1, 'sail', [u.id, ...wet(S.W / 2, S.H / 2)]); }
    if (!first && them.concat(traffic).some((u) => u.dead) || !first && marks.some((b) => b.dead)) first = sec;
    if (!over && ((N && '${job}' !== 'block' && !up(them)) || (marks.length && marks.every((b) => b.dead)) || !up(us))) over = sec;
  });
  return { why, ours: [5, up(us)], theirs: [N, up(them)], marks: [marks.length, marks.filter((b) => !b.dead).length], traffic: [traffic.length, up(traffic)], port: !P.dead, first, over, hp: us.map((u) => (u.dead ? 0 : Math.round(u.hp))), says };`) }));

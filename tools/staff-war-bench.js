// What the Theater commander is worth (staffWar in js/sim.js): a rival plays <minutes> alone, then the same attackers (two armies, 3 Silos, 3 bombers, a
// Barracks to refill them) go at it, nine more guns round its Command Base, for 8 minutes: `war` all under the Theater commander, `apart` each army under its own commander, sent at the Command Base,
// Silos and bombers under theirs. `alone` as apart, but nobody fires the Silos or sends the bombers. Run: node tools/staff-war-bench.js <seed> <war|apart|alone> [hard 0-2] [minutes]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, 'staff-test.js'), 'utf8'), files = eval(/const files = (\[.*?\]);/.exec(src)[1]), NEW = eval(/const NEW = (`[\s\S]*?`);/.exec(src)[1]);
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const run = (code) => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${NEW} ${code} })())`, c)); };
const seed = +process.argv[2] || 11, how = process.argv[3] || 'war', hard = +(process.argv[4] ?? 1), min = +process.argv[5] || 6;
console.log(JSON.stringify({ seed, how, hard, ...run(`newGame({ shape: 0, seed: ${seed}, size: 1, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'hard', murmur: 'off', autoplay: true }); step(${min * 60}); if (S.winner >= 0) return { over: S.winner };
  S.players[0].ai = null; const A = base(0), B = base(1), mx = A.x + (B.x - A.x) * 0.35, my = A.y + (B.y - A.y) * 0.35, own = S.buildings.filter((b) => b.owner === 1 && !b.dead);
  for (const u of S.bots) if (!u.dead && isArmy(u) && (u.owner === 0 || dist2(u.x, u.y, B.x, B.y) > 196)) killBot(u); // (an even start: the rival's army at home, no attack under way)
  S.agroups = (S.agroups || []).filter((g) => g.owner !== 0);
  const army = (n, x, y) => { const ids = []; for (let k = 0; k < n; k++) { const u = addBot(0, 'warbot', x + (k % 5) * 0.4, y + ((k / 5) | 0) * 0.4); u.bat = 100; u.ammo = 100; ids.push(u.id); } return O('agNew', ids); };
  for (const [k, a] of ['turret', 'flak', 'mortar', 'turret', 'minigun', 'flak', 'turret', 'mortar', 'turret'].entries()) { const q = put(1, a, B.x + Math.cos(k * 0.7 + 1) * 6, B.y + Math.sin(k * 0.7 + 1) * 6); q.stock.ammo = 40; }
  const MEN = 14, br = put(0, 'barracks', mx, my), sx = A.x + (B.x - A.x) * 0.5, sy = A.y + (B.y - A.y) * 0.5, s = [silo(4, sx, sy), silo(4, sx, sy), silo(4, sx, sy)], f = put(0, 'airfield', sx, sy), us = [], g = [army(MEN, br.x + 1.5, br.y + 1.5), army(MEN, A.x + 1.5, A.y + 2)];
  for (let k = 0; k < 3; k++) { const u = addBot(0, 'bomber', f.x, f.y); u.home = f.id; u.inside = f.id; u.bat = 100; us.push(u); }
  O('staff', 'm', 'keep', 0); O('staff', 'a', 'keep', 0); const have0 = S.bots.filter((u) => u.owner === 0 && isArmy(u)).length;
  if ('${how}' === 'war') O('theater', B.id, ${hard}, g); else { if ('${how}' !== 'alone') { O('staff', 'm', 'on', 1); O('staff', 'a', 'on', 1); } for (const q of g) O('cmdSet', q, [], 'push', [[B.x, B.y]], B.id, ${hard}); }
  const says = {}; let won = 0; const t0 = S.time;
  step(480, () => { if (S.tick % 30) return; br.stock.ammo = Math.max(br.stock.ammo || 0, 20); f.stock.ammo = Math.max(f.stock.ammo, 20); f.stock.fuel = Math.max(f.stock.fuel, 40); const T = S.players[0].staff.t; if (T && T.on) says[T.say] = (says[T.say] || 0) + 1; if (!won && (S.players[1].out || S.winner === 0)) won = Math.round(S.time - t0); });
  return { won: S.winner === 0 ? Math.round(S.time - t0) : won, lost: S.winner === 1 ? Math.round(S.time - t0) : 0, men: [have0, S.bots.filter((u) => u.owner === 0 && isArmy(u) && !u.dead).length], bombersLost: us.filter((u) => u.dead).length, sorties: S.players[0].staff.a.n || 0, missiles: 12 - s.reduce((n, b) => n + (b.stock.warhead || 0), 0), killed: own.filter((b) => b.dead || b.owner !== 1).length, was: own.length, says, end: agList(0).map((q) => q.ord.ph + ':' + q.ord.say) };`) }));

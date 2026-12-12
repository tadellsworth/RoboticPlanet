// The shared market board and the one Trade Post you fight to hold (the owner's call, Dec 11 2026; TERMINAL and
// TRADE_POST in js/defs.js). In Node with the real game code, a seeded two-colony Versus game:
//  - one Trade Post on the map, held by no one at first; a Terminal of a colony that doesn't hold it makes no run;
//  - armed warbots by the pad for MEGA.cap seconds take it; a foe's there too stops the clock; the holder's Terminal runs;
//  - a run sold by colony A lowers the price colony B gets (one board), a run bought raises what it costs, and both come back;
//  - nothing is safe on the post's ground any more (a warbot by the pad takes damage);
//  - save and load keep the hash (the board and who holds the post), and a save from before the shared board moves
//    each colony's eased prices onto it.
// Run: node tools/market-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'scenarios', 'landmarks', 'city', 'walker', 'dam'];
const script = new vm.Script(modules.map((m) => fs.readFileSync(path.join(ROOT, 'js', m + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const A = mk();
run(A, `newGame({ shape: 0, seed: 7, players: 2, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'off' }); S.watch = true;
  for (const P of S.players) P.ai = false; // (no rival thinking: the test gives the orders)
  globalThis.step = (sec) => { const T = S.tick + Math.round(sec / SIM_STEP); while (S.tick < T) simStep(SIM_STEP); };`);
check('one Trade Post on a two-colony map', run(A, 'return S.posts.length;') === 1, run(A, 'return S.posts.length;'));
check('no one holds it at first', run(A, 'return postHolder(S.posts[0]);') === -1);

// A Terminal for each colony docked at the post, a route each, the run already in.
const docked = run(A, `const post = S.posts[0], out = [];
  for (const p of [0, 1]) {
    let spot = null;
    for (let dj = -2; dj <= 2 && !spot; dj++) for (let di = -2; di <= 2 && !spot; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== 2) continue;
      const i = post.x + di, j = post.y + dj, t = tIdx(i, j);
      if (S.bAt[t] || out.some((b) => b.x === i && b.y === j) || S.terrain[t] !== T_GROUND) continue;
      spot = [i, j];
    }
    const b = addBuilding(p, 'terminal', spot[0], spot[1], true);
    out.push(b);
  }
  globalThis.TA = out[0]; globalThis.TB = out[1];
  setTradeRoute(TA, 'cement', 'alloy'); setTradeRoute(TB, 'cement', 'chip');
  for (const b of out) { b.stock.cement = 40; b.tnext = 0; }
  return out.every((b) => nearPost(b.x, b.y) === post);`);
check('both Terminals dock at the one post', docked);
run(A, 'step(2);');
check('no runs while no one holds the post', run(A, 'return (TA.runs || 0) + (TB.runs || 0);') === 0, run(A, 'return [TA.runs, TB.runs, TA.status];'));
check('an idle Terminal says why', /holds the post/.test(run(A, 'return TA.status;')), run(A, 'return TA.status;'));

// Taking it: four armed warbots of colony 0 by the pad.
run(A, `const post = S.posts[0]; globalThis.W0 = [];
  for (let k = 0; k < 4; k++) W0.push(addBot(0, 'warbot', post.x + 0.5 + (k % 2 ? 2 : -2), post.y + 0.5 + (k < 2 ? 1 : -1)));
  for (const u of W0) { u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y) }; }`);
run(A, 'step(20);');
const cap20 = run(A, 'return S.posts[0].cap;');
check('the clock runs for colony 0', cap20 > 15 && run(A, 'return S.posts[0].by;') === 0, cap20);
// A foe's warbot there too: the clock stops.
run(A, `const post = S.posts[0]; globalThis.W1 = addBot(1, 'warbot', post.x + 0.5, post.y + 3.2); W1.task = { type: 'stand', i: Math.floor(W1.x), j: Math.floor(W1.y) }; W1.hp = 1e9; for (const u of W0) u.hp = 1e9;`);
run(A, 'step(6);');
const capC = run(A, 'return S.posts[0].cap;');
check('contested: the clock stops', capC <= cap20 + 0.5, [cap20, capC]);
run(A, `W1.dead = true; W1.hp = 0;`);
run(A, 'step(25);');
check('held: colony 0 takes the post', run(A, 'return postHolder(S.posts[0]);') === 0, run(A, 'return S.posts[0];'));
check('only the holder trades', run(A, 'return terminalOpen(TA) && !terminalOpen(TB);'));

// The board, one for everyone: colony 0 sells Cement, and colony 1's price for Cement falls with it.
const before = run(A, 'return { b: tradeRun(1, TB.route, TB).pay, sell: sellPrice("cement"), buy: buyPrice("alloy") };');
run(A, 'TA.tnext = 0; TA.stock.cement = 40; terminalRun(TA);');
const after = run(A, 'return { b: tradeRun(1, TB.route, TB).pay, sell: sellPrice("cement"), buy: buyPrice("alloy"), runs: TA.runs, log: S.market.log.length };');
check('colony 0 made a run', after.runs >= 1, after);
check("a sale by colony 0 lowers colony 1's price", after.sell < before.sell - 1e-9 && after.b < before.b - 1e-9, { before, after });
check('a buy raises what it costs for everyone', after.buy > before.buy + 1e-9, { before, after });
check('the board logs who sold what', after.log >= 1 && run(A, 'const e = S.market.log[S.market.log.length - 1]; return e.p === 0 && e.give === "cement" && e.get === "alloy";'));
run(A, 'step(120);');
const later = run(A, 'return { sell: sellPrice("cement"), buy: buyPrice("alloy") };');
check('prices come back over time', later.sell > after.sell && later.sell <= before.sell + 1e-9 && later.buy < after.buy && later.buy >= before.buy - 1e-9, { after, later });
check('the floor holds', run(A, 'for (let k = 0; k < 20; k++) { TA.tnext = 0; TA.stock.cement = 40; terminalRun(TA); } return S.market.sat.cement >= TERMINAL.satMin - 1e-9 && S.market.dem.alloy <= TERMINAL.buyMax + 1e-9;'));

// No no-fire zone: a warbot by the pad takes a hit.
const hurt = run(A, 'const u = W0[0]; u.hp = 50; damageBot(u, 5, u.x + 1, u.y); return u.hp;');
check('nothing is safe by the post any more', hurt < 50, hurt);

// Save and load keep the hash (the board and the holder with it), and the loaded game plays on the same.
const json = run(A, 'return serializeGame();');
const h0 = run(A, 'return hashState() >>> 0;');
const B = mk();
B.SAVE = json;
run(B, 'deserializeGame(SAVE); S.watch = true; globalThis.step = (sec) => { const T = S.tick + Math.round(sec / SIM_STEP); while (S.tick < T) simStep(SIM_STEP); };');
check('save and load keep the hash', run(B, 'return hashState() >>> 0;') === h0);
check('the board and the holder come through', run(B, 'return postHolder(S.posts[0]) === 0 && S.market.sat.cement < 1 && S.market.log.length > 0;'));
run(A, 'step(30);'); run(B, 'step(30);');
check('and play on in lockstep', run(A, 'return hashState() >>> 0;') === run(B, 'return hashState() >>> 0;'));

// A save from before the shared board: each colony's own eased prices, no S.market.
const old = JSON.parse(json);
delete old.market; delete old.exact;
for (const P of old.players) P.trade = { sat: {}, sold: 1 };
old.players[0].trade.sat = { cement: 0.7, stone: 0.9 };
old.players[1].trade.sat = { cement: 0.8 };
for (const q of old.posts) { delete q.hold; delete q.cap; delete q.by; }
const C = mk();
C.SAVE = JSON.stringify(old);
let err = '';
try { run(C, 'deserializeGame(SAVE);'); } catch (e) { err = String(e); }
check('an older save loads', !err, err);
const mig = !err && run(C, 'return { c: S.market && S.market.sat.cement, s: S.market && S.market.sat.stone, left: S.players.some((P) => P.trade && P.trade.sat) };');
check('its eased prices go onto the one board (the lowest)', mig && Math.abs(mig.c - 0.7) < 1e-9 && Math.abs(mig.s - 0.9) < 1e-9 && !mig.left, mig);

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);

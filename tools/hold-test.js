// Headless checks for Hold (the owner's ask, Dec 11 2026: "a 'Hold' command for war bots so they can hold ground even
// if enemies are nearby"): ORDERS.stand / orderStand and standGround in js/sim.js, with the real game code.
//  1. Held warbots stay on their tiles with an enemy robot near but out of reach, where free ones go after it.
//  2. One in reach is shot at, from where they stand; an enemy building in reach too.
//  3. Badly hurt beside a Repair Station, and with a flat battery, they hold on; their Army Group's order waits.
//  4. A move order, an attack order and C (recallBots) each move them on; those in a garrison stay in.
//  5. A save keeps it (hashState the same after a load, checkSave turns away a bad one), and the same game twice
//     hashes the same.
// Run: node tools/hold-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source, c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// Open flat ground, nobody else about: four warbots of ours at (20..23, 20), the rival thinking no more.
const SETUP = `
  newGame({ seed: 4321, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
  S.players[1].aiT = 1e9; S.players[0].ai = false;
  S.time = 100;
  for (const u of S.bots) if (!u.dead && isArmy(u)) { u.dead = true; S.byId.delete(u.id); }
  S.bots = S.bots.filter((u) => !u.dead);
  const flat = (x0, y0, x1, y1) => { for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; } };
  flat(10, 14, 34, 28); terrainChanged();
  const bot = (p, type, x, y) => { const u = addBot(p, type, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.scanT = 0; u.cd = 0; return u; };
  const ours = [0, 1, 2, 3].map((k) => bot(0, 'warbot', 20.5 + k, 20.5));
  const steps = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn) fn(); } };
  const moved = (us, from) => Math.max(...us.map((u, k) => Math.hypot(u.x - from[k][0], u.y - from[k][1])));
  Object.assign(globalThis, { bot, ours, steps, moved, flat });
`;

// ---- 1 and 2: out of reach they stay; in reach they shoot from where they stand
{
  const r = run(mk(), `${SETUP}
    const held = applyOrder(0, 'stand', [ours.slice(0, 2).map((u) => u.id)]);
    const from = ours.map((u) => [u.x, u.y]);
    // An enemy Worker 2.3 tiles past the first two (out of a warbot's reach, inside the 2.8 a free one goes after), held still.
    const w = bot(1, 'worker', 20.5, 22.8), w2 = bot(1, 'worker', 23.5, 22.8);
    const pin = () => { w.x = 20.5; w.y = 22.8; w2.x = 23.5; w2.y = 22.8; w.task = null; w2.task = null; w.path = null; w2.path = null; };
    steps(6, pin);
    const heldStill = moved(ours.slice(0, 2), from), freeWent = moved(ours.slice(2), from.slice(2));
    const tasks = ours.slice(0, 2).map((u) => u.task && u.task.type);
    const hp0 = w.hp;
    // Now it walks up to 1 tile from the first: shot at, nobody moves.
    const pin2 = () => { w.x = 20.5; w.y = 21.5; w.task = null; w.path = null; };
    const at = ours.slice(0, 2).map((u) => [u.x, u.y]);
    steps(3, pin2);
    const shot = w.dead || w.hp < hp0, stillWhileShooting = moved(ours.slice(0, 2), at);
    return { held, heldStill, freeWent, tasks, shot, stillWhileShooting, activity: typeof botActivity === 'function' };
  `);
  check('Hold: two warbots held', r.held === 2, r);
  check('Hold: held ones stay put with a foe near but out of reach; free ones go after it', r.heldStill < 0.05 && r.freeWent > 0.5 && r.tasks.every((t) => t === 'stand'), r);
  check('Hold: a foe in reach is shot at, and they still don\'t move', r.shot && r.stillWhileShooting < 0.05, r);
}
{
  const r = run(mk(), `${SETUP}
    applyOrder(0, 'stand', [[ours[0].id]]);
    const from = [ours[0].x, ours[0].y];
    // An enemy Depot in reach of it, one further off: it shoots the near one and walks to neither.
    const near = addBuilding(1, 'depot', 20, 19, true), far = addBuilding(1, 'depot', 26, 17, true);
    if (!near || !far) return { placed: false };
    const a0 = near.armor, f0 = far.armor;
    steps(5);
    return { placed: true, hitNear: near.dead || near.armor < a0, farUntouched: far.armor === f0, still: Math.hypot(ours[0].x - from[0], ours[0].y - from[1]), target: ours[0].task && ours[0].task.target === near.id };
  `);
  check('Hold: an enemy building in reach is shot from where it stands; one out of reach is left', r.placed && r.hitNear && r.farUntouched && r.still < 0.05, r);
}

// ---- 3: hurt, flat, in a group: it holds on
{
  const r = run(mk(), `${SETUP}
    const rep = addBuilding(0, 'repair', 18, 20, true); if (rep) rep.stock.alloy = 20;
    const u = ours[0], v = ours[1];
    const g = applyOrder(0, 'agNew', [[v.id]]); steps(0.5);
    applyOrder(0, 'stand', [[u.id, v.id]]);
    const from = [[u.x, u.y], [v.x, v.y]];
    u.hp = Math.max(1, Math.floor(u.maxHp * 0.15)); u.hurtT = S.time - 5; u.bat = 5; v.bat = 3;
    steps(8, () => { u.hurtT = S.time - 5; });
    return { rep: !!rep, task: u.task && u.task.type, vtask: v.task && v.task.type, still: moved([u, v], from), paused: agById(g).paused, retreat: !!u.retreat };
  `);
  check('Hold: badly hurt beside a Repair Station, and flat, they hold on (no retreat); their group\'s order waits', r.rep && r.task === 'stand' && r.vtask === 'stand' && r.still < 0.05 && !r.retreat && r.paused === 1, r);
}

// ---- 4: other orders move them on
{
  const r = run(mk(), `${SETUP}
    const L = getE(S.players[0].lander);
    const out = bot(0, 'warbot', 22.5, 22.5), inn = addBot(0, 'warbot', L.x, L.y); enterBuilding(inn, L);
    const n = applyOrder(0, 'stand', [ours.map((u) => u.id).concat([out.id, inn.id])]);
    const insideTask = inn.task, insideIn = inn.inside === L.id;
    applyOrder(0, 'command', [[ours[0].id], { i: 28, j: 24 }]);
    const tgt = preBuild(1, 'depot', 30, 16, {});
    applyOrder(0, 'command', [[ours[1].id], { b: tgt.id }]);
    const c = applyOrder(0, 'recallBots', [[ours[2].id]]);
    const from = [ours[0].x, ours[0].y];
    steps(4);
    return { n, insideTask, insideIn, move: ours[0].task && ours[0].task.type, went: Math.hypot(ours[0].x - from[0], ours[0].y - from[1]) > 1,
      attack: ours[1].task && ours[1].task.type, recalled: c, rtask: ours[2].task && ours[2].task.type, kept: ours[3].task && ours[3].task.type };
  `);
  check('Hold: those in a garrison stay in (not counted)', r.n === 5 && r.insideTask === null && r.insideIn, r);
  check('Hold: a move order moves one on', r.move === 'hold' && r.went, r);
  check('Hold: an attack order takes one off it', r.attack === 'attack', r);
  check('Hold: C calls one back home; the rest hold on', r.recalled === 1 && r.rtask !== 'stand' && r.kept === 'stand', r);
}

// ---- 5: saves and lockstep
{
  const play = () => run(mk(), `${SETUP}
    applyOrder(0, 'stand', [ours.slice(0, 3).map((u) => u.id)]);
    const w = bot(1, 'warbot', 24.5, 22.5);
    steps(4);
    const h0 = hashState() >>> 0, json = serializeGame();
    deserializeGame(json);
    const h1 = hashState() >>> 0, kept = S.bots.filter((u) => !u.dead && u.owner === 0 && u.task && u.task.type === 'stand').length;
    steps(4);
    const h2 = hashState() >>> 0;
    // A held tile off the map: the save is turned away.
    const o = JSON.parse(json); const b = o.bots.find((u) => u.task && u.task.type === 'stand'); b.task.i = -3;
    let bad = false; try { checkSave(o); } catch (e) { bad = true; }
    return { h0, h1, h2, kept, bad };
  `);
  const a = play(), b = play();
  check('Hold: a save and load keeps it (same hash, held robots still holding)', a.h0 === a.h1 && a.kept === 3, a);
  check('Hold: a held tile off the map is turned away by checkSave', a.bad, a);
  check('Hold: the same game twice hashes the same', a.h2 === b.h2, { a: a.h2, b: b.h2 });
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

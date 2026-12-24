// Headless checks for Shift-queued orders (the owner's ask, Dec 7 2026: "hold Shift and string together commands for war
// bots, like attack this then this then go here"), each with the real game code:
//  1. In order: warbots told (Shift+right-click, ORDERS.command with spec.queue) to attack rival building A, then B,
//     then move to ground C go for A first, take B on only once A is down, and walk to C once B is down; then the queue
//     is gone and they hold C.
//  2. A plain right-click replaces the queue: every queue among the units it's given to is dropped.
//  3. Shift adds after what they're doing: robots on a plain attack order keep it, the Shift step comes after.
//  4. Odd input is refused: a queue that would hold more than ORDER_QUEUE.max steps stops growing, a step after a
//     garrison isn't added, a Shift order on nothing queueable falls back to a plain one, and a save with a bad queue
//     doesn't load (checkSave).
//  5. Lockstep: the same game twice gives the same hash, and a save made mid-queue loads to the same hash and plays on
//     to the same hash as the game it came from.
//  6. The rival AI never has a queue.
// Run: node tools/order-queue-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map(js).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));

// A rival building put down on open ground near (x, y) (a quick one to knock down: little armor). down(b): destroyed or taken.
const SETUP = `newGame({ seed: 61, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
  S.players[1].aiT = 1e9;
  const charged = () => { for (const u of S.bots) { u.bat = 100; if (u.owner === 0 && isArmy(u)) u.ammo = Math.max(u.ammo || 0, 10); } };
  const step = (secs, each) => { for (let k = 0; k < 30 * secs; k++) { if (k % 30 === 0) charged(); simStep(SIM_STEP); if (each) each(); } };
  const L = getE(S.players[0].lander);
  const foeAt = (x, y, hp) => {
    for (let r = 0; r < 10; r++) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) {
      if (!inMap(i, j) || S.bAt[tIdx(i, j)] || !walkable(tIdx(i, j)) || S.water && S.water[tIdx(i, j)]) continue;
      const b = addBuilding(1, 'outpost', i, j, true); if (!b) continue;
      b.armor = hp; return b;
    }
    return null;
  };
  const army = [];
  for (let k = 0; k < 6; k++) { const u = addBot(0, 'warbot', L.x + 1, L.y + 3); u.ammo = 10; army.push(u); }
  const ids = army.map((u) => u.id);
  const A = foeAt(L.x + 7, L.y + 1, 30), B = foeAt(L.x - 6, L.y + 6, 30);
  let C = null;
  for (let r = 0; r < 10 && !C; r++) for (let d = -r; d <= r && !C; d++) { const i = L.x + 2 + d, j = L.y - 8 + r; if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) C = [i, j]; }
  const down = (b) => !!b.dead || b.owner !== 1;
  Object.assign(globalThis, { step, L, A, B, C, ids, army, charged, down });
`;
const QUEUE = `
  applyOrder(0, 'command', [ids, { b: A.id, queue: 1 }]);
  applyOrder(0, 'command', [ids, { b: B.id, queue: 1 }]);
  applyOrder(0, 'command', [ids, { i: C[0], j: C[1], queue: 1 }]);
`;

// ---- 1. In order
{
  const r = run(mk(), `${SETUP}
    const r0 = applyOrder(0, 'command', [ids, { b: A.id, queue: 1 }]);
    const r1 = applyOrder(0, 'command', [ids, { b: B.id, queue: 1 }]);
    const r2 = applyOrder(0, 'command', [ids, { i: C[0], j: C[1], queue: 1 }]);
    const q0 = army.map((u) => u.oq ? u.oq.map((s) => s[0]).join('') : '');
    let bBeforeA = 0, aDown = -1, bDown = -1, cStart = -1, cBeforeB = 0;
    step(240, () => {
      const onB = army.some((u) => u.task && u.task.type === 'attack' && u.task.target === B.id);
      const toC = army.some((u) => u.task && u.task.type === 'hold' && u.oq && u.oq[0][0] === 'm');
      if (onB && !down(A)) bBeforeA++;
      if (toC && !down(B)) cBeforeB++;
      if (down(A) && aDown < 0) aDown = S.tick;
      if (down(B) && bDown < 0) bDown = S.tick;
      if (toC && cStart < 0) cStart = S.tick;
    });
    const atC = army.filter((u) => !u.dead && dist2(u.x, u.y, C[0] + 0.5, C[1] + 0.5) <= 9).length;
    return { r0, r1, r2, q0, bBeforeA, cBeforeB, aDown, bDown, cStart, atC, alive: army.filter((u) => !u.dead).length,
      left: army.filter((u) => u.oq).length, hold: army.filter((u) => !u.dead && u.task && u.task.type === 'hold').length };
  `);
  check('the first Shift order starts at once (nothing to finish first)', r.r0.kind === 'queue' && r.r0.n === 6 && r.r0.nq === 0, r.r0);
  check('later Shift orders are queued', r.r1.nq === 6 && r.r2.nq === 6, [r.r1, r.r2]);
  check('each warbot holds the queue attack, attack, move', r.q0.every((q) => q === 'aam'), r.q0);
  check('A goes down (or is taken), then B, then they move to C', r.aDown > 0 && r.bDown > r.aDown && r.cStart >= r.bDown, r);
  check('nobody goes for B while A stands', r.bBeforeA === 0, r);
  check('nobody walks to C while B stands', r.cBeforeB === 0, r);
  check('they end at C, holding it, with no queue left', r.atC === r.alive && r.alive > 0 && r.left === 0 && r.hold === r.alive, r);
}

// ---- 1b. A hunted robot dying ends its step
{
  const r = run(mk(), `${SETUP}
    const foe = addBot(1, 'warbot', A.x - 2, A.y); foe.hp = 4; foe.ammo = 0;
    applyOrder(0, 'command', [ids, { foe: foe.id, queue: 1 }]);
    applyOrder(0, 'command', [ids, { i: C[0], j: C[1], queue: 1 }]);
    const q = army.map((u) => u.oq ? u.oq.map((s) => s[0]).join('') : '');
    let early = 0, dead = -1;
    step(120, () => { if (!foe.dead && army.some((u) => u.oq && u.oq[0][0] === 'm')) early++; if (foe.dead && dead < 0) dead = S.tick; });
    return { q, early, dead, atC: army.filter((u) => !u.dead && dist2(u.x, u.y, C[0] + 0.5, C[1] + 0.5) <= 9).length };
  `);
  check('hunt then move: queued as such', r.q.every((s) => s === 'hm'), r);
  check('the move starts only once the hunted robot is dead, and they get there', r.early === 0 && r.dead > 0 && r.atC > 0, r);
}

// ---- 2. A plain right-click replaces the queue
{
  const r = run(mk(), `${SETUP}${QUEUE}
    step(2);
    const before = army.filter((u) => u.oq && u.oq.length === 3).length;
    const pr = applyOrder(0, 'command', [ids, { i: C[0], j: C[1] }]);
    return { before, kind: pr.kind, after: army.filter((u) => u.oq).length, moving: army.filter((u) => u.task && u.task.type === 'hold').length };
  `);
  check('a plain right-click drops every queue and is obeyed', r.before === 6 && r.kind === 'move' && r.after === 0 && r.moving === 6, r);
}

// ---- 3. Shift adds after a plain order under way
{
  const r = run(mk(), `${SETUP}
    applyOrder(0, 'command', [ids, { b: A.id }]);
    step(1);
    const q = applyOrder(0, 'command', [ids, { i: C[0], j: C[1], queue: 1 }]);
    const still = army.filter((u) => u.task && u.task.type === 'attack' && u.task.target === A.id).length;
    const qs = army.map((u) => u.oq ? u.oq.map((s) => s[0]).join('') : '');
    step(120);
    return { q, still, qs, aDead: down(A), atC: army.filter((u) => !u.dead && dist2(u.x, u.y, C[0] + 0.5, C[1] + 0.5) <= 9).length };
  `);
  check('Shift after a plain attack keeps the attack and queues the move', r.q.nq === 6 && r.still === 6 && r.qs.every((s) => s === 'am'), r);
  check('then they move on once the target is down', r.aDead && r.atC > 0, r);
}

// ---- 4. Odd input
{
  const r = run(mk(), `${SETUP}
    applyOrder(0, 'command', [ids, { b: A.id, queue: 1 }]);
    let last = null;
    for (let k = 0; k < ORDER_QUEUE.max + 4; k++) last = applyOrder(0, 'command', [ids, { i: C[0] + (k % 2), j: C[1], queue: 1 }]);
    const longest = Math.max(...army.map((u) => u.oq ? u.oq.length : 0));
    // A garrison ends a queue.
    const bar = preBuild(0, 'barracks', L.x + 4, L.y - 4, {});
    const two = ids.slice(0, 2);
    applyOrder(0, 'command', [two, { i: C[0], j: C[1] }]);
    const g = applyOrder(0, 'command', [two, { b: bar.id, queue: 1 }]);
    const after = applyOrder(0, 'command', [two, { i: C[0], j: C[1], queue: 1 }]);
    // Nothing queueable (an off-map tile): no queue is made, nothing breaks.
    const off = applyOrder(0, 'command', [ids.slice(2), { i: -5, j: -5, queue: 1 }]);
    const junk = applyOrder(0, 'command', [ids, 'queue']);
    // A save with a bad queue doesn't load.
    const ok = (o) => { try { checkSave(o); return true; } catch (e) { return false; } };
    const save = JSON.parse(serializeGame());
    const w = save.bots.find((u) => u.id === ids[0]);
    w.oq = [['m', 3, 4]];
    const good = ok(save);
    const bads = [[['x', 1]], [['m', -1, 2]], [['m', 1e7, 2]], [['a', 'b']], [], 'aa', Array(ORDER_QUEUE.max + 1).fill(['a', 5]), [['a', 3, 4]]].map((q) => { w.oq = q; return ok(save); });
    return { last, longest, gq: g.kind, gn: g.n, after, offKind: off.kind, offQueues: army.slice(2).filter((u) => u.oq).length, junk: junk === undefined, good, bads };
  `);
  check('a queue stops at ORDER_QUEUE.max steps', r.longest === 16 && r.last.full === 6 && r.last.n === 0, r);
  check('a garrison step can be queued, and nothing after it', r.gq === 'queue' && r.gn === 2 && r.after.full === 2 && r.after.n === 0, r);
  check('a Shift order on nothing queueable is a plain one (and makes no queue); a word for where to go does nothing', r.offKind !== 'queue' && r.offQueues === 0 && r.junk, r);
  check('a good queue loads; bad ones are refused (checkSave)', r.good && r.bads.every((b) => !b), r);
}

// ---- 5. Lockstep
{
  const play = () => run(mk(), `${SETUP}${QUEUE} step(90); return hashState() >>> 0;`);
  const h1 = play(), h2 = play();
  check('the same game twice gives the same hash', h1 === h2, [h1, h2]);
  const A1 = mk();
  const mid = run(A1, `${SETUP}${QUEUE} step(20); return { save: serializeGame(), h: hashState() >>> 0, q: army.filter((u) => u.oq).length };`);
  const B1 = mk();
  B1.SAVE = mid.save;
  const hb = run(B1, 'deserializeGame(SAVE); return hashState() >>> 0;');
  check('a save made mid-queue holds the queues', mid.q > 0, mid.q);
  check('it loads to the same hash', hb === mid.h, [hb, mid.h]);
  const on = (c) => run(c, 'S.players[1].aiT = 1e9; for (let k = 0; k < 30 * 60; k++) { if (k % 30 === 0) for (const u of S.bots) { u.bat = 100; if (u.owner === 0 && isArmy(u)) u.ammo = Math.max(u.ammo || 0, 10); } simStep(SIM_STEP); } return hashState() >>> 0;');
  const ha = on(A1), hb2 = on(B1);
  check('and plays on to the same hash', ha === hb2, [ha, hb2]);
}

// ---- 6. The rival AI never queues
{
  const r = run(mk(), `newGame({ seed: 7, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
    for (let k = 0; k < 30 * 60 * 8; k++) simStep(SIM_STEP);
    return S.bots.filter((u) => u.oq).length;`);
  check('the rival AI gives no queued orders', r === 0, r);
}

console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

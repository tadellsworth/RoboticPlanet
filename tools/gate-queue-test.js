// Convert to Gate waits for its goods (Dec 17 2026): a Wall ordered to become a Gate while storage is short of the
// difference (gateUpgradeCost) waits in the plans queue (S.planQ kind 'g') and converts once the goods are in storage,
// paid once; Cancel Gate calls it off with nothing paid; a Wall destroyed or captured while waiting drops out of the
// queue; with the goods there it converts at once as before; a save mid-wait hashes and plays on the same.
// Usage: node tools/gate-queue-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');

new Function('assert', 'sfx', source + `
  const run = (secs) => { const t0 = S.time; while (S.time < t0 + secs) simStep(SIM_STEP); };
  const cost = gateUpgradeCost();
  const goods = Object.keys(cost);
  assert.ok(goods.length, 'a Gate costs more than a Wall: ' + JSON.stringify(cost));
  function setup() {
    newGame({ seed: 23, mode: 'versus', players: 2, size: 1, murmur: 'off', mega: false, events: false });
    for (const P of S.players) P.ai = false;
  }
  // Empty player 0's storage of the goods a Gate needs (and any road credit), so the order has to wait.
  function broke() {
    for (const b of S.buildings) if (b.owner === 0) for (const g of goods) if (b.stock[g]) b.stock[g] = 0;
    S.players[0].roadCredit = {};
  }
  const have = () => { const h = spendable(0); return goods.map((g) => h[g] || 0); };
  // A built Wall of player 0's on open ground near its Command Base.
  function wall(k) {
    const L = getE(S.players[0].lander);
    let n = 0;
    for (let r = 4; r < 14; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) {
      if (!inMap(i, j) || S.bAt[tIdx(i, j)] || !walkable(tIdx(i, j)) || S.road[tIdx(i, j)] || S.res[tIdx(i, j)]) continue;
      if (n++ < k * 3) continue;
      return addBuilding(0, 'wall', i, j, true);
    }
    throw new Error('no room for a Wall');
  }
  const give = () => { const L = getE(S.players[0].lander); for (const g of goods) L.stock[g] = (L.stock[g] || 0) + cost[g] + 3; };

  // 1) Ordered while broke: it waits, the order says so, nothing is paid; once the goods come in it converts, paid once.
  setup(); broke();
  let w = wall(0);
  assert.equal(applyOrder(0, 'gate', [w.id]), 'wait', 'it waits for the goods');
  assert.equal(applyOrder(0, 'gate', [w.id]), 'wait', 'ordered again: still waiting');
  assert.equal(S.planQ.filter((it) => it[0] === 'g').length, 1, 'queued once');
  assert.ok(gateQueued(w), 'it shows as waiting');
  assert.equal(plansWaiting(0).gates, 1, 'counted among the plans waiting for goods');
  run(3);
  assert.equal(w.type, 'wall', 'still a Wall without the goods');
  give();
  const before = have();
  run(2);
  assert.equal(w.type, 'gate', 'a Gate once the goods are in');
  assert.ok(!gateQueued(w) && !S.planQ.some((it) => it[0] === 'g'), 'out of the queue');
  const after = have();
  goods.forEach((g, k) => assert.equal(before[k] - after[k], cost[g], 'paid once for ' + g));
  run(3);
  assert.deepEqual(have(), after, 'nothing more taken later');
  console.log('ok: a Wall ordered to be a Gate while broke converts once the goods come in, paid once');

  // 2) With the goods in storage it converts at once, as it always did.
  setup(); give();
  w = wall(0);
  assert.equal(applyOrder(0, 'gate', [w.id]), '', 'converted at once');
  assert.equal(w.type, 'gate');
  console.log('ok: with the goods there it converts at once');

  // 3) Cancel Gate: called off, nothing paid, it stays a Wall when the goods come in.
  setup(); broke();
  w = wall(0);
  assert.equal(applyOrder(0, 'gate', [w.id]), 'wait');
  assert.equal(applyOrder(0, 'gate', [w.id, true]), 'off', 'called off');
  assert.ok(!gateQueued(w));
  give();
  const kept = have();
  run(3);
  assert.equal(w.type, 'wall', 'stays a Wall');
  assert.deepEqual(have(), kept, 'nothing paid');
  console.log('ok: Cancel Gate calls it off with nothing paid');

  // 4) Destroyed, or captured, while waiting: dropped from the queue, nothing paid, the other Wall still converts.
  setup(); broke();
  w = wall(0);
  const w2 = wall(1), w3 = wall(2);
  for (const x of [w, w2, w3]) assert.equal(applyOrder(0, 'gate', [x.id]), 'wait');
  destroyBuilding(w, false, true);
  captureBuilding(w2, 1);
  run(2);
  assert.ok(!S.planQ.some((it) => it[0] === 'g' && (it[1] === w.id || it[1] === w2.id)), 'the gone and the taken Walls leave the queue');
  give();
  const b4 = have();
  run(2);
  assert.equal(w3.type, 'gate', 'the one still standing converts');
  assert.equal(w2.type, 'wall', 'the captured one stays a Wall');
  goods.forEach((g, k) => assert.equal(b4[k] - have()[k], cost[g], 'paid for one Gate only: ' + g));
  console.log('ok: a Wall destroyed or captured while waiting drops out of the queue');

  // 5) Several Walls waiting: they convert oldest first as goods come in, one Gate's worth at a time.
  setup(); broke();
  const ws = [wall(0), wall(1), wall(2)];
  for (const x of ws) applyOrder(0, 'gate', [x.id]);
  const L = getE(S.players[0].lander);
  for (const g of goods) L.stock[g] = cost[g];
  run(2);
  assert.deepEqual(ws.map((x) => x.type), ['gate', 'wall', 'wall'], 'the oldest first');
  for (const g of goods) L.stock[g] = (L.stock[g] || 0) + cost[g] * 2;
  run(2);
  assert.deepEqual(ws.map((x) => x.type), ['gate', 'gate', 'gate'], 'then the rest');
  console.log('ok: several Walls waiting convert oldest first');

  // 6) A save mid-wait hashes the same and plays on the same.
  setup(); broke();
  w = wall(0);
  applyOrder(0, 'gate', [w.id]);
  run(1);
  while (S.tick % 15 !== 7) simStep(SIM_STEP); // (between the sweeps of the dead: see save-hash-test)
  const save = serializeGame(), h0 = hashState();
  give(); run(3);
  const h1 = hashState();
  assert.equal(getE(w.id).type, 'gate');
  deserializeGame(save);
  assert.equal(hashState(), h0, 'the save hashes the same');
  assert.ok(gateQueued(getE(w.id)), 'still waiting after the load');
  give(); run(3);
  assert.equal(getE(w.id).type, 'gate', 'converts after the load');
  assert.equal(hashState(), h1, 'and plays on the same');
  console.log('ok: a save mid-wait hashes and plays on the same');
  console.log('gate-queue-test: all ok');
`)(assert, () => {});

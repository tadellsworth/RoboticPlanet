// The capture clock (SIEGE, Dec 14 2026): a Command Base or a Keep beaten to 0 isn't taken at once. One foe's armed
// robots must hold it SIEGE.lander (a Keep: SIEGE.keep) seconds with none of its owner's there; its owner's armed robots
// arriving stop the clock, and with the foe gone it runs back and is off; no repair takes while a foe holds it; a new
// foe starts from nothing, and of two foes there the one with more keeps it; a band on the clock holds its fire
// (and its Ammo). And a Command Base's sheltering armed robots fire from its hatches (BDEFS.lander slots, fire).
// A save mid-clock plays on the same.
// Usage: node tools/capture-clock-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');

new Function('assert', 'sfx', source + `
  const run = (secs, until) => { const t0 = S.time; while (S.time < t0 + secs && !(until && until())) simStep(SIM_STEP); return S.time - t0; };
  function setup(players) {
    newGame({ seed: 17, mode: 'versus', players: players || 2, size: 1, murmur: 'off', mega: false, events: false });
    for (const P of S.players) P.ai = false;
  }
  // n armed warbots of colony p round building b (attacking it, or just standing there).
  function band(p, b, n, stand, r) {
    const us = [], ring = [];
    for (let j = b.y - (r || 2); j <= b.y + (r || 2); j++) for (let i = b.x - (r || 2); i <= b.x + (r || 2); i++) if (inMap(i, j) && !S.bAt[tIdx(i, j)] && walkable(tIdx(i, j)) && footDist(b, i + 0.5, j + 0.5) <= SIEGE.reach - 0.3) ring.push([i, j]);
    assert.ok(ring.length >= n, 'room round it');
    for (let k = 0; k < n; k++) {
      const [i, j] = ring[Math.floor((k * ring.length) / n)];
      const u = addBot(p, 'warbot', i, j); u.ammo = 999; u.hp = 999; u.maxHp = 999;
      u.task = stand ? { type: 'hold', x: i, y: j } : { type: 'attack', target: b.id };
      us.push(u);
    }
    return us;
  }
  const armed = (us, b) => { for (const u of us) if (!u.dead) { u.ammo = 999; u.hp = 999; if (!u.task) u.task = { type: 'attack', target: b.id }; } };
  const clear = (b) => { for (const id of [...b.garrison]) { const u = getE(id); if (u) killBot(u, true); } b.garrison = []; };

  // 1) A Command Base beaten to 0 holds for SIEGE.lander s, its armor kept at 0, then falls.
  setup();
  let L = getE(S.players[0].lander);
  clear(L);
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) killBot(u, true);
  L.armor = 2;
  let us = band(1, L, 6);
  run(10, () => L.sg);
  assert.ok(L.sg && L.sgBy === 1 && L.armor === 0, 'the clock starts at 0 armor: ' + JSON.stringify({ sg: L.sg, a: L.armor, o: L.owner }));
  assert.equal(L.owner, 0, 'not taken at once');
  // a Worker sent to repair it gets nowhere while the foe holds it
  L.fixLeft = 30;
  const t0 = S.time;
  run(SIEGE.lander + 5, () => { armed(us, L); return L.owner !== 0 || S.players[0].out; });
  assert.ok(L.owner === 1 || S.players[0].out, 'taken after the clock: ' + JSON.stringify({ o: L.owner, sgT: L.sgT }));
  const took = S.time - t0;
  assert.ok(took >= SIEGE.lander - 1.5 && took <= SIEGE.lander + 1, 'about SIEGE.lander s: ' + took);
  assert.ok(S.players[0].out, 'its colony is knocked out');
  console.log('ok: a Command Base at 0 falls after ' + took.toFixed(1) + ' s held');

  // 2) Its owner's armed robots arriving stop the clock; once the foe is gone it runs back and is off.
  setup();
  L = getE(S.players[0].lander);
  clear(L);
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) killBot(u, true);
  L.armor = 1;
  us = band(1, L, 5);
  run(10, () => L.sg);
  run(8, () => { armed(us, L); return false; });
  const at = L.sgT;
  assert.ok(at > 6, 'the clock filled: ' + at);
  const ours = band(0, L, 3, true, 3);
  run(0.2);
  run(6, () => { armed(us, L); armed(ours, L); for (const u of ours) if (!u.dead) u.task = { type: 'hold', x: Math.floor(u.x), y: Math.floor(u.y) }; return false; });
  assert.ok(Math.abs(L.sgT - at) < 0.3 && L.owner === 0, 'contested: the clock stops ' + JSON.stringify({ at, now: L.sgT }));
  for (const u of us) killBot(u, true);
  run(SIEGE.lander + 2, () => !L.sg);
  assert.ok(!L.sg && L.owner === 0, 'the foe gone: it runs back and is off');
  // the Worker can mend it now
  L.fixLeft = 0;
  assert.ok(applyOrder(0, 'repair', [L.id]) !== false);
  console.log('ok: contested it stops; left alone it runs back');

  // 3) A Keep: the shorter clock, and it changes hands.
  setup();
  L = getE(S.players[0].lander);
  let K = null;
  for (let r = 6; r < 20 && !K; r++) for (const [di, dj] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const i = L.x + di, j = L.y + dj; if (!K && inMap(i, j) && canPlace(0, 'keep', i, j, true).ok) K = addBuilding(0, 'keep', i, j, true); }
  assert.ok(K, 'room for a Keep');
  computeTerritory();
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) killBot(u, true);
  K.armor = 1;
  us = band(1, K, 5);
  run(10, () => K.sg);
  const k0 = S.time;
  run(SIEGE.keep + 5, () => { armed(us, K); return K.owner === 1; });
  assert.equal(K.owner, 1, 'the Keep is taken');
  assert.ok(S.time - k0 >= SIEGE.keep - 1.5, 'after SIEGE.keep s: ' + (S.time - k0));
  console.log('ok: a Keep falls after ' + (S.time - k0).toFixed(1) + ' s held');

  // 4) Three colonies: a second foe taking over starts the clock from nothing.
  setup(3);
  L = getE(S.players[0].lander);
  clear(L);
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) killBot(u, true);
  L.armor = 1;
  us = band(1, L, 4);
  run(10, () => L.sg);
  run(6, () => { armed(us, L); return false; });
  assert.ok(L.sgBy === 1 && L.sgT > 4);
  for (const u of us) killBot(u, true);
  const them = band(2, L, 4);
  run(3, () => { armed(them, L); return L.sgBy === 2; });
  assert.equal(L.sgBy, 2, 'the new foe has it');
  assert.ok(L.sgT < 1.5, 'from nothing: ' + L.sgT);
  console.log('ok: a new foe starts from nothing');

  // 4b) Two foes at it: the one with more there keeps the clock (they don't cancel each other out).
  setup(3);
  L = getE(S.players[0].lander);
  clear(L);
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) killBot(u, true);
  L.armor = 1;
  us = band(1, L, 5);
  run(10, () => L.sg);
  const few = band(2, L, 2, true);
  const f0 = L.sgT;
  run(4, () => { armed(us, L); armed(few, L); return false; });
  assert.ok(L.sgBy === 1 && L.sgT > f0 + 3, 'the bigger band keeps filling it: ' + JSON.stringify({ by: L.sgBy, f0, t: L.sgT }));
  console.log('ok: two foes at it, the bigger band keeps the clock');

  // 4c) On the clock the band stops shooting the base (its shots did nothing) and keeps its Ammo to hold it.
  setup();
  L = getE(S.players[0].lander);
  clear(L);
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) killBot(u, true);
  L.armor = 1;
  us = band(1, L, 4);
  for (const u of us) u.ammo = 6;
  run(10, () => L.sg);
  run(SIEGE.lander + 3, () => L.owner !== 0 || S.players[0].out);
  assert.ok(L.owner === 1 || S.players[0].out, 'held with the Ammo it had: ' + JSON.stringify({ sgT: L.sgT, ammo: us.map((u) => u.ammo) }));
  console.log('ok: no shots wasted on a base at 0: it falls to a band with ' + us.map((u) => u.ammo).join('/') + ' rounds left');

  // 5) A Command Base's hatches: armed robots inside shoot a foe in reach; a Worker inside doesn't.
  setup();
  L = getE(S.players[0].lander);
  clear(L);
  for (let k = 0; k < 3; k++) { const u = addBot(0, 'warbot', L.x, L.y); u.ammo = 50; u.inside = L.id; L.garrison.push(u.id); u.task = null; }
  L.hold = true; // (they stay in: only the hatches fire)
  const foe = band(1, L, 1, true, 4)[0];
  foe.hp = foe.maxHp = 40;
  run(8);
  assert.ok(foe.dead || foe.hp < 40, 'the base fired on it: ' + foe.hp);
  console.log('ok: the hatches fire (' + (foe.dead ? 'killed it' : 'hp ' + foe.hp) + ')');

  // 6) A save mid-clock plays on the same.
  setup();
  L = getE(S.players[0].lander);
  clear(L);
  for (const u of S.bots) if (u.owner === 0 && isArmy(u)) killBot(u, true);
  L.armor = 1;
  us = band(1, L, 5);
  run(10, () => L.sg);
  for (const u of us) { u.ammo = botMag(u.type, u.owner); u.hp = u.maxHp = 12; } // (a save keeps no more than a full magazine)
  run(5);
  while (S.tick % 15 !== 7) simStep(SIM_STEP); // (between the sweeps of the dead: see save-hash-test)
  const save = serializeGame(), h0 = hashState();
  run(4);
  const h1 = hashState(), t1 = L.sgT;
  deserializeGame(save);
  assert.equal(hashState(), h0, 'the save hashes the same');
  run(4);
  assert.equal(hashState(), h1, 'and plays on the same');
  assert.ok(Math.abs(getE(S.players[0].lander).sgT - t1) < 1e-9);
  console.log('ok: a save mid-clock plays on the same');
`)(assert, () => {});
console.log('capture-clock-test: all passed');

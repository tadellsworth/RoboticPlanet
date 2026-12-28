// Removed map types (Fault line, Canyon maze, Pinwheel; the owner's call, Nov 28 2026; The Walking Factory, Dec 27 2026): their SHAPE_PRESETS slots stay,
// because saves, saved planets, multiplayer and the Contingency keep a map type as its index. This checks that
//  1. every later map type keeps its index (a save on one still loads the right map);
//  2. the removed ones are offered nowhere (shapeLive) and a new game asked for one gets its stand-in (liveShape);
//  3. an old save made on a removed map type still loads and plays on: Fault line's earthquake still opens the fault;
//     an old Pinwheel save (four colonies) loads too;
//  4. a save on a map type after them (Grand Canyon) loads as that map type.
// node tools/removed-maps-test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const source = files.map((name) => readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8')).join('\n');

const out = new Function('assert', 'sfx', source + `
  const at = (name) => SHAPE_PRESETS.findIndex((p) => p.name === name);
  // 1) The indices, as saves made before the removal hold them.
  const was = ['Standard', 'Long haul', 'The Narrows', 'Islands', 'Crater', 'Plateaus', 'Sky islands', 'Rift', 'Ring valley', 'Oases',
    'Crossroads', 'Lakes', 'Tidal flats', 'River delta', 'Volcano', 'Fault line', 'Canyon maze', 'The Wheel', 'Three Mesas', 'Pinwheel',
    'Four Isles', 'Twin Valleys', 'Long Haul 2v2', 'The Hollow', 'Grand Canyon', 'Passenger Town', 'The Walking Factory', 'The Dam',
    'The Ring', 'Hollowgate', 'Orbital platforms', 'The Graveyard', 'The Void Fleet'];
  was.forEach((name, k) => assert.equal(SHAPE_PRESETS[k].name, name, 'map type ' + k + ' keeps its index'));
  // 2) Offered nowhere; a new game on one gets its stand-in.
  const gone = { 'Fault line': 'Rift', 'Canyon maze': 'The Narrows', 'Pinwheel': 'Crossroads', 'The Walking Factory': 'Passenger Town' };
  assert.deepEqual(SHAPE_PRESETS.filter((p) => p.removed).map((p) => p.name).sort(), Object.keys(gone).sort());
  for (const [name, now] of Object.entries(gone)) {
    assert.equal(shapeLive(at(name)), false, name + ' is not offered');
    assert.equal(liveShape(at(name)), at(now), name + ' stands in as ' + now);
    newGame({ seed: 11, shape: at(name), mode: 'versus', players: 2, murmur: 'off' });
    assert.equal(S.settings.shape, at(now), 'a new game asked for ' + name + ' is played on ' + now);
  }
  assert.ok(SHAPE_PRESETS.every((p, k) => p.removed || p.hidden || (shapeLive(k) && liveShape(k) === k)), 'every other map type is itself');
  assert.equal(liveShape(999), 0, 'an unknown map type is Standard');

  // 3) An old save on Fault line: made here on Rift's ground with a fault laid across the middle and the quake due soon.
  newGame({ seed: 11, shape: at('Rift'), mode: 'versus', players: 2, murmur: 'off' });
  const N = S.W * S.H, mid = (S.H / 2) | 0, fault = new Uint8Array(N);
  let laid = 0;
  for (let i = 2; i < S.W - 2; i++) for (const j of [mid - 1, mid]) { const t = j * S.W + i; if (S.terrain[t] === T_GROUND && !S.bAt[t]) { fault[t] = 1; laid++; } }
  assert.ok(laid > 10, 'a fault to open');
  S.fault = fault; S.quake = { at: S.time + 20, warned: 0, done: false };
  const old = JSON.parse(serializeGame());
  old.settings.shape = at('Fault line');
  deserializeGame(JSON.stringify(old));
  assert.equal(S.settings.shape, at('Fault line'), 'the old save keeps its map type');
  assert.ok(S.fault && S.quake && !S.quake.done, 'and its fault');
  const t0 = S.time;
  while (S.time < t0 + 30) simStep(SIM_STEP);
  assert.ok(S.quake.done, 'the earthquake still comes');
  let opened = 0;
  for (let t = 0; t < N; t++) if (fault[t] && S.terrain[t] === T_CHASM) opened++;
  assert.ok(opened >= laid * 0.9, 'and opens the fault into a chasm (' + opened + ' of ' + laid + ')');

  // An old save on The Walking Factory (made here as it was before it was taken out): the factory is there, and is claimed and builds.
  const WF = SHAPE_PRESETS[at('The Walking Factory')]; WF.removed = false;
  newGame({ seed: 5150, shape: at('The Walking Factory'), mode: 'versus', players: 2, murmur: 'off' });
  WF.removed = true;
  const fac = serializeGame(); deserializeGame(fac);
  assert.equal(S.settings.shape, at('The Walking Factory'), 'the old save keeps its map type');
  assert.ok(S.walker, 'and its factory');
  S.time = WALKER.wake + 1; for (let k = 0; k < 4; k++) addBot(0, 'warbot', S.walker.x, S.walker.y);
  const band = S.bots.slice(-4), t1 = S.time; while (S.time < t1 + 40 && !(S.players[0].stats.walkerClaims > 0)) { for (const u of band) { u.x = S.walker.x; u.y = S.walker.y; } simStep(SIM_STEP); }
  assert.ok(S.players[0].stats.walkerClaims > 0, 'it can still be claimed');
  assert.ok(!MISSIONS.some((m) => m.id === 'walker') && missionDef({ id: 'walker', k: 0 }).id === 'walker', 'its mission is not listed, and a save of it still finds its goals');

  // An old Pinwheel save (four colonies, made here on Crossroads' ground) loads and runs.
  newGame({ seed: 21, shape: at('Crossroads'), mode: 'versus', players: 4, murmur: 'off' });
  const pin = JSON.parse(serializeGame());
  pin.settings.shape = at('Pinwheel');
  deserializeGame(JSON.stringify(pin));
  assert.equal(S.settings.shape, at('Pinwheel'));
  assert.equal(S.players.length, 4);
  for (let k = 0; k < 60; k++) simStep(SIM_STEP);

  // 4) A save on a map type after the removed ones loads as that map type.
  newGame({ seed: 37, shape: at('Grand Canyon'), mode: 'versus', players: 2, murmur: 'off' });
  const W = S.W, H = S.H, terrain = Array.from(S.terrain).join(''), saved = serializeGame();
  newGame({ seed: 5, shape: 0, mode: 'versus', players: 2, murmur: 'off' });
  deserializeGame(saved);
  assert.equal(S.settings.shape, 24);
  assert.equal(SHAPE_PRESETS[S.settings.shape].name, 'Grand Canyon');
  assert.ok(S.W === W && S.H === H && Array.from(S.terrain).join('') === terrain, 'the same ground');
  return 'ok';
`)(assert, () => {});
console.log('removed-maps-test: ' + out);

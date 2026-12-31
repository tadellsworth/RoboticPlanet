// The hidden Boosts menu's Nukes switch (setNukes), headless: off, no Silo can be placed, none assembles or launches, a launch still in its silo
// is called off with the missile kept, one in the air still lands, and rivals plan without them; on again, all as before; and a game without a
// Nuclear race gets one. Run: node tools/nukes-switch-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path');
const files = fs.readFileSync(path.join(__dirname, 'void-fleet-test.js'), 'utf8').match(/\[('util'[^\]]*)\]/);
const src = files[1].split(',').map((s) => fs.readFileSync(path.join(__dirname, '..', 'js', s.trim().slice(1, -1) + '.js'), 'utf8')).join('\n');
let bad = 0; const check = (what, ok, info) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : '  ' + JSON.stringify(info)}`); if (!ok) bad++; };
const r = new Function('sfx', src + `
  const o = { seed: 8, shape: 0, size: 2, rough: 2, rich: 2, players: 2, mode: 'versus', difficulty: 'warlord', murmur: 'off', events: false }, out = {};
  newGame({ ...o, nuke: true }); for (const P of S.players) P.aiT = 1e9;
  const L = getE(S.players[0].lander), F = getE(S.players[1].lander), go = (s) => { for (let k = Math.round(s / SIM_STEP); k--;) simStep(SIM_STEP); };
  const silo = addBuilding(0, 'nukesilo', L.x + 3, L.y, true), foe = addBuilding(1, 'nukesilo', F.x + 3, F.y, true), aim = [L.x + 14, L.y + 14].map((v) => Math.min(v, S.W - 3));
  silo.armed = foe.armed = 1; const inFlight = () => S.missiles.filter((m) => m.nuke).length;
  out.fired = fireNukeAt(silo, ...aim); go(1); out.wait = inFlight();
  out.why = setNukes(false); out.live = nukesLive(); out.called = inFlight() === 0 && silo.armed === 1; out.said = nukeBlocked(silo, ...aim);
  out.no = !fireNukeAt(silo, ...aim) && inFlight() === 0; out.place = canPlace(0, 'nukesilo', L.x + 5, L.y + 2).reason; out.fly = aiNukeFly(1);
  for (let k = 0; k < 40; k++) { S.time += 5; aiFireNuke(1, foe); } out.rival = inFlight() === 0 && foe.armed === 1;
  silo.armed = 0; Object.assign(silo.stock, NUKE.parts); go(NUKE.assemble + 5); out.idle = !silo.armed;
  out.marked = metaMark(); setNukes(true); out.on = nukesLive() && aiNukeFly(1); go(NUKE.assemble + 5); out.built = silo.armed === 1;
  out.again = fireNukeAt(silo, ...aim); const m = S.missiles.find((q) => q.nuke); while (m && !nukeAway(m)) simStep(SIM_STEP);
  setNukes(false); out.air = inFlight() === 1; go(NUKE_LAUNCH + 2); out.landed = inFlight() === 0 && silo.armed !== 1;
  { const j = serializeGame(), h = hashState(), g = deserializeGame(typeof j === 'string' ? j : JSON.stringify(j)); if (g && g.settings) S = g; out.saved = S.nukesOff === true && !nukesLive() && hashState() === h; }
  newGame({ ...o, nuke: false }); out.bare = nukesLive(); setNukes(true); out.race = nukesLive() && canPlace(0, 'nukesilo', 5, 5).reason !== 'Only in a Nuclear race.'; go(5);
  function metaMark() { return !!S.truced; }
  return out;`)(() => {});
check('a launch counting down is called off and its missile kept', r.fired && r.wait === 1 && r.why === '' && !r.live && r.called, r);
check('off: no launch, no new Silo, no missile assembled, for you or a rival', /switched off/.test(r.said) && r.no && /switched off/.test(r.place || '') && !r.fly && r.rival && r.idle, r);
check('the game sets no records', r.marked, r);
check('on again: it assembles and launches', r.on && r.built && r.again, r);
check('one already in the air still lands', r.air && r.landed, r);
check('a saved game keeps the switch', r.saved, r);
check('a game without a Nuclear race gets one', !r.bare && r.race, r);
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);

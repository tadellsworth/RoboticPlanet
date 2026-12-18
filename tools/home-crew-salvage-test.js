// The Command Base's home crew and salvaging the battlefield (the owner's asks, Dec 18 2026):
//  A. "Command bases can also force hold some workers and haulers and trucks in reserve like a train depot": the Command
//     Base keeps N Workers, Haulers, Freight Trucks based there (crewHome, haulHome: the Depots' "Workers based here").
//     1. They are based there, and stay within reach of it while a far site waits; the far site is built by the others.
//     2. A based Worker builds the site near the Base. The numbers are saved: load(save) hashes the same.
//  B. "When a war bot dies ... some scrap left over ... harvest": Haulers salvage scrap in no-man's land, driving off the
//     road a few tiles to it (SALVAGE.field), never on a rival's land, never with an enemy near; bits within
//     SALVAGE.sweep of each other count together, a lone warbot's half an Alloy still pays nothing.
//     3. With no enemy near: the wreck field in no-man's land is cut up and its Alloy reaches storage.
//     4. The lone half-Alloy pile and the pile on the rival's land are left.
//     5. With an enemy robot near the wreck field: nothing is salvaged there.
//     6. War scars Off: no scrap, nothing salvaged.
//  C. 7. Warbots holding a flag (no Hauler at all) carry the scrap round it home to the Command Base, an Alloy at a time.
//     8. Same game twice: same hash.
// Run: node tools/home-crew-salvage-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + '  ' + JSON.stringify(x)); if (!ok) fails++; };

// Flat ground from the Command Base 46 tiles north, walled round; player 0's own land to 20 tiles north of the Base,
// no-man's land beyond it, the rival's (player 1's) the last 5 rows. A road north beside the Base, 40 tiles. Fuel
// Stations by the Base and out along the road. Everything else of player 0's cleared.
const FIELD = (scars) => `
  newGame({ seed: 5, mode: 'colony', size: 3, rough: 0, rich: 2, events: false, murmur: 'off', scars: '${scars || 'full'}' });
  S.settings.scars = '${scars || 'full'}'; scarSetup();
  for (const P of S.players) P.aiT = 1e9;
  const L0 = getE(S.players[0].lander), E = S.elev[tIdx(L0.x, L0.y)];
  const X0 = Math.max(1, L0.x - 10), X1 = Math.min(S.W - 2, L0.x + 10), Y1 = L0.y + 2, Y0 = L0.y - 46;
  if (Y0 < 1) throw new Error('field off the map ' + L0.y);
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) {
    const t = tIdx(i, j), inF = i >= X0 && i <= X1 && j >= Y0 && j <= Y1;
    if (inF) { if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b !== L0) destroyBuilding(b, false, true); } S.terrain[t] = T_GROUND; S.elev[t] = E; S.res[t] = 0; S.road[t] = 0; S.ramp[t] = 0; }
    else if (i === X0 - 1 || i === X1 + 1 || j === Y0 - 1 || j === Y1 + 1) S.elev[t] = E + 3;
  }
  for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) S.owner[tIdx(i, j)] = j >= L0.y - 20 ? 0 : j <= Y0 + 4 ? 1 : -1;
  for (const u of S.bots) if (u.owner === 0) u.dead = true;
  S.bots = S.bots.filter((u) => !u.dead);
  for (const b of S.buildings) if (b.owner === 0 && b !== L0 && !b.dead) destroyBuilding(b, false, true);
  S.players[0].wf = null;
  S.scrap = []; S.loot = [];
  for (let j = L0.y - 40; j <= L0.y + 1; j++) setRoad(L0.x + 1, j, true, 0);
  S.roadVer = (S.roadVer || 0) + 1;
  computeZones();
  L0.stock.fuel = 50; L0.stock.alloy = 0;
  const FS = [addBuilding(0, 'charger', L0.x + 2, L0.y + 1, true), addBuilding(0, 'charger', L0.x + 2, L0.y - 18, true)];
  for (const f of FS) { f.stock.fuel = 4; f.energy = 100; }
  const bot = (type, x, y, o = 0) => { const u = addBot(o, type, x, y); u.x = x + 0.5; u.y = y + 0.5; u.bat = 100; return u; };
  const pile = (x, y, n, k = 1) => { const s = scrapAdd(x, y, n, k, 1); return s ? s.id : 0; };
  const step = () => { simStep(SIM_STEP); for (const f of FS) { f.stock.fuel = 4; f.energy = 100; } };
  const steps = (s, each) => { for (let k = 0; k < s * 30; k++) { step(); if (each) each(); } };
  const near = (u, b, r) => Math.hypot(u.x - b.x - 0.5, u.y - b.y - 0.5) <= r;
  Object.assign(globalThis, { L0, FS, bot, pile, steps, near });
`;

// A: the home crew.
{
  const c = mk();
  const r = run(c, `
    ${FIELD()}
    for (let k = 0; k < 5; k++) bot('worker', L0.x - 1 + (k % 3), L0.y - 1 - ((k / 3) | 0));
    const hl = [bot('hauler', L0.x + 1, L0.y), bot('hauler', L0.x + 1, L0.y - 1), bot('hauler', L0.x + 1, L0.y - 2)];
    const tk = bot('truck', L0.x + 1, L0.y - 3);
    L0.stock.cement = 40; L0.stock.alloy = 40; L0.stock.stone = 40; L0.stock.fiber = 40;
    const okW = applyOrder(0, 'keepWk', [L0.id, 2]), okH = applyOrder(0, 'keepHl', [L0.id, 1]), okT = applyOrder(0, 'keepHl', [L0.id, 1, 'truck']);
    steps(2);
    const based = S.bots.filter((u) => u.base === L0.id).map((u) => u.type).sort();
    const crew = S.bots.filter((u) => u.base === L0.id && u.type === 'worker');
    // A site far up the road (out of a based Worker's reach) and one beside the Base.
    const far = addBuilding(0, 'charger', L0.x + 2, L0.y - 34, false), close = addBuilding(0, 'charger', L0.x + 2, L0.y - 8, false);
    S.owner[tIdx(far.x, far.y)] = 0;
    let farOut = 0, crewOut = 0, crewBuilt = 0, farBy = 0;
    steps(150, () => {
      for (const u of crew) { if (!near(u, L0, DEPOT_CREW.reach + 1.5)) crewOut = 1; if (u.task && u.task.type === 'build' && u.task.site === close.id) crewBuilt = 1; }
      for (const u of S.bots) if (u.owner === 0 && u.type === 'worker' && !u.base && u.task && u.task.type === 'build' && u.task.site === far.id) farBy = 1;
    });
    const save = serializeGame(), h0 = hashState() >>> 0;
    return { okW, okH, okT, based, crewOut, crewBuilt, farBy, farBuilt: !!far.built, closeBuilt: !!close.built, keep: [L0.keepWk, L0.keepHl, L0.keepTk], save, h0, still: S.bots.filter((u) => u.base === L0.id).length };
  `);
  check('1. the Command Base keeps 2 Workers, a Hauler and a Freight Truck based there', r.okW && r.okH && r.okT && JSON.stringify(r.based) === JSON.stringify(['hauler', 'truck', 'worker', 'worker']), { based: r.based, ok: [r.okW, r.okH, r.okT] });
  check('   ... its based Workers stay within reach of it while a far site waits; the far one is built by the others', !r.crewOut && r.farBy && r.farBuilt, { crewOut: r.crewOut, farBy: r.farBy, farBuilt: r.farBuilt });
  check('2. a based Worker builds the site beside the Base', r.crewBuilt && r.closeBuilt, { crewBuilt: r.crewBuilt, closeBuilt: r.closeBuilt });
  const c2 = mk(); c2.SAVE = r.save;
  const l = run(c2, `deserializeGame(SAVE); const L = getE(S.players[0].lander); return { h: hashState() >>> 0, keep: [L.keepWk, L.keepHl, L.keepTk], based: S.bots.filter((u) => u.base === L.id).length };`);
  check('   ... saved and loaded: the same numbers and crew, the same hash', l.h === r.h0 && JSON.stringify(l.keep) === JSON.stringify(r.keep) && l.based === r.still, { a: r.h0, b: l.h, keep: l.keep, based: l.based });
}

// B: Haulers salvage the battlefield.
const SALV = (scars, foe) => `
  ${FIELD(scars)}
  // The wreck field: four warbots' bits (half an Alloy each) and two hulls, lying a tile or so apart, 4-5 tiles off the
  // road out in no-man's land. A lone warbot's bits far from the rest; two hulls on the rival's land.
  const fx = L0.x + 5.5, fy = L0.y - 29.5;
  const ids = [pile(fx, fy, 0.5, 0), pile(fx + 0.9, fy - 0.4, 0.5, 0), pile(fx + 0.3, fy + 1.0, 0.5, 0), pile(fx - 0.8, fy - 0.6, 0.5, 0), pile(fx + 1.6, fy + 0.8, 1), pile(fx - 0.2, fy - 1.6, 1)].filter(Boolean);
  const lone = pile(L0.x - 6.5, L0.y - 33.5, 0.5, 0);
  const theirs = pile(L0.x + 4.5, L0.y - 43.5, 2);
  const hls = [bot('hauler', L0.x + 1, L0.y), bot('hauler', L0.x + 1, L0.y - 1)];
  bot('worker', L0.x - 1, L0.y - 1); bot('worker', L0.x - 2, L0.y - 1);
  const foeBot = ${foe ? `bot('warbot', Math.floor(fx) + 3, Math.floor(fy) - 3, 1)` : 'null'};
  if (foeBot) { foeBot.ammo = 0; }
  const field0 = ids.reduce((a, id) => a + (scrapById(id) ? scrapById(id).n : 0), 0);
  let fieldSeen = 0;
  steps(240, () => {
    if (foeBot) { foeBot.x = Math.floor(fx) + 3.5; foeBot.y = Math.floor(fy) - 2.5; foeBot.hp = BOTS.warbot.hp; foeBot.task = null; foeBot.path = null; foeBot.fight = 0; }
    for (const u of hls) if (u.task && u.task.type === 'salvage' && u.task.field && u.task.phase === 'cut' && !S.road[tIdx(Math.floor(u.x), Math.floor(u.y))]) fieldSeen = 1;
  });
  const left = ids.reduce((a, id) => a + (scrapById(id) ? scrapById(id).n : 0), 0);
  const P = S.players[0];
  return { field0, left, lone: scrapById(lone) ? scrapById(lone).n : -1, theirs: scrapById(theirs) ? scrapById(theirs).n : -1, salvaged: P.stats.salvaged || 0, wild: P.stats.salvField || 0, alloy: L0.stock.alloy || 0, fieldSeen, piles: S.scrap.length, h: hashState() >>> 0 };
`;
{
  const r = run(mk(), SALV());
  check(`3. no enemy near: Haulers drive off the road and cut up the wreck field in no-man's land (${r.field0} → ${r.left}); its Alloy reaches storage (${r.alloy})`, r.field0 === 4 && r.left < 1 && r.wild >= 4 && r.alloy >= 4 && r.fieldSeen === 1, r);
  check('4. the lone warbot\'s half an Alloy, and the wrecks on the rival\'s land, are left', r.lone === 0.5 && r.theirs === 2, r);
  const r2 = run(mk(), SALV('full', true));
  check('5. an enemy robot near the wreck field: nothing is salvaged there', r2.left === r2.field0 && r2.salvaged === 0, r2);
  const r3 = run(mk(), SALV('off'));
  check('6. War scars Off: no scrap, nothing salvaged', r3.piles === 0 && r3.salvaged === 0, r3);
  const r4 = run(mk(), SALV());
  check('8. same game twice: same hash', r4.h === r.h, { a: r.h, b: r4.h });
}

// C: warbots on a flag carry the scrap home.
{
  const r = run(mk(), `
    ${FIELD()}
    const fx = L0.x - 5.5, fy = L0.y - 28.5;
    const ids = [pile(fx, fy, 1), pile(fx + 1, fy, 1), pile(fx, fy + 1, 0.5, 0), pile(fx + 1, fy + 1.1, 0.5, 0)];
    const wb = [bot('warbot', L0.x - 4, L0.y - 26), bot('warbot', L0.x - 3, L0.y - 26), bot('warbot', L0.x - 5, L0.y - 25)];
    applyOrder(0, 'command', [wb.map((u) => u.id), { i: Math.floor(fx), j: Math.floor(fy) + 3 }]);
    let carried = 0;
    steps(200, () => { for (const u of wb) if (u.loot === 'alloy' && u.task && u.task.type === 'loot' && u.task.scrap) carried = 1; });
    const left = ids.reduce((a, id) => a + (scrapById(id) ? scrapById(id).n : 0), 0);
    return { held: wb.map((u) => u.task && u.task.type), carried, left, alloy: L0.stock.alloy || 0, salvaged: S.players[0].stats.salvaged || 0, bots: S.players[0].stats.salvBots || 0 };
  `);
  check(`7. warbots holding a flag carry the scrap round it home, an Alloy at a time (${r.alloy} Alloy at the Command Base)`, r.carried && r.left < 1 && r.alloy >= 3 && r.bots >= 3, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

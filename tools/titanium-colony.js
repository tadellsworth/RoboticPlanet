// A whole colony on Titanium, made at once on an ordinary map, for tools/titanium-join-test.js and
// tools/titanium-lockstep-test.js: real ground, real roads, real robots; only the building time is skipped.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const js = (f) => path.join(__dirname, '..', 'js', f + '.js');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'titanium', 'plate', 'parts', 'juggernaut', 'missions', 'orders', 'lockstep'];
const script = new vm.Script(files.map((f) => fs.readFileSync(js(f), 'utf8')).join('\n'), { filename: 'game.js' });

/** A game of its own (every script but the screen's). */
function game() {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  vm.runInContext(COLONY, c);
  return c;
}
/** Runs code in game c; what it returns comes back as plain data. */
function run(c, code) { const r = vm.runInContext(`JSON.stringify((() => { ${code} })())`, c); return r === undefined ? undefined : JSON.parse(r); }

const COLONY = `
/** A two-person game, Titanium on, nothing else about. */
function tiGame(seed, size) {
  newGame({ seed, size, shape: 0, players: 2, difficulty: 'normal', humans: [0, 1], mode: 'versus', murmur: 'off', wildlife: 'off', caves: false, nuke: false, mega: false, advanced: true });
  for (const P of S.players) P.ai = false;
  S.time = ADV.at + 1; S.tick = Math.round(S.time * 30); // (both factories open)
}
/** A finished building of p's, as near (x, y) as one can stand within r tiles, with a road to storage. */
function tiPut(p, type, x, y, r) {
  for (let d = 0; d <= r; d++) for (let j = y - d; j <= y + d; j++) for (let i = x - d; i <= x + d; i++) {
    if (Math.max(Math.abs(i - x), Math.abs(j - y)) !== d || !inMap(i, j) || !canPlace(p, type, i, j).ok) continue;
    const b = addBuilding(p, type, i, j, true);
    computeTerritory(); computeZones();
    for (const t of roadRouteTo(p, b) || []) if (!S.road[t]) { layRoad(t, p); }
    computeZones();
    return b;
  }
  throw new Error('nowhere for a ' + type + ' of colony ' + p);
}
/** Goods into p's Command Base up to n of each: what the rest of a colony would bring. */
function tiStock(p, n) { const L = getE(S.players[p].lander); for (const g of ['alloy', 'chip', 'cement', 'stone', 'ore', 'crystal', 'fiber', 'fuel']) if ((L.stock[g] || 0) < n) L.stock[g] = n; }
/**
 * Colony p with an Outpost and a Mine at its own Titanium, a Plate Mill and a Machine Shop (that one first with
 * shopFirst), what Machine Parts run, Workers for all of it and an army of 12 on Hold by the base: { mine, mill, shop, g }.
 */
function tiColony(p, shopFirst) {
  const P = S.players[p], L = getE(P.lander), o = {};
  const own = tiSpots().filter((s) => s.ts.length === 1).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0], sx = Math.floor(own.x), sy = Math.floor(own.y);
  for (let j = sy - 5; j <= sy + 5; j++) for (let i = sx - 5; i <= sx + 5; i++) if (inMap(i, j)) S.owner[tIdx(i, j)] = p; // (ground to put the Outpost on: its own once it stands)
  o.post = tiPut(p, 'outpost', sx, sy, 4).id;
  tiPut(p, 'charger', sx, sy, 5);
  o.mine = tiPut(p, 'mine', sx, sy, 4).id;
  const near = (type) => { const s = aiFindSpot(p, type, L) || L; return tiPut(p, type, s.x, s.y, 6).id; };
  o.runs = ['quarry', 'harvester', 'smelter', 'kiln', 'fab'].map(near);
  near('charger');
  for (const type of shopFirst ? ['machineshop', 'platemill'] : ['platemill', 'machineshop']) o[type === 'platemill' ? 'mill' : 'shop'] = near(type);
  for (let k = 0; k < 14; k++) addBot(p, 'worker', L.x + 0.5, L.y + 1.5);
  for (let k = 0; k < 6; k++) addBot(p, 'hauler', L.x + 0.5, L.y + 1.5);
  let h = null;
  for (let d = 4; d < 9 && !h; d++) for (let j = L.y - d; j <= L.y + d && !h; j++) for (let i = L.x - d; i <= L.x + d && !h; i++) if (Math.max(Math.abs(i - L.x), Math.abs(j - L.y)) === d && inMap(i, j) && !S.bAt[tIdx(i, j)] && !S.road[tIdx(i, j)] && S.terrain[tIdx(i, j)] === T_GROUND && S.zone[tIdx(i, j)] === S.zone[tIdx(L.x, L.y)]) h = { x: i, y: j };
  const us = [];
  for (let k = 0; k < 12; k++) us.push(addBot(p, k < 8 ? 'warbot' : k < 10 ? 'bulwark' : 'torch', h.x + 0.5, h.y + 0.5));
  const g = agById(agNew(p, us.map((u) => u.id)));
  g.home = h; g.ord = { k: 'hold', pts: [], at: 0 };
  o.g = g.id;
  tiStock(p, 40);
  return o;
}
/** All of good g that colony p has anywhere: in buildings, on robots' backs, on a drill cart. */
function tiAll(p, g) {
  let n = 0;
  for (const b of S.buildings) if (!b.dead && b.owner === p) n += (b.stock[g] || 0) + (b.mpDig && b.mpDig.good === g ? b.mpDig.n : 0); // (a machine's load, on its cart till it is unloaded)
  for (const u of S.bots) if (!u.dead && u.owner === p) { if (u.carry && (u.carry.good === g || u.carry === g)) n += u.carry.n || u.carryN || 1; if (u.cargo && u.cargo[g]) n += u.cargo[g]; }
  return n;
}
/** Titanium still in the ground. */
function tiGround() { let n = 0; for (let t = 0; t < S.W * S.H; t++) if (S.res[t] === R_TITANIUM) n += S.amt[t]; return n; }
/** s seconds; each() after every step. */
function tiGo(s, each) { for (let k = Math.round(s * 30); k > 0; k--) { simStep(SIM_STEP); if (each) each(); } }
`;
module.exports = { game, run, script, COLONY, vm };

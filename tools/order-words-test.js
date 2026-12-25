// Headless check of orders with something in them the game's own screens never send (in a public game the other player may be
// a stranger with a changed page): each must do nothing, or be taken as something sensible, and the game goes on and can be
// saved. Each case was found to stop everybody's game, or to make it one that can't be sent to a player who comes back:
//  1. a Bot Foundry's make-this (fmode) that names no robot, or one no Foundry makes: every device stopped as it was finished
//  2. a building's picks (prio, smode, pmode, gprio) that aren't one of the words: kept in the game for good
//  3. a building placed on, or moved to, a tile that isn't a whole number: a site there, and the game couldn't be saved any more
//  and what the screens do send works as before.
// Run: node tools/order-words-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
const script = new vm.Script(['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map(js).join('\n'), { filename: 'terrafall.js' });
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const c = { console: { log() {}, warn() {}, error() {} }, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
vm.createContext(c);
script.runInContext(c);
const run = (code, x) => { c.X = x; return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c)); };
// Player 1, a person, with a working Bot Foundry, a Storage and a Barracks; each case starts from this game as it was saved.
run(`newGame({ seed: 61, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off', humans: [0, 1], players: 2 });
  const L = getE(S.players[1].lander), out = {};
  const near = (type) => { for (let r = 3; r < 14; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) { const t = tIdx(i, j); if (!inMap(i, j) || S.bAt[t] || !walkable(t) || (S.water && S.water[t])) continue; const b = addBuilding(1, type, i, j, true); if (b) return b.id; } return 0; };
  for (const type of ['foundry', 'depot', 'barracks', 'charger']) if (BDEFS[type]) out[type] = near(type);
  globalThis.IDS = out;
  globalThis.step = (secs) => { for (let k = 0; k < 30 * secs; k++) simStep(SIM_STEP); };
  globalThis.fill = () => { const b = getE(IDS.foundry); if (!b) return; b.stock = b.stock || {}; for (const g of Object.keys(GOOD)) b.stock[g] = 500; b.powered = true; };
  globalThis.GAME0 = serializeGame(); return out;`);
const ids = run('return IDS;');
check('a Bot Foundry, a Storage, a Barracks and a Charger stand', Object.values(ids).every(Boolean) && Object.keys(ids).length === 4, ids);
const load = 'if (deserializeGame(GAME0) === false) return "no load"; ';
const makes = (v) => run(`${load} const b = getE(IDS.foundry); applyOrder(1, 'fmode', [b.id, X], 1);
  const is = b.mode === undefined ? null : b.mode; let kind = null;
  try { kind = nextBotKind(b); if (kind && kind !== 'off') spawnFromFoundry(b); step(2); serializeGame(); } catch (e) { return [is, 'STOPPED: ' + e.message]; }
  return [is, kind];`, v);
const plain = run(`${load} const b = getE(IDS.foundry); return [b.mode, nextBotKind(b)];`);
for (const v of [-1, 'x', null, {}, [], 1e9, 2, true, 'constructor', '__proto__', 'length', ...run('return Object.keys(BOTS).filter((k) => BOTS[k].magpod || BOTS[k].sea || BOTS[k].rail || BOTS[k].craft).slice(0, 6);')]) { const r = makes(v); check(`make ${JSON.stringify(v)}: nothing changes`, JSON.stringify(r) === JSON.stringify(plain), [r, plain]); }
for (const v of ['worker', 'warbot', 'alt', 'off']) { const r = makes(v); check(`make ${v}: as ever`, r[0] === v && !/STOPPED/.test(r[1]), r); }
const pick = (name, id, field, v) => run(`${load} const b = getE(X[0]); applyOrder(1, X[1], [b.id, X[3]], 1); step(0.2); serializeGame(); return b[X[2]] === undefined ? null : b[X[2]];`, [id, name, field, v]);
for (const [name, id, field, words, usual] of [['prio', ids.depot, 'prio', ['low', 'normal', 'high'], 'normal'], ['smode', ids.depot, 'smode', ['normal', 'fill', 'empty'], 'normal'], ['pmode', ids.depot, 'pmode', ['marked', 'all'], ''], ['gprio', ids.barracks, 'gprio', ['low', 'normal', 'high'], 'normal']]) {
  const bad = [7, 'x', {}, [1, [2]], null, 'constructor'].map((v) => pick(name, id, field, v));
  check(`${name}: only its own words`, bad.every((x) => x === null), bad);
  const good = words.map((v) => pick(name, id, field, v));
  check(`${name}: and those as ever`, words.every((v, k) => good[k] === (v === usual ? null : v)), good);
}
// (a list with one number in it, or a text, counts as that number here and there: it passed for a tile, and stayed in the game)
const site = (name, args) => run(`${load} const b = getE(IDS.charger), n = S.buildings.length; const r = applyOrder(1, X[0], [X[0] === 'place' ? 'charger' : b.id, ...X[1]], 1);
  try { step(1); const t = serializeGame(); if (deserializeGame(t) === false) return 'does not load'; } catch (e) { return 'STOPPED: ' + e.message; }
  return [!!(r && r.ok), S.buildings.length - n];`, [name, args]);
const spot = run(`${load} const b = getE(IDS.charger); for (let r = 2; r < 8; r++) for (let j = b.y - r; j <= b.y + r; j++) for (let i = b.x - r; i <= b.x + r; i++) if (canPlace(1, 'charger', i, j).ok) return [i, j]; return null;`);
for (const name of ['moveBuilding', 'place']) {
  for (const v of [[spot[0], [spot[1]]], [spot[0], String(spot[1])], [[], []], [null, null], [{}, 3], [spot[0] + 0.5, spot[1]], [1e9, 1], [-1, -1], []]) { const r = site(name, v); check(`${name} at ${JSON.stringify(v)}: nothing goes up`, Array.isArray(r) && !r[0] && r[1] === 0, r); }
  const r = site(name, spot); check(`${name} at a free tile: a site goes up there, as ever`, Array.isArray(r) && r[0] && r[1] === 1, [spot, r]);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

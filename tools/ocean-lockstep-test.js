#!/usr/bin/env node
// The Gray Sound over the lockstep (js/ocean*.js), headless, on the harness of tools/workforce-lockstep-test.js: two devices (each a whole game: js/sim.js and
// the rest, with js/lockstep.js) play one Versus game on the ocean floor through a stand-in for the relay (every message to
// every device, numbered, in one order). Rivals play it for a while first (domes, pens and an army), then each device's
// person takes a colony and gives the sea's own orders in turn: a flooded dome raised and mended, a Pressure Dome placed,
// Pikes sent at glass, engines off and on, a squad landed and called back, robots hidden in the kelp, a Drop Outpost. The
// squid comes at every crossing. Halfway the second device reloads: a fresh one asks for the game, takes the host's
// snapshot and plays on. Every whole second the two games' fingerprints (hashState) must match, and neither device may see
// a mismatch (MP.desyncs).
// Usage: node tools/ocean-lockstep-test.js [minutes] [ice|reef|forest|geode|salt|storm]      ice: the same on Under the Ice (js/ocean-ice.js), with Pikes told to shoot the ice
// and Torches cutting a wall, in place of the squid. forest: the same on The Giant Forest (js/forest.js): trees cut down, set on fire and shot, trunks cut and cleared.
// reef: the same on The Sunlit Reef (js/ocean-reef.js): coral broken by Pikes and Torches, high tide coming and going, a submarine caught over a reef.
// geode: the same on The Geode (js/geode.js): crystals and the Heart turned, a heap and a crystal shot, robots in burning light.
// storm: the same on Stormhold (js/stormhold.js): decks built, a giant wave and Take Cover, legs shot by Destroyers and a Mortar Pit until a deck falls.
// salt: the same on The Salt Mirror (js/salt.js): armies in a column and spread out, trails followed, the crust broken by Warbots and a Mortar Pit.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs', 'lockstep'];
const src = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') + `
;globalThis.__api = { newGame, simStep, getS: () => S, hashState, serializeGame, deserializeGame, MP, mpStart, mpJoin, mpIn, mpFrame, getME: () => ME, tIdx, getE, addBot, addBuilding, canPlace, enterBuilding, seaBreak, seaHid, walkable, SHAPE_PRESETS, BOTS, BDEFS, SQUID, GEODE, gemAt, saltThin, stiltOf, stiltMid, stiltNext, stiltWhy, stiltOwn, stiltLegs, stiltSet, iceWallAt, reefWallAt, reefTide, iceMid };`;
const ICE_MAP = process.argv.includes('ice'), REEF_MAP = process.argv.includes('reef'), WOOD_MAP = process.argv.includes('forest'), GEM_MAP = process.argv.includes('geode'), SALT_MAP = process.argv.includes('salt'), STORM_MAP = process.argv.includes('storm'), LAND = WOOD_MAP || GEM_MAP || SALT_MAP || STORM_MAP, minutes = +(process.argv[2] > 0 ? process.argv[2] : 6);

function device(send) {
  const ctx = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance };
  ctx.sfx = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const api = ctx.__api;
  api.SQUID.odds = 1; // (every crossing calls it, on every device alike)
  api.SQUID.rest = 40;
  api.GEODE.grow = 60; // (a crystal grows back while the test runs)
  api.send = send;
  return api;
}

const pre = device(() => {});
pre.newGame({ seed: 42, size: 1, rich: 2, players: 2, difficulty: 'hard', autoplay: true, ...(LAND ? { humans: [] } : {}), mode: 'versus', victory: 'capture', shape: pre.SHAPE_PRESETS.findIndex((p) => (WOOD_MAP ? p.forest : GEM_MAP ? p.geode : SALT_MAP ? p.salt : STORM_MAP ? p.stilts : p.ocean && !!p.ice === ICE_MAP && !!p.reef === REEF_MAP)) });
while (pre.getS().time < 540 && pre.getS().winner < 0) pre.simStep(1 / 30);
for (const P of pre.getS().players) { P.ai = false; delete P.triage; }
while (pre.getS().time < 545 && pre.getS().winner < 0) pre.simStep(1 / 30);
if (pre.getS().winner >= 0) { console.log('the game was over before the people took their colonies: pick another seed\nocean lockstep: FAILED'); process.exit(1); }
// Each person gets goods, a Sub Pen with one of each submarine about, and a Command Base dome broken with what is under it flooded.
/** The spot nearest (x, y) that takes one of `type`, or null. */
function spot(d, p, type, x, y) {
  const S = d.getS();
  let best = null, bd = Infinity;
  for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < S.W - 1; i++) { const q = (i - x) ** 2 + (j - y) ** 2; if (q < bd && d.canPlace(p, type, i, j).ok) { bd = q; best = [i, j]; } }
  return best;
}
for (const p of [0, 1]) {
  const S = pre.getS(), L = pre.getE(S.players[p].lander);
  Object.assign(L.stock, { stone: 80, cement: 80, alloy: 80, chip: 80, fuel: 60, ammo: 40 });
  if (!LAND) for (const kinds of [['pike', 'pike'], ['troopsub', 'cargosub']]) {
    const at = spot(pre, p, 'subpen', L.x, L.y + (L.y < S.H / 2 ? 7 : -7));
    if (!at) continue;
    const pen = pre.addBuilding(p, 'subpen', at[0], at[1], true);
    pen.stock.fuel = 20; pen.stock.ammo = 24;
    for (const k of kinds) { const u = pre.addBot(p, k, pen.x + 0.5, pen.y + 0.5); u.home = pen.id; u.gas = 100; if (k === 'pike') u.torp = 6; pre.enterBuilding(u, pen); }
  }
  for (let k = 0; k < 6; k++) { const u = pre.addBot(p, 'warbot', L.x + 0.5, L.y + 0.5); u.bat = 100; }
  if (LAND) { const at = spot(pre, p, 'mortar', L.x, L.y + (L.y < S.H / 2 ? 6 : -6)); if (at) pre.addBuilding(p, 'mortar', at[0], at[1], true).stock.ammo = 8; L.stock.ammo = 90; }
  if (STORM_MAP) { // (two Destroyers each, a low deck out toward the rival for them to cut, and a wave on its way)
    const s = L.y < S.H / 2 ? 1 : -1, x = pre.stiltOf(L.x, L.y); let c = x; while (S.stilt.k[c]) c += s * S.stilt.cw;
    pre.stiltSet(c, 1, p); const [i, j] = pre.stiltMid(c + s * S.stilt.cw + 2);
    for (let k = 0; k < 2; k++) { const u = pre.addBot(p, 'destroyer', i + k, j); u.mag = 12; }
    S.stilt.wv.at = S.time + 70;
  }
  if (ICE_MAP || REEF_MAP || WOOD_MAP) for (let k = 0; k < 4; k++) pre.enterBuilding(pre.addBot(p, 'torch', L.x + 0.5, L.y + 0.5), L);
  if (!LAND) pre.seaBreak(L, 0);
}
const snap = pre.serializeGame();

const log = [], devs = [];
let seq = 0;
const send = (msg) => { log.push({ ...JSON.parse(JSON.stringify(msg)), seq: ++seq }); };
const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) if (d.live) d.mpIn(JSON.parse(JSON.stringify(m))); } };
for (const k of [0, 1]) {
  const d = device(send);
  d.deserializeGame(snap);
  d.mpStart({ me: k, humans: [0, 1], send });
  d.live = true;
  devs.push(d);
}
console.log(`map ${devs[0].getS().W}x${devs[0].getS().H}, from ${(devs[0].getS().time / 60).toFixed(1)} min`);

const mineOf = (d, col, type) => d.getS().bots.filter((u) => !u.dead && u.owner === col && u.type === type);
const lander = (d, col) => d.getE(d.getS().players[col].lander);
const arms = (d, col, n) => mineOf(d, col, 'warbot').filter((u) => !u.carrier).slice(0, n).map((u) => u.id);
/** Open ground across the trenches, in front of the other base. */
function landing(d, col) { const S = d.getS(), L = lander(d, 1 - col), s = L.y < S.H / 2 ? 1 : -1; for (let r = 7; r < 20; r++) for (let x = -6; x <= 6; x++) { const i = L.x + x, j = L.y + s * r; if (i > 1 && j > 1 && i < S.W - 2 && j < S.H - 2 && d.walkable(d.tIdx(i, j)) && !S.bAt[d.tIdx(i, j)] && !S.road[d.tIdx(i, j)]) return [i, j]; } return [L.x, L.y + s * 8]; }
const kelp = (d, col) => { const S = d.getS(), L = lander(d, col), l = S.ocean.hide.slice().sort((a, b) => Math.abs(((a[0] / S.W) | 0) - L.y) - Math.abs(((b[0] / S.W) | 0) - L.y))[0], t = l[l.length >> 1]; return { i: t % S.W, j: (t / S.W) | 0 }; };
const changes = [
  (d, col) => ['seaGlass', [lander(d, col).id, true]],
  (d, col) => ['command', [arms(d, col, 4), kelp(d, col)]],
  (d, col) => ['gunships', [mineOf(d, col, 'pike').map((u) => u.id), 'attack', d.getS().players[1 - col].lander, 0, 0]],
  (d, col) => { const u = mineOf(d, col, 'troopsub')[0], [i, j] = landing(d, col); return u ? ['squad', [u.id, i, j, arms(d, col, 9).slice(4), null, 6]] : null; },
  (d, col) => ['subQuiet', [[...mineOf(d, col, 'pike'), ...mineOf(d, col, 'troopsub')].map((u) => u.id), true]],
  (d, col) => ['subQuiet', [[...mineOf(d, col, 'pike'), ...mineOf(d, col, 'troopsub')].map((u) => u.id), false]],
  (d, col) => { const L = lander(d, col), at = spot(d, col, 'pdome', L.x, L.y); return at ? ['place', ['pdome', at[0], at[1]]] : null; },
  (d, col) => ['seaMendAll', [lander(d, col).id]],
  (d, col) => { const b = d.getS().buildings.find((e) => !e.dead && e.owner === col && e.type === 'subpen'); return b ? ['yard', [b.id, 'cargosub', 1]] : null; },
  (d, col) => { const b = d.getS().buildings.find((e) => !e.dead && e.owner === col && e.type === 'subpen'), us = [...mineOf(d, col, 'pike'), ...mineOf(d, col, 'troopsub')].map((u) => u.id); return b && us.length ? ['command', [us, { b: b.id }]] : null; },
  (d, col) => { const L = lander(d, col); return ['seaGlass', [L.id, false]]; },
];
if (ICE_MAP) changes.splice(2, 0,
  (d, col) => { const S = d.getS(), L = lander(d, 1 - col), I = S.ocean.ice.plate, k = [...new Set(I)].filter((q) => q && !S.ice.st[q] && S.ice.th[q] < 3).sort((a, b) => { const A = d.iceMid(a), B = d.iceMid(b); return (A.x - L.x) ** 2 + (A.y - L.y) ** 2 - (B.x - L.x) ** 2 - (B.y - L.y) ** 2; })[0], c = d.iceMid(k), us = mineOf(d, col, 'pike').map((u) => u.id); return us.length ? ['iceShot', [us, Math.floor(c.x), Math.floor(c.y)]] : null; },
  (d, col) => { const S = d.getS(), L = lander(d, col), t = S.ocean.ice.wall.filter((q) => d.iceWallAt(q)).sort((a, b) => (a % S.W - L.x) ** 2 + (((a / S.W) | 0) - L.y) ** 2 - (b % S.W - L.x) ** 2 - (((b / S.W) | 0) - L.y) ** 2)[0]; return ['iceCut', [mineOf(d, col, 'torch').map((u) => u.id), t % S.W, (t / S.W) | 0]]; });
// The Sunlit Reef: the coral nearest the base broken by Pikes, another tile of it by Torches; a Pike out on a reef as the water drops.
const coral = (d, col) => { const S = d.getS(), L = lander(d, col); return S.ocean.reef.wall.filter((q) => d.reefWallAt(q)).sort((a, b) => (a % S.W - L.x) ** 2 + (((a / S.W) | 0) - L.y) ** 2 - (b % S.W - L.x) ** 2 - (((b / S.W) | 0) - L.y) ** 2 || a - b); };
if (REEF_MAP) changes.splice(2, 0,
  (d, col) => { const S = d.getS(), t = coral(d, col)[0], us = mineOf(d, col, 'pike').map((u) => u.id); return us.length ? ['reefShot', [us, t % S.W, (t / S.W) | 0]] : null; },
  (d, col) => { const S = d.getS(), t = coral(d, col)[8]; return ['reefShot', [mineOf(d, col, 'torch').map((u) => u.id), t % S.W, (t / S.W) | 0]]; },
  (d, col) => { const S = d.getS(), t = coral(d, col)[20], us = mineOf(d, col, 'pike').map((u) => u.id); return us.length ? ['gunships', [us, 'hold', 0, t % S.W + 0.5, ((t / S.W) | 0) + 0.5]] : null; });
// The Giant Forest: a tree by its base cut down, another set on fire, one shot by a Mortar Pit, the trunk cut through and cleared, warbots under the trees.
const trees = (d, col) => { const S = d.getS(), L = lander(d, col), T = S.forest.trees; return T.map((_, k) => k).filter((k) => S.forest.st[k] === 0 && !S.forest.fire[k]).sort((a, b) => (T[a][0] - L.x) ** 2 + (T[a][1] - L.y) ** 2 - (T[b][0] - L.x) ** 2 - (T[b][1] - L.y) ** 2 || a - b); };
const flames = (d, col) => mineOf(d, col, 'torch').map((u) => u.id), logs = (d, col) => { const S = d.getS(), L = lander(d, col); return Object.keys(S.forest.log).map(Number).filter((t) => !d.walkable(t)).sort((a, b) => (a % S.W - L.x) ** 2 + (((a / S.W) | 0) - L.y) ** 2 - (b % S.W - L.x) ** 2 - (((b / S.W) | 0) - L.y) ** 2 || a - b); };
if (WOOD_MAP) changes.splice(0, changes.length,
  (d, col) => { const k = trees(d, col)[0], T = d.getS().forest.trees[k], L = lander(d, col); return ['treeCut', [flames(d, col), k, ((Math.round(Math.atan2(T[1] - L.y, T[0] - L.x) * 32 / Math.PI) % 64) + 64) % 64]]; },
  (d, col) => { const T = d.getS().forest.trees[trees(d, col)[1]]; return ['command', [arms(d, col, 4), { i: Math.floor(T[0]) - 2, j: Math.floor(T[1]) }]]; },
  (d, col) => { const m = d.getS().buildings.filter((b) => !b.dead && b.owner === col && b.type === 'mortar').map((b) => b.id); return m.length ? ['treeShoot', [m, trees(d, col).find((k) => { const T = d.getS().forest.trees[k], b = d.getE(m[0]); return (T[0] - b.x) ** 2 + (T[1] - b.y) ** 2 > 16; })]] : null; },
  (d, col) => { const l = logs(d, col); return l.length ? ['trunkCut', [flames(d, col), l[l.length > 4 ? 4 : 0]]] : null; },
  (d, col) => { const l = logs(d, col); return l.length ? ['trunkClear', [l[0]]] : null; },
  (d, col) => ['treeBurn', [flames(d, col).slice(0, 1), trees(d, col)[2]]],
  (d, col) => { const L = lander(d, 1 - col); return ['command', [arms(d, col, 9), { i: L.x, j: L.y + (L.y < d.getS().H / 2 ? 12 : -12) }]]; });
// The Geode: a crystal of your own turned and turned back, a heap and a crystal shot by Warbots and by a Mortar Pit, the Heart turned on the other colony's light.
const gems = (d, col, kind) => { const S = d.getS(), L = lander(d, col), G = S.geode.gems; return G.map((_, k) => k).filter((k) => G[k][3] === kind && !S.geode.gone[k]).sort((a, b) => (G[a][0] - L.x) ** 2 + (G[a][1] - L.y) ** 2 - (G[b][0] - L.x) ** 2 - (G[b][1] - L.y) ** 2 || a - b); };
const heaps = (d, col) => { const S = d.getS(), L = lander(d, col), Q = S.geode.burst; return Q.map((_, h) => h).filter((h) => !S.geode.open[h]).sort((a, b) => (Q[a][0] - L.x) ** 2 + (Q[a][1] - L.y) ** 2 - (Q[b][0] - L.x) ** 2 - (Q[b][1] - L.y) ** 2 || a - b); };
const pits = (d, col) => d.getS().buildings.filter((b) => !b.dead && b.owner === col && b.type === 'mortar').map((b) => b.id);
if (GEM_MAP) changes.splice(0, changes.length,
  (d, col) => { const k = gems(d, col, 'turn')[0]; return k === undefined ? null : ['gemTurn', [arms(d, col, 4), k, (d.getS().geode.a[k] + 2) % 8]]; },
  (d, col) => { const h = heaps(d, col)[0]; return h === undefined ? null : ['gemShoot', [arms(d, col, 5), 100 + h]]; },
  (d, col) => ['gemTurn', [arms(d, col, 6), gems(d, col, 'heart')[0], col ? 6 : 2]],
  (d, col) => { const k = gems(d, col, 'turn')[1]; return k === undefined || !pits(d, col).length ? null : ['gemShoot', [pits(d, col), k]]; },
  (d, col) => { const S = d.getS(), G = S.geode.gems[gems(d, col, 'heart')[0]]; return ['command', [arms(d, col, 6), { i: Math.floor(G[0]), j: Math.floor(G[1]) + (col ? -5 : 5) }]]; },
  (d, col) => { const k = gems(d, col, 'turn')[2]; return k === undefined ? null : ['gemShoot', [arms(d, col, 6), k]]; },
  (d, col) => { const L = lander(d, 1 - col); return ['command', [arms(d, col, 9), { i: L.x, j: L.y + (L.y < d.getS().H / 2 ? 12 : -12) }]]; });
// The Salt Mirror: an army sent in a column and spread out, an enemy's trail followed, the crust broken by Warbots and by a Mortar Pit.
const flat = (d, col, far) => { const S = d.getS(), L = lander(d, col), s = L.y < S.H / 2 ? 1 : -1; let best = -1, bd = 1e9; for (let t = 0; t < S.W * S.H; t++) { if (!d.saltThin(t)) continue; const v = (t % S.W - S.W / 2) ** 2 * 0.3 + (((t / S.W) | 0) - L.y - s * far) ** 2; if (v < bd) { bd = v; best = t; } } return best; };
if (SALT_MAP) changes.splice(0, changes.length,
  (d, col) => { const S = d.getS(), t = flat(d, col, 20); return ['command', [arms(d, col, 14), { i: t % S.W, j: (t / S.W) | 0 }]]; },
  (d, col) => { const S = d.getS(), t = flat(d, col, 14); return ['saltSpread', [arms(d, col, 14), t % S.W, (t / S.W) | 0]]; },
  (d, col) => { const S = d.getS(), q = S.salt.tr.find((v) => v[2] !== col); return q ? ['saltFollow', [arms(d, col, 5), q[0] % S.W, (q[0] / S.W) | 0]] : null; },
  (d, col) => ['saltBreak', [arms(d, col, 5), flat(d, col, 13)]],
  (d, col) => { const m = pits(d, col); if (!m.length) return null; const b = d.getE(m[0]), S = d.getS(); for (let t = 0; t < S.W * S.H; t++) { const r = (t % S.W - b.x) ** 2 + (((t / S.W) | 0) - b.y) ** 2; if (r > 25 && r < 81 && d.saltThin(t)) return ['saltBreak', [m, t]]; } return null; },
  (d, col) => { const L = lander(d, 1 - col); return ['command', [arms(d, col, 9), { i: L.x, j: L.y + (L.y < d.getS().H / 2 ? 12 : -12) }]]; });
// Stormhold: decks built and repaired, everyone to dry ground, a rival's deck shot at by Destroyers and by a Mortar Pit.
const cells = (d, fn) => d.getS().stilt.k.map((_, c) => c).filter(fn), nearest = (d, p, list) => { const L = lander(d, p), r = (c) => { const [x, y] = d.stiltMid(c); return (x - L.x) ** 2 + (y - L.y) ** 2; }; return list.sort((a, b) => r(a) - r(b))[0]; };
const ships = (d, p) => d.getS().bots.filter((u) => !u.dead && u.owner === p && u.type === 'destroyer').map((u) => u.id);
if (STORM_MAP) changes.splice(0, changes.length,
  (d, col) => { const c = nearest(d, 1 - col, cells(d, (q) => !d.stiltWhy(col, q, 1))); return c === undefined ? null : ['deck', [c, 1]]; },
  (d, col) => { const c = nearest(d, 1 - col, cells(d, (q) => d.stiltLegs(q) && d.stiltOwn(q) === 1 - col)); return c === undefined ? null : ['deckLegs', [[...ships(d, col), ...pits(d, col)], c]]; },
  () => ['takeCover', []],
  (d, col) => { const c = nearest(d, col, cells(d, (q) => !d.stiltWhy(col, q, 2))); return c === undefined ? null : ['deck', [c, 2]]; },
  (d, col) => { const c = cells(d, (q) => !d.stiltWhy(col, q, 3))[0]; return c === undefined ? null : ['deck', [c, 3]]; },
  (d, col) => { const L = lander(d, 1 - col); return ['command', [arms(d, col, 9), { i: L.x, j: L.y + (L.y < d.getS().H / 2 ? 5 : -5) }]]; });
const prints = [new Map(), new Map()], seen = STORM_MAP ? { site: 0, raised: 0, wave: 0, washed: 0, legs: 0, tipping: 0, fell: 0, bolt: 0 } : SALT_MAP ? { hidden: 0, trails: 0, cracked: 0, broke: 0, stuck: 0, spread: 0, hunt: 0, breaking: 0 } : GEM_MAP ? { charge: 0, burn: 0, turning: 0, turned: 0, heart: 0, heap: 0, gone: 0, grown: 0 } : WOOD_MAP ? { hidden: 0, lit: 0, cut: 0, falls: 0, trunk: 0, gap: 0, cleared: 0, fire: 0, spread: 0 } : { ...(ICE_MAP ? { cracks: 0, falls: 0, wall: 0 } : REEF_MAP ? { high: 0, turn: 0, broken: 0 } : { squid: 0 }), hidden: 0, raised: 0, torp: 0, quiet: 0 };
let checks = 0, bad = 0, reloaded = -1, orders = 0, rejoined = false;
const t0 = devs[0].getS().tick, ticks = minutes * 60 * 30, turn = [0, 0];
for (let step = 0; step < ticks * 1.6 && devs[0].getS().tick - t0 < ticks; step++) {
  for (const d of devs) if (d.live) d.mpFrame(1 / 30 / 0.85);
  deliver();
  if (step % 450 === 60) for (let k = 0; k < devs.length; k++) {
    const d = devs[k];
    if (!d.live || !d.MP.on || d.MP.paused || d.fresh && !rejoined || d.getS().winner >= 0) continue;
    const o = changes[turn[k]++ % changes.length](d, d.getME());
    if (o) { d.MP.order(o[0], o[1]); orders++; }
  }
  // Halfway: the second device reloads (a fresh page asks for the game).
  if (reloaded < 0 && devs[0].getS().tick - t0 > ticks / 2) {
    reloaded = devs[0].getS().tick;
    devs[1].live = false;
    const d = device(send);
    d.mpJoin({ me: 1, send, speed: 1 });
    d.live = true; d.fresh = true;
    devs[1] = d; prints[1] = new Map();
    console.log(`  t=${(devs[0].getS().time / 60).toFixed(2)}m: device 2 reloads`);
  }
  if (devs[1].fresh && devs[1].MP.on && !rejoined && !devs[1].MP.ctl.get(1).slice(-1)[0].ai) { rejoined = true; console.log(`  t=${(devs[0].getS().time / 60).toFixed(2)}m: device 2 is back`); }
  const S0 = devs[0].getS();
  if (S0.tick % 15 === 0) {
    if (STORM_MAP) {
      const G = S0.stilt, sum = (k) => S0.players.reduce((n, P) => n + (P.stats[k] || 0), 0);
      if (S0.buildings.some((b) => !b.dead && b.dk)) seen.site++; if (sum('deckHigh')) seen.raised++; if (G.wv.said) seen.wave++; if (sum('waveHit')) seen.washed++; if (G.k.some((_, c) => devs[0].stiltLegs(c) > G.leg[c])) seen.legs++;
      if (G.tilt.length) seen.tipping++; if (sum('deckLost')) seen.fell++; if (sum('zapHit') + sum('rodHit')) seen.bolt++;
    } else if (SALT_MAP) {
      const G = S0.salt, any = (fn) => S0.bots.some((u) => !u.dead && fn(u));
      if (any((u) => u.kh === 1)) seen.hidden++; if (G.tr.length) seen.trails++; if (Object.values(G.w).some((v) => v[2])) seen.cracked++; if (G.broke) seen.broke++; if (any((u) => u.saltT)) seen.stuck++; if (any((u) => u.wide)) seen.spread++; if (G.hunts.length) seen.hunt++;
      if (any((u) => u.task && u.task.salt !== undefined) || S0.buildings.some((b) => !b.dead && b.iceT !== undefined)) seen.breaking++;
    } else if (GEM_MAP) {
      const D = devs[0], G = S0.geode, n = (k) => S0.bots.filter((u) => !u.dead && !u.inside && D.gemAt(Math.floor(u.y) * S0.W + Math.floor(u.x)) === k).length, st = S0.players.map((P) => P.stats);
      if (n(1)) seen.charge++; if (n(2)) seen.burn++; if (S0.bots.some((u) => !u.dead && u.task && u.task.gem === 'turn' && u.task.on)) seen.turning++; if (st.some((q) => q.gemTurns)) seen.turned++;
      if (G.gems.some((g, k) => g[3] === 'heart' && G.a[k] >= 0)) seen.heart++; if (G.open.some((v) => v)) seen.heap++; if (G.gone.some((v) => v)) seen.gone++; else if (seen.gone) seen.grown++;
    } else if (WOOD_MAP) {
      const F = S0.forest, on = (w) => S0.bots.some((u) => !u.dead && u.task && u.task.type === 'tideburn' && u.task.wood === w && u.task.on);
      if (S0.bots.some((u) => !u.dead && u.kh === 1)) seen.hidden++; if (F.lit.some((t) => t > S0.time)) seen.lit++; if (on('cut')) seen.cut++; if (on('gap')) seen.gap++; if (F.falls) seen.falls++;
      if (Object.keys(F.log).length) seen.trunk++; if (F.trees.some((_, k) => F.st[k] === 2 && !Object.values(F.log).includes(k))) seen.cleared++; const n = F.fire.filter((v) => v > 0).length + F.bare.filter((v) => v).length; if (n) seen.fire++; if (n > 2) seen.spread++;
    } else {
    if (REEF_MAP) { const T = devs[0].reefTide(); if (T.lvl > 0.9) seen.high++; else if (T.lvl > 0) seen.turn++; if (Object.keys(S0.reef.dug).length) seen.broken++; } else if (ICE_MAP) { if (S0.ice.cr.some((n) => n > 0)) seen.cracks++; if (S0.ice.falls) seen.falls++; if (S0.ice.dug.length) seen.wall++; } else if ((S0.sea.sq || []).some((q) => q.ph === 'hold')) seen.squid++;
    if (S0.bots.some((u) => !u.dead && devs[0].seaHid(u))) seen.hidden++;
    if (S0.bots.some((u) => !u.dead && u.quiet && u.sf)) seen.quiet++;
    if (S0.sea.tp.length) seen.torp++;
    if ([0, 1].some((p) => { const L = lander(devs[0], p); return L && L.gl && L.gl.up; })) seen.raised++;
    }
  }
  for (let k = 0; k < devs.length; k++) {
    const d = devs[k];
    if (!d.live || !d.MP.on) continue;
    const t = d.getS().tick;
    if (k === 1 && d.fresh && t <= d.MP.snapTurn * 3) continue;
    if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, d.hashState());
  }
}
for (const [t, h] of prints[1]) {
  if (!prints[0].has(t)) continue;
  checks++;
  if (prints[0].get(t) !== h) { bad++; if (bad < 4) console.log(`  MISMATCH at tick ${t}: ${prints[0].get(t)} vs ${h}`); }
}
const S = devs[0].getS(), desyncs = devs.map((d) => d.MP.desyncs);
console.log(`  ran to ${(S.time / 60).toFixed(1)}m, ${orders} orders; seen (half seconds): ${JSON.stringify(seen)}; ${GEM_MAP || SALT_MAP || STORM_MAP ? 'Warbots' : WOOD_MAP ? 'Torches' : 'submarines'} left ${S.bots.filter((u) => !u.dead && (GEM_MAP || SALT_MAP || STORM_MAP ? u.type === 'warbot' : devs[0].BOTS[u.type][WOOD_MAP ? 'flame' : 'sub'])).length}`);
console.log(`  fingerprints compared ${checks}, differing ${bad}; desyncs seen by the devices ${desyncs.join('/')}`);
const all = Object.entries(seen).filter(([, n]) => !n).map(([k]) => k);
if (all.length) console.log(`  never happened, so not tested: ${all.join(', ')}`);
const ok = !all.length && bad === 0 && desyncs.every((x) => x === 0) && rejoined && checks > 60;
console.log(ok ? 'ocean lockstep: OK' : 'ocean lockstep: FAILED');
if (!ok) process.exitCode = 1;

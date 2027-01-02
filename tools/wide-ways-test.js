// Headless checks for big robots in dug tunnels and for what a commander counts on (Jan 1 2027, from the owner's Blackrock save), with the real game code:
//  1. An Ironback and a Warhead Hauler pass normal tunnels dug side by side, and a gap one tile long between wide places; not a tunnel one tile wide.
//  2. Kept out by a narrow tunnel, an Ironback says where, and its commander counts without it (u.tk) until it can get there.
//  3. cmdRepairAt: the Repair Station a robot is back from soonest as the ground goes, not as the crow flies, and not a crowded one.
//  4. cmdAgainst counts the robots inside an Outpost by the target.
// Run: node tools/wide-ways-test.js   (a few seconds)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = fs.readFileSync(path.join(__dirname, 'juggernaut-test.js'), 'utf8').match(/const FILES = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
if (!files.includes('blackrock')) files.splice(files.indexOf('caves') + 1, 0, 'blackrock', 'bombtruck');
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c);
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0; const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x).slice(0, 1500))); if (!ok) fails++; };
// A piece of rock 30 by 15 with two rooms 5 by 5 in it, 14 tiles apart, and what `dig` (x, y from the first room's right edge) opens between them.
const NEW = `
  const room = (dig) => {
    newGame({ shape: SHAPE_PRESETS.findIndex((P) => P.rock), seed: 11, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', nuke: true, advanced: true });
    for (const u of S.bots) u.dead = true; S.bots = []; S.tunnels = [];
    const L = getE(S.players[0].lander), x0 = L.x < S.W / 2 ? 30 : 20, y0 = S.ug.k + 20, set = (x, y, k) => { const t = tIdx(x0 + x, y0 + y), b = S.bAt[t] && getE(S.bAt[t]); if (b) destroyBuilding(b, true); S.terrain[t] = k ? T_GROUND : T_ROCK; S.cave[t] = k || 2; S.res[t] = R_NONE; S.elev[t] = 0; S.ramp[t] = 0; };
    for (let y = -7; y <= 7; y++) for (let x = -6; x < 24; x++) set(x, y, (x >= -5 && x < 0) || (x >= 14 && x < 19) ? (Math.abs(y) < 3 ? 1 : 0) : 0);
    for (const [x, y] of dig) set(x, y, 3);
    terrainChanged(); return [x0, y0];
  };
  const line = (y, a = 0, b = 14) => Array.from({ length: b - a }, (_, k) => [a + k, y]);
  const goes = (type, dig) => { const [x, y] = room(dig), u = addBot(0, type, x - 3, y); return !!findPath(x - 3, y, x + 16, y, undefined, routeOpts(u)); };
`;
const a = run(`${NEW} const o = {}; for (const t of ['warbot', 'juggernaut', 'earthshaker', 'bombtruck']) o[t] = [goes(t, line(0)), goes(t, line(0).concat(line(1))), goes(t, line(0).concat(line(1, 0, 6), line(1, 7))), goes(t, line(0).concat(line(1, 0, 6), line(1, 8)))]; return o;`);
check('a warbot passes any tunnel; big robots pass two side by side and a gap one tile long, not one tile wide for longer', a.warbot.every(Boolean) && ['juggernaut', 'earthshaker', 'bombtruck'].every((k) => a[k].join() === 'false,true,true,false'), a);
const HEAR = `const told = []; const pm = postMsg; postMsg = (p, m, i, j) => { if (/doesn't fit/.test(m)) told.push([p, i - x, j - y]); };`;
const m = run(`${NEW} const [x, y] = room(line(0)), u = addBot(0, 'juggernaut', x - 3, y), w = addBot(0, 'warbot', x - 3, y + 1); ${HEAR} const n = orderMove(0, [u.id, w.id], x + 16, y); postMsg = pm; return { n, told, t: u.task && u.task.type };`);
check('sent by hand with a warbot, the warbot goes, and the Ironback says where it is too narrow', m.n === 1 && m.told.length === 1 && m.told[0].join() === '0,0,0', m);
const b = run(`${NEW} const [x, y] = room(line(0)), u = addBot(0, 'juggernaut', x - 3, y), w = addBot(0, 'warbot', x - 3, y + 1); ${HEAR} const id = applyOrder(0, 'agNew', [[u.id, w.id]]); applyOrder(0, 'agOrder', [id, 'defend', [[x + 16, y]], 4]);
  for (let k = 0; k < 900; k++) simStep(SIM_STEP); const o = { id, told: told.slice(), tk: u.tk, off: cmdOff([u, w]), w: w.x - x }; for (const [i, j] of line(1)) { const t = tIdx(x + i, y + j); S.terrain[t] = T_GROUND; S.cave[t] = 3; } terrainChanged(); for (let k = 0; k < 1800; k++) simStep(SIM_STEP); postMsg = pm; return { ...o, tk2: u.tk || 0, x: u.x - x };`);
check('kept from its army by a narrow tunnel it says where, once, and is not counted; widened, it comes', b.told.length === 1 && b.told[0].join() === '0,0,0' && b.tk === 1 && b.off === 1 && !b.tk2 && b.x > 8, b);
// (a station 4 tiles off through the rock with a walk of 30 to it, and one 9 tiles along the floor)
const r = run(`${NEW} const [x, y] = room(line(0).concat(line(-5, 0, 14), [[13, -4], [13, -3], [13, -2], [13, -1]])); const far = addBuilding(0, 'repair', x, y - 5, true), near = addBuilding(0, 'repair', x + 9, y, true); for (const q of [far, near]) { q.stock.alloy = 9; }
  S.terrain[tIdx(x + 9, y + 1)] = T_GROUND; S.cave[tIdx(x + 9, y + 1)] = 3; S.terrain[tIdx(x + 8, y + 1)] = T_GROUND; S.cave[tIdx(x + 8, y + 1)] = 3; S.terrain[tIdx(x + 10, y + 1)] = T_GROUND; S.cave[tIdx(x + 10, y + 1)] = 3; terrainChanged();
  const u = addBot(0, 'warbot', x, y); u.hp = 10; const at = cmdRepairAt(u, x, y, new Map()); return { crow: findRepair(u).id === far.id, walk: !!at && at.id === near.id };`);
check('a robot is mended where it is back soonest by the real walk', r.crow && r.walk, r);
const g = run(`${NEW} const [x, y] = room(line(0)); const T = addBuilding(1, 'depot', x + 16, y, true), O = addBuilding(1, 'outpost', x + 15, y + 2, true); addBot(0, 'warbot', x + 17, y - 1); S.players[0].fog = 0; for (let k = 0; k < 60; k++) simStep(SIM_STEP); const f = () => cmdAgainst({ owner: 0, ord: { tb: T.id, pts: [[T.x, T.y]] } }, { risk: 0 }); const n0 = f(); for (let k = 0; k < 2; k++) { const v = addBot(1, 'warbot', x + 16, y + 1); enterBuilding(v, O); } const n1 = f(); return { n0, n1, inn: O.garrison.length };`);
check('robots inside an Outpost by the target are counted', g.n0.n === 0 && g.inn === 2 && g.n1.n === 2 && g.n1.p > 1, g);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);

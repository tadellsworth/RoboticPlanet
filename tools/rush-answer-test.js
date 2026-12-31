// The answer to a rush at Warlord and up (AI_ALARM, aiAlarm in js/ai.js; Dec 31 2026), with the real game code:
//  1. When it goes on and off: the enemy's 12 fighting robots, 6 ahead, before 8:00; off again within 2 of the enemy's army.
//  2. Never at Commander, in a mission, in Colony mode, under fog of war, or with three colonies.
//  3. Against a Herald's rush each other doctrine has 18 fighting robots by 5:00 (it had 8 to 10 before).
//  4. The same game twice plays the same, and one saved while the answer is on plays on the same (hashState).
// Run: node tools/rush-answer-test.js [balanced|turtle|raider|tycoon] (one of them alone)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); vm.runInContext(source, c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const start = (o = {}) => { const c = mk(); run(c, `newGame(${JSON.stringify({ seed: 81, mode: 'versus', difficulty: 'warlord', style: 'balanced', size: 3, rough: 2, rich: 3, shape: 2, players: 2, events: false, murmur: 'off', humans: [0], ...o })}); return 1;`); return c; };
// `them` fighting robots for the player, `us` for the rival, at time t: is the answer on?
const ask = (c, them, us, t = 200) => run(c, `S.time = ${t}; for (const u of S.bots) if (isArmy(u)) u.dead = true; S.bots = S.bots.filter((u) => !u.dead);
  const put = (p, n) => { const L = getE(S.players[p].lander); for (let k = 0; k < n; k++) addBot(p, 'warbot', L.x, L.y); }; put(0, ${them}); put(1, ${us}); return aiAlarm(1);`);

const c = start();
check('on: 12 to 6', ask(c, 12, 6)); check('still on: 12 to 9', ask(c, 12, 9)); check('off again: 12 to 11', !ask(c, 12, 11)); check('stays off: 12 to 9', !ask(c, 12, 9));
check('off: 11 to 0', !ask(c, 11, 0)); check('off after 8:00', !ask(c, 20, 2, 481));
check('on at Sovereign', ask(start({ difficulty: 'sovereign' }), 14, 4));
check('none at Commander', !ask(start({ difficulty: 'hard' }), 14, 4));
check('none with three colonies', !ask(start({ players: 3, shape: 10 }), 14, 4));
for (const [name, set] of [['in a mission', 'S.mission = 1;'], ['in Colony mode', "S.mode = 'colony';"], ['under fog of war', 'S.fog = {};']]) { const d = start(); run(d, set + ' return 1;'); check('none ' + name, !ask(d, 14, 4)); }

const play = (d, to) => run(d, `let on = 0; while (S.time < ${to}) { simStep(SIM_STEP); if (S.players[1].alarm) on++; } return { on, army: aiArmyOf(1), hash: hashState() };`);
const two = (style) => { const d = start({ humans: [], style }); run(d, "S.players[0].style = 'rusher'; S.watch = true; return 1;"); return d; }; // (colony 0 is a Steward unless told otherwise)
const part = process.argv[2]; // (one doctrine only)
let kept = null;
for (const style of part ? [part] : ['balanced', 'turtle', 'raider', 'tycoon']) { const r = play(two(style), 300); if (style === (part || 'balanced')) kept = r; check(style + ' against a Herald: the answer came on, 18 fighting robots by 5:00', r.on > 0 && r.army >= 18, r); }
const e = two(part || 'balanced'), at = run(e, 'while (S.time < 300 && !S.players[1].alarm) simStep(SIM_STEP); return Math.round(S.time);'), f = mk();
vm.runInContext('deserializeGame(' + JSON.stringify(vm.runInContext('serializeGame()', e)) + ')', f);
check('saved while it is on', run(f, 'return S.players[1].alarm;') === 1, at);
const g = play(f, 300);
check('the same game twice, the second saved and loaded as the answer came on: the same at 5:00', g.hash === kept.hash, [kept, g]);
console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);

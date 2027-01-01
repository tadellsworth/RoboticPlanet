// Headless checks of Fog of war (settings.fog; FOG in js/sim.js), with the real game code. Run: node tools/fog-test.js [part]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'caves', 'hubs', 'deep'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const NEW = `const mkGame = (more) => newGame({ shape: 0, seed: 11, size: 1, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'active', caves: true, fog: true, ...more });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30) && S.winner < 0; k++) { simStep(SIM_STEP); if (fn) fn(); } };
  const quiet = () => { for (const P of S.players) P.aiT = 1e9; };
  const h = () => hashState() >>> 0, base = (p) => getE(S.players[p].lander);`;
const run = (code) => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${NEW} ${code} })())`, c)); };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const part = process.argv[2] || '';

if (!part || part === 'rules') {
  const a = run(`mkGame({ fog: undefined }); step(2); const off = !S.fog && !('fog' in S.settings) && S.bots.every((u) => u.fv === undefined);
    mkGame(); quiet(); step(1); const A = base(0), B = base(1), far = fogSeen(0, tIdx(B.x, B.y)), near = fogSeen(0, tIdx(A.x + 5, A.y)), lander = fogKnows(0, B);
    const u = addBot(1, 'warbot', B.x + 1, B.y + 3), w = addBuilding ? addBuilding(1, 'charger', B.x + 3, B.y + 3, true) : null; step(1); const hid = !fogKnows(0, u), hidB = w ? !fogKnows(0, w) : null;
    const s = addBot(0, 'warbot', B.x + 1, B.y + 6); step(0.5); const saw = fogKnows(0, u), sawB = w ? fogKnows(0, w) : null; s.dead = true; step(1);
    return { off, far, near, lander, hid, hidB, saw, sawB, after: fogKnows(0, u), afterB: w ? fogKnows(0, w) : null, ground: fogSeen(0, tIdx(B.x, B.y)) };`);
  check('off unless it is picked', a.off, a);
  check('a colony starts with the ground round its base, and knows where the other base is', a.near && !a.far && a.lander, a);
  check('an enemy out of sight is hidden, and shows when a robot comes near', a.hid && a.hidB && a.saw && a.sawB, a);
  check('out of sight again the robot is hidden; the building and the ground stay known', !a.after && a.afterB && a.ground, a);
  const g = run(`return Object.keys(BDEFS).filter((k) => BDEFS[k].range).filter((k) => fogSight({ type: k, built: true }) < BDEFS[k].range + 2).concat(Object.keys(BOTS).filter((k) => fogSight({ type: k }) < (BOTS[k].range || 0) + 2));`);
  check('every gun sees farther than it shoots', !g.length, g);
  const t = run(`mkGame({ shape: SHAPE_PRESETS.findIndex((s) => s.key === 'crossroads' || s.name === 'Crossroads'), players: 4, size: 2, teams: true, mode: 'versus' }); quiet(); step(1); const q = S.teams ? S.teams.findIndex((v, p) => p && v === S.teams[0]) : -1; return { teams: S.teams, q, ally: q > 0 && fogSeen(0, tIdx(base(q).x + 4, base(q).y)), foe: S.players.some((P, p) => base(p) && S.teams[p] !== S.teams[0] && fogSeen(0, tIdx(base(p).x + 4, base(p).y))) };`);
  check('allies share what they see', t.ally && !t.foe, t);
  const k = run(`mkGame(); step(1); const o = fogThink, bad = []; fogThink = (p) => { o(p); if (S.bots.some((u) => u.kh !== undefined) || S.buildings.some((b) => b.kh !== undefined) || _fogOf !== -1) bad.push(p); }; step(60); return bad.length;`);
  check('nothing a rival is shown is left behind in the game', k === 0, k);
}
if (!part || part === 'save') {
  const s = run(`mkGame({ autoplay: true }); step(240); const j = serializeGame(), a0 = h(); step(40); const a1 = h(); deserializeGame(j); const b0 = h(); step(40); return { a0, b0, a1, b1: h(), n: S.bots.length };`);
  check('a save loads and plays on the same', s.a0 === s.b0 && s.a1 === s.b1, s);
  const b = run(`mkGame(); step(2); const j = JSON.parse(serializeGame()); const no = (f) => { const o = JSON.parse(JSON.stringify(j)); f(o); try { deserializeGame(JSON.stringify(o)); return false; } catch (e) { return true; } };
    return [no((o) => { o.fog = 3; }), no((o) => { o.fog.seen = 'x'; }), no((o) => { o.fog.seen[0][0] = 'x'; }), no((o) => { o.bots[0].fv = -1; }), !no(() => {})];`);
  check('a save that is not one of the game\'s own is refused', b.every(Boolean), b);
}
if (part === 'play') { // (a game between two computers, with and without: node tools/fog-test.js play <seed> <minutes>)
  const seed = +process.argv[3] || 11, min = +process.argv[4] || 30;
  for (const fog of [false, true]) { const t0 = Date.now(), r = run(`mkGame({ autoplay: true, seed: ${seed}, fog: ${fog} }); step(${min * 60}); return { win: S.winner, at: Math.round(S.time / 60), bots: S.players.map((P) => playerBots(P.id).length), blds: S.players.map((P) => playerBuildings(P.id).length), lost: S.players.map((P) => P.stats.lost), cap: S.players.map((P) => P.stats.captured) };`); console.log(seed, fog ? 'fog' : 'clear', JSON.stringify(r), Math.round((Date.now() - t0) / 1000) + 's'); }
}
if (part !== 'play') { console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0); }

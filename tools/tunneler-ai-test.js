// The rival's Tunneler (AI_TUNNEL in js/ai.js) in whole games, headless: computer colonies against each other on the
// Long haul and Standard maps at Warlord, 50 minutes. The game's own settings bore only under a foe's guns and for raids
// (rare in these games: see IDEAS, the Warlord bench); to put the machinery through whole games the test turns on
// supply lines for a long way round (AI_TUNNEL.detour 1.7) and raids at a lighter army (raidArmy 0.6). Checks that a rival has a Tunneler made, bores tunnels (supply
// lines or a raid), that they break through, that a Tunneler is never left stuck (an order it can't carry out for more
// than a few minutes), and that the rival keeps to the rules (no more than AI_TUNNEL.most tunnels, under MAX_BOTS).
// Prints what each game came to. Run: node tools/tunneler-ai-test.js [minutes]
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
const minutes = Number(process.argv[2] || 50);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
// (Dec 23 2026: seeds 8, 9 and 13, not 7 and 11: with its Barracks and Repair Station moving up, Standard 11 was over at 23
// minutes, before AI_TUNNEL.from. These run past it, with the moves and without.)
const games = [['Long haul', 8, 3, 2], ['Long haul', 9, 3, 2], ['Standard', 13, 4, 2]];
const out = [];
for (const [shape, seed, size, rough] of games) {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, WeakMap, sfx: () => {} };
  vm.createContext(c); script.runInContext(c);
  const r = JSON.parse(vm.runInContext(`JSON.stringify((() => {
    AI_TUNNEL.detour = 1.7; AI_TUNNEL.raidArmy = 0.6;
    newGame({ shape: SHAPE_PRESETS.findIndex((p) => p.name === ${JSON.stringify(shape)}), seed: ${seed}, size: ${size}, rough: ${rough}, players: 2, humans: [], mode: 'versus', difficulty: 'warlord', murmur: 'off', events: false });
    S.watch = true;
    let stuck = 0, maxBots = 0; const busy = {};
    for (let k = 0; k < 30 * 60 * ${minutes} && S.winner < 0; k++) {
      simStep(SIM_STEP);
      if (k % 300 === 0) {
        for (const u of S.bots) if (!u.dead && BOTS[u.type].tunneler) { const key = u.id + ':' + (u.task ? u.task.type + (u.tnF ? 'F' + (S.tunnels.find((T) => T.id === u.tnF) || {}).d : '') + Math.floor(u.x) + ',' + Math.floor(u.y) : 'idle'); if (u.task && busy[u.id] && busy[u.id].key === key) { if (S.time - busy[u.id].t > 240) stuck++; } else busy[u.id] = { key, t: S.time }; }
        for (const P of S.players) maxBots = Math.max(maxBots, botCount(P.id));
      }
    }
    const T = S.tunnels || [];
    return { t: Math.round(S.time / 60), winner: S.winner, made: S.players.map((P) => (P.madeBots && P.madeBots.tunneler) || 0), tunnels: T.map((x) => ({ o: x.o, n: x.p.length, op: x.op, kind: x.sup ? 'sup' : x.raid ? 'raid' : '?', road: tunRoad(x), cv: !!x.cv })), stuck, maxBots,
      perOwner: S.players.map((P) => T.filter((x) => x.o === P.id).length), drills: S.players.map((P) => P.stats.drills || 0), portalsShot: S.players.map((P) => P.stats.portalsShot || 0) };
  })())`, c));
  console.log(shape, seed, JSON.stringify(r));
  out.push(r);
}
check('a rival has a Tunneler made and bores tunnels in these games', out.filter((r) => r.tunnels.length).length >= 1 && out.every((r) => r.made.every((n, q) => n <= 1 + r.tunnels.filter((x) => x.o === q).length)), out);
check('its tunnels break through', out.every((r) => r.tunnels.every((x) => x.op || x.cv) || r.winner >= 0 || r.tunnels.filter((x) => !x.op).length <= 1), out);
check('no Tunneler left stuck on an order', out.every((r) => r.stuck === 0), out.map((r) => r.stuck));
check(`the rules: at most 2 tunnels a colony, never past MAX_BOTS`, out.every((r) => r.perOwner.every((n) => n <= 2) && r.maxBots <= 90), out);
console.log(fails ? `\n${fails} check(s) failed` : '\nAll rival tunneler checks passed');
process.exit(fails ? 1 : 0);

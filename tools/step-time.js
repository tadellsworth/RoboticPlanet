// The longest steps of a game (Dec 22 2026): plays one with no browser, the computer in every colony, and prints how
// long its steps took and which were the longest, with their tick numbers. A step has 33 ms (30 a second); one of 200 is
// a freeze the player sees. The time is the thread's own processor time, so other programs on the machine disturb it
// less, and with `again` (on by default) every stretch with a long step is played a second time from a copy and the
// shorter time of the two counts: the simulation is deterministic, so a step that is really long is long both times, at
// the same tick, and a hiccup isn't.
//   node tools/step-time.js new "Long haul" 7 5 40            (map, seed, size 0-5, minutes; then players=2, level=warlord)
//   node tools/step-time.js save tools/bench-saves/FILE.json.gz 4   (an owner's save, minutes)
//   options, anywhere: root=DIR (another checkout's js/), json=FILE (each step's time, and hashState every 300 ticks: two
//     versions that play the same print the same `hash`), again=0, why=1 (what each of the longest steps was busy with),
//     limit=100 (exit code 1 with a step longer than that), victory=territories (or another way to win; Capture without),
//     supply=1 (Territories with Supply lines), teams=1 (two against two, with players 4), skies=1 (Moving night and Local storms on), caves=1 (Caves under the map)
const fs = require('node:fs'), path = require('node:path'), { gunzipSync } = require('node:zlib');

const opt = { root: path.join(__dirname, '..'), again: '1', why: '', json: '', limit: '', victory: '', supply: '', teams: '', skies: '', caves: '' }, args = [];
for (const a of process.argv.slice(2)) { const m = /^(\w+)=(.*)$/.exec(a); if (m && m[1] in opt) opt[m[1]] = m[2]; else args.push(a); }
const [mode, what] = args, WIN = 150, LONG = 33;
if ((mode !== 'new' && mode !== 'save') || !what) { console.error('node tools/step-time.js new MAP SEED SIZE MINUTES [players] [level] | save FILE MINUTES   [root= json= again= why= limit=]'); process.exit(2); }
const src = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'skies', 'caves', 'hubs', 'deep'].filter((n) => fs.existsSync(path.join(opt.root, 'js', n + '.js'))).map((n) => fs.readFileSync(path.join(opt.root, 'js', n + '.js'), 'utf8')).join('\n');
let save = null;
if (mode === 'save') { const f = fs.readFileSync(what), o = JSON.parse((what.endsWith('.gz') ? gunzipSync(f) : f).toString()); save = o.game || o; }
const set = { map: what, seed: +(args[2] || 7), size: +(args[3] ?? 5), players: +(args[5] || 2), level: args[6] || 'warlord', victory: opt.victory || undefined, supply: opt.supply === '1', teams: opt.teams === '1', skies: opt.skies === '1', caves: opt.caves === '1' };
const play = new Function('sfx', 'SAVE', 'SET', src + `
if (SAVE) deserializeGame(SAVE);
else if (SET) {
  const shape = SHAPE_PRESETS.findIndex((s) => s.name === SET.map);
  if (shape < 0) throw new Error('No such map: ' + SET.map);
  newGame({ shape, seed: SET.seed, size: SET.size, rough: 2, players: SET.players, humans: [], mode: 'versus', difficulty: SET.level, victory: SET.victory, supply: SET.supply, teams: SET.teams, movingNight: SET.skies, localStorms: SET.skies });
}
UPLINK.hold = 1e9; // (an Uplinks save plays on)
return { step() { simStep(SIM_STEP); }, hash: () => hashState() >>> 0, over: () => S.winner >= 0, tick: () => S.tick, copy: () => serializeGame(), load: (j) => { deserializeGame(j); },
  info: () => S.W + 'x' + S.H + ', minute ' + Math.round(S.time / 60) + ', ' + S.bots.filter((u) => !u.dead).length + ' robots, ' + S.buildings.filter((b) => !b.dead).length + ' buildings' };`);
const G = play(() => {}, save, set), G2 = play(() => {}, null, null); // (G2: the second goes, so the game itself is never disturbed)

const ms = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000; };
const steps = Math.round(+(mode === 'new' ? args[4] || 40 : args[2] || 4) * 1800), T = [], at = [], hashes = {}, long = [];
let copy = null, from = 0;
const again = () => {
  // (Played again only where a step was long: from the copy taken at the start of the stretch.)
  if (opt.again !== '1' || !copy || !T.slice(from).some((x) => x > LONG)) return;
  G2.load(copy);
  for (let k = from; k < T.length; k++) { const t = ms(); G2.step(); T[k] = Math.min(T[k], ms() - t); }
  if (G2.hash() !== G.hash()) console.log('note: the stretch after tick ' + (at[from] - 1) + ' plays differently from a copy (a save that does not carry on the same)');
};
for (let i = 0; i < steps && !G.over(); i++) {
  if (i % WIN === 0) { again(); from = T.length; copy = opt.again === '1' || opt.why ? G.copy() : null; if (opt.why) long.push([from, copy]); if (long.length > 1 && !T.slice(long.at(-2)[0]).some((x) => x > LONG)) long.splice(-2, 1); }
  const t = ms();
  G.step();
  T.push(ms() - t); at.push(G.tick());
  if (G.tick() % 300 === 0) hashes[G.tick()] = G.hash();
}
again();
const sorted = [...T].sort((a, b) => a - b), n = T.length, over = (x) => T.filter((t) => t > x).length;
const worst = T.map((t, k) => k).sort((a, b) => T[b] - T[a]).slice(0, 12), info = G.info(), hash = G.hash();
console.log(`${mode === 'new' ? set.map + ' seed ' + set.seed : path.basename(what)}: ${info}`);
console.log(`${n} steps: average ${(T.reduce((a, b) => a + b, 0) / n).toFixed(2)} ms, 99 of 100 under ${sorted[Math.floor(n * 0.99)].toFixed(1)}, longest ${sorted[n - 1].toFixed(0)}; ${over(33)} over 33 ms, ${over(100)} over 100; hash ${hash}`);
console.log('longest (tick: ms): ' + worst.map((k) => `${at[k]}: ${T[k].toFixed(0)}`).join(', '));
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify({ set: mode === 'new' ? set : what, info, hash, hashes, first: at[0], ms: T.map((t) => +t.toFixed(2)) }));
if (opt.why) {
  const { Session } = require('node:inspector'), I = new Session();
  const post = (m, p) => { let r; I.post(m, p, (e, x) => { if (e) throw e; r = x; }); return r; };
  I.connect(); post('Profiler.enable'); post('Profiler.setSamplingInterval', { interval: 200 });
  for (const k of worst.slice(0, 6)) {
    const w = long.filter(([f]) => f <= k && k - f < WIN).at(-1);
    if (!w) continue;
    G2.load(w[1]);
    for (let q = w[0]; q < k; q++) G2.step();
    post('Profiler.start'); G2.step();
    const { profile } = post('Profiler.stop'), by = new Map(profile.nodes.map((x) => [x.id, x])), up = new Map(), sum = new Map();
    for (const x of profile.nodes) for (const c of x.children || []) up.set(c, x.id);
    for (const s of profile.samples) { const seen = new Set(); for (let id = s; id !== undefined; id = up.get(id)) { const f = by.get(id).callFrame.functionName; if (f && !seen.has(f)) { seen.add(f); sum.set(f, (sum.get(f) || 0) + 1); } } }
    const all = profile.samples.length, skip = new Set(['(root)', 'step', 'simStep', 'wrapModuleLoad', 'executeUserEntryPoint', 'Module._compile', 'Module._load', 'Module._extensions..js', 'Module.load', 'traceSync']);
    console.log(`  tick ${at[k]}: ` + [...sum].filter(([f, c]) => !skip.has(f) && c > all * 0.12).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([f, c]) => `${f} ${Math.round((c / all) * 100)}%`).join(', '));
  }
}
if (opt.limit && sorted[n - 1] > +opt.limit) process.exitCode = 1;

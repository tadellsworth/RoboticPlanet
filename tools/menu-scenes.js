#!/usr/bin/env node
/*
 * The scenes behind the main menu (js/menuscenes.js, MENU_SCENES) made: each is a game that the computer plays for `minutes`, in Node, with no browser,
 * then packed as a save: art/menu/<id>.gz.
 *
 *   node tools/menu-scenes.js                  what there is: each scene's file, its size, and whether it still opens
 *   node tools/menu-scenes.js rust gray-sound  these made (again), a few minutes each
 *   node tools/menu-scenes.js all              all of them (after a change to the rules or the maps that they should show)
 *   node tools/menu-scenes.js --try '{"biome":"polar","seed":7,"mode":"colony","minutes":25}'   a make tried out: how its colonies stand every five minutes, nothing written
 *
 * Two words of a `make` are this tool's own: `far: true` lands the colony at the top of the map, `landmark: ['spire', 36, 9]` puts a landmark near a tile.
 * It says where the colonies are (their densest places, a tile each: the camera path goes there), and that the game goes on for six minutes more without a
 * winner; a scene whose war would be over sooner isn't written (fewer minutes, or another seed).
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'art', 'menu');
const { MODULES } = require('./boards-check.js');
const PLAYS_ON = 6; // minutes

let script = null;
/** The simulation in a context of its own: { newGame, simStep, ... }. */
function sim() {
  const src = MODULES.map((f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n');
  script = script || new vm.Script(src + `\n;var MP = { on: false }, UI = {}; function scarsPref() { return 'full'; }
    var FAR = false; generateMap = ((was) => (...a) => { const m = was(...a); if (FAR) m.bases = [m.bases[1], m.bases[0], ...m.bases.slice(2)]; return m; })(generateMap); globalThis.G = { far(on) { FAR = on; }, newGame, simStep, SIM_STEP, serializeGame, deserializeGame, SHAPE_PRESETS, BIOME_ORDER, LANDMARKS, lmSetup, lmDecor, BDEFS, destroyBuilding, addBuilding, scarBlast, addBot, killBot, scrapAdd, get S() { return S; } };`, { filename: 'terrafall.js' });
  const c = { console, sfx: () => {}, performance }; vm.createContext(c); script.runInContext(c); return c.G;
}
/** The list in js/menuscenes.js, with what goes with it. */
function scenes() {
  const c = {}; vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'menuscenes.js'), 'utf8') + '\n;globalThis.G = { MENU_SCENES, MSCENE };', c, { filename: 'menuscenes.js' });
  return c.G;
}
/** newGame's options for a scene's `make`. */
function options(G, make) {
  const { minutes, shape, landmark, far, stage, ...o } = make;
  if (shape) { o.shape = G.SHAPE_PRESETS.findIndex((s) => s.name === shape); if (o.shape < 0) throw new Error(`No map type "${shape}"`); }
  if (o.biome && !G.BIOME_ORDER.includes(o.biome)) throw new Error(`No biome "${o.biome}"`);
  if (landmark && !G.LANDMARKS[landmark[0]]) throw new Error(`No landmark "${landmark[0]}"`);
  return { difficulty: 'normal', autoplay: true, scars: 'full', ...o };
}
/**
 * A scene's game at its start. `make.far`: its colony lands where the first rival's would, at the top of most maps (the menu leaves the upper part of the screen free).
 * `make.landmark` ([its key in LANDMARKS, x, y]): it stands as near that tile as there is room for it, as in a battle of Contingency.
 */
function start(G, make) {
  G.far(!!make.far); G.newGame(options(G, make)); G.far(false); const S = G.S; if (!make.landmark) return;
  const [id, x, y] = make.landmark, L = S.buildings.find((b) => b.type === 'lander' && b.owner === 0);
  if (!G.lmSetup(id, S.seed, false, { x, y, n: 0, terr: new Uint8Array(S.W * S.H), from: [L.y * S.W + L.x] })) throw new Error(`No room for the landmark "${id}"`); G.lmDecor();
}
const file = (id) => path.join(OUT, id + '.gz');
const read = (id) => zlib.gunzipSync(fs.readFileSync(file(id))).toString();
/** Played on until `minutes` on its clock, or its end. */
/** (`war`: no Command Base falls meanwhile, as in the scene itself: mscWar.) */
function play(G, minutes, war) {
  while (G.S.time < minutes * 60 && G.S.winner < 0) { if (war) for (const P of G.S.players) { const b = G.S.byId.get(P.lander); if (b && !b.dead) b.armor = G.BDEFS.lander.armor; } G.simStep(G.SIM_STEP); }
  return G.S.winner < 0;
}
/** How each colony stands, and its three densest places. */
function stand(G) {
  return G.S.players.filter((P) => !P.absent).map((P) => {
    const L = G.S.buildings.filter((b) => !b.dead && b.owner === P.id), near = (b, r) => L.filter((q) => Math.hypot(q.x - b.x, q.y - b.y) < r).length, at = [];
    for (const b of L.map((b) => ({ x: b.x, y: b.y, n: near(b, 6) })).sort((a, b) => b.n - a.n)) if (at.length < 3 && at.every((q) => Math.hypot(q.x - b.x, q.y - b.y) > 9)) at.push(b);
    return `    colony ${P.id}: ${L.length} buildings, ${G.S.bots.filter((u) => !u.dead && u.owner === P.id).length} robots; ${at.map((q) => `${q.n} round (${q.x}, ${q.y})`).join(', ')}`;
  }).join('\n');
}
/** A scene at war (`war`): the ground within 16 tiles of `at` torn up as after weeks of it: craters, ash, wrecks, and the ruins of what stood there. */
function warStage(G, at, kind) {
  const S = G.S, [cx, cy] = at; let r = S.seed * 7919 + 1; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, lander = S.players[0].lander;
  const spot = (d) => { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * d; return [Math.floor(cx + Math.cos(a) * q), Math.floor(cy + Math.sin(a) * q * 0.75)]; };
  const open = (i, j) => { if (i < 2 || j < 2 || i > S.W - 3 || j > S.H - 3) return false; const t = j * S.W + i; return S.terrain[t] === 0 && !S.bAt[t] && !S.road[t] && !(S.rail && S.rail[t]); };
  const L = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && b.id !== lander && Math.hypot(b.x - cx, b.y - cy) < 16);
  for (const b of L) { if (rnd() < 0.22) G.destroyBuilding(b, true, true); else b.armor = Math.max(1, b.armor * (0.35 + rnd() * 0.5)); }
  // The ring of guns round its Command Base (the owner: "some turrets blazing so it looks like a last stand"): Pulse Turrets and Minigun Nests.
  const B = S.byId.get(lander), guns = kind === 'siege' ? 9 : 16;
  for (let n = 0, k = 0; n < guns && k < 600; k++) {
    const a = (n + rnd() * 0.8) / guns * 6.283, d = 3 + rnd() * 3.4, i = Math.round(B.x + Math.cos(a) * d), j = Math.round(B.y + Math.sin(a) * d); if (!open(i, j)) { if (k % 25 === 24) n++; continue; }
    const b = G.addBuilding(0, n % 2 ? 'minigun' : 'turret', i, j, true); if (b) b.stock[n % 2 ? 'ammo' : 'crystal'] = 3; n++;
  }
  // (And, for the swarm's end, the Nuclear Silo that fires on its own base: mscWarNuke. Out of its own blast, in the free part of the screen.)
  if (kind === 'swarm') { let best = null, bd = 1e9; for (let j = B.y + 5; j < B.y + 10; j++) for (let i = B.x - 9; i < B.x + 1; i++) { const d = Math.hypot(i - B.x + 5, j - B.y - 7); if (d < bd && open(i, j) && Math.hypot(i - B.x, j - B.y) > 7) { bd = d; best = [i, j]; } }
    if (best) G.addBuilding(0, 'nukesilo', best[0], best[1], true).armed = 1; }
  const types = ['smelter', 'depot', 'solar', 'turret', 'outpost', 'foundry', 'fuel', 'cementworks', 'bunker', 'solar'].filter((k) => G.BDEFS[k]);
  for (let n = 0, k = 0; n < (kind === 'siege' ? 16 : 9) && k < 400; k++) { const [i, j] = spot(16); if (!open(i, j) || !open(i + 1, j) || !open(i, j + 1)) continue; const b = G.addBuilding(0, types[n % types.length], i, j, true); if (b) { G.destroyBuilding(b, true, true); n++; } }
  for (let k = 0; k < (kind === 'siege' ? 95 : 45); k++) { const [i, j] = spot(18); if (open(i, j)) G.scarBlast(i + rnd(), j + rnd(), k % 4 ? 0.9 + rnd() * 0.7 : 1.7 + rnd() * 0.5); }
  for (let k = 0; k < 26; k++) { const [i, j] = spot(16); if (open(i, j)) { const u = G.addBot(k % 2, k % 5 ? 'warbot' : 'bulwark', i, j); G.killBot(u, true); G.scrapAdd(i + 0.5, j + 0.5, k % 5 ? 1 : 2, k % 5 ? 1 : 2, k % 2); } }
  S.loot = (S.loot || []).filter((q) => Math.hypot(q.x - cx, q.y - cy) > 18); S.scarN = (S.scarN || 0) + 1;
}
function make(e) {
  const t0 = Date.now(), G = sim(); start(G, e.make);
  if (!play(G, e.make.minutes, e.war)) { console.log(`${e.id}: won after ${(G.S.time / 60).toFixed(1)} minutes: not written`); return false; }
  if (e.make.stage) warStage(G, e.make.stage, e.war);
  const json = G.serializeGame(), gz = zlib.gzipSync(json, { level: 9 }); console.log(`${e.id}: ${G.S.W} x ${G.S.H}, ${e.make.minutes} minutes\n${stand(G)}`);
  const H = sim(); H.deserializeGame(json);
  if (!play(H, e.make.minutes + PLAYS_ON, e.war)) { console.log(`${e.id}: its war is over ${(H.S.time / 60 - e.make.minutes).toFixed(1)} minutes later: not written`); return false; }
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(file(e.id), gz);
  console.log(`    art/menu/${e.id}.gz: ${(gz.length / 1024).toFixed(1)} KB (${(json.length / 1024).toFixed(0)} KB unpacked), in ${Math.round((Date.now() - t0) / 1000)} s`); return true;
}

module.exports = { sim, scenes, options, start, play, stand, file, read };
if (require.main === module) {
  const args = process.argv.slice(2), { MENU_SCENES } = scenes(); let bad = 0;
  if (args[0] === '--try') {
    const m = JSON.parse(args[1]), G = sim(); start(G, m); console.log(`${G.S.W} x ${G.S.H}`);
    for (let t = 5; t <= (m.minutes || 20); t += 5) { const on = play(G, t); console.log(`  ${(G.S.time / 60).toFixed(1)} minutes${on ? '' : `: won by ${G.S.winner}`}\n${stand(G)}`); if (!on) break; }
  } else if (!args.length) {
    for (const e of MENU_SCENES) {
      let say; try { const G = sim(); G.deserializeGame(read(e.id)); say = `${(fs.statSync(file(e.id)).size / 1024).toFixed(1)} KB, opens (${(G.S.time / 60).toFixed(1)} minutes in)`; } catch (err) { bad++; say = `DOES NOT OPEN: ${err.message}`; }
      console.log(`${e.id.padEnd(16)} ${say}  ${e.name}`);
    }
  } else for (const id of args[0] === 'all' ? MENU_SCENES.map((e) => e.id) : args) { const e = MENU_SCENES.find((q) => q.id === id); if (!e) { console.log(`No scene "${id}" in js/menuscenes.js`); bad++; } else if (!make(e)) bad++; }
  process.exitCode = bad ? 1 : 0;
}

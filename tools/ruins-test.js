// Building ruins (S.bruin: BRUIN, bruinAdd in js/sim.js), headless: a rival's buildings destroyed by force each leave
// a ruin (taken down on purpose, none); the ruins are saved, load to the same hash and play on in step; a save with a
// ruin of no known building is refused; a ruin goes when built over, when its rubble is salvaged, and on War scars
// Off after BRUIN.off s; on Full it stays.
// Run: node tools/ruins-test.js   (a few seconds)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => { const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} }; vm.createContext(c); vm.runInContext(src, c); return c; };
const c = mk(); // (a "device"; a save is loaded on a fresh one, as a multiplayer rejoin does)
const run = (code, cx = c) => vm.runInContext(`(() => { ${code} })()`, cx);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

run(`newGame({ seed: 77, difficulty: 'normal', autoplay: true, mode: 'versus' }); S.settings.scars = 'full'; scarSetup(); for (let n = 0; n < 30 * 240; n++) simStep(SIM_STEP);`);
const a = run(`
  const bs = S.buildings.filter((b) => !b.dead && b.built && b.owner === 1 && b.type !== 'lander' && !BDEFS[b.type].barrier).slice(0, 6);
  const quiet = S.buildings.find((b) => !b.dead && b.built && b.owner === 1 && b.type !== 'lander' && !bs.includes(b));
  for (const b of bs) destroyBuilding(b, true);
  if (quiet) destroyBuilding(quiet, false);
  return { n: bs.length, ids: bs.map((b) => b.id), got: S.bruin.map((r) => r.id), quiet: quiet && S.bruin.some((r) => r.id === quiet.id), piles: S.bruin.every((r) => r.sp && scrapById(r.sp)) };`);
check('each building destroyed by force leaves its ruin, with its rubble pile', a.n === 6 && a.ids.every((id) => a.got.includes(id)) && a.piles, a);
check('a building taken down on purpose leaves none', a.quiet === false, a);
const b = run(`
  for (let n = 0; n < 45; n++) simStep(SIM_STEP);
  const n = S.bruin.length, h = hashState(), txt = serializeGame();
  for (let k = 0; k < 300; k++) simStep(SIM_STEP); // (the game played on from where it was saved)
  let refused = false; try { const o = JSON.parse(txt); o.bruin = [{ id: 1, ty: 'constructor', x: 1, y: 1, t: 0, o: 0, sp: 0, ax: 0 }]; checkSave(o); } catch (e) { refused = true; }
  return { n, h, h1: hashState(), txt, refused };`);
const dev = mk();
dev.SAVE = b.txt;
const b2 = run(`deserializeGame(SAVE); const h = hashState(); for (let k = 0; k < 300; k++) simStep(SIM_STEP); return { h, h1: hashState(), n: S.bruin.length };`, dev);
b.same = b2.h === b.h; b.inStep = b2.h1 === b.h1; delete b.txt;
check('the ruins are saved and load to the same hash', b.n > 0 && b.same, b);
check('a loaded game plays on in step with the game it was saved from', b.inStep, b);
check('a save with a ruin of no known building is refused', b.refused, b);
const d = run(`
  const L = S.bruin.filter((r) => !BDEFS[r.ty].foot && scrapById(r.sp));
  const [r0, r1, r2] = L, t = tIdx(r0.x, r0.y);
  S.bAt[t] = 999999; scrapById(r1.sp).n = 0.4; bruinTidy(); S.bAt[t] = 0;
  const built = !S.bruin.includes(r0), salvaged = !S.bruin.includes(r1), kept = S.bruin.includes(r2);
  S.time += BRUIN.off + 10; bruinTidy(); const full = S.bruin.includes(r2);
  S.settings.scars = 'off'; bruinTidy(); const off = S.bruin.length;
  return { built, salvaged, kept, full, off };`);
check('built over, a ruin goes; its rubble salvaged, it goes; the rest stay', d.built && d.salvaged && d.kept, d);
check('on War scars Full a ruin stays for good; on Off it goes after BRUIN.off s', d.full && d.off === 0, d);
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);

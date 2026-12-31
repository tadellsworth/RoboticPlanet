// Headless check of a Shield Dome hit by a nuclear missile (the owner's rule, Dec 7 2026): the Dome takes the whole
// blast and blows apart (the emitter is destroyed), and everything under it is saved; no fallout. A nuke on a base with
// no Dome still levels it (control). Same game twice gives the same hash.
// Run: node tools/dome-nuke-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const scene = (dome) => `
  newGame({ seed: 7, mode: 'versus', players: 2, size: 1, murmur: 'off', mega: true, nuke: true, events: false });
  for (const P of S.players) P.aiT = 1e9;
  const L = getE(S.players[0].lander), cx = Math.floor(L.x), cy = Math.floor(L.y);
  const near = [];
  for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3]]) { const b = preBuild(0, 'farm', cx + dx, cy + dy, {}) || null; if (b) { b.built = true; near.push(b.id); } }
  let D = null;
  if (${dome}) {
    for (let d = 2; d < 8 && !D; d++) for (const [dx, dy] of [[d, 2], [-d, 2], [2, -d], [-d, -d]]) if (!D) { const g = preBuild(0, 'generator', cx + dx, cy + dy, {}); if (g) { g.built = true; g.stock.fuel = 20; for (const [ex, ey] of [[2, 0], [-3, 0], [0, 2], [0, -3]]) if (!D) { D = preBuild(0, 'dome', g.x + ex, g.y + ey, {}); } } }
    D.built = true; D.stock.crystal = 6; D.dStr = DOME.max;
    for (let k = 0; k < 60 * 30 && !D.dUp; k++) simStep(SIM_STEP);
  }
  const was = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && dist(b.x, b.y, cx, cy) <= NUKE.radius && !BDEFS[b.type].dome).length;
  nukeImpact({ owner: 1, x1: cx + 0.5, y1: cy + 0.5 });
  for (let k = 0; k < 3 * 30; k++) simStep(SIM_STEP);
  const left = S.buildings.filter((b) => !b.dead && b.owner === 0 && b.built && dist(b.x, b.y, cx, cy) <= NUKE.radius && !BDEFS[b.type].dome).length;
  return { domeUp: D ? true : null, domeDead: D ? !!D.dead : null, was, left, rads: (S.rads || []).length, h: hashState(), msg: (S.players[0].msgs || []).slice(-3) };
`;
// A Silo destroyed during the countdown takes its missile with it; one destroyed after liftoff doesn't stop it.
for (const [when, stops] of [[5, true], [19, true], [22, false]]) {
  const r = run(mk(), `
    newGame({ seed: 7, mode: 'versus', players: 2, size: 1, murmur: 'off', nuke: true, events: false });
    for (const P of S.players) P.aiT = 1e9;
    const L = getE(S.players[1].lander); let B = null;
    for (let d = 3; d < 9 && !B; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if (!B) B = preBuild(1, 'nukesilo', L.x + dx, L.y + dy, {}) || null;
    B.built = true; B.armed = 1;
    const tx = L.x, ty = L.y, near = S.bots.length; fireNukeAt(B, tx, ty); startEvac(1);
    const go = (s) => { for (let k = Math.round(s / SIM_STEP); k--;) simStep(SIM_STEP); };
    go(${when}); const n = S.missiles.length; destroyBuilding(B, true); const after = S.missiles.length, evac = (S.evac[1] || []).length;
    go(31 - ${when}); return { n, after, evac, blasts: (S.blasts || []).length, msg: S.missiles.length };`);
  check(`Silo destroyed ${when} s into the launch: ${stops ? 'the launch is canceled, no blast, the evacuation over' : 'the missile in the air still lands'}`, r.n === 1 && (stops ? r.after === 0 && r.evac === 0 && r.blasts === 0 : r.after === 1 && r.blasts === 1), r);
}
{
  const r = run(mk(), scene(true));
  check(`with a Dome up: it is destroyed by the nuke`, r.domeUp && r.domeDead === true, r);
  check(`with a Dome up: everything under it is saved (${r.left} of ${r.was} buildings in the blast reach still standing)`, r.was > 0 && r.left === r.was, r);
  check('with a Dome up: no fallout', r.rads === 0, r);
  const r2 = run(mk(), scene(true));
  check('same game twice: same hash', r.h === r2.h, { a: r.h, b: r2.h });
}
{
  const r = run(mk(), scene(false));
  check(`no Dome (control): the nuke levels the base (${r.left} of ${r.was} left)`, r.was > 0 && r.left < r.was && r.rads > 0, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

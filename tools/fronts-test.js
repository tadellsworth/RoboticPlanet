// Headless checks for Fronts (js/fronts.js: the owner's "theatre of war", Dec 2026), with the real game code:
//  1. Long haul, 1 vs 1: the army out in the field is one front, facing the rival ("North front (...)"), and those at
//     the base are Home.
//  2. Four colonies: an army toward each rival is three fronts, each facing its own rival, named by the compass.
//  3. Stability: worked out again with nothing moved, the same fronts, numbers and names; a unit between two axes stays
//     on the front it was on (hysteresis) till it is clearly on the other; a front's number stays when another goes.
//  4. Merge and split: two fronts whose armies meet become one (the lower number); part of it that breaks off far enough
//     is its own front again.
//  5. Off every axis: a group far from every rival's axis is a front of its own; a straggler or two joins the nearest;
//     never more than FRONT.max fronts.
//  6. By hand: rename, pin (its units stay its own, it doesn't merge), merge two (they stay one), and split again.
//  7. Fronts are kept out of the game: working them out many times leaves the game's hash as it was.
//  8. Keys: F selects the front in view, F twice quickly every warbot; F then 1–4 a front (with Shift, added).
//  9. Reinforcements: a new unit at home goes to the weakest front against the enemy near it, or the one marked "Send
//     here", by a plain order (the same game twice, with it, hashes the same).
// Run: node tools/fronts-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const js = (f) => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map(js).join('\n');
const STUBS = `
  var UI = { inGame: true, sel: [], selSet: new Set(), watch: false }, LOG = [], R = { w: 1600, h: 1000, cam: { x: 0, y: 0, z: 20 } }, ORDERS_SENT = [];
  function selectBots(ids, add) { UI.sel = add ? [...new Set(UI.sel.concat(ids))] : ids.slice(); UI.selSet = new Set(UI.sel); }
  function toast(t) { LOG.push(t); }
  function centerOn(x, y) { R.cam.x = x; R.cam.y = y; }
  function screenToWorld(sx, sy) { return { x: (sx - R.w / 2) / R.cam.z + R.cam.x, y: (sy - R.h / 2) / R.cam.z + R.cam.y }; }
  function act(kind, args, cb) { ORDERS_SENT.push([kind, args]); const r = applyOrder(ME, kind, args); if (cb) cb(r); }
`;
const script = new vm.Script(source + STUBS + js('fronts'), { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {}, performance: { now: () => 0 } };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c) ?? 'null');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const HELP = `
  globalThis.put = (n, x, y, type) => { const out = []; for (let k = 0; k < n; k++) { const u = addBot(0, type || 'warbot', x + (k % 3) - 1, y + ((k / 3) | 0) - 1); out.push(u); } return out; };
  globalThis.move = (us, x, y) => us.forEach((u, k) => { u.x = x + (k % 3) - 1; u.y = y + ((k / 3) | 0) - 1; });
  globalThis.fr = () => FR.list.map((f) => ({ id: f.id, n: f.n, name: frontName(f), rivals: f.rivals.slice(), kind: f.kind, k: f.ids.length }));
  globalThis.on = (u) => FR.of.get(u.id);
`;

// 1. Long haul, 1 vs 1.
{
  const c = mk();
  const r = run(c, `newGame({ seed: 4, shape: SHAPE_PRESETS.findIndex((P) => P.name === 'Long haul'), mode: 'versus', murmur: 'off' }); ${HELP}
    const L = getE(S.players[0].lander), h0 = S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u)).length;
    put(9, 15, 50); put(4, L.x, L.y - 3);
    frontsCompute(0);
    return { fr: fr(), home: FR.home.length - h0 };`);
  check('Long haul: the army in the field is one front', r.fr.length === 1 && r.fr[0].k === 9, r);
  check('Long haul: it faces the rival, named by the compass', r.fr[0] && r.fr[0].rivals.join() === '1' && /^North front \(/.test(r.fr[0].name), r.fr);
  check('Long haul: those at the base are Home', r.home === 4, r);
}

// 2 to 8 on four colonies (Standard, 64 by 64: your base south-west, rivals north, north-east and east).
{
  const c = mk();
  run(c, `newGame({ seed: 4, shape: 0, players: 4, mode: 'versus', murmur: 'off' }); ${HELP}
    globalThis.N = put(6, 13, 30); globalThis.D = put(6, 32, 32); globalThis.E = put(6, 32, 50); globalThis.H0 = S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u)).length - 18; put(3, 13, 52);
    frontsCompute(0); return 0;`);
  let r = run(c, 'return { fr: fr(), home: FR.home.length - H0 };');
  const byRival = (fr, p) => fr.find((f) => f.rivals.includes(p));
  check('4 colonies: three fronts, one a rival', r.fr.length === 3 && [1, 2, 3].every((p) => byRival(r.fr, p) && byRival(r.fr, p).k === 6), r);
  check('4 colonies: named North, North-east and East', /^North front/.test(byRival(r.fr, 1).name) && /^North-east front/.test(byRival(r.fr, 2).name) && /^East front/.test(byRival(r.fr, 3).name), r.fr.map((f) => f.name));
  check('4 colonies: numbered 1 to 3', r.fr.map((f) => f.n).sort().join() === '1,2,3', r.fr);
  check('4 colonies: Home', r.home === 3, r);

  // 3. Stability.
  const before = r.fr;
  for (let k = 0; k < 4; k++) run(c, 'frontsCompute(0); return 0;');
  r = run(c, 'return { fr: fr() };');
  check('stable: the same fronts, numbers and names when worked out again', JSON.stringify(r.fr) === JSON.stringify(before), { before, after: r.fr });
  r = run(c, `const u = N[0]; u.x = 21; u.y = 34; frontsCompute(0); const a = on(u);
    const fresh = mkFresh(); return { a, n: FR.list.find((f) => f.rivals.includes(1)).id, d: FR.list.find((f) => f.rivals.includes(2)).id };
    function mkFresh() { return 0; }`);
  check('hysteresis: a unit a little nearer another axis stays on its front', r.a === r.n, r);
  r = run(c, `const of = new Map(FR.of), list = FR.list; FR.of = new Map(); FR.list = list.map((f) => ({ ...f })); const u = N[0];
    frontsCompute(0); const fresh = on(u); FR.of = of; FR.list = list; return { fresh, d: FR.list.find((f) => f.rivals.includes(2)).id };`);
  check('hysteresis: (worked out from nothing, that spot is the other front)', r.fresh === r.d, r);
  r = run(c, `const u = N[0]; u.x = 28; u.y = 32; frontsCompute(0); return { a: on(u), d: FR.list.find((f) => f.rivals.includes(2)).id };`);
  check('hysteresis: clearly on the other axis, it changes front', r.a === r.d, r);
  run(c, 'move(N, 13, 30); frontsCompute(0); return 0;');
  r = run(c, `const n3 = FR.list.find((f) => f.rivals.includes(3)).n; E.forEach((u) => { u.x = 13; u.y = 52; }); frontsCompute(0);
    const gone = !FR.list.some((f) => f.rivals.includes(3)); move(E, 32, 50); frontsCompute(0);
    return { gone, fr: fr(), n3 };`);
  check('a front whose army went home is gone; the others keep their numbers', r.gone && byRival(r.fr, 1).n === before.find((f) => f.rivals.includes(1)).n && byRival(r.fr, 2).n === before.find((f) => f.rivals.includes(2)).n, r);
  check('the army back out: its front again', !!byRival(r.fr, 3) && r.fr.length === 3, r);

  // 4. Merge and split.
  r = run(c, `move(N, 20, 28); move(D, 25, 30); frontsCompute(0); return { fr: fr() };`);
  const m = byRival(r.fr, 1);
  check('merge: two fronts whose armies meet are one', m && m === byRival(r.fr, 2) && m.k === 12 && r.fr.length === 2, r.fr);
  check('merge: it keeps the lower number, and names both rivals', m && m.n === Math.min(...before.filter((f) => f.rivals.includes(1) || f.rivals.includes(2)).map((f) => f.n)) && m.name.includes(',') , m);
  r = run(c, `move(D, 36, 28); frontsCompute(0); const near = fr(); move(D, 44, 20); frontsCompute(0); return { near, fr: fr() };`);
  check('split: not while still near', byRival(r.near, 1) === byRival(r.near, 2), r.near);
  check('split: broken off far enough, its own front again', byRival(r.fr, 1) && byRival(r.fr, 2) && byRival(r.fr, 1).id !== byRival(r.fr, 2).id && byRival(r.fr, 1).k === 6 && byRival(r.fr, 2).k === 6, r.fr);

  // 6. By hand.
  r = run(c, `move(N, 13, 30); move(D, 32, 32); frontsCompute(0);
    const fN = FR.list.find((f) => f.rivals.includes(1)), fD = FR.list.find((f) => f.rivals.includes(2));
    frontRename(fN.id, 'Ridge line'); frontsCompute(0);
    const renamed = frontName(FR.list.find((f) => f.id === fN.id));
    frontPin(fD.id, true);
    move(N, 24, 30); frontsCompute(0); // (the North army walks right up to the pinned one, just outside its circle: no merge)
    const pinned = fr();
    move(N, 13, 30); frontPin(fD.id, false); frontsCompute(0);
    frontMerge(fN.id, fD.id); frontsCompute(0); frontsCompute(0);
    const merged = fr();
    frontSplit(fN.id); move(D, 44, 20); frontsCompute(0); move(D, 32, 32);
    return { renamed, pinned, merged, split: fr(), fN: fN.id, fD: fD.id };`);
  check('rename: the front keeps the name given', r.renamed === 'Ridge line', r.renamed);
  check('pin: a pinned front does not merge', r.pinned.length === 3 && r.pinned.some((f) => f.id === r.fD && f.k === 6), r.pinned);
  check('merge by hand: one front, that stays one', r.merged.length === 2 && r.merged.find((f) => f.id === r.fN).k === 12, r.merged);
  check('split again: apart', r.split.length === 3, r.split);

  // 7. Out of the game.
  r = run(c, `const h0 = hashState() >>> 0; for (let k = 0; k < 20; k++) { frontsCompute(0); frontStats(FR.list[0].ids); frontFoes(0, FR.list[0]); frontInView(0, 0, 64, 64); }
    const h1 = hashState() >>> 0; for (let k = 0; k < 30 * 5; k++) simStep(SIM_STEP); return { h0, h1 };`);
  check('the game\'s hash is untouched by fronts', r.h0 === r.h1, r);

  // 8. Keys.
  run(c, `S.players.forEach((P, p) => { if (p) P.aiT = 1e9; }); N.concat(D, E).forEach((u) => { u.task = null; u.path = null; }); move(N, 13, 30); move(D, 32, 32); move(E, 32, 50); frontsReset(); frontsCompute(0); return 0;`);
  r = run(c, `centerOn(13, 30); R.cam.z = 40; frontKeyF(100); const one = UI.sel.slice().sort((a, b) => a - b);
    const want = frontArmy(0, FR.list.find((f) => f.rivals.includes(1)).id).sort((a, b) => a - b);
    frontKeyF(100.2); const all = UI.sel.length;
    return { one, want, all, every: armyIds(0).length };`);
  check('F: the army on the front in view', r.one.length === 6 && JSON.stringify(r.one) === JSON.stringify(r.want), r);
  check('F twice quickly: every warbot', r.all === r.every && r.all >= 18, r);
  r = run(c, `frontKeyF(200); const open = frontChordOpen(200.5), late = frontChordOpen(205);
    const f2 = FR.list.find((f) => f.n === 2), f3 = FR.list.find((f) => f.n === 3);
    frontGo(2, false); const two = UI.sel.length, cam = [R.cam.x, R.cam.y], at = [f2.cx, f2.cy];
    frontGo(3, true); return { open, late, two, k2: f2.ids.length, both: UI.sel.length, k3: f3.ids.length, cam, at };`);
  check('F then a number: the chord is open just after F', r.open && !r.late, r);
  check('F then 2: front 2\'s army, the camera there', r.two === r.k2 && Math.abs(r.cam[0] - r.at[0]) < 0.01 && Math.abs(r.cam[1] - r.at[1]) < 0.01, r);
  check('F then Shift+3: front 3 added', r.both === r.k2 + r.k3, r);
}

// 5. Off every axis (four colonies, 96 by 96).
{
  const c = mk();
  const r = run(c, `newGame({ seed: 4, shape: 0, players: 4, size: 3, mode: 'versus', murmur: 'off' }); ${HELP}
    const A = put(5, 90, 90), lone = put(2, 4, 92), N = put(6, 20, 45);
    frontsCompute(0);
    const one = { fr: fr(), A: on(A[0]), lone: on(lone[0]), N: on(N[0]) };
    put(4, 5, 5); put(5, 45, 47); put(4, 92, 60);
    frontsCompute(0); frontsCompute(0);
    return { one, capped: fr() };`);
  const looseF = r.one.fr.find((f) => f.id === r.one.A);
  check('off every axis: a group far from them is a front of its own', looseF && looseF.kind === 'loose' && looseF.rivals.length === 0 && looseF.k === 5, r.one);
  check('off every axis: named by the compass alone', looseF && /^(South-east|East|South) front$/.test(looseF.name), looseF);
  check('a straggler or two joins the nearest front', r.one.lone !== undefined && r.one.lone > 0 && r.one.fr.length === 2, r.one);
  check('never more than four fronts', r.capped.length <= 4 && r.capped.every((f) => f.n >= 1 && f.n <= 4) && new Set(r.capped.map((f) => f.n)).size === r.capped.length, r.capped);
}

// 9. Reinforcements (the same game twice: the same hash).
{
  const play = () => {
    const c = mk();
    const r = run(c, `newGame({ seed: 4, shape: 0, players: 4, mode: 'versus', murmur: 'off' }); ${HELP}
      S.players.forEach((P, p) => { if (p) P.aiT = 1e9; });
      const N = put(6, 13, 30), E = put(6, 32, 50);
      const foes = []; for (let k = 0; k < 8; k++) foes.push(addBot(3, 'warbot', 38 + (k % 3), 49 + ((k / 3) | 0)));
      frontsCompute(0); frontNewRecruits(0);
      const L = getE(S.players[0].lander), u = addBot(0, 'warbot', L.x + 1.5, L.y - 1.5);
      frontsCompute(0); frontReinfTick();
      const fE = FR.list.find((f) => f.rivals.includes(3)), fN = FR.list.find((f) => f.rivals.includes(1));
      const sent = ORDERS_SENT.slice(), task = u.task ? u.task.type : null;
      fN.reinf = 'here'; const v = addBot(0, 'warbot', L.x + 1.5, L.y - 1.5); frontsCompute(0); frontReinfTick();
      const sent2 = ORDERS_SENT.slice(sent.length);
      for (let k = 0; k < 30 * 20; k++) simStep(SIM_STEP);
      return { sent, task, east: [Math.floor(fE.cx), Math.floor(fE.cy)], north: [Math.floor(fN.cx), Math.floor(fN.cy)], sent2, u: [u.x, u.y], hash: hashState() >>> 0, again: frontNewRecruits(0).length };`);
    return r;
  };
  const a = play(), b = play();
  check('reinforcements: the new unit goes to the front weakest against the enemy near it', a.sent.length === 1 && a.sent[0][0] === 'command' && a.sent[0][1][1].i === a.east[0] && a.sent[0][1][1].j === a.east[1], a);
  check('reinforcements: a plain order it obeys', !!a.task, a.task);
  check('reinforcements: "Send here" wins', a.sent2.length === 1 && a.sent2[0][1][1].i === a.north[0], a.sent2);
  check('reinforcements: each unit once', a.again === 0, a.again);
  check('reinforcements: the same game twice hashes the same', a.hash === b.hash, [a.hash, b.hash]);
}

console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);

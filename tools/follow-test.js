// Headless checks for the camera Follow (the owner's ask of Dec 7 2026: click a train or any unit, the camera follows it).
// The Follow code (js/ui.js, between its "camera Follow" and "minimap" headings) runs here on a real game with the
// interface stubbed:
//  1. Following a moving Hauler, the camera eases onto it and keeps it centred as it drives; zoom is left alone.
//  2. A robot in a building is followed by the building; one aboard a train by the train, where the train is drawn
//     (railGlide).
//  3. The unit destroyed: the Follow stops with "Stopped following: the ... was destroyed."
//  4. Camera only: a game stepped while following hashes the same as one stepped without (no order, nothing in S).
//  5. F is the Follow key on robot panels and no other robot panel button is on F.
// Run: node tools/follow-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
const ui = js('ui');
const a = ui.indexOf('/* ------------------------------------------------------------------ camera Follow */');
const b = ui.indexOf('/* ------------------------------------------------------------------ minimap */');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
check('the Follow code is found in js/ui.js', a > 0 && b > a, { a, b });

const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map(js).join('\n');
const STUBS = `
  var R = { cam: { x: 0, y: 0, z: 30 }, w: 1600, h: 900 }, TOASTS = [];
  var UI = { inGame: true, sheetKind: null, glide: null, watch: null };
  function clampCam() {}
  function toast(t) { TOASTS.push(t); }
  function trainNo() { return 3; }
  function watchFollow() {}
  function $() { return null; }
`;
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source + STUBS + ui.slice(a, b), c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
const SETUP = `newGame({ seed: 11, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
  S.players[1].aiT = 1e9;
  const step = (secs, follow) => { for (let k = 0; k < 30 * secs; k++) { for (const u of S.bots) u.bat = 100; simStep(SIM_STEP); if (follow) followCam(1 / 30); } };
  Object.assign(globalThis, { step });`;

// 1. A moving unit is tracked; zoom untouched.
{
  const c = mk();
  const r = run(c, `${SETUP}
    const L = getE(S.players[0].lander);
    const h = addBot(0, 'warbot', L.x + 2.5, L.y + 2.5); h.ammo = 10;
    let to = null;
    for (let d = 14; d < 30 && !to; d++) for (const [i, j] of [[L.x + d, L.y], [L.x - d, L.y], [L.x, L.y + d], [L.x, L.y - d]]) if (!to && inMap(i, j) && walkable(tIdx(i, j))) to = [i, j];
    const order = applyOrder(0, 'command', [[h.id], { i: to[0], j: to[1] }]);
    step(1);
    R.cam.x = L.x - 15; R.cam.y = L.y - 15; R.cam.z = 42;
    followToggle(h);
    const x0 = h.x, y0 = h.y;
    step(3, true);
    const off = Math.hypot(R.cam.x - h.x, R.cam.y - h.y), moved = Math.hypot(h.x - x0, h.y - y0);
    return { on: FOLLOW.id === h.id, off, moved, z: R.cam.z, chip: FOLLOW.name, order };`);
  check('the camera eases onto the unit followed and keeps it centred as it moves', r.on && r.moved > 2 && r.off < 0.35, r);
  check('the zoom is left as it was', r.z === 42, r);
}

// 2. In a building: the building; aboard a train: the train, where it's drawn.
{
  const c = mk();
  const r = run(c, `${SETUP}
    const L = getE(S.players[0].lander);
    const w = addBot(0, 'warbot', L.x + 0.5, L.y + 0.5); enterBuilding(w, L);
    const inB = followSpot(w), bc = bCentre(L);
    const T = addBot(0, 'freight', L.x + 8.5, L.y + 0.5);
    const v = addBot(0, 'warbot', L.x + 2.5, L.y + 0.5);
    v.ferryWait = { ferry: T.id }; v.inside = L.id; T.aboard = [v.id];
    const onT = followSpot(v), g = railGlide(T, 0);
    return { inB, bc, onT, g };`);
  check('a robot in a building is followed by the building', r.inB.x === r.bc.x && r.inB.y === r.bc.y, r);
  check('a robot aboard a train is followed by the train, where it is drawn', r.onT.x === r.g.x && r.onT.y === r.g.y, r);
}

// 3. Destroyed: stops, with a message.
{
  const c = mk();
  const r = run(c, `${SETUP}
    const L = getE(S.players[0].lander);
    const T = addBot(0, 'freight', L.x + 8.5, L.y + 0.5);
    followToggle(T);
    const name = FOLLOW.name;
    killBot(T);
    step(1, true);
    return { id: FOLLOW.id, name, toasts: TOASTS };`);
  check('the unit destroyed: the Follow stops with a message', r.id === 0 && r.toasts.includes('Stopped following: the Freight Train 3 was destroyed.'), r);
}

// 4. Camera only: same hash with and without following.
{
  const hash = (follow) => run(mk(), `${SETUP}
    const u = S.bots.find((v) => !v.dead && v.owner === 0 && !v.inside);
    if (${follow}) followToggle(u);
    step(30, ${follow});
    return hashState();`);
  const h0 = hash(false), h1 = hash(true);
  check('following changes nothing in the game (the same hash)', h0 === h1, { h0, h1 });
}

// 5. F on robot panels.
{
  const m = /const SHEET_KEYS = \{([\s\S]*?)\n\};/.exec(ui);
  const keys = Object.fromEntries([...m[1].matchAll(/'([\w-]+)': \['(.)'/g)].map((x) => [x[1], x[2]]));
  // (the buttons openBotSheet, craftButtons and the capital ships' panels put on a robot's panel)
  const bot = ui.slice(ui.indexOf('function openBotSheet('), ui.indexOf('/** Army order: send warbots to hold'));
  const ids = new Set([...bot.matchAll(/id="(sh-[\w-]+)"/g), ...js('space-ui').matchAll(/id="(sh-[\w-]+)"/g), ...js('fleet').matchAll(/id="(sh-[\w-]+)"/g)].map((x) => x[1]));
  const onF = [...ids].filter((id) => keys[id] === 'f');
  check('F is Follow on a robot\'s panel, and no other robot panel button is on F', keys['sh-follow'] === 'f' && onF.join() === 'sh-follow', onF);
}

if (fails) { console.log(`${fails} FAILED`); process.exit(1); }
console.log('ALL PASSED');

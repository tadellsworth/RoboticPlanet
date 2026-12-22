// Headless checks for Select garrison (the owner's ask of Dec 7 2026: "need a way to select all warbots in a barracks or
// outpost or keep"), each with the real game code:
//  1. The count: a Barracks with warbots stationed there, some inside and some out on a rally flag or on the way, gives
//     all of them (garrisonUnits); inside-only gives just those inside. Someone else's, a Worker, warbots posted elsewhere
//     and ones at the Command Base are left out. The Command Base's own are the ones posted nowhere.
//  2. Selecting is pure interface: selectGarrison (js/ui.js) picks those units and closes the panel, gives no order, and
//     the game's hash is the same before and after.
//  3. Ordering the selection brings those inside out: a Move order (right-click open ground) sends every one of them out
//     to the flag (the Supply Lines mission counts those that came out), an Army group takes them, and C (recallBots)
//     calls the ones out in the field back to their post.
//  4. S is Select garrison's key, and no other button on a garrison's panel is on S.
//  5. The same game twice, with the orders, gives the same hash (lockstep).
// Run: node tools/select-garrison-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
const ui = js('ui');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'].map(js).join('\n');
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// selectGarrison from js/ui.js, with the interface round it stubbed.
const a = ui.indexOf('function selectGarrison(');
const b = ui.indexOf('\n}\n', a) + 3;
check('selectGarrison is found in js/ui.js', a > 0 && b > a, { a, b });
const STUBS = `
  var UI = { sel: [], sheetKind: 'bld' }, LOG = [];
  function selectBots(ids, add) { UI.sel = add ? UI.sel.concat(ids) : ids.slice(); }
  function closeSheet() { UI.sheetKind = null; LOG.push('close'); }
  function toast(t) { LOG.push(t); }
  function onTouch() { return false; }
  function act() { LOG.push('ORDER'); }
`;
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  vm.runInContext(source + STUBS + ui.slice(a, b), c);
  return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));

const SETUP = `newGame({ seed: 61, mode: 'versus', size: 1, rough: 0, rich: 3, events: false, murmur: 'off' });
  S.players[1].aiT = 1e9;
  const charged = () => { for (const u of S.bots) u.bat = 100; };
  const step = (secs) => { for (let k = 0; k < 30 * secs; k++) { if (k % 30 === 0) charged(); simStep(SIM_STEP); } };
  const L = getE(S.players[0].lander);
  const army = (n, type) => { const out = []; for (let k = 0; k < n; k++) { const u = addBot(0, type || 'warbot', L.x, L.y); u.ammo = 10; enterBuilding(u, L); out.push(u); } return out; };
  const bar = preBuild(0, 'barracks', L.x + 5, L.y + 2, { road: true });
  const op = preBuild(0, 'outpost', L.x - 6, L.y, { road: true });
  army(12); army(2, 'bulwark');
  applyOrder(0, 'station', [bar.id, 10]);
  step(40);
  // Three of those stationed at the Barracks out on a Hold ground flag (they still belong to it); two at the Outpost.
  const inBar = bar.garrison.slice();
  const outIds = inBar.slice(0, 3);
  applyOrder(0, 'rally', [Math.floor(L.x) + 10, Math.floor(L.y), 0]);
  applyOrder(0, 'command', [outIds, { i: Math.floor(bar.x) + 4, j: Math.floor(bar.y) + 4 }]);
  for (const id of outIds) getE(id).post = bar.id;
  step(10);
  applyOrder(0, 'station', [op.id, 2]);
  step(30);
  const L1 = getE(S.players[1].lander), foe = addBot(1, 'warbot', L1.x, L1.y); enterBuilding(foe, L1);
  Object.assign(globalThis, { step, L, bar, op, outIds, foe, L1 });
`;

// ---- 1. The count
{
  const r = run(mk(), `${SETUP}
    const all = garrisonUnits(0, bar), inside = garrisonUnits(0, bar, true);
    const posted = S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u) && u.post === bar.id);
    const baseAll = garrisonUnits(0, L), opAll = garrisonUnits(0, op);
    const unposted = S.bots.filter((u) => !u.dead && u.owner === 0 && isArmy(u) && !(u.post && getE(u.post) && BDEFS[getE(u.post).type].mil));
    return {
      all: all.length, inside: inside.length, inGar: bar.garrison.length, posted: posted.length,
      out: all.filter((u) => u.inside !== bar.id).length,
      everyInsideIn: inside.every((u) => u.inside === bar.id),
      postedIn: posted.every((u) => all.includes(u)),
      onlyMine: all.every((u) => u.owner === 0 && isArmy(u)),
      noOutpost: !all.some((u) => u.post === op.id), opAll: opAll.length,
      noFoe: !garrisonUnits(1, bar).length && !garrisonUnits(0, L1).length,
      base: baseAll.length, unposted: unposted.length,
      baseNoBar: !baseAll.some((u) => u.post === bar.id),
    };`);
  check('count: every warbot stationed at the Barracks, inside and out', r.all === r.posted && r.postedIn && r.out >= 3 && r.all === 10, r);
  check('count: inside-only is just the ones in it', r.inside === r.inGar && r.everyInsideIn && r.inside === r.all - r.out, r);
  check('count: only your army units, not the Outpost\'s or a rival\'s', r.onlyMine && r.noOutpost && r.opAll === 2 && r.noFoe, r);
  check('count: the Command Base\'s are the ones posted nowhere', r.base === r.unposted && r.baseNoBar && r.base > 0, r);
}

// ---- 2. Selecting is pure interface
{
  const r = run(mk(), `${SETUP}
    const h0 = hashState();
    selectGarrison(bar, false);
    const all = UI.sel.slice(), closed = UI.sheetKind === null;
    selectGarrison(bar, true);
    const inside = UI.sel.slice();
    const h1 = hashState();
    return { all: all.length, inside: inside.length, closed, same: h0 === h1, ordered: LOG.includes('ORDER'),
      want: garrisonUnits(0, bar).length, wantIn: bar.garrison.length, toast: LOG.find((t) => t !== 'close') };`);
  check('select: the button picks all of them, Shift only those inside', r.all === r.want && r.inside === r.wantIn && r.inside < r.all, r);
  check('select: the panel gives way to the selection bar', r.closed, r);
  check('select: no order, nothing in the game changes (same hash)', !r.ordered && r.same, r);
}

// ---- 3. Ordering the selection
{
  const r = run(mk(), `${SETUP}
    const ids = garrisonUnits(0, bar).map((u) => u.id), wasIn = ids.filter((id) => getE(id).inside === bar.id);
    const inAny = ids.filter((id) => { const g = getE(id).inside && getE(getE(id).inside); return g && BDEFS[g.type].mil; }).length;
    const sent0 = S.players[0].stats.garSent || 0;
    const ti = Math.floor(bar.x) + 6, tj = Math.floor(bar.y) - 3;
    const res = applyOrder(0, 'command', [ids, { i: ti, j: tj }]);
    const outNow = wasIn.filter((id) => !getE(id).inside).length, garSent = (S.players[0].stats.garSent || 0) - sent0;
    step(25);
    const holding = ids.filter((id) => { const u = getE(id); return u && !u.dead && !u.inside && u.task && u.task.type === 'hold'; }).length;
    const near = ids.filter((id) => { const u = getE(id); return u && Math.hypot(u.x - ti - 0.5, u.y - tj - 0.5) < 4; }).length;
    // An Army group takes them, inside or not.
    const ins = garrisonUnits(0, op, true).map((u) => u.id);
    const g = applyOrder(0, 'agNew', [ins]);
    const grouped = ins.filter((id) => getE(id).grp).length;
    // C with them selected: the ones out in the field go back to their post.
    const back = applyOrder(0, 'recallBots', [ids]);
    step(40);
    const home = ids.filter((id) => getE(id).inside === bar.id).length;
    return { garSent, inAny, n: ids.length, wasIn: wasIn.length, kind: res.kind, sent: res.n, outNow, holding, near, grouped, nIns: ins.length, gid: typeof g, back, home };`);
  check('order: Move sends all of them, those inside come out at once', r.kind === 'move' && r.sent === r.n && r.outNow === r.wasIn && r.wasIn > 0, r);
  check('order: the mission counts the ones that came out of the garrison', r.garSent === r.inAny && r.inAny >= r.wasIn, r);
  check('order: they reach the spot and hold it', r.holding === r.n && r.near >= r.n - 2, r);
  check('order: an Army group takes units that are inside', r.grouped === r.nIns && r.nIns === 2, r);
  check('order: C calls them back to their post', r.back === r.n && r.home >= r.n - 1, r);
}

// ---- 4. The key
{
  const m = /'sh-selgar': \['(\w)'/.exec(ui);
  check('key: Select garrison is on S', m && m[1] === 's', m && m[1]);
  // The buttons a garrison's panel can show (ids in the building panel code) on S: only Select garrison.
  const onS = [...ui.matchAll(/'(sh-[\w-]+)': \['s'/g)].map((x) => x[1]);
  check('key: no other garrison panel button is on S (only the Passenger Town\'s Strip and the Destroyer\'s Select it)', onS.every((id) => ['sh-selgar', 'sh-strip', 'sh-unstrip', 'sh-dsel'].includes(id)), onS);
  check('key: the panel shows the count on the button', /Select garrison \(\$\{all\}/.test(ui), null);
}

// ---- 5. Lockstep
{
  const play = () => run(mk(), `${SETUP} selectGarrison(bar, false); applyOrder(0, 'command', [UI.sel, { i: Math.floor(bar.x) + 6, j: Math.floor(bar.y) - 3 }]); step(20); return hashState();`);
  const x = play(), y = play();
  check('lockstep: the same game twice gives the same hash', x === y, [x, y]);
}

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

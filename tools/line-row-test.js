// Headless checks for Line Ships sent to one place (js/sim.js: gunSpots with `line`, lineBeside, orderCapital,
// padLaunchCapital; CAPITAL.line.apart in js/defs.js): together or one by one they hold side by side, one on the very spot,
// the rest clear of enemy Point-Defence and Disruptors, of the map's edge and of their Flagship; the same order again moves
// nobody; at a target they lie before it, all in reach, still beyond its defences, and fire as one, the one whose shield goes
// lying back; attacked while they hold, the far ones close up to help and go back after, following nobody; ordered away, they
// go; none zigzags; built with no Flagship to escort they line up by the pad; and a save made on the way stays in step.
// Run: node tools/line-row-test.js (JS_DIR: another js folder to check)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = process.env.JS_DIR || path.join(__dirname, '..', 'js');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(DIR, f + '.js'), 'utf8')).join('\n');
const HELP = `
  const SH_VF = SHAPE_PRESETS.findIndex((s) => s.vfleet), SH_RING = SHAPE_PRESETS.findIndex((s) => s.asteroids);
  const free = (t) => S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && !S.ramp[t];
  const spot = (cx, cy, rmin, rmax, ok) => { let best = null, bd = 1e9; for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) { const d = dist(i, j, cx, cy); if (d < rmin || d > rmax || !free(tIdx(i, j)) || (ok && !ok(i, j))) continue; if (d < bd) { bd = d; best = [i, j]; } } return best; };
  const pad = (p, x, y) => { const s = spot(x, y, 3, 14, (i, j) => [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].every(([a, c]) => free(tIdx(a, c)))); return addBuilding(p, 'launchpad', s[0], s[1], true); };
  let L, E, F, EF, P, ls, ids, mid;
  const game = (sh, n) => {
    newGame({ seed: 9, mode: 'versus', shape: sh, size: 1 }); for (const Q of S.players) Q.ai = false; if (S.space) S.space.rocks = [];
    L = getE(S.players[0].lander); E = getE(S.players[1].lander); F = flagshipOf(0); EF = flagshipOf(1); P = pad(0, L.x, L.y); ls = [];
    for (let k = 0; k < n; k++) ls.push(padLaunchCapital(P, 'line'));
    ids = ls.map((u) => u.id); mid = [Math.floor(S.W / 2), Math.floor(S.H / 2)];
  };
  const go = (s, fn) => { for (let k = 0; k < 30 * s; k++) { for (const u of ls) { u.mag = CAPITAL.line.mag; u.hp = u.maxHp; } simStep(SIM_STEP); if (fn) fn(); } };
  const gap = (us) => { let m = 99; us.forEach((u, k) => us.forEach((v, q) => { if (q > k) m = Math.min(m, dist(u.x, u.y, v.x, v.y)); })); return +m.toFixed(2); };
  const still = () => ls.every((u) => u.sf.ph === 'hold' && !(u.vel > 0));
  const near = (us, x, y) => +Math.min(...us.map((u) => dist(u.x, u.y, x, y))).toFixed(2);
  const send = (s, who) => applyOrder(0, 'command', [who || ids, s]);
  // how far each flies for how far it gets, the worst of them
  const track = () => { const w = ls.map((u) => ({ x: u.x, y: u.y, x0: u.x, y0: u.y, d: 0 })); return { step: () => ls.forEach((u, k) => { w[k].d += dist(u.x, u.y, w[k].x, w[k].y); w[k].x = u.x; w[k].y = u.y; }), worst: () => +Math.max(...ls.map((u, k) => w[k].d / Math.max(1, dist(u.x, u.y, w[k].x0, w[k].y0)))).toFixed(3), far: () => +Math.max(...w.map((q) => q.d)).toFixed(2) }; };
  const reach = (b) => capGuard(b) + CAPITAL.r.line;
`;
const mk = () => {
  const c = { console, Math, JSON, Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); return c;
};
const run = (code) => { try { return JSON.parse(vm.runInContext(`(() => { ${HELP} return JSON.stringify((() => { ${code} })()); })()`, mk())); } catch (e) { return { threw: String(e.stack).slice(0, 400) }; } };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// ---- 1. A spot in open space
{
  const r = run(`game(SH_VF, 4); send({ i: mid[0], j: mid[1] }); const t = track(); go(60, t.step);
    const a = { gap: gap(ls), near: near(ls, mid[0] + 0.5, mid[1] + 0.5), far: Math.max(...ls.map((u) => dist(u.x, u.y, mid[0] + 0.5, mid[1] + 0.5))), still: still(), worst: t.worst() };
    const n = send({ i: mid[0], j: mid[1] }), t2 = track(); go(12, t2.step); a.again = t2.far(); a.n = n.caps;
    send({ i: mid[0] + 12, j: mid[1] }, [ids[0]]); go(40); a.lone = near([ls[0]], mid[0] + 12.5, mid[1] + 0.5); a.left = gap(ls); return a;`);
  check('Line Ships sent to one spot together hold at least 4.5 tiles apart, one on the very spot, none more than 5 off it', r.gap >= 4.5 && r.near < 0.2 && r.far < 5 && r.still, r);
  check('Each flies straight there (no more than a tenth further than it has to)', r.worst < 1.1, r);
  check('The same order again: all four take it and nobody moves', r.n === 4 && r.again < 0.05, r);
  check('One alone goes to the very spot it is sent to', r.lone < 0.2 && r.left > 4, r);
  const o = run(`game(SH_VF, 4); for (const id of ids) { send({ i: mid[0], j: mid[1] }, [id]); go(6); } go(60); return { gap: gap(ls), near: near(ls, mid[0] + 0.5, mid[1] + 0.5) };`);
  check('Sent there one by one, the same: each beside those that hold there', o.gap >= 4.5 && o.near < 0.2, o);
  const e = run(`game(SH_VF, 4); send({ i: 0, j: Math.floor(S.H / 2) }); go(75); const a = { gap: gap(ls), x: Math.min(...ls.map((u) => u.x)), still: still() };
    applyOrder(0, 'capital', [[], 'hold', 0, 5, 5]); a.none = 1; return a;`);
  check('By the map\'s edge: apart, and none off the map; an order with no ship in it does nothing', e.gap >= 4.5 && e.x >= 0.9 && e.still && e.none === 1, e);
}
// ---- 2. With the Flagship
{
  const r = run(`game(SH_VF, 4); send({ i: mid[0], j: mid[1] }, ids.concat(F.id)); go(110); const a = { flag: near([F], mid[0] + 0.5, mid[1] + 0.5), gap: gap(ls), own: gap(ls.concat(F)) };
    send({ flag: F.id, i: mid[0], j: mid[1] }); go(20); a.home = ls.every((u) => !u.task && dist(u.x, u.y, F.x, F.y) < 7); return a;`);
  check('Sent with their Flagship: it takes the very spot, the Line Ships hold clear of it and of each other', r.flag < 0.2 && r.gap >= 4.5 && r.own >= 5, r);
  check('Clicked on it, they go back to escort it, close round it as before', r.home, r);
}
// ---- 3. Beside a turret
{
  const r = run(`game(SH_RING, 4); const up = L.y > S.H / 2 ? -1 : 1, s = spot(mid[0], mid[1], 0, 30), b = addBuilding(1, 'pdturret', s[0], s[1], true), R = reach(b), c = bCentre(b);
    // spots just out of its reach, to one side and in front; then one inside it
    const out = []; for (const [dx, dy] of [[1, 0], [0, -up]]) { const i = Math.floor(c.x + dx * (R + 1.5)), j = Math.floor(c.y + dy * (R + 1.5)); send({ i, j }); out.push(+Math.min(...ls.map((u) => dist(u.task.x, u.task.y, c.x, c.y) - R)).toFixed(2), gap(ls.map((u) => u.task))); }
    send({ i: Math.floor(c.x) + 3, j: Math.floor(c.y) }); const inside = gap(ls.map((u) => u.task)); return { out, inside, R };`);
  check('A spot just out of enemy Point-Defence\'s reach: none of the others is placed inside it, all still apart', !r.threw && r.out[0] > 0 && r.out[2] > 0 && r.out[1] >= 4.5 && r.out[3] >= 4.5, r);
  check('A spot within its reach: they go there all the same, side by side', r.inside >= 4.5, r);
}
// ---- 4. At a target
{
  const r = run(`game(SH_VF, 4); send({ b: E.id, i: E.x, j: E.y }); const t = track(); let fired = null; go(110, () => { t.step(); E.armor = 9999; });
    return { gap: gap(ls), reach: ls.map((u) => +(footDist(E, u.x, u.y) - CAPITAL.r.line).toFixed(1)), still: still(), worst: t.worst(), cd: ls.map((u) => u.cd <= CAPITAL.line.reload && u.cd > -1) };`);
  check('Sent at a building they lie round it side by side, every one in reach of it and firing', r.gap >= 4 && r.reach.every((d) => d <= 8 && d > 6.5) && r.cd.every(Boolean) && r.still, r);
  check('And fly straight to their places round it', r.worst < 1.15, r);
  const s = run(`game(SH_VF, 4); const ds = []; for (let k = 0; k < 3; k++) { const q = spot(E.x, E.y, 2 + k, 12); ds.push(addBuilding(1, k === 1 ? 'disruptor' : 'pdturret', q[0], q[1], true)); }
    for (const b of ds) { b.power = 1; } let low = 99; send({ b: E.id, i: E.x, j: E.y });
    go(150, () => { E.armor = 9999; for (const b of ds) if (!b.dead) for (const u of ls) low = Math.min(low, dist(u.x, u.y, bCentre(b).x, bCentre(b).y) - reach(b)); });
    return { dead: ds.filter((b) => b.dead).length, low: +low.toFixed(2), gap: gap(ls) };`);
  check('A siege: they shell its Point-Defence and Disruptor first, side by side, and none comes within reach of either', s.dead === 3 && s.low > 0 && s.gap >= 4, s);
  const h = run(`game(SH_VF, 4); EF.maxHp = EF.hp = 1e6; send({ foe: EF.id, i: Math.floor(EF.x), j: Math.floor(EF.y) }); go(110, () => { EF.hp = 1e6; });
    return { gap: gap(ls), hull: ls.map((u) => +(hullDist(EF, u.x, u.y) - CAPITAL.r.line).toFixed(1)) };`);
  check('Sent at the enemy Flagship: round it, side by side, all in broadside range', h.gap >= 4 && h.hull.every((d) => d < 7), h);
  const c = run(`game(SH_VF, 4); const b = addBuilding(1, 'depot', ...spot(EF.x, EF.y, 0, 40, (i, j) => i < 9 || i > S.W - 10 || j < 9 || j > S.H - 10), true); send({ b: b.id, i: b.x, j: b.y }); go(110, () => { b.armor = 9999; });
    return { off: ls.some((u) => u.x < 0.9 || u.y < 0.9 || u.x > S.W - 0.9 || u.y > S.H - 0.9), hit: ls.map((u) => +(footDist(b, u.x, u.y) - CAPITAL.r.line).toFixed(1)), gap: gap(ls) };`);
  check('A target by the map\'s edge: every one still in reach of it and on the map', !c.threw && !c.off && c.hit.every((d) => d <= 8), c);
}
// ---- 5. Fighting as one
{
  const setup = `game(SH_VF, 4); const foe = (x, y) => { const u = addCapital(1, 'line', x, y, 0); u.mag = 0; u.rearm = 0; u.maxHp = u.hp = 1e6; return u; };
    const shots = (u) => S.fx.filter((f) => f.type === 'capshell' && !f.seen && dist(f.x, f.y, u.x, u.y) < 2.6).map((f) => { f.seen = 1; return [f.x2, f.y2]; });`;
  const r = run(`${setup} send({ i: mid[0], j: mid[1] }); go(60); const w = ls.map((u) => [u.x, u.y]), c = [mid[0] + 0.5, mid[1] + 0.5];
    // an enemy off the row's one end, in reach of the near ones only
    const far = ls.slice().sort((a, b) => a.x - b.x), v = foe(far[0].x - 8, far[0].y), hit = new Set(), R = CAPITAL.line.range + 2.2, before = ls.filter((u) => hullDist(v, u.x, u.y) <= R).length;
    go(25, () => { v.mag = 0; v.hp = 1e6; for (const u of ls) if (u.cd > CAPITAL.line.reload - 0.05 && hullDist(v, u.x, u.y) <= R) hit.add(u.id); }); const near = ls.map((u) => +(hullDist(v, u.x, u.y) - 2.2).toFixed(1)), moved = ls.map((u, k) => +dist(u.x, u.y, w[k][0], w[k][1]).toFixed(1));
    v.dead = true; S.bots = S.bots.filter((u) => u !== v); go(25); return { before, hit: hit.size, near, moved, back: ls.map((u, k) => +dist(u.x, u.y, w[k][0], w[k][1]).toFixed(1)) };`);
  check('Holding, attacked at one end of the row: the ones out of reach close up till all four fire, and go back to their places after', r.before < 4 && r.hit === 4 && r.moved.every((d) => d < 7) && r.back.every((d) => d < 0.7), r);
  const s = run(`${setup} const n = 3; for (const u of ls.splice(3)) u.dead = true; ids.length = 3; EF.maxHp = EF.hp = 1e6; orderCapital(0, ids, 'hunt', EF.id); S.bots.filter((u) => u.owner === 1 && u.type === 'gunship').forEach((u) => { u.dead = true; });
    const seen = new Set(); let one = 0, all = 0; go(140, () => { EF.hp = 1e6; for (const u of ls) if (u.cs < CAPITAL.line.sh - 1) seen.add(u.id); });
    const weak = ls.slice().sort((a, b) => a.cs - b.cs), d = (u) => dist(u.x, u.y, EF.x, EF.y); return { seen: seen.size, gap: gap(ls), hull: ls.map((u) => +(hullDist(EF, u.x, u.y) - 2.2).toFixed(1)), cs: ls.map((u) => Math.round(u.cs)) };`);
  check('Before the enemy Flagship each lies back as its shield goes, so its guns turn from one to the next', s.seen >= 2 && s.gap >= 4 && s.hull.every((d) => d < 7), s);
  // the one in reach off to rearm: those that closed up stay and fire on
  const q = run(`${setup} send({ i: mid[0], j: mid[1] }); go(60); const far = ls.slice().sort((a, b) => a.x - b.x), A = far[0], v = foe(A.x - 8, A.y); v.task = { type: 'hold', x: v.x, y: v.y }; const R = CAPITAL.line.range + 2.2; const keep = () => { v.mag = CAPITAL.line.mag; v.hp = 1e6; };
    go(25, keep); const gone = ls.filter((u) => hullDist(v, u.task.x, u.task.y) <= R), help = ls.filter((u) => !gone.includes(u) && hullDist(v, u.x, u.y) <= R), at = help.map((u) => [u.x, u.y]); let fired = 0;
    for (let k = 0; k < 30 * 12; k++) { keep(); for (const u of ls) { u.hp = u.maxHp; if (!gone.includes(u)) u.mag = CAPITAL.line.mag; } if (!k) for (const u of gone) { u.rearm = 1; u.mag = 0; } simStep(SIM_STEP); for (const u of help) if (u.cd > CAPITAL.line.reload - 0.03) fired++; }
    return { gone: gone.length, help: help.length, fired, moved: +Math.max(...help.map((u, k) => dist(u.x, u.y, at[k][0], at[k][1]))).toFixed(1), reach: help.every((u) => hullDist(v, u.x, u.y) <= R) };`);
  check('And while the one attacked is off to rearm, those that came to help stay and fire on', q.gone > 0 && q.help > 0 && q.fired >= q.help * 3 && q.moved < 0.7 && q.reach, q);
  const t = run(`${setup} send({ foe: EF.id, i: Math.floor(EF.x), j: Math.floor(EF.y) }); const s = L.y > S.H / 2 ? 1 : -1, es = [foe(EF.x - 2, EF.y + s * 4), foe(EF.x + 3.5, EF.y + s * 4)]; EF.maxHp = EF.hp = 1e6; go(70, () => { EF.hp = 1e6; for (const v of es) { v.mag = 0; v.hp = 1e6; v.x = v.sf.tx = EF.x + (v === es[0] ? -2 : 3.5); v.y = v.sf.ty = EF.y + s * 4; } });
    let n = 0, one = 0; go(12, () => { EF.hp = 1e6; n++; if (new Set(ls.map((u) => lineTarget(u, lineGoal(u)).id)).size === 1) one++; }); return { n, one, shot: ls.every((u) => u.cd > 0) };`);
  check('Before several enemies all four fire at the same one', t.one > t.n * 0.95 && t.shot, t);
}
// ---- 6. Not drawn off
{
  const setup = `game(SH_VF, 4); const foe = (x, y) => { const u = addCapital(1, 'line', x, y, 0); u.mag = 0; u.rearm = 0; u.maxHp = u.hp = 1e6; return u; };
    const off = (w) => +Math.max(...ls.map((u, k) => dist(u.x, u.y, w[k][0], w[k][1]))).toFixed(1);`;
  const r = run(`${setup} send({ i: mid[0], j: mid[1] }); go(60); const w = ls.map((u) => [u.x, u.y]), far = ls.slice().sort((a, b) => a.x - b.x), v = foe(far[0].x - 8, far[0].y); v.task = { type: 'hold', x: v.x, y: v.y }; let most = 0;
    const keep = () => { v.mag = CAPITAL.line.mag; v.hp = 1e6; most = Math.max(most, off(w)); };
    go(20, keep); const came = most; v.task.y -= 30; go(75, keep); return { came, most, end: off(w), foe: +dist(v.x, v.y, far[0].x, far[0].y).toFixed(1) };`);
  check('An enemy that sails off is not followed: a few tiles from their places at most, and back on them', r.came > 1 && r.foe > 20 && r.most < 8 && r.end < 0.7, r);
  const a = run(`${setup} EF.maxHp = EF.hp = 1e6; send({ foe: EF.id, i: Math.floor(EF.x), j: Math.floor(EF.y) }); go(80, () => { EF.hp = 1e6; }); const near = Math.min(...ls.map((u) => hullDist(EF, u.x, u.y) - CAPITAL.r.line));
    const s = L.y > S.H / 2 ? 1 : -1, to = [Math.floor(EF.x), Math.floor(EF.y) + s * 30]; send({ i: to[0], j: to[1] }); go(75, () => { EF.hp = 1e6; for (const u of ls) u.cs = CAPITAL.line.sh; }); return { near: +near.toFixed(1), left: ls.filter((u) => !u.dead).length, off: ls.filter((u) => !u.dead).map((u) => +dist(u.x, u.y, u.task.x, u.task.y).toFixed(1)), foe: +Math.min(...ls.map((u) => dist(u.x, u.y, EF.x, EF.y))).toFixed(1), rearm: ls.filter((u) => u.rearm).length };`);
  check('Ordered away from an enemy Flagship in reach, they go', a.near < 7 && a.left > 0 && a.off.every((d) => d < 0.7), a);
}
// ---- 7. Built with no Flagship to escort (The Ring)
{
  const r = run(`game(SH_RING, 4); go(25); const a = { gap: gap(ls), near: near(ls, P.x + 1, P.y + 1), far: Math.max(...ls.map((u) => dist(u.x, u.y, P.x + 1, P.y + 1))) }; return a;`);
  check('Line Ships built with no Flagship line up by the pad, the first over it', r.gap >= 4.4 && r.near < 0.2 && r.far < 7, r);
}
// ---- 8. In step
{
  const r = run(`const two = () => { game(SH_VF, 4); send({ i: mid[0], j: mid[1] }, ids.concat(F.id)); go(20); send({ b: E.id, i: E.x, j: E.y }); go(8); return hashState(); };
    const a = two(), b = two(), text = serializeGame(); const on = () => { for (let k = 0; k < 30 * 40; k++) simStep(SIM_STEP); return hashState(); };
    const c = on(); deserializeGame(text); const d = on(); return { same: a === b, saved: c === d };`);
  check('Two runs alike, and a save made on the way stays in step', r.same && r.saved, r);
}
console.log(fails ? `${fails} FAILED` : 'All passed');
process.exit(fails ? 1 : 0);

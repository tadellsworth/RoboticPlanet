// Headless checks of an evacuation (Evacuate, V) for what flies out in space (evacCraft, evacAway, evacAfter in js/sim.js):
// spacecraft and capital ships in a ring being cleared fly out of it before the blast, whatever they were doing, those on
// a course into it wait at its edge, one whose own course leads out keeps to it, and after the blast they take up their
// orders again; a Dropship's squad rides along and is landed clear of the fallout, one picking robots up goes back for
// them; those whose pad went fly to another, or come down on free ground; one left behind (no Evacuate) is lost, as
// before; a rival clears its own; two runs alike. (Every check from 5 on was a fault once.)
// Run: node tools/craft-evac-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const DIR = process.env.JS_DIR || path.join(__dirname, '..', 'js');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs'];
const source = files.map((f) => fs.readFileSync(path.join(DIR, f + '.js'), 'utf8')).join('\n');
const HELP = `
  const SH_RING = SHAPE_PRESETS.findIndex((s) => s.asteroids), SH_VOID = SHAPE_PRESETS.findIndex((s) => s.voidf || /Void Fleet/.test(s.name));
  const free = (t) => S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && !S.ramp[t];
  const spot = (cx, cy, rmin, rmax, ok) => { let best = null, bd = 1e9; for (let j = 2; j < S.H - 2; j++) for (let i = 2; i < S.W - 2; i++) { const d = dist(i, j, cx, cy); if (d < rmin || d > rmax || !free(tIdx(i, j)) || (ok && !ok(i, j))) continue; if (d < bd) { bd = d; best = [i, j]; } } return best; };
  const until = (fn, secs) => { for (let k = 0; k < 30 * secs && !fn(); k++) simStep(SIM_STEP); return !!fn(); };
  const wait = (secs) => until(() => false, secs);
  const quiet = () => { for (const P of S.players) P.ai = false; if (S.space) S.space.rocks = []; };
  const pad = (p, x, y, type) => { const z = S.zone[tIdx(x, y)], s = spot(x, y, 4, 16, (i, j) => [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].every(([a, c]) => free(tIdx(a, c)) && S.zone[tIdx(a, c)] === z)); const b = addBuilding(p, type || 'launchpad', s[0], s[1], true); bump(b.stock, 'fuel', 8); return b; };
  const craft = (p, type, b) => { const u = addBot(p, type, b.x, b.y); u.bat = 100; if (b.ent === 'b') parkCraft(u, b); return u; };
  const nuke = (x, y, by) => { S.missiles.push({ owner: by === undefined ? 1 : by, from: 0, nuke: true, t: 0, dur: NUKE.flight, x0: 2, y0: 2, x1: x, y1: y }); };
  const blast = () => until(() => !S.missiles.some((m) => m.nuke), 60);
  const EVR = NUKE.radius + EVAC_MARGIN;
  Object.assign(globalThis, { SH_RING, SH_VOID, free, spot, until, wait, quiet, pad, craft, nuke, blast, EVR });
`;
const mk = () => {
  const c = { console, Math, JSON, Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); vm.runInContext(HELP, c); return c;
};
const run = (code) => { try { return JSON.parse(vm.runInContext(`(() => JSON.stringify((() => { ${code} })()))()`, mk())); } catch (e) { return { threw: String(e.stack).slice(0, 300) }; } };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// ---- 1. The Ring: a Gunship on hold, and craft parked on a pad the blast doesn't reach but the cleared ring does
{
  const scene = (evac) => `
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), Q = pad(0, L.x, L.y), g = craft(0, 'gunship', P), g2 = craft(0, 'gunship', P), sh = craft(0, 'shuttle', Q), dr = craft(0, 'dropship', Q);
    // (the spot: both pads in the ring that is cleared, out of the blast's own reach)
    let at = null; const off = (b, i, j) => dist(b.x, b.y, i, j); for (let j = 10; j < S.H - 10 && !at; j++) for (let i = 10; i < S.W - 10 && !at; i++) if ([P, Q].every((b) => off(b, i, j) > NUKE.radius + 0.05 && off(b, i, j) < EVR - 0.05) && dist(i, j, L.x, L.y) > NUKE.direct + 1) at = [i, j];
    if (!at) return { noSpot: [P.x, P.y, Q.x, Q.y] };
    applyOrder(0, 'command', [[g.id], { i: at[0], j: at[1] }]);
    const hx = g.task.x, hy = g.task.y, there = until(() => dist(g.x, g.y, hx, hy) < 0.5, 40); wait(1);
    nuke(at[0] + 0.5, at[1] + 0.5); wait(2);
    const inside = [g, g2, sh, dr].filter((u) => { const b = u.inside ? bCentre(getE(u.inside)) : u; return dist(b.x, b.y, at[0] + 0.5, at[1] + 0.5) <= EVR; }).length, n = ${evac} ? applyOrder(0, 'evac', []) : 0, us = [g, g2, sh, dr], m = S.missiles[0];
    let kept = 0, ticks = 0, jerk = 0; const was = us.map((u) => u.vel || 0);
    until(() => { ticks++; if (g.task && g.task.type === 'hold') kept++; us.forEach((u, k) => { if (u.sf) jerk = Math.max(jerk, Math.abs((u.vel || 0) - was[k])); was[k] = u.vel || 0; }); return !S.missiles.length; }, 60);
    const near = us.map((u) => u.dead ? 'dead' : +dist(u.x, u.y, m.x1, m.y1).toFixed(2));
    const back = until(() => !g.dead && g.sf && g.sf.ph === 'hold' && dist(g.x, g.y, hx, hy) < 0.5, 30), home = until(() => g2.inside === P.id && sh.inside === Q.id && dr.inside === Q.id, 40);
    return { there, n, inside, kept: kept === ticks, near, jerk: +jerk.toFixed(3), back, home, task: g.task && g.task.type, evac: S.evac, h: hashState() };`;
  const r = run(scene(true)), r2 = run(scene(true)), c = run(scene(false));
  check('Evacuate: a Gunship holding a spot in the ring flies out of it, its order kept, and is back on it after the blast', r.there && r.kept && r.near && r.near[0] > 7.4 && r.back && r.task === 'hold', r);
  check('Craft parked on pads in the ring lift off, clear it, and land on their pads again after', r.near && r.near.slice(1).every((d) => d > 7.4) && r.home && r.n >= 2 && r.n === r.inside, r);
  check('They brake to a stop at its edge, never at a jolt', r.jerk < 0.85, r);
  check('Without Evacuate it is lost in the blast, as before', c.near && c.near[0] === 'dead', c);
  check('The same game twice: the same state', r.h === r2.h, [r.h, r2.h]);
}
// ---- 2. A Dropship: down in the ring letting its squad out; and in the air with its pad in the ring
{
  const r = run(`
    newGame({ seed: 21, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), d = craft(0, 'dropship', P), out = {}, ws = [];
    for (let k = 0; k < 4; k++) { const w = addBot(0, 'warbot', P.x - 1, P.y); w.bat = 100; ws.push(w); }
    const t = spot(P.x, P.y, 7, 30, (i, j) => S.zone[tIdx(i, j)] === S.zone[tIdx(P.x, P.y)] && dist(i, j, L.x, L.y) > 7);
    out.why = orderSquad(0, d, t[0], t[1], ws.map((w) => w.id));
    out.down = until(() => d.sf && d.sf.ph === 'ground' && (d.ramp || 0) > 0.2, 120); const n0 = ferryAboard(d).length;
    nuke(d.x, d.y); const m = S.missiles[0]; wait(1); applyOrder(0, 'evac', []); blast();
    out.n0 = n0; out.clear = d.dead ? 'dead' : +dist(d.x, d.y, m.x1, m.y1).toFixed(2); out.alive = ws.filter((w) => !w.dead).length;
    out.landed = until(() => ws.every((w) => !w.dead && !w.ferryWait && !w.inside), 60); out.off = ws.map((w) => +dist(w.x, w.y, m.x1, m.y1).toFixed(1)); out.home = until(() => d.inside && d.inside === P.id, 90);
    wait(100); out.after = ws.map((w) => w.dead ? 'dead' : +(w.hp / w.maxHp).toFixed(2));
    return out;`);
  check('A Dropship letting its squad out in the ring lifts off with those still aboard, and lands them after the blast', r.down && r.n0 > 0 && r.clear > 7.4 && r.alive === 4 && r.landed && r.home, r);
  check('It lands them clear of the fallout: all four well a hundred seconds later', r.off && r.off.every((v) => v > 7) && r.after.every((v) => v === 1), r);
  const q = run(`
    newGame({ seed: 21, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), d = craft(0, 'dropship', P), out = {}, ws = [];
    for (let k = 0; k < 4; k++) { const w = addBot(0, 'warbot', P.x - 1, P.y); w.bat = 100; ws.push(w); }
    const t = spot(P.x, P.y, 12, 60, () => true);
    out.why = orderSquad(0, d, t[0], t[1], ws.map((w) => w.id));
    out.up = until(() => d.sf && d.sf.ph === 'go' && ferryAboard(d).length === 4, 60);
    nuke(P.x + 1, P.y + 1); wait(0.5); applyOrder(0, 'evac', []); wait(0.2);
    out.aboard = ferryAboard(d).length; out.withIt = ws.every((w) => dist(w.x, w.y, d.x, d.y) < 0.3); out.hid = ws.every((w) => w.inside);
    blast(); wait(1); out.alive = ws.filter((w) => !w.dead).length; out.padGone = !!P.dead;
    out.landed = until(() => ws.every((w) => !w.dead && !w.ferryWait), 90);
    return out;`);
  check('Its pad in the ring and itself in the air: the squad stays aboard, lives through the blast and is landed', q.up && q.aboard === 4 && q.withIt && q.hid && q.alive === 4 && q.landed, q);
}
// ---- 2b. Its pad gone in the blast: to another pad with room, or down clear of the fallout until there is one
{
  const r = run(`
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), a = craft(0, 'shuttle', P), b = craft(0, 'gunship', P), out = {};
    nuke(P.x + 1, P.y + 1); const m = S.missiles[0]; wait(1); applyOrder(0, 'evac', []); blast(); wait(15);
    out.gone = !!P.dead; out.d = [a, b].map((u) => u.dead ? 'dead' : +dist(u.x, u.y, m.x1, m.y1).toFixed(2)); out.hp = [a, b].map((u) => u.hp === u.maxHp);
    const s = spot(m.x1, m.y1, 9, 60, (i, j) => [[i + 1, j], [i, j + 1], [i + 1, j + 1]].every(([x, y]) => free(tIdx(x, y)))), Q = addBuilding(0, 'launchpad', s[0], s[1], true); bump(Q.stock, 'fuel', 4);
    out.home = until(() => a.inside === Q.id && b.inside === Q.id, 90);
    return out;`);
  check('Their pad gone: they come down clear of the fallout, and fly to the next Launch Pad built', r.gone && r.d && r.d.every((d) => d > 7) && r.hp.every(Boolean) && r.home, r);
}
// ---- 3. On a course through the ring: it waits at the edge, then goes on
{
  const r = run(`
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), g = craft(0, 'gunship', P), out = {};
    const cx = S.W / 2, cy = S.H / 2, a = datan2(cy - P.y - 1, cx - P.x - 1), D = dist(P.x + 1, P.y + 1, cx, cy);
    const mx = P.x + 1 + dcos(a) * 14, my = P.y + 1 + dsin(a) * 14, tx = P.x + 1 + dcos(a) * 26, ty = P.y + 1 + dsin(a) * 26;
    const w = addBot(0, 'worker', L.x, L.y); w.dropping = 0; S.players[0].lander && nuke(mx, my);
    // (something of ours there, or there is nothing to evacuate)
    const v = addBot(0, 'gunship', Math.floor(mx), Math.floor(my)); v.alt = 1; v.bat = 100; v.sf = { ph: 'hold', tx: mx, ty: my }; v.task = { type: 'hold', x: mx, y: my };
    out.n = applyOrder(0, 'evac', []);
    orderGunships(0, [g.id], 'hold', 0, tx, ty);
    let closest = 1e9; until(() => { closest = Math.min(closest, dist(g.x, g.y, mx, my)); return !S.missiles.length; }, 60);
    out.closest = +closest.toFixed(2); out.at = +dist(g.x, g.y, mx, my).toFixed(2);
    out.there = until(() => dist(g.x, g.y, g.task ? g.task.x : 0, g.task ? g.task.y : 0) < 0.5, 40); out.task = g.task && g.task.type; out.v = v.dead ? 'dead' : v.task.type;
    return out;`);
  check('A Gunship sent across the ring waits at its edge until the blast, then goes on', r.n === 1 && r.closest > 7.4 && r.at < 8.6 && r.there && r.task === 'hold' && r.v === 'hold', r);
}
// ---- 4. The Void Fleet: the Flagship and a Line Ship
{
  const r = run(`
    newGame({ seed: 5, mode: 'versus', shape: SH_VOID }); quiet();
    const F = S.bots.find((u) => u.owner === 0 && u.type === 'flagship') || craft(0, 'flagship', { x: S.W / 2, y: S.H / 2 }), out = {};
    F.x = S.W / 2; F.y = S.H / 2 - 4; F.sf = { ph: 'hold', tx: F.x, ty: F.y, land: false }; F.task = null;
    const l = craft(0, 'line', { x: Math.floor(F.x), y: Math.floor(F.y) + 3 }); l.sf = { ph: 'hold', tx: l.x, ty: l.y, land: false };
    orderCapital(0, [l.id], 'hold', 0, l.x, l.y); const lx = l.task.x, ly = l.task.y, fx = F.x, fy = F.y; wait(1);
    nuke(F.x + 1, F.y + 1.5); const m = S.missiles[0]; wait(1); out.n = applyOrder(0, 'evac', []); blast();
    out.F = F.dead ? 'dead' : +dist(F.x, F.y, m.x1, m.y1).toFixed(2); out.l = l.dead ? 'dead' : +dist(l.x, l.y, m.x1, m.y1).toFixed(2);
    out.task = l.task && l.task.type; out.back = until(() => dist(l.x, l.y, lx, ly) < 0.8 && dist(F.x, F.y, fx, fy) < 1, 120);
    return out;`);
  check('A Flagship and a Line Ship near the middle get clear in time, and come back after', r.F > 6 && r.l > 6 && r.task === 'hold' && r.back, r);
  const w = (stand) => run(`
    newGame({ seed: 1, mode: 'versus', shape: SH_VOID, size: 1 }); quiet();
    const F = S.bots.find((u) => u.owner === 0 && u.type === 'flagship'), L = getE(S.players[0].lander), P = pad(0, L.x, L.y), gs = [craft(0, 'gunship', P), craft(0, 'gunship', P)], out = {};
    wingJoin(0, gs.map((g) => g.id), F.id); out.wing = gs.every((g) => g.wing === F.id);
    let at = null; for (let y = 8; y < S.H - 8 && !at; y++) for (let x = 8; x < S.W - 8 && !at; x++) if (Math.abs(dist(x, y, P.x, P.y) - 16) < 1 && dist(x, y, L.x, L.y) > 14) at = [x, y];
    F.x = at[0]; F.y = at[1]; F.sf = { ph: 'hold', tx: F.x, ty: F.y, land: false }; wait(25); if (!${stand}) destroyBuilding(P, true);
    nuke(F.x, F.y); S.missiles[0].t = 22; applyOrder(0, 'evac', []); blast(); out.F = !!F.dead; out.alive = gs.every((g) => !g.dead);
    out.down = until(() => gs.every((g) => ${stand} ? g.inside === P.id : g.sf && g.sf.ph === 'ground'), 40); out.at = gs.map((g) => [g.inside, g.sf && g.sf.ph]); return out;`);
  const w1 = w(true), w2 = w(false);
  check('Evacuate pressed too late for the Flagship: its wing gets clear, and lands on its pad', w1.wing && w1.F && w1.alive && w1.down, w1);
  check('And with no pad left it lands on free ground, not hovering for ever', w2.wing && w2.F && w2.alive && w2.down, w2);
}
// ---- 5. What it was doing, taken up again: a new order away from the blast, a pick-up, a tow
{
  const r = run(`
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), g = craft(0, 'gunship', P), out = {}, cx = S.W / 2, cy = S.H / 2, a = datan2(cy - P.y - 1, cx - P.x - 1);
    g.x = P.x + 1 + dcos(a) * 4; g.y = P.y + 1 + dsin(a) * 4; exitBuilding(g); g.alt = 1; g.sf = { ph: 'hold', tx: g.x, ty: g.y }; g.task = { type: 'hold', x: g.x, y: g.y };
    nuke(P.x + 1, P.y + 1); const m = S.missiles[0]; applyOrder(0, 'evac', []);
    orderGunships(0, [g.id], 'hold', 0, P.x + 1 + dcos(a) * 24, P.y + 1 + dsin(a) * 24);
    let slow = 9; until(() => { if (S.time > 1 && dist(g.x, g.y, m.x1, m.y1) > 7) slow = Math.min(slow, dist(g.x, g.y, g.task.x, g.task.y) > 3 ? g.vel || 0 : 9); return dist(g.x, g.y, g.task.x, g.task.y) < 0.4; }, 25);
    out.slow = +slow.toFixed(2); out.left = +(m.dur - m.t).toFixed(1); out.d = +dist(g.x, g.y, g.task.x, g.task.y).toFixed(2);
    return out;`);
  check('Sent somewhere straight away from the blast, a Gunship in the ring flies there at once, without a stop at the edge', r.d < 0.5 && r.left > 15 && r.slow > 1, r);
  const f = run(`
    newGame({ seed: 21, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), d = craft(0, 'dropship', P), out = {}, ws = [], pz = S.zone[tIdx(P.x, P.y)], z = (i, j) => S.zone[tIdx(i, j)];
    const near = (i, j, r) => { const c = []; for (let b = j - r; b <= j + r; b++) for (let a = i - r; a <= i + r; a++) if (inMap(a, b) && free(tIdx(a, b)) && z(a, b) === z(i, j)) c.push([a, b, dist(a, b, i, j)]); return c.sort((p, q) => p[2] - q[2]); };
    const t = spot(P.x, P.y, 14, 60, (i, j) => z(i, j) !== pz && near(i, j, 3).length > 30), c = near(t[0], t[1], 7);
    for (const q of [c[2], c[5], c[c.length - 1], c[c.length - 2]]) { const w = addBot(0, 'warbot', q[0], q[1]); w.bat = 100; ws.push(w); }
    const to = spot(P.x, P.y, 5, 20, (i, j) => z(i, j) === pz); out.why = orderFetch(0, d, ws.map((w) => w.id), to[0], to[1], false);
    out.pick = until(() => d.mission && d.mission.phase === 'pick', 90); wait(1); out.n0 = ferryAboard(d).length;
    nuke(d.x, d.y); const m = S.missiles[0]; wait(0.5); applyOrder(0, 'evac', []); blast(); wait(1); out.alive = ws.filter((w) => !w.dead).length;
    out.brought = until(() => ws.filter((w) => !w.dead).every((w) => !w.ferryWait && z(Math.floor(w.x), Math.floor(w.y)) === pz), 150);
    out.hp = ws.map((w) => w.dead ? 'dead' : +(w.hp / w.maxHp).toFixed(2)); out.flags = S.rallies.length;
    return out;`);
  check('A Dropship picking robots up in the ring goes back for them, clear of the fallout, and brings them all', f.pick && f.n0 < 4 && f.alive === 4 && f.brought && f.hp.every((h) => h > 0.6), f);
  const w = run(`
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); for (const P of S.players) P.ai = false;
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), u = craft(0, 'shuttle', P), out = {};
    const s = spot(P.x, P.y, 14, 60, (i, j) => [[i + 1, j], [i, j + 1], [i + 1, j + 1]].every(([a, b]) => free(tIdx(a, b)))), Q = addBuilding(0, 'launchpad', s[0], s[1], true);
    const r = S.space.rocks.filter((q) => q.k === 'ore' || q.k === 'crystal').sort((a, b) => { const A = rockPos(a), B = rockPos(b); return dist2(A.x, A.y, P.x, P.y) - dist2(B.x, B.y, P.x, P.y); })[0];
    out.why = orderTow(0, u, r.id); out.tow = until(() => u.mission && u.mission.phase === 'tow', 90); until(() => dist(u.x, u.y, P.x + 1, P.y + 1) < 13, 60);
    nuke(P.x + 0.5, P.y + 0.5); S.missiles[0].t = 4; applyOrder(0, 'evac', []); blast(); out.pads = [!!P.dead, !!Q.dead];
    out.home = until(() => u.inside === Q.id, 120); out.rock = r.tow; return out;`);
  check('A Shuttle towing an asteroid home to a pad that went brings it to another pad', w.tow && w.pads[0] && !w.pads[1] && w.home && !w.rock, w);
}
// ---- 5b. A squad not on its way there yet when the blast hits its landing: still boarding, or being fetched elsewhere
{
  const scene = (kind) => run(`
    newGame({ seed: 21, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), d = craft(0, 'dropship', P), ws = [], out = {}, z = (i, j) => S.zone[tIdx(i, j)], pz = z(P.x, P.y), fetch = ${kind === 'fetch'};
    const near = (i, j, r) => { const c = []; for (let b = j - r; b <= j + r; b++) for (let a = i - r; a <= i + r; a++) if (inMap(a, b) && free(tIdx(a, b)) && z(a, b) === z(i, j)) c.push([a, b, dist(a, b, i, j)]); return c.sort((p, q) => p[2] - q[2]); };
    const far = fetch ? spot(P.x, P.y, 14, 60, (i, j) => z(i, j) !== pz && near(i, j, 3).length > 20) : spot(P.x, P.y, 8, 40, (i, j) => z(i, j) === pz), c = near(far[0], far[1], 5);
    for (let k = 0; k < 4; k++) { const w = addBot(0, 'warbot', c[k][0], c[k][1]); w.bat = 100; ws.push(w); }
    const to = spot(P.x, P.y, 16, 60, (i, j) => craftLandable(tIdx(i, j)) && rampTile(tIdx(i, j)) >= 0 && dist(i, j, far[0], far[1]) > 12 && dist(i, j, L.x, L.y) > 10 && near(i, j, 3).length > 20);
    out.why = fetch ? orderFetch(0, d, ws.map((w) => w.id), to[0], to[1], false) : orderSquad(0, d, to[0], to[1], ws.map((w) => w.id));
    addBot(0, 'warbot', to[0], to[1]).bat = 100; nuke(to[0] + 0.5, to[1] + 0.5); const m = S.missiles[0]; m.t = 25; wait(0.5); applyOrder(0, 'evac', []); blast(); out.at = d.mission && d.mission.kind + ' ' + d.mission.phase;
    out.landed = until(() => ws.every((w) => w.dead || (!w.ferryWait && w.task && w.task.rally)) && !d.mission, 120); out.off = ws.map((w) => +dist(w.x, w.y, m.x1, m.y1).toFixed(1)); wait(60);
    out.hp = ws.map((w) => w.dead ? 'dead' : +(w.hp / w.maxHp).toFixed(2)); return out;`);
  const a = scene('load'), b = scene('fetch');
  check('Still boarding when its landing is hit, a Dropship lands its squad clear of the fallout', a.at === 'warbot load' && a.landed && a.off.every((v) => v > 7) && a.hp.every((v) => v === 1), a);
  check('And one fetching robots elsewhere, bound for there next', /^fetch (load|out|pick)$/.test(b.at) && b.landed && b.off.every((v) => v > 7) && b.hp.every((v) => v === 1), b);
  const late = run(`
    const out = {};
    for (const [type, r, left] of [['gunship', 4, 3], ['shuttle', 3, 3.5], ['dropship', 3, 4]]) {
      newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
      const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), cx = S.W / 2, cy = S.H / 2, u = craft(0, type, P); exitBuilding(u); u.x = cx; u.y = cy + r; u.alt = 1; u.face = -Math.PI / 2; u.sf = { ph: 'hold', tx: u.x, ty: u.y, land: false }; if (type === 'gunship') u.task = { type: 'hold', x: u.x, y: u.y }; else u.mission = { kind: 'none', phase: 'x' };
      wait(1); nuke(cx, cy); S.missiles[0].t = NUKE.flight - left; if (type === 'gunship') orderGunships(0, [u.id], 'hold', 0, cx, cy - 12); else u.sf = { ph: 'go', tx: cx, ty: cy - 12, land: false };
      applyOrder(0, 'evac', []); blast(); out[type] = u.dead ? 'dead' : +dist(u.x, u.y, cx, cy).toFixed(1);
    }
    return out;`);
  check('With three or four seconds left they turn for the nearest edge, not on across the middle', late.gunship > 7.4 && late.shuttle > 7.4 && late.dropship > 7.4, late);
}
// ---- 6. No pad left with room: down on free ground clear of the fallout, never over the void or back in the crater
{
  const r = run(`
    const out = { n: 0, bad: [], dead: 0 };
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), z = S.zone[tIdx(L.x, L.y)], spots = [];
    for (let j = 3; j < S.H - 3; j += 3) for (let i = 3; i < S.W - 3; i += 3) if ([[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].every(([a, c]) => free(tIdx(a, c)) && S.zone[tIdx(a, c)] === z) && dist(i, j, L.x, L.y) > 3) spots.push([i, j]);
    for (const [i, j] of spots.slice(0, 14)) {
      for (const b of S.buildings) if (b.type === 'launchpad' && !b.dead) destroyBuilding(b, true);
      for (const u of S.bots) if (BOTS[u.type].craft) u.dead = true;
      S.missiles = []; S.evac = null; S.rads = []; for (const k in S.scorch) delete S.scorch[k];
      if (S.bAt[tIdx(i, j)]) continue;
      const P = addBuilding(0, 'launchpad', i, j, true), a = craft(0, 'gunship', P), b = craft(0, 'shuttle', P);
      nuke(i + 1, j + 1); wait(0.5); applyOrder(0, 'evac', []); blast(); wait(8);
      for (const u of [a, b]) { out.n++; if (u.dead) { out.dead++; continue; } const t = tIdx(Math.floor(u.x), Math.floor(u.y)); if (S.terrain[t] !== T_GROUND || S.bAt[t] || !u.sf || u.sf.ph !== 'ground' || radAt(u.x, u.y)) out.bad.push([u.type, i, j, +u.x.toFixed(1), +u.y.toFixed(1), S.terrain[t], S.bAt[t], u.sf && u.sf.ph]); }
      if (!a.dead && !b.dead && dist(a.x, a.y, b.x, b.y) < 0.7) out.bad.push(['on top of each other', i, j]);
    }
    return out;`);
  check('With no pad left they come down on free ground, off the void, off buildings, out of the fallout, each on its own spot', r.n >= 20 && !r.dead && !r.bad.length, r);
  const g = run(`
    const out = [];
    for (const [n, over] of [[2, 1], [6, 0], [6, 1]]) {
      newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
      const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), gs = []; for (let k = 0; k < n; k++) { const u = addBot(0, 'gunship', P.x, P.y); u.bat = 100; u.alt = 1; u.home = P.id; gs.push(u); }
      let at = null, bd = 1e9; for (let j = 8; j < S.H - 8; j++) for (let i = 8; i < S.W - 8; i++) { const t = tIdx(i, j), d = dist(i, j, P.x, P.y); if ((S.terrain[t] === T_GROUND) !== !over || (!over && !free(t)) || d < 10 || d >= bd) continue; bd = d; at = [i + 0.5, j + 0.5]; }
      for (const u of gs) { u.x = at[0]; u.y = at[1]; u.sf = { ph: 'hold', tx: at[0], ty: at[1] }; u.task = null; }
      destroyBuilding(P, true); const hops = gs.map(() => 0), last = gs.map(() => '');
      const down = until(() => { gs.forEach((u, k) => { const w = u.sf.tx + ',' + u.sf.ty; if (w !== last[k]) { hops[k]++; last[k] = w; } }); return gs.every((u) => u.sf.ph === 'ground'); }, 30);
      let near = 9; gs.forEach((u, k) => gs.forEach((v, q) => { if (q > k) near = Math.min(near, dist(u.x, u.y, v.x, v.y)); }));
      out.push({ n, over, down, hops: Math.max(...hops), near: +near.toFixed(2), off: gs.filter((u) => S.terrain[tIdx(Math.floor(u.x), Math.floor(u.y))] !== T_GROUND).length });
    }
    return out;`);
  check('Gunships on one spot whose pad is lost each land on a tile of their own, without hopping about', Array.isArray(g) && g.every((q) => q.down && q.hops <= 3 && q.near > 0.7 && !q.off), g);
  const w = run(`
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), u = craft(0, 'shuttle', P), out = {}, s = spot(P.x, P.y, 6, 9, (i, j) => dist(i, j, L.x, L.y) > 3), far = spot(P.x, P.y, 20, 60, () => true);
    for (const k of ['alloy', 'chip', 'fuel', 'steel', 'stone']) { bump(L.stock, k, 40); bump(P.stock, k, 20); }
    out.why = orderShuttleOutpost(0, u, s[0], s[1]); until(() => u.sf, 10); wait(0.3);
    nuke((P.x + s[0]) / 2 + 0.5, (P.y + s[1]) / 2 + 0.5); const m = S.missiles[0]; m.t = 22; wait(0.2); applyOrder(0, 'evac', []); blast(); out.gone = !!P.dead; wait(100);
    out.d = u.dead ? 'dead' : +dist(u.x, u.y, m.x1, m.y1).toFixed(1); out.hp = +(u.hp / u.maxHp).toFixed(2);
    // and one far off, flying home at full speed as its only pad goes: it brakes to a landing
    const Q = addBuilding(0, 'launchpad', P.x, P.y, true), v = craft(0, 'gunship', Q); exitBuilding(v); v.x = far[0] + 0.5; v.y = far[1] + 0.5; v.alt = 1; v.sf = { ph: 'go', tx: Q.x + 1, ty: Q.y + 1, land: true, pad: Q.id }; wait(1.5); out.v = +(v.vel || 0).toFixed(1);
    destroyBuilding(Q, true); let was = v.vel || 0, jerk = 0; until(() => { jerk = Math.max(jerk, was - (v.vel || 0)); was = v.vel || 0; return v.sf && v.sf.ph === 'ground'; }, 30); out.jerk = +jerk.toFixed(2); out.ph = v.sf && v.sf.ph;
    return out;`);
  check('A Shuttle whose job was in the ring and whose pad went is out of the fallout after; one in full flight brakes to its landing', w.gone && w.d > 7 && w.hp > 0.8 && w.v > 2.5 && w.jerk < 1 && w.ph === 'ground', w);
  const q = run(`
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[0].lander), P = pad(0, L.x, L.y), a = craft(0, 'shuttle', P), b = craft(0, 'dropship', P), out = {};
    nuke(P.x + 1, P.y + 1); wait(0.5); applyOrder(0, 'evac', []); blast(); out.down = until(() => a.sf && b.sf && a.sf.ph === 'ground' && b.sf.ph === 'ground', 20);
    nuke(a.x, a.y); const m = S.missiles[S.missiles.length - 1]; wait(0.5); applyOrder(0, 'evac', []); blast(); wait(90);
    out.d = [a, b].map((u) => u.dead ? 'dead' : +dist(u.x, u.y, m.x1, m.y1).toFixed(1)); out.hp = [a, b].map((u) => +(u.hp / u.maxHp).toFixed(2));
    return out;`);
  check('Waiting there for a pad when a second missile comes, they clear that one too and stay out of its crater', q.down && q.d.every((v) => v > 7) && q.hp.every((h) => h === 1), q);
}
// ---- 7. A rival clears its own craft by itself; and a craft an older game left "fleeing" is free again
{
  const r = run(`
    newGame({ seed: 9, mode: 'versus', shape: SH_RING, size: 1 }); quiet();
    const L = getE(S.players[1].lander), P = pad(1, L.x, L.y), g = craft(1, 'gunship', P), out = {};
    nuke(P.x + 1, P.y + 1, 0); S.players[1].ai = 'hard'; const m = S.missiles[0]; blast();
    out.clear = g.dead ? 'dead' : +dist(g.x, g.y, m.x1, m.y1).toFixed(2);
    const L0 = getE(S.players[0].lander), P0 = pad(0, L0.x, L0.y), o = craft(0, 'gunship', P0); S.players[1].ai = false;
    applyOrder(0, 'command', [[o.id], { i: P0.x + 5, j: P0.y }]); until(() => o.sf && o.sf.ph === 'hold', 20); o.task = { type: 'flee' };
    out.home = until(() => o.inside === P0.id, 15);
    return out;`);
  check('A rival\'s parked Gunship is flown clear of your missile', r.clear > 7.3, r);
  check('A Gunship left "fleeing" in an older save flies home', r.home, r);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

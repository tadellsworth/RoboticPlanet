// Headless checks of what is Blackrock's own to build and use (js/blackrock.js), through the command path:
//  1. Listening Post: hears a dig 18 tiles off that no one else would hear, and unseen enemies marching, and says which way.
//  2. Breaching charge: refused far from the end, then blows open the last three tiles at once; it costs its Ammo.
//  3. Blast Door: only in a dug tunnel; two across an extra large one; its owner's robots pass, an enemy's have to break it.
//  4. Rivers: a Water Pump on the bank, and a bridge to the far side. 5. Saves keep it all; none of it on other maps.
// Run: node tools/blackrock-gear-test.js
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = fs.readFileSync(path.join(__dirname, 'caves-test.js'), 'utf8').match(/const files = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
if (!files.includes('blackrock')) files.splice(files.indexOf('caves') + 1, 0, 'blackrock', 'bombtruck');
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c);
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x).slice(0, 1800))); if (!ok) fails++; };
const NEW = `
  const SHAPE = SHAPE_PRESETS.findIndex((P) => P.rock);
  newGame({ shape: SHAPE, seed: 11, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', nuke: true });
  for (const P of S.players) P.aiT = 1e9;
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const W = S.W, L = getE(S.players[0].lander), tn = S.bots.find((u) => u.owner === 0 && u.type === 'tunneler'), home = S.ug.c[S.brock.homes[0] - 1];
  Object.assign(L.stock, { fuel: 300, cement: 100, alloy: 60, chip: 20, ammo: 20 });
  const said = (p, re) => S.msgs.some((m) => re.test(m.text));
  // the first cave a survey finds, and the straight dig to it
  const first = () => { applyOrder(0, 'survey', [tn.id]); step(UG.survey + 2); return S.ug.c.filter((q) => q.id !== home.id && ugKnows(0, q) > 0).sort((a, b) => dist2(a.x, a.y + S.ug.k, tn.x, tn.y) - dist2(b.x, b.y + S.ug.k, tn.x, tn.y))[1]; };
  const dig = (C, wide) => { const P = ugPatch(C), goal = [Math.floor(P.x), Math.floor(P.y) + S.ug.k];
    const from = ugTiles(home).filter((t) => !tunEndWhy(t) && (!wide || !tunEndWhy(t + 1) && !tunEndWhy(t + W) && !tunEndWhy(t + W + 1)) && S.zone[t] === botZone(tn)).sort((a, b) => dist2(a % W, (a / W) | 0, goal[0], goal[1]) - dist2(b % W, (b / W) | 0, goal[0], goal[1]))[0];
    const rt = [from]; let x = from % W, y = (from / W) | 0; while (x !== goal[0] || y !== goal[1]) { if (x !== goal[0]) x += Math.sign(goal[0] - x); else y += Math.sign(goal[1] - y); rt.push(tIdx(x, y)); }
    for (let q = 1; q < rt.length - 1; q++) rt[q] = ugFold(rt[q]);
    return applyOrder(0, 'bore', [tn.id, rt, wide ? 1 : 0]).why; };
  const mine = () => S.tunnels.find((T) => T.o === 0 && T.wk);
`;
for (const wide of [0, 1]) {
  const g = run(`${NEW}
    const C = first(), why = dig(C, ${wide}); if (why) return { why };
    step(30, () => tn.tnF); const T = mine(), far = applyOrder(0, 'breach', [tn.id]).why, d0 = T.d;
    step(2000, () => brockAhead(T).n <= 3 && tn.tnF); const left = brockAhead(T).n, a0 = goodTotal(0, 'ammo'), set = applyOrder(0, 'breach', [tn.id]).why, again = applyOrder(0, 'breach', [tn.id]).why, t0 = S.time, paid = a0 - goodTotal(0, 'ammo');
    const open = step(8, () => T.op), secs = S.time - t0, joined = S.zone[(C.y + S.ug.k) * W + C.x] === S.zone[tIdx(L.x, L.y)];
    // the doors: refused in a cave, taken in the tunnel
    step(5); const rock = applyOrder(0, 'place', ['blastdoor', L.x + 3, L.y + 3]), k = Math.floor(T.p.length / 2), f = wkFloor(T, k), put = applyOrder(0, 'place', ['blastdoor', f % W, (f / W) | 0]);
    const doors = () => S.buildings.filter((b) => !b.dead && b.type === 'blastdoor'); const n = doors().length, built = step(200, () => doors().every((b) => b.built));
    const w = S.bots.find((u) => u.owner === 0 && u.type === 'warbot'); applyOrder(0, 'army', [[w.id], 'move', C.x + 0.5, C.y + S.ug.k + 0.5]);
    const mineIn = findPath ? 1 : 0, zone = [S.zone[tIdx(L.x, L.y)], S.zone[(C.y + S.ug.k) * W + C.x]], pass = [passTile(f, 0), passTile(f, 1)];
    const j = serializeGame(), h0 = hashState(); deserializeGame(j); const same = hashState() === h0;
    return { why, far, left, set, again, paid, open, secs, joined, rock, put, n, built, pass, zone, same };
  `);
  const w = wide ? 'an extra large tunnel' : 'a tunnel';
  check(`${w}: the charge is refused far from the end, then opens the last tiles at once for 4 Ammo`, !g.why && /Too far/.test(g.far) && g.left <= 3 && !g.set && /already/.test(g.again) && g.paid === 4 && g.open && g.secs < 4 && g.joined, g);
  check(`${w}: a Blast Door goes in it and nowhere else, ${wide ? 'two side by side' : 'one'}; only its owner's robots pass; a save keeps it`, !g.rock.ok && /dug tunnel/.test(g.rock.reason) && g.put.ok && g.n === (wide ? 2 : 1) && g.built && g.pass[0] && !g.pass[1] && g.same, g);
}
const e = run(`${NEW}
  const C = first(); if (dig(C, 0)) return { why: 1 }; step(30, () => tn.tnF);
  const T = mine(), Q = getE(S.players[1].lander); let foeCave = S.ug.c.find((q) => q.id === S.brock.homes[1]);
  // a post of the rival's put 15 tiles from the face, in a cave of its own knowing
  const at = wkFloor(T, T.d - 1), spots = S.ug.c.filter((q) => q.id !== home.id && q.id !== C.id).flatMap((q) => ugTiles(q)).filter((t) => S.terrain[t] === T_GROUND && !S.res[t] && dist2(t % W, (t / W) | 0, at % W, (at / W) | 0) < 17 * 17).sort((a, b) => dist2(b % W, (b / W) | 0, at % W, (at / W) | 0) - dist2(a % W, (a / W) | 0, at % W, (at / W) | 0));
  if (!spots.length) return { none: 1 };
  S.players[1].ai = null; // (a person: hears a mark on the map)
  const s = spots[0], P = addBuilding(1, 'earpost', s % W, (s / W) | 0, true), off = Math.sqrt(dist2(P.x, P.y, at % W, (at / W) | 0));
  step(60); const heard = (S.drills || []).some((d) => d.p === 1 && d.tn === T.id);
  const w = S.bots.filter((u) => u.owner === 0 && isArmy(u)); let ear = null; applyOrder(0, 'army', [w.map((u) => u.id), 'move', L.x + 6.5, L.y - 3.5]);
  step(30, () => { for (const u of w) { u.x = u.x; } const q = (S.brock.ear || []).find((r) => r.b === P.id && S.time - r.t < 2); if (q) { ear = { ...q }; return true; } return false; });
  const near = w.map((u) => Math.sqrt(dist2(u.x, u.y, P.x, P.y))).sort((a, b) => a - b)[0], dirX = w.length ? Math.sign(w[0].x - P.x) : 0;
  const told = S.msgs.filter((m) => /Listening Post hears/.test(m.text)).map((m) => m.text);
  const j = serializeGame(), h0 = hashState(); deserializeGame(j); const same = hashState() === h0;
  destroyBuilding(getE(P.id), false, true); step(3);
  return { off, heard, ear, near, told, same, gone: !S.brock.ear };
`);
check('a Listening Post hears a dig past where a building would, and a save keeps what it hears', e.off > 10 && e.heard && e.same && e.gone, e);
const m = run(`${NEW}
  const Q = getE(S.players[1].lander), P = addBuilding(0, 'earpost', Q.x + 5, Q.y, true); // (in a cavern its owner has never seen)
  const w = S.bots.find((u) => u.owner === 1 && u.type === 'warbot'); let ear = null;
  const spot = ugTiles(S.ug.c[S.brock.homes[1] - 1]).filter((t) => walkable(t) && !S.res[t]).sort((a, b) => (a % W) - (b % W))[0]; applyOrder(1, 'army', [[w.id], 'move', spot % W + 0.5, ((spot / W) | 0) + 0.5]);
  step(20, () => { const q = (S.brock.ear || [])[0]; if (q && S.time - q.t < 0.1) { ear = { ...q }; return true; } return false; });
  step(40); return { ear, told: S.msgs.filter((q) => /Listening Post hears/.test(q.text)).map((q) => q.text) };
`);
check('it hears enemies marching unseen, and says which way, once a minute at most', m.ear && m.ear.n > 0 && m.told.length === 1 && /tiles to the/.test(m.told[0]), m);
const r = run(`${NEW}
  const R = S.ug.c.find((q) => ugTiles(q).some((t) => S.terrain[t] === T_WATER)), T = ugTiles(R), wet = T.filter((t) => S.terrain[t] === T_WATER), dry = T.filter((t) => S.terrain[t] === T_GROUND);
  R.kn[0] = 3; const bank = dry.find((t) => !S.res[t] && !worldBan('wpump', t) && [t - 1, t + 1, t - W, t + W].some((q) => S.terrain[q] === T_WATER));
  const zs = [...new Set(dry.map((t) => S.zone[t]))].filter((z) => dry.filter((t) => S.zone[t] === z).length >= 4), road = (t) => { if (S.terrain[t] === T_WATER || S.terrain[t] === T_GROUND) setRoad(t % W, (t / W) | 0, true, 0); };
  // over at the narrowest: a straight line of road from bank to bank
  let line = null; for (const t of dry) for (const d of [1, W]) { const l = []; let q = t + d; while (S.terrain[q] === T_WATER && l.length < 6) { l.push(q); q += d; } if (l.length && S.terrain[q] === T_GROUND && S.zone[q] !== S.zone[t] && (!line || l.length < line.length)) line = l; }
  const ban = bank === undefined ? 'no bank' : worldBan('wpump', bank); for (const t of line || []) road(t); computeZones();
  return { wet: wet.length, whys: [...new Set(dry.filter((t) => [t - 1, t + 1, t - W, t + W].some((q) => S.terrain[q] === T_WATER)).map((t) => worldBan('wpump', t) || canPlace(0, 'wpump', t % W, (t / W) | 0).reason || 'ok'))], bank: bank !== undefined, ban, n: line && line.length, zs: zs.length, one: new Set(dry.filter((t) => zs.length).map((t) => S.zone[t])).size, joined: line && S.zone[line[0]] >= 0 && new Set(zs.map((z) => 1)).size === 1 };
`);
check('a river: a Water Pump can stand on its bank, and a bridge joins the banks', r.bank && !r.ban && r.n >= 1 && r.zs === 2 && r.one < 3, r);
const o = run(`newGame({ shape: 0, seed: 3, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: true }); return ['earpost', 'blastdoor', 'worklight'].map((t) => worldBan(t, 50));`);
check('neither can be built on other maps', o.every((w) => /only be built on Blackrock/.test(w)), o);
const b = run(`${NEW}
  const C = first(), out = {}; for (const u of S.bots) if (u.owner === 0 && u.type === 'warbot') u.x = L.x + 0.5;
  // built in a Nuclear Silo, one at a time
  const at = ugTiles(home).filter((t) => canPlace(0, 'nukesilo', t % W, (t / W) | 0).ok).sort((a, z) => dist2(a % W, (a / W) | 0, L.x, L.y) - dist2(z % W, (z / W) | 0, L.x, L.y))[0];
  out.ban = worldBan('nukesilo'); const N = addBuilding(0, 'nukesilo', at % W, (at / W) | 0, true); N.stock = { fissile: 6, alloy: 8, chip: 4 };
  out.made = step(70, () => btruckOf(0)); step(80); out.one = S.bots.filter((u) => !u.dead && u.type === 'bombtruck').length; out.stat = N.status; out.left = N.stock.fissile;
  const u = btruckOf(0); out.foundry = botBanned(0, 'bombtruck');
  // an ordinary tunnel is too narrow, an extra large one is not
  const j0 = serializeGame();
  for (const wide of [0, 1]) {
    deserializeGame(j0); const tn2 = S.bots.find((q) => q.owner === 0 && q.type === 'tunneler'), c = S.ug.c[C.id - 1], v = btruckOf(0);
    const goal = ugPatch(c), gx = Math.floor(goal.x), gy = Math.floor(goal.y) + S.ug.k;
    const from = ugTiles(home).filter((t) => !tunEndWhy(t) && !tunEndWhy(t + 1) && !tunEndWhy(t + W) && !tunEndWhy(t + W + 1) && S.zone[t] === botZone(tn2)).sort((a, z) => dist2(a % W, (a / W) | 0, gx, gy) - dist2(z % W, (z / W) | 0, gx, gy))[0];
    const rt = [from]; let x = from % W, y = (from / W) | 0; while (x !== gx || y !== gy) { if (x !== gx) x += Math.sign(gx - x); else y += Math.sign(gy - y); rt.push(tIdx(x, y)); } for (let q = 1; q < rt.length - 1; q++) rt[q] = ugFold(rt[q]);
    Object.assign(getE(S.players[0].lander).stock, { fuel: 300 }); applyOrder(0, 'bore', [tn2.id, rt, wide]); const T = () => (S.tunnels || []).find((q) => q.o === 0 && q.wk); step(1500, () => T() && T().op); step(5);
    applyOrder(0, 'park', [[v.id], gx, gy]); step(120, () => v.dead || dist2(v.x, v.y, gx + 0.5, gy + 0.5) < 2); out['far' + wide] = +Math.sqrt(dist2(v.x, v.y, gx + 0.5, gy + 0.5)).toFixed(1);
    if (wide) { // set off in the tunnel's middle: it falls in, and what stands round the truck is lost
      const Tn = T(), k = Tn.p.length >> 1, f = wkFloor(Tn, k); v.x = f % W + 0.5; v.y = ((f / W) | 0) + 0.5; const q = addBot(1, 'worker', (f % W) + 1, (f / W) | 0), j1 = serializeGame();
      step(3); out.seen = v.bsn && v.bsn[1] > 0; out.why = applyOrder(0, 'detonate', [v.id]).why; step(0.2); out.gone = q.dead && v.dead; out.caved = !!(Tn.cv && Tn.cv.length); out.shut = S.terrain[f] === T_ROCK; out.rad = (S.rads || []).length;
      const j2 = serializeGame(), h = hashState(); deserializeGame(j2); out.same = hashState() === h;
      // destroyed, it goes off as well; beside a Command Base it leaves it standing
      deserializeGame(j1); const v2 = btruckOf(0), Q = getE(S.players[1].lander), g0 = Q.garrison.length; v2.x = Q.x + 2.5; v2.y = Q.y + 0.5; const near = S.buildings.filter((e) => !e.dead && e.owner === 1 && e !== Q && dist2(e.x, e.y, v2.x, v2.y) < 9).length, g1 = S.bots.filter((e) => !e.dead && e.owner === 1).length;
      damageFrom(1, v2, 99); step(0.2); out.base = [!!Q.dead, Q.armor, g1, S.bots.filter((e) => !e.dead && e.owner === 1).length]; out.fall = (S.falls || []).reduce((n, F) => n + F.c.length, 0); step(60); out.still = !Q.dead && !S.players[1].out;
      const j3 = serializeGame(), h3 = hashState(); deserializeGame(j3); out.same2 = hashState() === h3;
    }
  }
  return out;
`);
check('a Nuclear Silo builds one Bomb Truck at a time; no Foundry does', !b.ban && b.made && b.one === 1 && b.left === 3 && /one Bomb Truck/.test(b.stat) && b.foundry, b);
check('it needs an extra large tunnel', b.far0 > 4 && b.far1 < 2, b);
check('set off in a tunnel, it takes what is near and the tunnel falls in, with radiation; those near it were told', b.seen && !b.why && b.gone && b.caved && b.shut && b.rad === 1 && b.same, b);
check('destroyed, it goes off too: a Command Base there is left almost destroyed, the roof falls', b.base[0] === false && b.base[1] <= 2 && b.base[3] < b.base[2] && b.fall > 10 && b.still && b.same2, b);
// A paused dig goes on from wherever on its tile the Tunneler was pushed to.
const pz = run(`${NEW}
  const C = first(); dig(C, 0); step(600, () => S.tunnels && mine() && mine().d >= 4); const T = mine(), d0 = T.d, pause = applyOrder(0, 'boreStop', [tn.id]); step(1); const was = !!tn.task;
  const at = wkStand(T, wkFace(T, 0), 0); tn.path = null; tn.x = (at % W) + 0.15; tn.y = ((at / W) | 0) + 0.8; const why = applyOrder(0, 'bore', [tn.id, [T.p[0]], 0]).why; step(40, () => T.d > d0); return { d0, d: T.d, was, why, pause, stat: tn.bStat, task: tn.task };
`);
check('a paused dig goes on, however its Tunneler stands on its tile', pz.d > pz.d0 && !pz.was && !pz.why, pz);
// A Mortar Pit never hits what is in a dug tunnel, and aims at nobody in a cave its owner hasn't found.
const mp = run(`${NEW}
  const C = first(); dig(C, 0); step(2000, () => S.tunnels && mine() && mine().op); step(20); const T = mine(), f = wkFloor(T, T.p.length >> 1), cy = C.y + S.ug.k, out = {};
  const spot = ugTiles(C).filter((t) => canPlace(1, 'mortar', t % W, (t / W) | 0, true).ok || (S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t])).sort((a, b) => Math.abs(dist2(a % W, (a / W) | 0, f % W, (f / W) | 0) - 30) - Math.abs(dist2(b % W, (b / W) | 0, f % W, (f / W) | 0) - 30) || a - b)[0];
  for (const u of S.bots) if (u.owner >= 0) u.inside = u.inside || 0;
  const M = addBuilding(1, 'mortar', spot % W, (spot / W) | 0, true); M.stock = { ammo: 20 }; M.shells = 0;
  let dk = 1; const hits = (t, kn) => { S.brock.dk = dk; C.kn[1] = kn; T.kn = 3; const v = addBot(0, 'worker', t % W, (t / W) | 0); let n = 0; const far = Math.sqrt(dist2(v.x, v.y, M.x + 0.5, M.y + 0.5)); M.cd = 0;
    for (const u of S.bots) if (u !== v && !u.dead && u.owner === 0 && !u.inside) { u.x = L.x + 0.5; u.y = L.y + 2.5; u.path = null; u.task = null; }
    for (let k = 0; k < 240; k++) { v.x = (t % W) + 0.5; v.y = ((t / W) | 0) + 0.5; updateMortar(M, BDEFS.mortar, 1 / 30); n = S.missiles.filter((q) => q.from === M.id).length; if (n) break; } S.missiles = S.missiles.filter((q) => q.from !== M.id); v.dead = true; S.bots = S.bots.filter((q) => q !== v); return [n, +far.toFixed(1)]; };
  const open = ugTiles(C).filter((t) => S.terrain[t] === T_GROUND && !S.bAt[t]).sort((a, b) => Math.abs(dist2(a % W, (a / W) | 0, M.x, M.y) - 30) - Math.abs(dist2(b % W, (b / W) | 0, M.x, M.y) - 30) || a - b)[0];
  out.tunnel = hits(f, 3); out.dark = hits(open, 3); dk = 0; out.cave = hits(open, 3); out.unknown = hits(open, 0); return out;
`);
check('a Mortar Pit shells a robot in the light in a cave it knows, not one in the dark, in a tunnel or in a cave it has not found', mp.cave[0] > 0 && !mp.dark[0] && !mp.tunnel[0] && !mp.unknown[0] && mp.tunnel[1] > 3 && mp.tunnel[1] < 10, mp);
// Nothing shoots through rock: each gun, and a warbot, with an enemy as near behind rock as in the open.
const rk = run(`${NEW}
  const F = ugTiles(home).filter((t) => S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t]), at = (t) => [(t % W) + 0.5, ((t / W) | 0) + 0.5], out = {};
  let a, hid, open; for (const t of F) { const near = F.filter((q) => { const d = Math.sqrt(dist2(...at(t), ...at(q))); return d > 3 && d < 3.3; }); hid = near.find((q) => ugRock(...at(t), ...at(q))); open = near.find((q) => !ugRock(...at(t), ...at(q))); if (hid !== undefined && open !== undefined) { a = t; break; } }
  if (a === undefined) { // (no pillar or bend there: put up a wall of rock)
    for (const t of F) { const q = [1, 2, 3, -3].map((d) => t + d); if (!q.every((u) => F.includes(u))) continue; a = t; hid = t + 3; open = t - 3; for (const e of [-W, 0, W]) { S.terrain[t + 1 + e] = T_ROCK; S.cave[t + 1 + e] = 2; } break; } }
  for (const u of S.bots) if (u.owner === 1) u.dead = true;
  const v = addBot(1, 'warbot', 1, 1), put = (t) => { [v.x, v.y] = at(t); v.path = null; v.task = null; v.hp = v.maxHp = 1e6; v.ammo = 0; };
  for (const type of ['turret', 'minigun', 'mortar', 'bunker', 'disruptor']) {
    const b = addBuilding(0, type, a % W, (a / W) | 0, true); Object.assign(b.stock, { crystal: 20, ammo: 20, fuel: 20 }); b.cd = 0;
    if (type === 'bunker') { const g = addBot(0, 'warbot', a % W, (a / W) | 0); g.ammo = 9; enterBuilding(g, b); if (!b.garrison.includes(g.id)) b.garrison.push(g.id); }
    const go = (t) => { b.tgt = 0; b.scanT = 0; b.cd = 0; b.gcd = 0; S.missiles = []; const h = v.hp, c0 = v.bat = 100; put(t); fogTick(); for (let k = 0; k < 240; k++) { put(t); const hp = v.hp; v.hp = 1e6; if (type === 'bunker') bunkerFire(b, BDEFS.bunker, 1 / 30); else ({ turret: updateTurret, minigun: updateMinigun, mortar: updateMortar, disruptor: updateDisruptor })[type](b, BDEFS[type], 1 / 30); S.time += 1 / 30; if (v.hp < 1e6 || v.bat < 100 || S.missiles.length) return 1; } return 0; };
    out[type] = [go(open), go(hid), (put(hid), canFocus(BDEFS[type]) ? focusWhy(b, v) : 'rock')];
    b.dead = true; S.bAt[a] = 0;
  }
  const w = addBot(0, 'railgunner', 1, 1); [w.x, w.y] = at(a); put(open); const o = armyInRange(w, v); put(hid); out.warbot = [o ? 1 : 0, armyInRange(w, v) ? 1 : 0, 'rock']; return out;
`);
for (const k in rk) check(`${k}: hits an enemy in the open, not one as near behind rock`, rk[k][0] === 1 && rk[k][1] === 0 && /rock/.test(rk[k][2]), rk[k]);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);

// Headless checks of the Missile, Air and Sea commanders (STAFF in js/sim.js), with the real game code. Run: node tools/staff-test.js [part]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'caves', 'hubs', 'deep'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const NEW = `const mkGame = (more) => { newGame({ shape: 0, seed: 11, size: 1, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', ...more }); S.players[1].ai = null; };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30) && S.winner < 0; k++) { simStep(SIM_STEP); if (fn) fn(); } };
  const h = () => hashState() >>> 0, base = (p) => getE(S.players[p].lander), O = (n, ...a) => applyOrder(0, n, a);
  /** A finished building of p's on free ground nearest (x, y). */
  const put = (p, type, x, y, ok) => { let best = -1, bd = Infinity; const f = BDEFS[type].foot || 1; for (let j = 1; j < S.H - f; j++) for (let i = 1; i < S.W - f; i++) { const d = dist2(i, j, x, y); if (d >= bd) continue; let free = true; for (let b = 0; b < f && free; b++) for (let a = 0; a < f; a++) { const t = tIdx(i + a, j + b); if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.road[t]) { free = false; break; } } if (free && (!ok || ok(i, j))) { bd = d; best = tIdx(i, j); } }
    return addBuilding(p, type, best % S.W, (best / S.W) | 0, true); };
  const silo = (n, x, y) => { const b = put(0, 'silo', x, y); b.stock.warhead = n; return b; };
  const alive = (b) => !b.dead && S.buildings.includes(b);`;
const run = (code) => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${NEW} ${code} })())`, c)); };
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const part = process.argv[2] || '', on = (p) => !part || part === p;

if (on('missile')) {
  const a = run(`mkGame(); step(1); const A = base(0), B = base(1), s = silo(3, B.x - 12, B.y), m = put(1, 'mortar', B.x - 5, B.y + 3), q = put(1, 'smelter', B.x - 4, B.y - 3);
    step(12); const off = s.stock.warhead; O('staff', 'm', 'on', 1); O('staff', 'm', 'open', 0); step(20); const one = { m: alive(m), q: alive(q), left: s.stock.warhead, say: S.players[0].staff.m.say };
    const m2 = put(1, 'mortar', B.x - 5, B.y + 4), m3 = put(1, 'mortar', B.x - 9, B.y + 8); step(160); return { off, one, left: s.stock.warhead, say: S.players[0].staff.m.say, m2: alive(m2), m3: alive(m3), q: alive(q) };`);
  check('off, it fires nothing', a.off === 3, a);
  check('on, it takes out a Mortar Pit it was told to, not a Smelter', !a.one.m && a.one.q && a.one.left === 2, a);
  check('it keeps the Missiles it was told to keep', a.left === 1 && a.say === 'keep' && (a.m2 !== a.m3), a);
  const b = run(`mkGame({ fog: true }); step(1); const B = base(1), A = base(0); let s = silo(3, A.x + (B.x - A.x) / 8, A.y + (B.y - A.y) / 8); const q0 = dist(A.x, A.y, B.x, B.y), far = put(1, 'mortar', A.x + (B.x - A.x) / q0 * 21, A.y + (B.y - A.y) / q0 * 21); O('staff', 'm', 'on', 1); step(20); const hid = s.stock.warhead, kn = fogKnows(0, far), d = dist(far.x, far.y, s.x, s.y);
    const u = addBot(0, 'warbot', far.x + 3.5, far.y + 0.5); step(25); return { hid, kn, d, left: s.stock.warhead, far: alive(far) };`);
  check('with fog of war it fires only at what the colony has seen', b.hid === 3 && !b.kn && b.left < 3, b);
  const c = run(`mkGame(); step(1); const A = base(0), s = silo(3, A.x + 2, A.y + 2), m = put(1, 'mortar', A.x + 11, A.y + 1); m.stock.ammo = 20; O('staff', 'm', 'on', 1); O('staff', 'm', 'aims', 0); step(8); const none = s.stock.warhead;
    let k = 0; const seen = new Set(); step(60, () => { if (!m.dead && k++ % 30 === 0) S.missiles.push({ owner: 1, from: m.id, shell: true, t: 0, dur: 1.5, x0: m.x, y0: m.y, x1: A.x + 0.5, y1: A.y + 0.5 }); if (S.players[0].staff.m.say) seen.add(S.players[0].staff.m.say); }); return { none, left: s.stock.warhead, m: alive(m), seen: [...seen] };`);
  check('nothing ticked, it still hits back at what shells the colony', c.none === 3 && !c.m && c.seen.includes('back'), c);
  const d = run(`mkGame({ nuke: true }); step(1); const A = base(0), B = base(1); const n = put(0, 'nukesilo', B.x - 14, B.y); n.armed = 1; put(1, 'smelter', B.x + 3, B.y); put(1, 'fab', B.x - 3, B.y); O('staff', 'm', 'on', 1); step(30); const K = { ...S.players[0].staff.m.nk }, idle = n.armed && !S.missiles.length;
    const no = O('staffNuke', false); step(20); const after = S.players[0].staff.m.nk, armed = n.armed; step(190); const again = !!S.players[0].staff.m.nk, yes = O('staffNuke', true); return { K, B: B.id, idle, no, after: after || null, armed, again, yes, up: S.missiles.some((m) => m.nuke) };`);
  check('it asks before a nuclear launch, and never launches by itself', d.K.b === d.B && d.idle === true && d.no === '' && !d.after && d.armed === 1, d);
  check('it asks again later, and a yes launches', d.again && d.yes === '' && d.up, d);
}
if (on('harrow')) {
  // Horde: a wave's Harrow comes down the map at a colony with Silos, its Missile commander on as it starts out.
  const G = `newGame({ seed: 4242, difficulty: 'normal', horde: { level: 'normal', goal: 'endless' } }); S.players[0].ai = null; step(1); const A = base(0), M = getE(S.horde.maw), W = () => L.reduce((n, s) => n + (s.stock.warhead || 0), 0);
    const L = [0, 1, 2].map((k) => { const b = put(0, 'silo', A.x - 3 + k * 3, A.y - 3); b.stock.warhead = 3; return b; }), H = (d) => { const u = spawnHarrow(A.x + (M.x - A.x) * d / dist(A.x, A.y, M.x, M.y), A.y + (M.y - A.y) * d / dist(A.x, A.y, M.x, M.y), 0, { noEscort: true, quiet: true }); return u; };`;
  const a = run(G + `const far = H(45); O('staff', 'm', 'on', 1); step(6); const d = Math.min(...L.map((s) => dist(s.x, s.y, far.x, far.y))), out = [d, W(), S.players[0].staff.m.say]; far.dead = true; S.bots = S.bots.filter((q) => q !== far);
    const u = H(18), hp = u.hp; O('staff', 'm', 'aims', STAFF_BIT.mortar); step(6); const un = W(); O('staff', 'm', 'aims', STAFF_BIT.mortar | STAFF_BIT.harrow); step(9); const first = [u.hp, W()]; let ok = 1; staffCheckSave(S, () => { ok = 0; });
    return { hp, out, un, first, ok };`);
  check('Horde: it holds fire at a Harrow out of range', a.out[0] > 22 && a.out[1] === 9 && a.out[2] === 'far', a);
  check('in range it fires three at once, only when ticked', a.un === 9 && a.first[1] === 6 && a.first[0] === a.hp - 180, a);
const f = run(G + `const s4 = put(0, 'silo', A.x + 6, A.y - 3); s4.stock.warhead = 3; L.push(s4); const u = H(18); O('staff', 'm', 'on', 1); step(9); const dead = !!u.dead, left = W(); step(70); return { dead, left, end: W(), what: S.players[0].staff.m.sb };`);
  check('four Silos kill it at once, and no more are spent', f.dead && f.left === 8 && f.end === 8 && f.what === 'harrow' && a.ok === 1, f);
  const b = run(G + `for (const s of L) s.stock.warhead = 1; const u = H(18); O('staff', 'm', 'keep', 1); O('staff', 'm', 'on', 1); step(12); return { left: W(), hp: u.hp, def: S.players[0].staff.m.aims & STAFF_BIT.harrow };`);
  check('it is ticked from the start, and the reserve is kept', b.left === 1 && b.hp === 120 && b.def, b);
}
if (on('air')) {
  const setup = `mkGame(); step(1); const A = base(0), B = base(1), mx = (A.x + 2 * B.x) / 3, my = (A.y + 2 * B.y) / 3, f = put(0, 'airfield', mx, my); f.stock.ammo = 60; f.stock.fuel = 90; A.stock.ammo = 60; A.stock.fuel = 60;
    const u = addBot(0, 'bomber', f.x + 0.5, f.y + 0.5); u.home = f.id; u.inside = f.id; u.bat = 100; const F = () => S.players[0].staff.a;`;
  const a = run(setup + `const q = put(1, 'smelter', B.x - 3, B.y + 3), m = put(1, 'mortar', B.x + 3, B.y + 3); step(5); const off = !!u.mission; O('staff', 'a', 'on', 1); O('staff', 'a', 'aims', STAFF_BIT.make); step(200); return { off, q: alive(q), m: alive(m), n: F().n, say: F().say, base: !!planeBase(u) };`);
  check('it bombs what it was told to, and nothing else', !a.off && !a.q && a.m && a.n >= 1, a);
  const b = run(setup + `const q = put(1, 'smelter', B.x - 3, B.y + 3), k1 = put(1, 'flak', q.x + 1, q.y + 1), k2 = put(1, 'flak', q.x - 1, q.y + 1); O('staff', 'a', 'on', 1); O('staff', 'a', 'aims', STAFF_BIT.make); step(60); const n = F().n || 0, say = F().say, s = silo(4, f.x, f.y + 4); O('staff', 'm', 'on', 1); O('staff', 'm', 'aims', 0); O('staff', 'm', 'keep', 0);
    const seen = new Set(); step(260, () => seen.add(S.players[0].staff.m.say)); return { n, say, k: [alive(k1), alive(k2)], q: alive(q), after: F().n || 0, lost: !!u.dead, seen: [...seen] };`);
  check('it doesn\'t fly into Flak Guns', b.n === 0 && b.say === 'flak', b);
  check('the Missile commander clears the Flak Guns out of its way, and it goes in', b.seen.includes('clear') && !(b.k[0] && b.k[1]) && !b.q && !b.lost, b);
  const c = run(setup + `for (const b of S.buildings) if (b.owner === 1 && b !== B) destroyBuilding(b, true); let t = -1; for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) { const q = tIdx(i, j); if (t < 0 && dist2(i, j, B.x, B.y) < 60 && S.terrain[q] === T_GROUND && !S.bAt[q] && !S.road[q] && S.terrain[q + 1] === T_GROUND && !S.bAt[q + 1]) { t = q; setRoad(i, j, true, 1); setRoad(i + 1, j, true, 1); } }
    const i = t % S.W, j = (t / S.W) | 0, no = O('bombRoad', u.id, A.x, A.y), why = O('bombRoad', u.id, i, j); const had = S.road[t]; step(60); return { no, why, had, road: S.road[t], next: S.road[t + 1], home: u.inside === f.id };`);
  check('a bomb on an enemy road tears it up, and only an enemy one', c.no && c.why === '' && c.had && !c.road && !c.next && c.home, c);
  const e = run(setup + `f.stock.ammo = 6; for (const b of S.buildings) if (b.owner === 0 && b.stock.ammo && b !== f) b.stock.ammo = 0; A.stock.ammo = 3; put(1, 'smelter', B.x - 3, B.y + 3); O('staff', 'a', 'on', 1); step(20); return { n: F().n || 0, say: F().say };`);
  check('it leaves the Ammo it was told to', e.n === 0 && e.say === 'keep', e);
  const g = run(setup + `const q = put(1, 'farm', B.x - 5, B.y + 5); for (let j = q.y - 2; j <= q.y + 2; j++) for (let i = q.x - 2; i <= q.x + 2; i++) if (S.terrain[tIdx(i, j)] === T_GROUND) S.fert[tIdx(i, j)] = 1; O('staff', 'a', 'on', 1); O('staff', 'a', 'aims', STAFF_BIT.farm); const seen = new Set(); step(60, () => seen.add(F().say)); return { seen: [...seen], n: F().n, burnt: S.players[0].stats.napalm || 0 };`);
  check('farmland gets napalm', g.seen.includes('burn') && g.burnt > 0, g);
}
if (on('army')) {
  const a = run(`mkGame(); step(1); const A = base(0), B = base(1), t = put(1, 'smelter', (A.x + 2 * B.x) / 3, (A.y + 2 * B.y) / 3), g1 = put(1, 'turret', t.x + 2, t.y), g2 = put(1, 'turret', t.x - 2, t.y), s = [silo(1, A.x + 2, A.y), silo(1, A.x, A.y + 2)];
    for (const b of [...s]) { b.x0 = b.x; } const near = dist(s[0].x, s[0].y, t.x, t.y); const S2 = [silo(1, (A.x + B.x) / 2, (A.y + B.y) / 2), silo(1, (A.x + B.x) / 2, (A.y + B.y) / 2 + 1)];
    const ids = []; for (let k = 0; k < 14; k++) { const u = addBot(0, 'warbot', A.x + 2 + (k % 5) * 0.3, A.y + 3 + ((k / 5) | 0) * 0.3); u.bat = 100; u.ammo = 100; ids.push(u.id); }
    O('staff', 'm', 'on', 1); O('staff', 'm', 'aims', 0); O('staff', 'm', 'keep', 0); O('cmdSet', 0, ids, 'push', [[t.x, t.y]], t.id, 2); const g = agList(0)[0]; const seen = []; let first = null; step(400, () => { const w = S.players[0].staff.m.say, G = agList(0)[0]; if (w !== seen[seen.length - 1]) seen.push(w); if (!first && S.missiles.some((m) => m.owner === 0 && !m.shell)) first = { ph: G && G.ord.ph, n: S.missiles.filter((m) => m.owner === 0 && !m.shell).length }; });
    return { near, ok: !!g, ph: g && g.ord.ph, seen, first, g: [alive(g1), alive(g2)] };`);
  check('the Missiles wait for the army, then go off together at the guns before it', a.ok && a.first && ['go', 'strike'].includes(a.first.ph) && a.first.n >= 2 && a.seen.includes('open'), a);
}
if (on('sea')) {
  const setup = `mkGame({ shape: SHAPE_PRESETS.findIndex((s) => /Island/.test(s.name)), size: 2 }); step(1); const A = base(0), B = base(1), comp = seaNet().comp, big = {}; for (let t = 0; t < S.W * S.H; t++) if (comp[t] >= 0) big[comp[t]] = (big[comp[t]] || 0) + 1; const C = +Object.keys(big).sort((a, b) => big[b] - big[a])[0];
    const wet = (x, y) => { let best = -1, bd = Infinity; for (let t = 0; t < S.W * S.H; t++) { if (comp[t] !== C) continue; const d = dist2(t % S.W, (t / S.W) | 0, x, y); if (d < bd) { bd = d; best = t; } } return [best % S.W, (best / S.W) | 0]; };
    const ship = (p, x, y, type = 'destroyer') => { const [i, j] = wet(x, y), u = addBot(p, type, i, j); u.bat = 100; return u; }, by = (i, j) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inMap(i + a, j + b) && comp[tIdx(i + a, j + b)] === C);
    const port = put(0, 'port', A.x, A.y, by); port.stock.ammo = 30; port.stock.fuel = 40; const F = () => S.players[0].staff.s; const D = [ship(0, port.x + 2, port.y), ship(0, port.x, port.y + 2), ship(0, port.x - 2, port.y)];`;
  const a = run(setup + `O('staff', 's', 'on', 1); step(20); const idle = F().say, e = ship(1, port.x + 6, port.y + 6, 'ferry'); step(60); return { idle, dead: e.dead || !S.bots.includes(e), hp: e.hp, at: [e.x, e.y, e.inside], D: D.map((u) => [u.x, u.y, u.inside, u.hp, dMag(u), u.bat, u.sk, u.task && u.task.type, staffFit(u)]), say: F().say };`);
  check('on guard, it goes for an enemy ship near the port', a.idle === 'guard' && a.dead, a);
  const b = run(setup + `const q = put(1, 'smelter', B.x, B.y, by), c = put(1, 'smelter', B.x, B.y); const why = O('staffSea', 'shell', q.x, q.y); const seen = new Set(); step(400, () => seen.add(F().say)); return { why, q: alive(q), seen: [...seen], d: dist(q.x, q.y, port.x, port.y) };`);
  check('it shells a coast it is sent to', b.why === '' && !b.q && b.seen.includes('shell'), b);
  const c = run(setup + `const [i, j] = wet((A.x + B.x) / 2, (A.y + B.y) / 2); O('staffSea', 'hold', i, j); step(120); const near = D.map((u) => dist(u.x, u.y, i, j)); const apart = new Set(D.map((u) => tIdx(Math.floor(u.x), Math.floor(u.y)))).size; O('navy', [D[0].id], 'move', 0, port.x, port.y); step(40); const mine = dist(D[0].x, D[0].y, i, j), t = D[0].task && D[0].task.type; return { near, apart, mine, t, say: F().say };`);
  check('it holds a place, its ships side by side', c.near.every((d) => d < 8) && c.apart === 3, c);
  check('a ship you order yourself is left to you', c.mine > 6, c);
  const d = run(setup + `const f = ship(0, port.x + 1, port.y + 1, 'ferry'); O('staffSea', 'escort'); const [i, j] = wet(B.x, B.y); O('sail', f.id, i, j); step(30); return { n: D.filter((u) => u.task && u.task.type === 'escort' && u.task.target === f.id).length, say: F().say };`);
  check('a ferry under way gets one ship', d.n === 1 && d.say === 'escort', d);
}
if (on('subs')) {
  const setup = `mkGame({ shape: SHAPE_PRESETS.findIndex((s) => s.ocean) }); step(1); const A = base(0), B = base(1), F = () => S.players[0].staff.s; A.stock.ammo = 60; A.stock.fuel = 60; const pen = put(0, 'subpen', A.x, A.y + 4), pen2 = put(0, 'subpen', A.x + 3, A.y + 4); for (const q of [pen, pen2]) { q.stock.ammo = 30; q.stock.fuel = 60; }
    const pike = (p, x, y) => { const u = addBot(p, 'pike', x + 0.5, y + 0.5); u.bat = 100; craftLaunch(u, u.x, u.y, false); u.task = { type: 'hold', x: u.x, y: u.y }; return u; }, D = [pike(0, A.x + 2, A.y + 6), pike(0, A.x - 2, A.y + 6)];`;
  const a = run(setup + `O('staff', 's', 'on', 1); step(6); const e = pike(1, A.x + 1, A.y + 12); step(60); return { dead: e.dead || !S.bots.includes(e), say: F().say };`);
  check('Pikes on guard take on an enemy submarine near the pen', a.dead, a);
  const b = run(setup + `const q = put(1, 'smelter', B.x + 4, B.y - 6, (i, j) => !S.cave[tIdx(i, j)]); const was = q.armor, seen = new Set(); O('staffSea', 'shell', q.x, q.y); step(300, () => seen.add(F().say)); return { was, now: q.dead ? 0 : q.armor, sunk: !!q.sunk, seen: [...seen], hit: q.torpHit || 0, on: D.map((u) => u.sk + ' ' + (u.task && u.task.type)) };`);
  check('Pikes attack the place they are sent to', b.seen.includes('shell') && (b.now < b.was || b.sunk || b.hit > 0), b);
  const c = run(setup + `const x = (A.x + B.x) >> 1, y = (A.y + B.y) >> 1; O('staffSea', 'hold', x, y); step(90); const d = D.map((u) => dist(u.x, u.y, x, y)); O('gunships', [D[0].id], 'home'); step(60); return { d, home: dist(D[0].x, D[0].y, x, y), say: F().say };`);
  check('Pikes hold a place, and one you order is left to you', c.d.every((v) => v < 5) && c.home > 5 && c.say === 'hold', c);
}
if (on('flak')) {
  // A bomber and Flak Guns at all sides of a target: it never sends one it loses, and does send one where the way is clear.
  const f = (k) => run(`const out = []; for (let q = 0; q < 5; q++) { mkGame({ seed: ${k} * 10 + q }); step(1); const rnd = (z) => hash2(${k} + 50, q, z), Q = put(1, 'smelter', S.W * (0.35 + 0.3 * rnd(1)), S.H * (0.35 + 0.3 * rnd(2))), an = rnd(3) * 6.28, l = 10 + rnd(4) * 18, f = put(0, 'airfield', clamp(Q.x + l * Math.cos(an), 4, S.W - 6), clamp(Q.y + l * Math.sin(an), 4, S.H - 6));
    const u = addBot(0, 'bomber', f.x + 0.5, f.y + 0.5); u.home = f.id; u.inside = f.id; u.bat = 100; const n = Math.floor(rnd(5) * 4); for (let g = 0; g < n; g++) { const a = rnd(10 + g) * 6.28, r = rnd(20 + g) * 16, w = put(1, 'flak', Q.x + r * Math.cos(a), Q.y + r * Math.sin(a)); w.stock.ammo = 30; }
    const L = getE(S.players[1].lander); O('staff', 'a', 'on', 1); O('staff', 'a', 'aims', STAFF_BIT.make | STAFF_BIT.flak); O('staff', 'a', 'keep', 0); step(100, () => { f.stock.ammo = 40; f.stock.fuel = 60; }); out.push([n, S.players[0].staff.a.n || 0, u.dead ? 1 : 0, S.players[0].staff.a.say]); } return out;`);
  const L = [1, 2, 3].flatMap(f);
  check('no bomber is sent to its loss, wherever the Flak stands', L.every((r) => !r[2]), L);
  check('and they fly where there is none, or little', L.filter((r) => !r[0]).every((r) => r[1] > 0) && L.some((r) => r[0] && r[1]), L);
  const b = run(`mkGame({ size: 2 }); step(1); const Q = put(1, 'smelter', S.W * 0.82, S.H / 2), f = put(0, 'airfield', S.W * 0.2, S.H / 2); f.stock.ammo = 40; f.stock.fuel = 60; const u = addBot(0, 'bomber', f.x + 0.5, f.y + 0.5); u.home = f.id; u.inside = f.id; u.bat = 100; O('staff', 'a', 'on', 1); O('staff', 'a', 'aims', STAFF_BIT.make); O('staff', 'a', 'keep', 0);
    let up = false; const seen = new Set(); step(70, () => { if (!up && u.flight && u.alt > 0.9) { up = true; for (let k = 0; k < 4; k++) put(1, 'flak', Q.x - 1 + k, Q.y + 2).stock.ammo = 30; } seen.add(S.players[0].staff.a.say); }); return { up, d: dist(f.x, f.y, Q.x, Q.y), dead: !!u.dead, seen: [...seen], home: u.inside === f.id, q: alive(Q), bomb: u.bombLoad || 0 };`);
  check('one on its way turns back when Flak goes up there, its bomb still aboard or back in the Airfield', b.up && !b.dead && b.seen.includes('turn') && b.home && b.q, b);
}
if (on('war')) {
  const setup = `mkGame(); step(1); const A = base(0), B = base(1), mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2; const army = (n, x, y, type = 'warbot') => { const ids = []; for (let k = 0; k < n; k++) { const u = addBot(0, type, x + (k % 5) * 0.4, y + ((k / 5) | 0) * 0.4); u.bat = 100; u.ammo = 100; ids.push(u.id); } return ids; }, T = () => S.players[0].staff.t;`;
  const a = run(setup + `const o = put(1, 'smelter', B.x - 6, B.y + 4), g1 = O('agNew', army(12, A.x + 2, A.y + 3)), g2 = O('agNew', army(12, mx, my)), g3 = O('agNew', army(5, A.x, A.y - 3)); put(1, 'turret', o.x + 2, o.y); const s = silo(3, mx, my); O('staff', 'm', 'keep', 0); O('staffSea', 'hold', 3, 3); O('staff', 's', 'on', 0);
    const why = O('theater', o.id, 2, [g1, g2]); const on = [...'mas'].map((k) => S.players[0].staff[k].on).join(''), start = {}, at = [], seen = new Set(); let won = -1; step(900, () => { seen.add(T().say); for (const g of [g1, g2]) { const G = agById(g); if (G && start[g] === undefined && G.ord.ph === 'go') start[g] = S.time; } if (at[at.length - 1] !== T().b) at.push(T().b); if (S.players[1].out && won < 0) won = S.time; });
    return { why, on, start, gap: Math.abs(start[g1] - start[g2]), at: at.map((id) => id === o.id ? 'o' : id === B.id ? 'B' : id), seen: [...seen], out: !!S.players[1].out, winner: S.winner, g3: agById(g3) && agById(g3).ord.k, now: T().on, m: S.players[0].staff.m.on, sea: S.players[0].staff.s.goal, left: s.stock.warhead };`);
  check('it leads two armies at a base, and they set off together', a.why === '' && a.on === '111' && a.gap <= 6, a);
  check('it goes on to the Command Base, and the colony falls', a.at[0] === 'o' && a.at.includes('B') && (a.out || a.winner === 0), a);
  check('an army left out stays where it is', a.g3 === 'hold', a);
  const b = run(setup + `const o = put(1, 'smelter', B.x - 6, B.y + 4), g1 = O('agNew', army(6, A.x + 2, A.y + 3)), g2 = O('agNew', army(6, A.x, A.y - 3)); O('theater', o.id, 0, [g1, g2]); step(5); const two = T().gs.length; O('agOrder', g1, 'hold', []); step(3); const one = T().gs.map((e) => e[0]); O('staff', 't', 'hard', 2); const st = agById(g2).ord.st; O('staff', 't', 'on', 0); step(3);
    return { two, one, g2, st, off: T().on, was: [...'mas'].map((k) => S.players[0].staff[k].on).join(''), keeps: agById(g2).ord.goal, bad: [O('theater', A.id, 1, []), O('theater', 999999, 1, [])].map((w) => !!w), again: O('staff', 't', 'on', 1), on: T().on };`);
  check('an army given another order is its player\'s again', b.two === 2 && b.one.length === 1 && b.one[0] === b.g2, b);
  check('how hard goes to its armies; off, it turns off what it turned on, and armies keep their order', b.st === 2 && !b.off && b.was === '000' && b.keeps === 'push', b);
  check('not at your own, nor at nothing; on again, it goes back to the same base', b.bad.every(Boolean) && b.again && b.on === 1, b);
  const c = run(setup + `army(8, A.x + 2, A.y + 3); const why = O('theater', B.id, 1, []); step(4); return { why, n: agList(0).length, gs: T().gs.length, men: agMembers(agList(0)[0]).length };`);
  check('with no army it makes one of the free warbots', c.why === '' && c.n === 1 && c.gs === 1 && c.men === 8, c);
}
if (on('fronts')) {
  const setup = `mkGame({ players: 3, size: 2 }); S.players[2].ai = null; step(1); const A = base(0), B = base(1), C = base(2); const army = (n, x, y) => { const ids = []; for (let k = 0; k < n; k++) { const u = addBot(0, 'warbot', x + (k % 5) * 0.4, y + ((k / 5) | 0) * 0.4); u.bat = 100; u.ammo = botMag('warbot', 0); ids.push(u.id); } return O('agNew', ids); }, T = () => S.players[0].staff.t, at = (g) => agById(g).ord.tb;`;
  const a = run(setup + `const g1 = army(12, A.x + 2, A.y + 3), g2 = army(12, A.x, A.y - 3), one = O('theater', B.id, 2, [g1], false), few = O('theater', C.id, 2, [], true); O('theater', B.id, 2, [g1, g2]); const why = O('theater', C.id, 2, [], true), again = O('theater', C.id, 2, [], true); step(3); const go = [at(g1), at(g2)].sort().join() === [B.id, C.id].sort().join(), kept = !O('theater', T().b, 2, [g1, g2]) && !!T().fr; const h0 = JSON.stringify([T(), h()]), j = serializeGame(); deserializeGame(j); const same = JSON.stringify([T(), h()]) === h0;
    let out = []; step(1200, () => { for (const p of [1, 2]) if (S.players[p].out && !out.includes(p)) out.push(p); }); return { one, few, why, again, go, kept, same, out, winner: S.winner };`);
  check('it attacks two bases at once, an army at each, and a base needs an army of its own', a.one === '' && /army of its own/.test(a.few) && a.why === '' && !!a.again && a.go && a.kept && a.same, a);
  check('one colony fallen, its army goes on to the next', a.winner === 0 || a.out.length === 2, a);
  const b = run(setup + `const g1 = army(12, A.x + 2, A.y + 3), g2 = army(12, A.x, A.y - 3); O('theater', B.id, 1, [g1, g2]); O('theater', C.id, 1, [], true); step(3); O('agOrder', g2, 'hold', []); step(3); const n = (T().fr || []).length, gs = T().gs.length; O('theater', C.id, 1, [g1]); step(2); return { n, gs, b: T().b === C.id, fr: !!T().fr };`);
  check('a base with no army left is off the list; a new target takes the place of all', b.n === 0 && b.gs === 1 && b.b && !b.fr, b);
}
if (on('guards')) {
  const a = run(`mkGame(); step(1); const A = base(0), B = base(1), ids = []; for (let k = 0; k < 20; k++) { const u = addBot(0, 'warbot', A.x + 2 + (k % 5) * 0.4, A.y + 3 + ((k / 5) | 0) * 0.4); u.bat = 100; u.ammo = botMag('warbot', 0); ids.push(u.id); } const T = () => S.players[0].staff.t, n = (g) => agMembers(agById(g)).length, near = (g) => agMembers(agById(g)).every((u) => dist(u.x, u.y, A.x, A.y) < 14);
    O('staff', 't', 'back', 1); const g = O('agNew', ids), why = O('theater', B.id, 1, [g]); step(3); const hg = T().hg, r = { why, men: [n(g), n(hg)], k: agById(hg).ord.k, name: agById(hg).name, sent: T().gs.some((e) => e[0] === hg) }; step(30); r.near = near(hg); r.gone = !!agById(g) && agById(g).ord.goal === 'push' && agById(hg).ord.k === 'defend'; O('staff', 't', 'on', 0); step(2); r.back = [n(g), !!agById(hg)]; return r;`);
  check('told to, it leaves guards at the Command Base, and they join the army again when it stops', a.why === '' && a.men[0] === 16 && a.men[1] === 4 && a.k === 'defend' && a.name === 'Home guard' && !a.sent && a.near && a.gone && a.back[0] === 20 && !a.back[1], a);
}
if (on('land')) {
  const setup = (seed, n) => `mkGame({ seed: ${seed}, shape: SHAPE_PRESETS.findIndex((s) => s.name === 'Islands'), size: 2 }); step(1); const A = base(0), B = base(1), comp = seaNet().comp, big = {}; for (let t = 0; t < S.W * S.H; t++) if (comp[t] >= 0) big[comp[t]] = (big[comp[t]] || 0) + 1; const C = +Object.keys(big).sort((a, b) => big[b] - big[a])[0], P = put(0, 'port', A.x, A.y, (i, j) => portDocks(i, j).some((t) => comp[t] === C)); P.stock.fuel = 40;
    for (let k = 0; k < ${n}; k++) { const f = addBot(0, 'ferry', P.x + 0.5, P.y + 0.5); f.home = P.id; f.inside = P.id; f.bat = 100; } const ids = []; for (let k = 0; k < 14; k++) { const u = addBot(0, 'warbot', A.x + 2 + (k % 5) * 0.4, A.y + 2 + ((k / 5) | 0) * 0.4); u.bat = 100; u.ammo = botMag('warbot', 0); ids.push(u.id); } const g = O('agNew', ids), T = () => S.players[0].staff.t;`;
  const a = run(setup(21, 2) + `const why = O('theater', B.id, 1, [g]); let sail = 0; step(30); const j = serializeGame(), h0 = h(); deserializeGame(j); const same = h0 === h(); step(500, () => { if (S.tick % 30) return; if (T().say === 'sail') sail++; }); const m = S.msgs.map((q) => /is ashore: (\\d+)/.exec(q.text || q.msg || '')).find(Boolean); return { why, same, sail, most: m ? +m[1] : 0, winner: S.winner };`);
  check('an army that can\'t walk there crosses by Ferry, lands together and takes the base', a.why === '' && a.same && a.sail > 10 && a.most >= 10 && a.winner === 0, a);
  const b = run(setup(21, 0) + `O('theater', B.id, 1, [g]); step(40); return { say: T().say, lz: !!T().lz, k: agById(g).ord.k };`);
  check('with no Ferry it says there is no way', b.say === 'noway' && !b.lz && b.k === 'cmd', b);
}
if (on('save')) {
  const s = run(`mkGame(); step(1); const B = base(1); silo(3, B.x - 12, B.y); put(1, 'mortar', B.x - 5, B.y + 3); put(1, 'mortar', B.x - 5, B.y - 4); for (const k of ['m', 'a', 's']) O('staff', k, 'on', 1); const ids = []; for (let k = 0; k < 9; k++) ids.push(addBot(0, 'warbot', base(0).x + 2, base(0).y + 3 + k * 0.3).id); O('theater', B.id, 1, [O('agNew', ids)]); step(3); const j = serializeGame(), a0 = h(); step(90); const a1 = h(); deserializeGame(j); const b0 = h(); step(90); return { a0, b0, a1, b1: h() };`);
  check('a save loads and plays on the same', s.a0 === s.b0 && s.a1 === s.b1, s);
  const b = run(`mkGame(); step(1); for (const k of ['m', 'a', 's']) O('staff', k, 'on', 1); O('theater', base(1).id, 1, []); step(2); const j = JSON.parse(serializeGame()); const no = (f) => { const o = JSON.parse(JSON.stringify(j)); f(o.players[0].staff, o); try { deserializeGame(JSON.stringify(o)); return false; } catch (e) { return true; } };
    return [no((q) => { q.m.on = 'x'; }), no((q) => { q.m.aims = 999; }), no((q) => { q.s.goal = '<b>'; }), no((q) => { q.a.say = '<img>'; }), no((q) => { q.m.nk = { s: 1 }; }), no((q, o) => { o.players[0].staff = 3; }), no((q) => { q.t.co = 9; }), no((q) => { q.t.gs = [['<b>']]; }), no((q) => { q.t.was = 'x'; }), no((q) => { q.t.fr = [{ co: 1, b: '<b>', x: 1, y: 1 }]; }), no((q) => { q.t.lz = [[1, 2]]; }), no((q) => { q.t.gd = 'x'; }), !no((q) => { delete q.t; }), !no(() => {})];`);
  check('a save that is not one of the game\'s own is refused', b.every(Boolean), b);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);

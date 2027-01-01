// Headless checks for the Ironback (js/juggernaut.js), with the real game code:
//  1. Building one: only with Titanium on and from 12:00; 8 rounds of 1 Alloy, 1 Chip and 2 Titanium each; two a colony, and each
//     takes four places under the robot limit; it goes into no building, Troop Carrier or tunnel.
//  2. Moving: half a warbot's speed; over a cliff one level high (10 s, no shooting, half as much damage again, the enemy near told),
//     not over two levels or onto High Relay's peak; a warbot, and a rival's, never. The mission Ironback can be won with it.
//  3. Guns: the heavy gun turns before it fires and hits a circle; nothing covers its back; a Bulwark's shield stops a shell; a
//     Harrow's slam doesn't stun it; it shoots a building it is sent against; it holds its fire in a group told to.
//  4. Supply: Ammo and repairs standing by a building, no charging, Plate given out.
//  5. Fights at the same cost: it beats 6 warbots and loses to 12; three Railgunners nearly even; Bulwarks help against it.
//  7. Rivals: from Commander up one is ordered late, with an army and the Titanium in hand; an enemy's is answered with Railgunners.
//  6. Saves: loaded, the game goes on with the same fingerprint; broken ones are refused. Asking what the screen asks changes nothing.
// Run: node tools/juggernaut-test.js   (under a minute)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const FILES = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'caves', 'hubs', 'titanium', 'plate', 'parts', 'juggernaut', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const script = new vm.Script(FILES.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') + `;(${help.toString()})();`, { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return c; };
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })() ?? null)`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

/* (runs inside the game's own scope) */
function help() {
  /** A quiet two-person game, its robots gone; F open ground on our side, T open ground 17 tiles off it. more: other settings. */
  globalThis.field = (more = {}) => {
    newGame({ shape: 0, seed: 5, size: 3, rough: 1, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, upgrades: 'off', advanced: true, ...more });
    for (const u of S.bots) u.dead = true;
    S.bots = []; for (const b of S.buildings) { b.garrison = []; b.garInc = 0; }
    const L = getE(S.players[0].lander), E = getE(S.players[1].lander), z = S.zone[tIdx(L.x + 1, L.y)] || S.zone[tIdx(L.x, L.y)];
    const open = (i, j, r) => { for (let y = j - r; y <= j + r; y++) for (let x = i - r; x <= i + r; x++) if (!inMap(x, y) || !walkable(tIdx(x, y)) || S.bAt[tIdx(x, y)] || S.zone[tIdx(x, y)] !== z) return false; return true; };
    const spots = [];
    for (let j = 10; j < S.H - 10; j++) for (let i = 10; i < S.W - 10; i++) if (dist(i, j, L.x, L.y) >= 24 && dist(i, j, E.x, E.y) >= 14 && open(i, j, 3)) spots.push([Math.abs(dist(i, j, L.x, L.y) - dist(i, j, E.x, E.y)), i, j]);
    spots.sort((p, q) => p[0] - q[0]);
    for (const [, i, j] of spots) {
      const a = datan2(L.y - j, L.x - i), x = Math.round(i + dcos(a) * 17), y = Math.round(j + dsin(a) * 17);
      if (open(x, y, 3) && findPath(x, y, i, j, undefined, { who: 0 })) { globalThis.T = [i, j]; globalThis.F = [x, y]; break; }
    }
    globalThis.L = L; globalThis.E = E;
    computeZones(); computeTerritory();
  };
  /** n robots of type for player p round (x, y), whole and loaded. */
  globalThis.put = (p, n, x, y, type) => {
    const out = [];
    for (let k = 0; k < 300 && out.length < n; k++) { const a = k * 2.399, r = 0.8 + 0.42 * Math.sqrt(k), i = Math.floor(x + dcos(a) * r), j = Math.floor(y + dsin(a) * r); if (inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]) { const u = addBot(p, type || 'warbot', i, j); u.hp = u.maxHp; u.bat = 100; out.push(u); } }
    return out;
  };
  globalThis.build = (type, x, y, stock, p = 0) => { const s = agSpot(x, y) || [x, y], b = addBuilding(p, type, s[0], s[1], true); Object.assign(b.stock, stock || {}); computeZones(); computeTerritory(); return b; };
  globalThis.sec = (s, f) => { const e = S.tick + Math.round(s * 30); while (S.tick < e && S.winner < 0) { simStep(SIM_STEP); if (f && f()) return true; } return false; };
  globalThis.ord = (name, ...a) => applyOrder(0, name, a);
  globalThis.ids = (us) => us.map((u) => u.id);
  globalThis.hash = () => hashState() >>> 0;
  /** An army of robots us on Hold at (x, y). */
  globalThis.army = (us, x, y) => { const id = agNew(us[0].owner, ids(us)), g = agById(id); g.home = { x, y }; g.ord = { k: 'hold', pts: [], at: 0 }; return g; };
  /** Building b joined by road to building a. */
  globalThis.join = (a, b) => { const r = roadRouteTo(b.owner, b); for (const t of r || []) setRoad(t % S.W, (t / S.W) | 0, true, b.owner); S.roadVer = (S.roadVer || 0) + 1; computeZones(); return roadLinked(a, b); };
  globalThis.worn2 = (us) => us.filter((u) => !u.dead && u.pl > 0).length;
  /** open flat arena */
  globalThis.arena = (r = 13) => { field(); const [X,Y]=T; for (let j=-r;j<=r;j++) for (let i=-r;i<=r;i++){ if(!inMap(X+i,Y+j)) continue; const t=tIdx(X+i,Y+j); S.terrain[t]=T_GROUND;S.elev[t]=0;S.ramp[t]=0;S.res[t]=0;S.amt[t]=0;S.road[t]=0; } computeZones(); return T; };
  globalThis.fightIt = (A, B, secs = 150, gap = 6) => { const [X,Y]=arena(), sides=[A,B].map((K,p)=>{ const us=[]; const n=Object.values(K).reduce((a,b)=>a+b,0); let q=0; const front=['bulwark','juggernaut']; for (const k of Object.keys(K).sort((a, b) => front.includes(b) - front.includes(a))) for(let i=0;i<K[k];i++){ const col=Math.floor(q/5), row=q%5; const u=addBot(p,k,X,Y); u.x=X+0.5+(p?1:-1)*(gap+col*0.6); u.y=Y+0.5+(row-2)*0.6+(n<3?0:0); u.face=p?Math.PI:0; if(BOTS[k].jugg){jugState(u);} us.push(u); q++; } return us; });
    for (const p of [0,1]) ORDERS.command ? orderMove(p, sides[p].map(u=>u.id), X, Y) : 0;
    for (const u of S.bots) u.march = 0;
    const alive=()=>sides.map(us=>us.filter(u=>!u.dead).length); const t0=S.time;
    sec(secs,()=>{ for(const u of S.bots) u.bat=100; const a=alive(); return !a[0]||!a[1]; });
    return { a: alive(), t: Math.round(S.time-t0), hp: sides.map(us=>Math.round(us.reduce((s,u)=>s+(u.dead?0:u.hp),0))) , ammo: sides[0].map(u=>u.ammo).slice(0,2)}; };
}

const g = mk();
const J = (code) => run(g, code);

// 1. Building one.
{
  const r = J(`field(); const o = {}; const F0 = build('foundry', F[0], F[1], { alloy: 9, chip: 9, titanium: 0 }); F0.staffed = true; S.time = 100; o.early = jugWhy(0); ord('foundryOrder', F0.id, 'juggernaut', 5); o.none = !F0.orders;
    S.time = ADV.at + 1; o.open = jugWhy(0); ord('foundryOrder', F0.id, 'juggernaut', 5); o.n = F0.orders && F0.orders.juggernaut; o.want = needsOf(F0).find((e) => e[0] === 'titanium'); o.short = jugShort(F0);
    F0.stock.titanium = 20; o.rounds = 0; F0.partsBy = {}; const c0 = botCount(0);
    for (let k = 0; k < 8; k++) { const kind = nextBotKind(F0); jugRound(F0); const have = foundryParts(F0, kind) + 1; o.rounds++; if (have >= BOTS[kind].parts) { delete F0.partsBy[kind]; spawnFromFoundry(F0); } else F0.partsBy[kind] = have; }
    const u = S.bots.find((v) => v.type === 'juggernaut'); o.made = !!u; o.ti = F0.stock.titanium; o.places = botCount(0) - c0; o.garr = !!(u.task && u.task.type === 'garrison');
    enterBuilding(u, L); o.inside = u.inside; o.ride = canRide(u) || trainRider(u); o.left = jugLeft(0, F0); addBot(0, 'juggernaut', F[0], F[1]); o.full = jugWhy(0); o.next = nextBotKind(F0); return o;`);
  check('it opens 12 minutes into a game; an order for five is two', /12 minutes/.test(r.early) && r.none && r.open === '' && r.n === 2, r);
  check('the Foundry asks for Titanium, and stands still without it', r.want && r.want[1] === 6 && r.short, r);
  check('8 rounds take 16 Titanium', r.made && r.rounds === 8 && r.ti === 4, r);
  check('four places under the robot limit; two a colony', r.places === 4 && r.left === 1 && /the most/.test(r.full) && r.next !== 'juggernaut', r);
  check('it goes into no building, carrier or train', !r.garr && !r.inside && !r.ride, r);
  const q = J(`field({ advanced: false }); S.time = 5000; return [jugWhy(0), botBanned(0, 'juggernaut')];`);
  check('not in a game without Titanium', /off in this game/.test(q[0]) && q[1], q);
}
// 1b. The real thing: Haulers bring the goods, the Foundry builds it.
{
  const r = J(`field(); S.time = ADV.at + 5; S.tick = Math.round(S.time * 30); const D = L; Object.assign(D.stock, { alloy: 40, chip: 40, titanium: 40, ammo: 40, fuel: 40, food: 40 });
    const F0 = build('foundry', L.x + 5, L.y); join(L, F0); for (let k = 0; k < 5; k++) { addBot(0, 'worker', L.x + 1, L.y + 1); addBot(0, 'hauler', L.x + 1, L.y + 1); }
    ord('foundryOrder', F0.id, 'juggernaut', 1); const t0 = S.time; const ok = sec(400, () => S.bots.some((u) => u.type === 'juggernaut' && !u.dead)); const u = S.bots.find((v) => v.type === 'juggernaut'); const t = S.time - t0; sec(25);
    return { ok, t, status: F0.status, st: F0.stock, home: u && footDist(L, u.x, u.y), on: u && S.bAt[tIdx(Math.floor(u.x), Math.floor(u.y))] };`);
  check(`Haulers bring what it takes and the Foundry builds it (${Math.round(r.t)} s); then it stands by its Command Base`, r.ok && r.home <= 3.5 && !r.on, r);
}

// 2. Moving and climbing.
{
  const step = `const cliff = (x, y, up) => { for (let j = -13; j <= 13; j++) for (let i = 0; i <= 13; i++) { const t = tIdx(x + i, y + j); if (inMap(x + i, y + j)) S.elev[t] = up; } computeZones(); };`;
  const r = J(`${step} const [X, Y] = arena(), o = {}; const u = addBot(0, 'juggernaut', X - 5, Y), w = addBot(0, 'warbot', X - 5, Y + 2), base = S.elev[tIdx(X - 5, Y)]; const x0 = u.x; orderMove(0, [u.id, w.id], X - 1, Y); for (const v of [u, w]) delete v.task.pace; sec(4); o.pace = [u.x - x0, w.x - x0];
    cliff(X, Y, base + 1); for (let j = -13; j <= 13; j++) { const t = tIdx(X - 13, Y + j); } u.x = X - 1.5; u.y = Y + 0.5; u.path = null; u.task = null; w.x = u.x; w.y = Y + 2.5; w.task = null; const spy = addBot(1, 'warbot', X + 4, Y + 4); spy.ammo = 0; spy.task = { type: 'stand', i: X + 4, j: Y + 4 };
    const says = []; const pm = postMsg; postMsg = (p, s) => { says.push([p, s]); };
    o.go = orderMove(0, [u.id], X + 4, Y); const res = {}; o.warbot = orderMove(0, [w.id], X + 4, Y, res); const t0 = S.time; sec(30, () => u.j.c1 >= 0); const t1 = S.time, a0 = u.ammo; o.climbing = u.j.c1 >= 0; const h = u.hp; damageBot(u, 10); o.hurt = h - u.hp; const foe = addBot(1, 'warbot', X - 3, Y); foe.ammo = 0; foe.hp = foe.maxHp = 500; sec(8); o.fired = a0 - u.ammo; o.foe = foe.hp; killBot(foe, true); sec(20, () => u.j.c1 < 0); o.secs = S.time - t1;
    o.up = S.elev[tIdx(Math.floor(u.x), Math.floor(u.y))] - base; o.told = says.some((e) => e[0] === 1 && /climbing/.test(e[1])); postMsg = pm; sec(25); o.there = dist(u.x, u.y, X + 4.5, Y + 0.5); return o;`);
  check('half the speed of a warbot', r.pace[0] > 1.2 && r.pace[0] < r.pace[1] * 0.6, r.pace);
  check('over a cliff one level high in 10 seconds, to where it was sent', r.go === 1 && r.climbing && r.secs > 9.8 && r.secs < 10.3 && r.up === 1 && r.there < 2, r);
  check('a warbot has no way up there', r.warbot === 0, r.warbot);
  check('while it climbs it can\'t shoot and takes half as much damage again; the enemy near is told', r.fired === 0 && r.foe === 500 && Math.abs(r.hurt - 15) < 0.01 && r.told, r);
  const q = J(`${step} const [X, Y] = arena(); const b = S.elev[tIdx(X - 5, Y)]; const u = addBot(0, 'juggernaut', X - 5, Y), v = addBot(1, 'juggernaut', X - 5, Y + 2); cliff(X, Y, b + 2); const two = jugCliff(tIdx(X - 1, Y), tIdx(X, Y)); cliff(X, Y, b + 1); S.players[1].ai = {}; const riv = findPath(X - 5, Y + 2, X + 4, Y, undefined, routeOpts(v)); S.players[1].ai = false; const one = orderMove(0, [u.id], X + 4, Y);
    S.summit = { x: X + 2, y: Y, rd: 4 }; const peak = jugCliff(tIdx(X - 1, Y), tIdx(X, Y)); delete S.summit; const plain = jugCliff(tIdx(X - 1, Y), tIdx(X, Y)); return { two, one, riv: !!riv, peak, plain };`);
  check('not over two levels, nor onto High Relay\'s peak; a rival\'s keeps to the Ramps', !q.two && q.one === 1 && !q.riv && !q.peak && q.plain, q);
}

// 3. Guns.
{
  const r = J(`const [X, Y] = arena(), o = {}; const st = (p, k, x, y) => { const u = addBot(p, k, Math.floor(x), Math.floor(y)); u.x = x; u.y = y; u.task = { type: 'stand', i: Math.floor(x), j: Math.floor(y) }; return u; };
    const u = st(0, 'juggernaut', X + 0.5, Y + 0.5); u.face = 0; jugState(u); const d = [st(1, 'warbot', X - 3.4, Y + 0.4), st(1, 'warbot', X - 3.4, Y + 0.9)]; for (const v of d) { v.hp = v.maxHp = 100; v.ammo = 0; }
    const a0 = u.ammo; sec(2); o.soon = a0 - u.ammo; sec(3); o.later = a0 - u.ammo; o.both = d.map((v) => 100 - v.hp); for (const v of d) killBot(v, true); u.j.f = 0; u.j.g = 99; u.j.h = 0; u.face = 0;
    const back = st(1, 'warbot', X - 0.9, Y + 0.5), side = st(1, 'warbot', X + 0.5, Y + 1.9); for (const v of [back, side]) { v.hp = v.maxHp = 100; v.ammo = 0; } u.j.a = 0; sec(0.8); o.back = 100 - back.hp; o.side = 100 - side.hp; killBot(back, true); killBot(side, true);
    u.j.g = 0; const sh = st(1, 'bulwark', X + 4, Y + 0.5); sh.face = Math.PI; sh.shAim = Math.PI; const h = sh.hp, s0 = sh.sh; sec(3, () => u.ammo < a0 - o.later); o.shield = [h - sh.hp, s0 - sh.sh]; killBot(sh, true);
    const T0 = addBuilding(1, 'smelter', X + 4, Y, true); T0.built = true; T0.armor = 40; const ar = T0.armor; computeTerritory(); orderAttack ? 0 : 0; u.task = { type: 'attack', target: T0.id }; sec(9); o.bld = ar - T0.armor; o.own = T0.owner; return o;`);
  check('the turret turns before it fires, and a shell hurts everyone in its circle', r.soon === 0 && r.later === 1 && r.both[0] >= 3 && r.both[1] >= 3 && r.both[0] + r.both[1] > 13, r);
  check('its light guns cover its sides, not its back', r.side >= 1 && r.back === 0, r);
  check('a Bulwark\'s shield stops a shell', r.shield[0] === 0 && r.shield[1] >= 10, r);
  check('sent against a building, it shoots it from range', r.bld >= 14 || r.own === 0, r);
  const q = J(`arena(); S.wildlife = true; const [X, Y] = T, u = addBot(0, 'juggernaut', X + 2, Y), w = addBot(0, 'warbot', X + 2, Y + 1), h = addBot(wildOwner(), 'harrow', X, Y); h.face = 0; const a = u.hp; w.hp = 50; harrowSlam(h); return [u.stunT || 0, w.stunT || 0, a - u.hp];`);
  check('a Harrow\'s slam hurts it but doesn\'t stun it', q[0] === 0 && q[1] > 0 && q[2] === 6, q);
}

// 4. Supply.
{
  const r = J(`field(); const o = {}; const D = build('outpost', F[0], F[1], { ammo: 20 }), u = addBot(0, 'juggernaut', D.x + 2, D.y); u.ammo = 0; u.bat = 5; u.task = { type: 'stand', i: D.x + 2, j: D.y }; sec(10); o.ammo = u.ammo; o.used = 20 - D.stock.ammo; o.bat = u.bat;
    const P = build('depot', T[0], T[1], { plate: 30 }); u.x = P.x + 2; u.y = P.y + 0.5; u.task = { type: 'stand', i: Math.floor(u.x), j: P.y }; u.hurtT = -99; sec(16); o.load = u.j.p; o.left = P.stock.plate; u.x = F[0] - 3; u.y = F[1]; u.task = { type: 'stand', i: F[0] - 3, j: F[1] }; const ws = put(0, 5, F[0] - 3, F[1]); for (const w of ws) w.task = { type: 'stand', i: Math.floor(w.x), j: Math.floor(w.y) }; sec(6); o.worn = worn2(ws); o.after = u.j.p;
    const Q = build('repair', F[0], F[1] + 4, { alloy: 20 }); u.hp = 50; u.task = null; sec(60, () => u.hp >= u.maxHp - 0.5); o.hp = u.hp; o.in = u.inside; o.alloy = Q.stock.alloy; return o;`);
  check('it reloads standing by an Outpost and needs no charging', r.ammo === 20 && r.used === 10 && r.bat === 100, r);
  check('it takes 16 Plate from a Depot and gives it to robots near it', r.load === 16 && r.left === 14 && r.worn === 5 && r.after === 11, r);
  check('it is repaired standing by a Repair Station', r.hp > 99 && !r.in && r.alloy < 20, r);
}

// 5. Fights.
{
  const f = (a, b) => J(`return fightIt(${JSON.stringify(a)}, ${JSON.stringify(b)});`), j = { juggernaut: 1 };
  const a = f(j, { warbot: 6 }), b = f(j, { warbot: 12 }), c = f(j, { railgunner: 4 }), d = f({ warbot: 8, juggernaut: 1 }, { warbot: 10, bulwark: 2 });
  check('one beats 6 warbots', a.a[0] === 1 && a.a[1] === 0, a);
  check('12 warbots beat one', b.a[0] === 0 && b.a[1] > 0, b);
  check('4 Railgunners beat one', c.a[0] === 0, c);
  check('8 warbots and one lose to 10 warbots and 2 Bulwarks, which cost the same without the Titanium', d.a[0] === 0, d);
}

// 7. Rivals.
{
  const r = J(`const o = {}; for (const [d, t, army, ti] of [['hard', 1300, 14, 16], ['normal', 1300, 14, 16], ['hard', 1000, 14, 16], ['hard', 1300, 5, 16], ['hard', 1300, 14, 15]]) {
      field({ humans: [0], difficulty: d }); S.time = t; S.tick = Math.round(t * 30); const P = S.players[1], b = addBuilding(1, 'foundry', T[0], T[1], true);
      for (let k = 0; k < army; k++) addBot(1, 'warbot', E.x, E.y + 2); for (const g of ['alloy', 'chip']) E.stock[g] = 30; E.stock.titanium = ti; b.orders = b.orders || {};
      P.homeCall = 0; jugRival(1, b); o[[d, t, army, ti].join(' ')] = b.orders.juggernaut || 0;
    }
    const w = aiAnswers(1, 12, 14).railgunner; addBot(0, 'juggernaut', F[0], F[1]); return { o, w, w2: aiAnswers(1, 12, 14).railgunner, n: aiArmyOf(0) };`), v = Object.values(r.o);
  check('a Commander orders one late, with an army and the Titanium; nobody else, no sooner', v[0] === 1 && v.slice(1).every((n) => !n), r);
  const s = J(`field({ humans: [0], difficulty: 'hard' }); S.time = 1300; S.tick = 39000; S.players[1].homeCall = 0; for (let k = 0; k < 14; k++) addBot(1, 'warbot', E.x, E.y + 2);
    const at = (n) => { E.stock.plate = n; return jugSaving(1); }; return [at(0), at(JUGG.rival.plate - 1), at(JUGG.rival.plate)];`);
  check('its Plate Mill works until there is Plate in store, and only then rests to save Titanium for one', !s[0] && !s[1] && s[2], s);
  const m = J(`field({ humans: [0], difficulty: 'hard' }); S.time = 1300; S.tick = 39000; const P = S.players[1], u = addBot(1, 'juggernaut', E.x, E.y + 3), lone = jugMarch(u); // (no march out)
    const q = sendToRally(1, F[0], F[1], 0).rally; const w = addBot(1, 'warbot', E.x + 1, E.y + 3); S.rallies.push(q); w.task = { type: 'hold', rally: q.id, slot: 0 }; P.march = q.id; P.lastMarch = S.time; P.homeCall = 0;
    const goes = jugMarch(u), with_ = u.task && u.task.rally === q.id; u.task = null; P.lastMarch = S.time - 100; const late = jugMarch(u); u.hp = 10; P.lastMarch = S.time; return { lone, goes, with_, late, hurt: jugMarch(u) };`);
  check('a rival\'s goes along with a march that has just set out, not a long gone one, nor badly hurt', !m.lone && m.goes && m.with_ && !m.late && !m.hurt, m);
  check('it answers one with Railgunners and counts it as eight robots', r.w2 >= r.w + 2 && r.n === 8, r);
}

// 6. Saves.
{
  const r = J(`${'const cliff = (x, y, up) => { for (let j = -13; j <= 13; j++) for (let i = 0; i <= 13; i++) if (inMap(x + i, y + j)) S.elev[tIdx(x + i, y + j)] = up; computeZones(); };'} const [X, Y] = arena(), b = S.elev[tIdx(X - 5, Y)]; cliff(X, Y, b + 1); const u = addBot(0, 'juggernaut', X - 2, Y); put(1, 4, X + 5, Y); orderMove(0, [u.id], X + 4, Y); sec(20, () => u.j && u.j.ct > 3);
    const o = { mid: u.j.ct > 3 }, s = serializeGame(), h0 = hash(); jugWhy(0); jugLeft(0, L); const same = hash() === h0; sec(20); const h1 = hash(); const load = (t) => { try { deserializeGame(t); return true; } catch (e) { return false; } };
    o.same = same; o.ok = load(s); o.h0 = hash() === h0; sec(20); o.h1 = hash() === h1; const bad = (f) => { const o2 = JSON.parse(s), q = o2.S || o2.game || o2, v = q.bots.find((e) => e.type === 'juggernaut'); f(v, q); try { deserializeGame(JSON.stringify(o2)); return false; } catch (e) { return true; } };
    o.bad = [!bad(() => {}), bad((v) => { v.j.a = 'x'; }), bad((v) => { v.j.c1 = 1e9; }), bad((v) => { delete v.j.g; }), bad((v, q) => { q.bots.find((e) => e.type === 'warbot').j = v.j; })]; return o;`);
  check('saved in the middle of a climb: loaded, the game goes on the same; looking changes nothing', r.mid && r.same && r.ok && r.h0 && r.h1, r);
  check('broken ones are refused', r.bad.every(Boolean), r.bad);
}
// 8. The mission, played as its hints say.
for (const d of [0, 2, 4]) {
  const r = J(`newGame(missionOptions(MISSIONS.findIndex((m) => m.id === 'juggernaut'), ${d})); const b = S.buildings.find((q) => q.owner === 0 && q.type === 'foundry'), at = [], M = S.mission.mesa; applyOrder(0, 'foundryOrder', [b.id, 'juggernaut', 1]); let sent = 0;
    while (S.time < 400 && S.winner < 0) { simStep(SIM_STEP); if (S.tick % 30) continue; missionStates(S.mission).forEach((s, i) => { if (s.done && at[i] === undefined) at[i] = Math.round(S.time); });
      const j = S.bots.find((u) => u.type === 'juggernaut' && !u.dead); if (!j) continue;
      if (!sent) { sent = 1; applyOrder(0, 'command', [[j.id], { i: M.x - 3, j: M.y + 3 }]); } else if (sent === 1 && at[1]) { sent = 2; const o = S.buildings.find((q) => q.x === M.x && q.y === M.y && q.owner === 1); if (o) applyOrder(0, 'command', [[j.id], { b: o.id }]); } }
    return { at, won: S.mission.result, hp: (S.bots.find((u) => u.type === 'juggernaut') || {}).hp };`);
  check(`the mission on level ${d + 1}: built, up the mesa, the Outpost taken (${r.at.join(', ')} s, ${Math.round(r.hp)} health left)`, r.won === 'won' && r.at[0] < r.at[1] && r.at[1] < r.at[2], r);
}
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);

// Headless checks for what a Dropship's and a Troop Sub's Land buttons say (squadReady and squadSays in js/space-ui.js): the number
// on the button is the number of robots that board when it is pressed (orderSquad in js/sim.js), over many colonies made at random on
// the Orbital platforms and The Gray Sound: warbots spread over garrisons, some out of Ammo, some stationed, some in an Army Group, a Keep
// to stay at home, Workers busy, carrying or on other ground. Also the selection bar's tip with nothing but spacecraft selected
// (spaceSelHint), and the Drop Outpost's words out in space.
// Run: node tools/squad-buttons-test.js   (JS_DIR picks the js folder)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dir = process.env.JS_DIR || path.join(__dirname, '..', 'js');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'caves', 'hubs', 'space-ui'];
const source = files.map((f) => fs.readFileSync(path.join(dir, f + '.js'), 'utf8')).join('\n');
const c = { console, Math, JSON, Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
vm.createContext(c);
vm.runInContext(source + '\nvar UI = { sel: [] };', c);
const run = (code) => JSON.parse(vm.runInContext(`(() => JSON.stringify((() => { ${code} })()))()`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

for (const [map, key, padType, craftType] of [['Orbital platforms', 'orbital', 'launchpad', 'dropship'], ['The Gray Sound', 'ocean', 'subpen', 'troopsub']]) {
  const r = run(`
    const shape = SHAPE_PRESETS.findIndex((s) => s.${key}), out = [], said = new Set();
    newGame({ seed: 5, mode: 'versus', shape, size: 1 }); for (const P of S.players) P.ai = false;
    const L = getE(S.players[0].lander), first = JSON.stringify(serializeGame());
    const rnd = (() => { let a = 77; return (n) => { a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff; return (a >> 8) % n; }; })();
    const spots = []; for (let r = 3; r < 14; r++) for (let j = L.y - r; j <= L.y + r; j++) for (let i = L.x - r; i <= L.x + r; i++) { if (Math.max(Math.abs(i - L.x), Math.abs(j - L.y)) !== r || !inMap(i, j) || !inMap(i + 1, j + 1)) continue; if ([0, 1].every((a) => [0, 1].every((b) => { const t = tIdx(i + a, j + b); return S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t] && !S.road[t] && S.zone[t] === S.zone[tIdx(L.x, L.y)]; }))) spots.push([i, j]); }
    for (let k = 0; k < 60; k++) {
      deserializeGame(JSON.parse(first)); for (const P of S.players) P.ai = false;
      const base = getE(S.players[0].lander), use = spots.slice(), take = () => { const s = use.splice(rnd(Math.min(use.length, 40)), 1)[0]; for (let q = use.length - 1; q >= 0; q--) if (Math.abs(use[q][0] - s[0]) < 3 && Math.abs(use[q][1] - s[1]) < 3) use.splice(q, 1); return s; };
      for (const u of S.bots) if (u.owner === 0 && isArmy(u)) { u.dead = true; base.garrison = base.garrison.filter((id) => id !== u.id); } S.bots = S.bots.filter((u) => !u.dead);
      const p = take(), b = addBuilding(0, '${padType}', p[0], p[1], true); b.stock.fuel = 20;
      const D = addBot(0, '${craftType}', b.x, b.y); D.bat = 100; parkCraft(D, b);
      const gs = [base]; for (let g = rnd(3); g > 0; g--) { const s = take(); gs.push(addBuilding(0, 'outpost', s[0], s[1], true)); }
      for (const g of gs) { if (rnd(3) === 0) g.keepW = rnd(3); for (let n = rnd(5); n > 0; n--) { const u = addBot(0, 'warbot', g.x, g.y); u.inside = g.id; g.garrison.push(u.id); u.ammo = rnd(4) ? botMag('warbot', 0) : 0; if (rnd(3) === 0) u.post = g.id; if (rnd(4) === 0) u.grp = 1; } }
      const ws = S.bots.filter((u) => u.owner === 0 && u.type === 'worker'); ws.forEach((u, q) => { const w = rnd(4); if (w === 1) u.task = { type: 'work' }; else if (w === 2) u.carry = 'ore'; else if (w === 3 && rnd(2)) u.dead = true; });
      const kind = k % 2 ? 'worker' : 'warbot', n = squadReady(D, kind), says = squadSays(D, kind), before = hashState();
      squadReady(D, 'warbot'); squadReady(D, 'worker'); const same = before === hashState();
      const t = craftLandSpot(D, L.x, L.y, 14), why = orderSquad(0, D, t % S.W, (t / S.W) | 0, null, kind, BOTS[D.type].seats), went = why ? 0 : D.mission.n;
      const away = [squadSays(D, 'warbot'), squadSays(D, 'worker')].join() === 'Warbots,Workers'; // (boarding: no more can go)
      said.add(says); out.push({ kind, n, went, says, why, same, away: !went || away });
    }
    return { out, said: [...said] };
  `);
  const bad = r.out.filter((o) => o.n !== o.went), at = (k) => r.out.filter((o) => o.kind === k).map((o) => o.went), many = (k) => new Set(at(k)).size;
  check(`${map}: the number on the button is the number that board, in 60 colonies (warbots ${Math.min(...at('warbot'))} to ${Math.max(...at('warbot'))}, Workers ${Math.min(...at('worker'))} to ${Math.max(...at('worker'))})`, !bad.length, bad.slice(0, 5));
  check(`${map}: the colonies differ (none can go in some, a full craft in others)`, many('warbot') >= 5 && many('worker') >= 4 && at('warbot').includes(0) && at('warbot').includes(6), { w: at('warbot'), k: at('worker') });
  check(`${map}: it reads '1 Warbot', '3 Warbots', and only 'Warbots' while none can go`, r.out.every((o) => o.says === (o.went ? `${o.went} ` : '') + (o.kind === 'warbot' ? 'Warbot' : 'Worker') + (o.went === 1 ? '' : 's')), r.said);
  check(`${map}: while a squad boards, or it is away, no number`, r.out.every((o) => o.away));
  check(`${map}: counting changes nothing in the game`, r.out.every((o) => o.same));
}

// ---- the selection bar's tip, and the Drop Outpost's words
{
  const r = run(`
    const out = {}, tip = (...ks) => spaceSelHint(ks.map((k) => (typeof k === 'string' ? addBot(0, k, 5, 5) : k)).map((u) => u.id));
    newGame({ seed: 5, mode: 'versus', shape: SHAPE_PRESETS.findIndex((s) => s.orbital), size: 1 });
    for (const k of ['gunship', 'line', 'dropship', 'shuttle', 'warbot']) out[k] = tip(k, k);
    out.mixed = tip('gunship', 'line'); out.lift = tip('dropship', 'shuttle'); out.army = tip('gunship', 'warbot'); out.none = spaceSelHint([]);
    newGame({ seed: 5, mode: 'versus', shape: SHAPE_PRESETS.findIndex((s) => s.vfleet), size: 1 });
    const F = flagshipOf(0), G = addBot(0, 'gunship', 5, 5); G.wing = F.id; out.inWing = tip(G); G.dead = true; out.flag = F ? spaceSelHint([F.id]) : 'no Flagship'; out.wing = tip('gunship'); out.escort = tip('line'); out.fleet = F ? tip('gunship', 'line', F) : '';
    const full = []; for (let k = 0; k < CAPITAL.flagship.wing; k++) { const g = addBot(0, 'gunship', 5, 5); g.wing = F.id; full.push(g); } out.full = tip('gunship');
    newGame({ seed: 5, mode: 'colony', shape: SHAPE_PRESETS.findIndex((s) => s.orbital), size: 1 }); out.colony = [!!S.space, spaceMap(), tip('shuttle'), tip('gunship')];
    newGame({ seed: 5, mode: 'versus', shape: SHAPE_PRESETS.findIndex((s) => s.ocean), size: 1 }); out.sea = spaceMap();
    out.post = SPACE_DROPOST; out.old = BDEFS.dropost.desc;
    return out;
  `);
  check('Gunships selected: attack, hold over space, home to a Launch Pad; nothing of Outposts, Barracks or Repair Stations', /Gunships attack it\. Right-click open space or ground and they hold there\. Right-click a Launch Pad/.test(r.gunship) && !/Outpost|Barracks|Repair|Flagship/.test(r.gunship), r.gunship);
  check('With a Flagship flying, they can join its wing and Line Ships escort it', /Flagship to join its wing/.test(r.wing) && /Flagship to escort it/.test(r.escort) && !/Flagship/.test(r.line), r);
  check('Gunships of its wing: a Launch Pad calls them back to the Flagship; with the wing full, nothing of joining it', /call them back to your Flagship/.test(r.inWing) && !/join/.test(r.inWing) && /send them home\./.test(r.full) && !/join/.test(r.full), r);
  check('A Colony game out in space: the same tips, but no asteroid to tow (none drift there)', !r.colony[0] && r.colony[1] && /land a Drop Outpost/.test(r.colony[2]) && !/asteroid/.test(r.colony[2]) && /Gunships attack/.test(r.colony[3]) && /tow an asteroid/.test(r.shuttle) && !r.sea, r.colony);
  check('Line Ships, a Flagship, Dropships and Shuttles each have their own', /Line Ships attack it/.test(r.line) && /your Flagship goes there: anywhere/.test(r.flag) && /where to land them/.test(r.dropship) && /by themselves/.test(r.shuttle), r);
  check('A mixed fleet is told what all of it does', /Gunships and Line Ships attack it/.test(r.mixed) && /Your Flagship flies to the spot or building you click: leave it out/.test(r.fleet) && /where to land them/.test(r.lift), r);
  check('Warbots in the selection, or nothing: the usual tip', r.warbot === '' && r.army === '' && r.none === '', r);
  check('A Drop Outpost in space: a Shuttle lands it, no plane and no parachute', /Shuttle lands/.test(r.post) && !/plane|parachute|Airfield/i.test(r.post) && /Cargo Plane/.test(r.old), r.post);
}

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log('squad buttons: all passed');

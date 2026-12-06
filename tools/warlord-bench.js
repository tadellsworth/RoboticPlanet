// The Warlord bench (the owner's ask of Dec 5 2026): the rival against a player-like opponent that turtles, then
// pushes, the way the owner beats it on Long haul and Standard. Colony 2 is the rival at the chosen level and doctrine;
// colony 1 is "the turtler", a scripted player. It runs the colony's economy and local defence on the computer's own
// code as a Warden (turtle), with these changes, all from this file:
// - Its economy runs at the rival's level rate (TURTLER_RATE=level, the default: the computer's economy code standing in
//   for a person's, which wastes less), or a human's plain rate and opening stock (TURTLER_RATE=human). No other help.
// - It never strikes first: no raids, no marches, no attacks on forts, no Outposts pushed toward the rival. It does
//   answer: raids on its land, guns over its buildings, an army parked at its gates (the computer's own aiCounterRaid,
//   aiClearGuns, aiSally, home guard).
// - Layered guns at the way the rival comes: on top of the Warden's turrets, walls and Keeps, Mortar Pits, Bunkers and
//   Minigun Nests by its fort nearest the rival and by its Command Base, aimed along that way (TURTLER.guns, by minute).
// - From 12 minutes it masses (its army target lifted to TURTLER.mass); from 16 it pushes with everything: once its army is TURTLER.push
//   strong and well ahead of the rival's (or very big, or late), it storms the rival's Command Base with all it can
//   gather, Bulwarks and Torches with it (the computer's own storm: aiStage, aiStorm, the guns first). A push that is
//   beaten comes home and it masses again. (Howitzers are switched off for everyone, BOTS_OFF: neither side has any.)
// - The turtler runs the same AI code as the rival: a change to the rival's economy or defence that should not be the
//   turtler's too (it stands in for a person) is kept off for colony 1 here, as aiRaid and aiMarch are below.
// Per game it prints one JSON line: the winner and minutes; the rival's attacks (size, kind, what they hit, what they
// lost and what they killed in 3 minutes, and whether they broke in: a gun, fort or a building by the turtler's
// Command Base taken); the turtler's pushes (size, what the rival had there to meet it, guns it lost, how it ended);
// and the rival's waste (megastructure sites never finished, buildings it took down, minutes with no Bot Foundry at
// work, Alloy and Chips piled up, minutes dry of Ammo with warbots unarmed). Its `snaps` (20, 30, 45 minutes) and `end`
// also give each side's civilians by kind (`civ`), army robots made and lost so far, the other side's killed, and what
// its lost ones were doing (`lostBy`: march, group, attack, home, or f:TASK out in the field).
// node tools/warlord-bench.js MAP SEED SIZE ROUGH MINUTES [difficulty] [rival-doctrine] [git-ref|-]
//   e.g. node tools/warlord-bench.js "Long haul" 11 3 2 75 warlord balanced
//   (the set: Standard on Immense, 4 2, and Long haul on Huge, 3 2; seeds 3, 7, 11, 21, 25; Warlord; 75 minutes. The
//   big bench, 24 games two at a time with the steadier measures summed up: tools/warlord-bench-set.js)
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const [shape, seedArg, sizeArg, roughArg, minutesArg, difficulty = 'warlord', doctrine = 'balanced', revision = '-'] = process.argv.slice(2);
const seed = Number(seedArg), size = Number(sizeArg), rough = Number(roughArg), minutes = Number(minutesArg);
if (!shape || !Number.isInteger(seed) || !Number.isInteger(size) || !Number.isInteger(rough) || !(minutes > 0)) {
  throw new Error('Use: node tools/warlord-bench.js MAP SEED SIZE ROUGH MINUTES [difficulty] [rival-doctrine] [git-ref|-]');
}
const ref = revision === '-' ? null : revision, root = path.join(__dirname, '..');
const read = (file) => ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 4e6 }) : readFileSync(path.join(root, file), 'utf8');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((n) => read('js/' + n + '.js')).join('\n');
const game = new Function('sfx', source + `
  return ({ shape, seed, size, rough, minutes, difficulty, doctrine, rate }) => {
    const jitter = Number(process.env.BENCH_JITTER || 0) | 0;
    const shapeId = SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase());
    if (shapeId < 0) throw new Error('Unknown map ' + shape);
    if (!DIFFICULTY[difficulty] || !isDoctrine(doctrine)) throw new Error('Invalid scenario');
    newGame({ shape: shapeId, seed, size, rough, players: 2, humans: [], mode: 'versus', difficulty, style: doctrine,
      nuke: true, mega: true, events: false, murmur: 'active', victory: 'capture' });
    S.watch = true;
    const ME = 0, RV = 1;
    // The turtler: a Warden on a human's rules (the plain rate, the plain opening stock).
    const TURTLER = {
      from: 960, massFrom: 720, push: 28, ahead: 1.25, plus: 4, big: 40, late: 2400, lateN: 22, mass: 44, again: 0.9,
      // Its extra guns by minute: [minute, type] (each wanted from then on, by the fort nearest the rival or the base).
      guns: [[6, 'mortar'], [9, 'bunker'], [12, 'mortar'], [15, 'minigun'], [18, 'bunker'], [21, 'mortar'], [25, 'bunker'], [29, 'minigun'], [33, 'mortar']],
    };
    {
      const P = S.players[ME], L = getE(P.lander);
      P.style = 'turtle';
      if (rate === 'human') { P.mult = 1; for (const g in START_STOCK) L.stock[g] = START_STOCK[g]; }
      else P.mult = DIFFICULTY[difficulty].mult;
    }
    const r1 = (x) => Math.round(x * 10) / 10, mins = () => r1(S.time / 60);
    const GUNS = new Set(['turret', 'minigun', 'bunker', 'disruptor', 'mortar', 'flak', 'keep']);
    const armyOf = (q) => S.bots.filter((u) => !u.dead && u.owner === q && isArmy(u));
    const gunsNear = (q, x, y, r) => { const o = {}; for (const b of S.buildings) if (!b.dead && b.built && b.owner === q && (GUNS.has(b.type) || BDEFS[b.type].barrier) && dist2(b.x, b.y, x, y) <= r * r) o[b.type] = (o[b.type] || 0) + 1; return o; };
    // Buildings lost to the other colony (taken, shot down, shelled or bombed): once each.
    const lost = [[], []], seen = new Set();
    const lose = (b, by) => {
      if (seen.has(b.id) || b.owner < 0 || b.owner > 1 || by === b.owner || by < 0 || by > 1 || !b.built) return;
      seen.add(b.id);
      const L = getE(S.players[b.owner].lander);
      lost[b.owner].push({ t: S.time, type: b.type, gun: GUNS.has(b.type), fort: !!BDEFS[b.type].mil && !GUNS.has(b.type), wall: !!BDEFS[b.type].barrier,
        home: !!L && dist2(b.x, b.y, L.x, L.y) <= 100 });
    };
    const take = captureBuilding;
    captureBuilding = (b, by) => { lose(b, by); return take(b, by); };
    const taken = fortTaken;
    fortTaken = (b, by) => { lose(b, by); return taken(b, by); };
    const wreck = destroyBuilding;
    destroyBuilding = (b, burn, quiet) => { if (!b.dead && !b.gone && b.built && b.owner >= 0 && b.owner <= 1 && S.time - (b.lastHit || -99) < 3) lose(b, 1 - b.owner); return wreck(b, burn, quiet); };
    // Army losses, by colony, with time.
    const fell = [[], []], lostBy = [{}, {}];
    const kill = killBot;
    // (TERRAFALL_BENCH_DEATHS=1: where each of the rival's army fell, and what stood round it: the turtler's guns within
    // 10 tiles, its army within 8, the Murmur within 8, and whether it was on the turtler's land.)
    const deaths = [], why = process.env.TERRAFALL_BENCH_DEATHS === '1';
    killBot = (u, quiet) => {
      if (!u.dead && (u.owner === 0 || u.owner === 1) && isArmy(u)) {
        fell[u.owner].push(S.time);
        // (what it was doing: on a march or storm, a raid or other Army Group, an attack, at home, out in the field)
        const P = S.players[u.owner], L = getE(P.lander), rid = u.task && u.task.type === 'hold' ? u.task.rally : 0;
        const cause = rid && (rid === P.march || (P.stormOn && P.stormOn.id === rid)) ? 'march' : u.grp ? 'group' : u.task && u.task.type === 'attack' ? 'attack'
          : u.inside || (L && dist2(u.x, u.y, L.x, L.y) <= 400) ? 'home' : 'f:' + (u.task ? u.task.type : 'none'); // (out in the field: by its task)
        lostBy[u.owner][cause] = (lostBy[u.owner][cause] || 0) + 1;
        if (why && u.owner === RV) {
          const near = (f, r) => S.bots.filter((v) => !v.dead && f(v) && dist2(v.x, v.y, u.x, u.y) <= r * r).length;
          const guns = S.buildings.filter((b) => !b.dead && b.built && b.owner === ME && GUNS.has(b.type) && dist2(b.x + 0.5, b.y + 0.5, u.x, u.y) <= 100).map((b) => b.type);
          deaths.push([r1(S.time / 60), Math.round(u.x), Math.round(u.y), guns.join('+'), near((v) => v.owner === ME && isArmy(v), 8), near((v) => isWild(v.owner), 8), S.owner[tIdx(Math.floor(u.x), Math.floor(u.y))] === ME ? 1 : 0, u.task ? u.task.type : '']);
        }
      }
      return kill(u, quiet);
    };
    // Army robots made, by colony (the bench's warbots built against lost).
    const madeArmy = [0, 0];
    const born = addBot;
    addBot = function (owner, type, ...rest) { const u = born.call(this, owner, type, ...rest); if ((owner === 0 || owner === 1) && BOTS[type] && BOTS[type].army) madeArmy[owner]++; return u; };
    // The rival's waste: buildings it took down, megastructure sites.
    const downs = [], megas = new Map();
    const dem = demolish;
    demolish = (b) => {
      if (b && !b.dead && b.owner === RV) { const c = BDEFS[b.type].cost || {}; downs.push({ t: mins(), type: b.type, built: !!b.built, alloy: b.built ? c.alloy || 0 : b.stock.alloy || 0, chip: b.built ? c.chip || 0 : b.stock.chip || 0 }); }
      return dem(b);
    };
    // The turtler holds: no raids, attacks, marches or forward Outposts, but in a push.
    const P0 = S.players[ME];
    const raid = aiRaid, scorch = aiRaidScorch, march = aiMarch, push = aiPush, place = placeSite;
    // (The turtler stands in for a person, whose play doesn't change with the rival's code: a new rival rule goes behind
    // a function of the player that is wrapped off for colony 1 here, checked for with typeof so an older git-ref runs
    // too, e.g. if (typeof aiNewRule === 'function') { const f = aiNewRule; aiNewRule = (p) => p !== ME && f(p); }.
    // The variants of Dec 6 2026 did so: rival-experiments/econ-* and lean-* on origin.)
    // (BENCH_JITTER=k, the noise check: the rival's first think k steps late, nothing else. Its rules are the same, but
    // the game takes another course from there, as two near-identical versions of the rival's code do.)
    if (jitter) S.players[RV].aiT = (jitter + 1) * SIM_STEP;
    aiRaid = (p, lvl) => (p === ME ? undefined : raid(p, lvl));
    aiRaidScorch = (p) => (p === ME ? undefined : scorch(p));
    aiMarch = (...a) => (a[0] === ME ? false : march(...a));
    aiPush = (...a) => (a[0] === ME ? undefined : push(...a));
    placeSite = (owner, type, i, j, ...rest) => {
      const L = getE(S.players[owner].lander), F = getE(S.players[1 - owner].lander);
      // (its forward Outposts: the computer's march toward the rival, none past halfway)
      if (owner === ME && type === 'outpost' && L && F && dist2(i, j, F.x, F.y) < dist2(i, j, L.x, L.y)) return { ok: false, reason: 'bench: no forward Outposts' };
      const r = place(owner, type, i, j, ...rest), b = r && r.ok && r.building;
      if (b && owner === RV && BDEFS[type].mega) megas.set(b.id, { t: mins(), type, done: null, fell: null });
      return r;
    };
    // The rival's attacks: launches of 3 or more.
    const attacks = [];
    let thinking = -1;
    // (who sent it: the rival's function that called sendAttack or sendToRally)
    const caller = () => { const m = /at (ai[A-Za-z]+)/.exec((new Error().stack || '').split('\\n').slice(3).join('\\n')); return m ? m[1] : '?'; };
    const note = (kind, ids, target) => {
      const L = getE(P0.lander);
      attacks.push({ t: S.time, kind, by: caller(), n: ids.length, ids, target: target ? target.type : '', near: target && L ? Math.round(dist(target.x, target.y, L.x, L.y)) : null,
        guns: target ? Object.values(gunsNear(ME, target.x, target.y, 10)).reduce((a, b) => a + b, 0) : 0 });
    };
    const send = sendAttack;
    sendAttack = (owner, target, ...rest) => {
      const before = new Set(S.bots.filter((u) => !u.dead && u.owner === owner && u.task && u.task.type === 'attack' && u.task.target === target.id).map((u) => u.id));
      const n = send(owner, target, ...rest);
      if (owner === RV && n >= 3 && target.owner === ME) note('attack', S.bots.filter((u) => !u.dead && u.owner === RV && u.task && u.task.type === 'attack' && u.task.target === target.id && !before.has(u.id)).map((u) => u.id), target);
      return n;
    };
    const rally = sendToRally;
    sendToRally = function (owner, i, j, count, rear, hurry, lead) {
      const res = rally.apply(this, arguments);
      if (owner === RV && res && res.sent >= 3 && rear && thinking === RV) {
        let nb = null, nd = Infinity;
        for (const b of S.buildings) if (!b.dead && b.owner === ME) { const d = dist2(b.x, b.y, i, j); if (d < nd) { nd = d; nb = b; } }
        const tgt = { type: (S.owner[tIdx(i, j)] === ME ? 'flag(turtler land)' : 'flag') + (nb && nd <= 16 ? ':' + nb.type : ''), x: i, y: j };
        note(S.players[RV].stormOn && S.players[RV].stormOn.id === res.rally.id ? 'storm' : 'march', rallyMembers(res.rally.id).map((u) => u.id), tgt);
      }
      return res;
    };
    // The turtler's guns and pushes.
    const pushes = [];
    let pushAt = TURTLER.push;
    const think = aiThink;
    aiThink = (p) => {
      thinking = p;
      if (p === ME && !P0.out) turtler();
      think(p);
      thinking = -1;
    };
    function turtler() {
      const P = P0, L = getE(P.lander), R = S.players[RV], F = getE(R.lander);
      if (!L || !F || L.owner !== ME || F.owner !== RV) return;
      P.nextAttack = Infinity; // (no attacks on its own: aiThink's step 5)
      const me = playerBuildings(ME), counts = {};
      for (const b of me) counts[b.type] = (counts[b.type] || 0) + 1;
      // Layered guns: the next one due, by the fort nearest the rival (every other one by the Command Base), aimed along the way it comes.
      if (!(P.defWant && S.time < P.defWant.until) && S.time - (P.benchGunT || -999) > 45) {
        const due = {};
        for (const [m, type] of TURTLER.guns) if (S.time >= m * 60) due[type] = (due[type] || 0) + 1;
        const type = Object.keys(due).find((k) => (counts[k] || 0) < due[k]);
        if (type) {
          const forts = me.filter((b) => b.built && landFort(BDEFS[b.type])).sort((a, c) => dist2(a.x, a.y, F.x, F.y) - dist2(c.x, c.y, F.x, F.y));
          const at = (P.benchGunN = (P.benchGunN || 0) + 1) % 2 && forts[0] ? forts[0] : L;
          const d = dist(at.x, at.y, F.x, F.y) || 1, k = Math.min(type === 'mortar' ? 7 : 4, d / 2);
          P.defWant = { type, n: (counts[type] || 0) + 1, until: S.time + 150, x: at.x, y: at.y, ax: Math.round(at.x + (F.x - at.x) / d * k), ay: Math.round(at.y + (F.y - at.y) / d * k) };
          P.benchGunT = S.time;
        }
      }
      const army = armyOf(ME), armed = army.filter(botArmed).length, foe = armyOf(RV).length;
      // A push under way: it runs as the computer's storm (aiStorm). Noted when it ends.
      const cur = pushes[pushes.length - 1];
      if (cur && cur.end === null && !P.stormOn) {
        cur.end = mins(); cur.back = rallyMembers(cur.rally).length || army.filter((u) => cur.ids.includes(u.id)).length;
        cur.rivalGunsLost = lost[RV].filter((x) => x.t >= cur.t0 && (x.gun || x.wall)).length;
        cur.rivalFortsLost = lost[RV].filter((x) => x.t >= cur.t0 && x.fort).length;
        cur.rivalArmyLost = fell[RV].filter((t) => t >= cur.t0).length;
        cur.result = cur.rivalGunsLost + cur.rivalFortsLost >= 2 ? 'broke in' : 'held';
        pushAt = Math.max(TURTLER.push, Math.ceil(cur.n * TURTLER.again));
      }
      // (A person's push takes as long as the walk takes: the computer's storm gives up forming after five minutes, too
      // short across Long haul, so the clock is held while most of the band is still on its way.)
      if (P.stormOn && !P.stormOn.go) { const r = rallyById(P.stormOn.id); if (r && rallyMembers(r.id).filter(botArmed).length * 5 >= P.stormOn.n * 3) P.lastMarch = S.time; }
      if (P.stormOn) { if (cur && cur.end === null && P.stormOn.go && !cur.arrived) { cur.arrived = mins(); cur.metBy = armyOf(RV).filter((u) => dist2(u.x, u.y, F.x, F.y) <= 256).length; } return; }
      // Massing (from TURTLER.massFrom: its economy first, as a person turtling builds it): the army target lifted, Bulwarks to lead.
      if (S.time < TURTLER.massFrom) return;
      P.massFor = { need: TURTLER.mass, until: S.time + 60, march: true };
      if (armed >= pushAt * 0.6) P.shieldWant = S.time;
      const go = (armed >= pushAt && armed >= foe * TURTLER.ahead + TURTLER.plus) || armed >= TURTLER.big || (S.time >= TURTLER.late && armed >= TURTLER.lateN && armed >= foe);
      if (!go || P.homeCall > S.time || S.time < TURTLER.from) return;
      const by = aiStage(ME, F);
      if (!by) return;
      const res = sendToRally(ME, by.i, by.j, 80, 'all', false, true);
      if (!res || !res.rally) return;
      // (and every armed unit out in the field, as a person drag-selects the army: home guard, sorties, crate pickers)
      let slot = rallyMembers(res.rally.id).length;
      for (const u of army) if (!u.inside && !u.grp && botArmed(u) && !BOTS[u.type].air && !(u.task && u.task.rally === res.rally.id)) { u.task = { type: 'hold', rally: res.rally.id, slot: slot++ }; u.path = null; res.sent++; }
      if (res.sent < Math.min(pushAt * 0.7, foe + TURTLER.plus)) { recallRally(res.rally.id); P.benchShort = (P.benchShort || 0) + 1; return; } // (most of it held in forts it can't empty: not yet)
      P.march = res.rally.id; P.lastMarch = S.time; P.massFor = null;
      P.stormOn = { id: res.rally.id, base: F.id, foe: RV, n: res.sent, go: 0 };
      P.siegeAt = { x: F.x, y: F.y, until: S.time + 600 };
      const ids = rallyMembers(res.rally.id).map((u) => u.id), kinds = {};
      for (const id of ids) { const u = getE(id); kinds[u.type] = (kinds[u.type] || 0) + 1; }
      pushes.push({ t: mins(), t0: S.time, n: res.sent, kinds, rally: res.rally.id, ids, rivalArmy: foe, rivalAtBase: armyOf(RV).filter((u) => dist2(u.x, u.y, F.x, F.y) <= 256).length,
        rivalGuns: gunsNear(RV, F.x, F.y, 16), end: null });
    }
    // Per minute: the rival's Foundries, goods and Ammo.
    const waste = { noFoundry: 0, foundryIdle: 0, ammoDry: 0, unarmed: 0, alloyPile: 0, chipPile: 0, alloyMax: 0, chipMax: 0, minutes: 0 };
    const cap = Math.round(minutes * 60 / SIM_STEP), perMin = Math.round(60 / SIM_STEP);
    const track = [];
    const fdState = {}, every10 = Math.round(10 / SIM_STEP);
    // The steadier measures (the big bench, tools/warlord-bench-set.js): each colony's Bot Foundry every 10 s, sorted
    // as at work, waiting for Alloy, for Chips, at the bot limit, without its Worker (none, away or charging), turned
    // off (the computer's own call: its army big enough, Fuel short), none built, or else; and at SNAP minutes each side's army, those looks so far, and the Alloy and Chips made so far.
    const fdLook = (q) => {
      const fd = playerBuildings(q).filter((b) => b.built && b.type === 'foundry');
      if (!fd.length) return 'none';
      if (fd.some((b) => !(b.mode === 'off' || b.paused || !b.staff) && /^Working/.test(b.status || ''))) return 'work';
      const st = fd.map((b) => b.mode === 'off' || b.paused ? 'off' : !b.staff ? 'staff' : b.status || '');
      return st.some((x) => /^Waiting for Alloy/.test(x)) ? 'alloy' : st.some((x) => /^Waiting for Chip/.test(x)) ? 'chips' : st.some((x) => /^Bot limit/.test(x)) ? 'limit'
        : st.some((x) => x === 'staff' || /^(Worker|Needs a worker)/.test(x) || /went to help/.test(x)) ? 'staff' : st.includes('off') ? 'off' : 'other';
    };
    const civOf = (q) => {
      const o = { worker: 0, hauler: 0, truck: 0, other: 0 };
      for (const u of S.bots) if (!u.dead && u.owner === q && !isArmy(u) && !BOTS[u.type].war) {
        if (u.type === 'worker' || u.type === 'hauler') o[u.type]++; else if (u.type === 'truck' || u.type === 'tanker' || u.type === 'roadtrain') o.truck++; else o.other++;
      }
      return o;
    };
    const fdc = [{}, {}], snaps = {}, SNAP = [20, 30, 45];
    const snap = () => {
      const o = {};
      for (const q of [ME, RV]) {
        const P = S.players[q], n = Object.values(fdc[q]).reduce((a, b) => a + b, 0) || 1, pc = (k) => Math.round(100 * (fdc[q][k] || 0) / n);
        o[q ? 'rival' : 'turtler'] = { army: armyOf(q).length, fd: { work: pc('work'), alloy: pc('alloy'), chips: pc('chips'), limit: pc('limit'), staff: pc('staff'), off: pc('off'), none: pc('none'), other: pc('other') },
          alloy: Math.round((P.made && P.made.alloy) || 0), chips: Math.round((P.made && P.made.chip) || 0), bots: botCount(q),
          // (the civilians by kind, and the army made and lost so far, and the other side's army killed so far)
          civ: civOf(q), armyMade: madeArmy[q], armyLost: fell[q].length, killed: fell[1 - q].length, lostBy: { ...lostBy[q] } };
      }
      return o;
    };
    while (S.winner < 0 && S.tick < cap) {
      simStep(SIM_STEP);
      if (S.tick % every10 === 0) {
        const fd = playerBuildings(RV).filter((b) => b.built && b.type === 'foundry');
        const k = !fd.length ? 'none' : fd.some((b) => !(b.mode === 'off' || b.paused || !b.staff || /^(Waiting|No |Idle|Bot limit)/.test(b.status || ''))) ? 'working'
          : fd[0].mode === 'off' ? 'off' : !fd[0].staff ? 'unstaffed' : (fd[0].status || '?').replace(/:.*/, '');
        fdState[k] = (fdState[k] || 0) + 1;
        for (const q of [ME, RV]) { const c = fdLook(q); fdc[q][c] = (fdc[q][c] || 0) + 1; }
      }
      if (S.tick % perMin === 0 && SNAP.includes(Math.round(S.time / 60))) snaps[Math.round(S.time / 60)] = snap();
      if (S.tick % perMin) continue;
      for (const a of attacks) if (a.alive === undefined && S.time >= a.t + 180) a.alive = a.ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === RV; }).length;
      const R = S.players[RV], goods = playerGoods(RV), fd = playerBuildings(RV).filter((b) => b.built && b.type === 'foundry'), ra = armyOf(RV);
      waste.minutes++;
      if (!fd.length) waste.noFoundry++;
      else if (fd.every((b) => b.mode === 'off' || b.paused || !b.staff || /Waiting|No /.test(b.status || ''))) waste.foundryIdle++;
      if ((goods.ammo || 0) < 1 && ra.some((u) => !botArmed(u))) waste.ammoDry++;
      waste.unarmed += ra.length ? ra.filter((u) => !botArmed(u)).length / ra.length : 0;
      waste.alloyPile += goods.alloy || 0; waste.chipPile += goods.chip || 0;
      waste.alloyMax = Math.max(waste.alloyMax, goods.alloy || 0); waste.chipMax = Math.max(waste.chipMax, goods.chip || 0);
      for (const [id, m] of megas) { const b = getE(id); if (m.done === null && b && !b.dead && b.built) m.done = mins(); if (m.fell === null && (!b || b.dead)) m.fell = mins(); }
      if (S.tick % (perMin * 5) === 0) track.push([mins(), armyOf(ME).length, ra.length, playerBuildings(ME).filter((b) => b.built).length, playerBuildings(RV).filter((b) => b.built).length]);
    }
    // The rival's attacks: what each lost and did in its first three minutes.
    const atk = attacks.map((a) => {
      const w = (t) => t >= a.t && t < a.t + 180, gone = lost[ME].filter((x) => w(x.t));
      const alive = a.alive ?? a.ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === RV; }).length; // (alive three minutes on)
      return { t: r1(a.t / 60), kind: a.kind, by: a.by, n: a.n, target: a.target, near: a.near, guns: a.guns, lostOwn: a.n - alive, killedArmy: fell[ME].filter(w).length,
        tookGuns: gone.filter((x) => x.gun || x.wall).length, tookForts: gone.filter((x) => x.fort).length, broke: gone.some((x) => x.gun || x.fort || x.home) };
    });
    const cur = pushes[pushes.length - 1];
    if (cur && cur.end === null) { cur.end = mins(); cur.result = S.winner === ME ? 'won' : 'open'; cur.rivalGunsLost = lost[RV].filter((x) => x.t >= cur.t0 && (x.gun || x.wall)).length; cur.rivalFortsLost = lost[RV].filter((x) => x.t >= cur.t0 && x.fort).length; }
    const big = atk.filter((a) => a.n >= 6);
    return { shape, seed, size, rough, difficulty, doctrine, rate, winner: S.winner < 0 ? null : S.winner + 1, time: mins(),
      rival: { attacks: atk.length, big: big.length, broke: atk.filter((a) => a.broke).length, maxN: Math.max(0, ...atk.map((a) => a.n)),
        lost: atk.reduce((n, a) => n + a.lostOwn, 0), killedArmy: fell[ME].length, lostArmy: fell[RV].length, tookGuns: lost[ME].filter((x) => x.gun || x.wall).length, tookForts: lost[ME].filter((x) => x.fort).length, tookHome: lost[ME].filter((x) => x.home).length,
        firstBreak: (atk.find((a) => a.broke) || {}).t ?? null },
      turtler: { short: P0.benchShort || 0, pushes: pushes.map(({ ids, rally, t0, ...p }) => p), lostArmy: fell[ME].length, gunsAtEnd: Object.values(gunsNear(ME, getE(P0.lander)?.x ?? 0, getE(P0.lander)?.y ?? 0, 30)).reduce((a, b) => a + b, 0) },
      waste: { ...waste, foundry: fdState, unarmed: r1(waste.unarmed / Math.max(1, waste.minutes)), alloyPile: Math.round(waste.alloyPile / Math.max(1, waste.minutes)), chipPile: Math.round(waste.chipPile / Math.max(1, waste.minutes)),
        megas: [...megas.values()], downs: downs.length, downsBuilt: downs.filter((d) => d.built).length, downAlloy: downs.reduce((n, d) => n + d.alloy, 0), downChip: downs.reduce((n, d) => n + d.chip, 0),
        downTypes: downs.reduce((o, d) => (o[d.type] = (o[d.type] || 0) + 1, o), {}) },
      track, snaps, end: snap(), attacks: atk, ...(why ? { deaths } : {}) };
  };
`)(() => {});
console.log(JSON.stringify({ ref: ref || 'working tree', ...game({ shape, seed, size, rough, minutes, difficulty, doctrine, rate: process.env.TURTLER_RATE || 'level' }) }));

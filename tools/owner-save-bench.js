// The owner's own games as bench targets (Dec 17 2026, the turtle analysis): load a save (plain or .gz, e.g.
// tools/bench-saves/*.json.gz), print what each colony has, then play it on for MINUTES game minutes with the computer
// rivals as they are and colony 1 (the owner) left to run itself: no new orders from him, his guns, garrisons and
// workers acting on their own (OWNER=idle, the default), or run by the computer as a Warden that never strikes first
// (OWNER=ai: no raids, marches or pushes). The Uplink win is switched off so the game runs on.
// It prints one JSON line: `start` (each colony's doctrine, rate, buildings and robots by kind, land, goods made) and
// the run: a snap a minute (army, goods made, buildings, land, Uplinks held), the rivals' attacks (3 or more robots
// sent at a building, or marched to a flag: who, on whom, how many), every army robot that died (whose, where, whether
// on the owner's land, the owner's guns within 11 tiles, and who shot it last: the building on the shot's source
// tile, else the nearest robot to it), and the owner's buildings lost.
// node tools/owner-save-bench.js SAVE MINUTES [idle|ai]
//   e.g. node tools/owner-save-bench.js tools/bench-saves/ffa4-immense-warlord-dec17-min43.json.gz 15
const { readFileSync } = require('node:fs');
const { gunzipSync } = require('node:zlib');
const path = require('node:path');

const [file, minArg = '0', mode = process.env.OWNER || 'idle'] = process.argv.slice(2);
if (!file || !(Number(minArg) >= 0) || !['idle', 'ai'].includes(mode)) throw new Error('Use: node tools/owner-save-bench.js SAVE MINUTES [idle|ai]');
const raw = readFileSync(file);
const save = JSON.parse((/\.gz$/.test(file) ? gunzipSync(raw) : raw).toString('utf8')).game;
const modules = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const code = modules.map((n) => readFileSync(path.join(__dirname, '..', 'js', n + '.js'), 'utf8')).join('\n');
const out = new Function('sfx', 'SAVE', 'MIN', 'MODE', code + `
  deserializeGame(SAVE);
  UPLINK.hold = 1e9;
  const OWN = 0, r1 = (x) => Math.round(x * 10) / 10, t0 = S.time;
  const GUN = new Set(['turret', 'minigun', 'bunker', 'disruptor', 'mortar', 'flak', 'keep', 'silo']);
  const start = { minute: r1(t0 / 60), map: S.W + 'x' + S.H, difficulty: S.difficulty, victory: S.victory, upClock: S.upClock, players: S.players.map((P) => {
    const blds = {}, bots = {};
    for (const b of S.buildings) if (!b.dead && b.built && b.owner === P.id) blds[b.type] = (blds[b.type] || 0) + 1;
    for (const u of S.bots) if (!u.dead && u.owner === P.id) bots[u.type] = (bots[u.type] || 0) + 1;
    return { id: P.id, ai: !!P.ai, out: !!P.out, style: P.style || null, mult: r1(P.mult || 1), land: r1(landShare(P.id) * 100), blds, bots, made: P.made, madeBots: P.madeBots, lost: (P.stats || {}).lost };
  }) };
  const P0 = S.players[OWN];
  if (MODE === 'ai') {
    P0.ai = true; P0.style = 'turtle'; P0.mult = 1;
    const raid = aiRaid, march = aiMarch, push = aiPush;
    aiRaid = (p, l) => (p === OWN ? undefined : raid(p, l));
    aiMarch = (...a) => (a[0] === OWN ? false : march(...a));
    aiPush = (...a) => (a[0] === OWN ? undefined : push(...a));
  }
  // Who shot a robot last: the building on the shot's source tile, else the nearest robot of another colony to it.
  const dmgB = damageBot;
  damageBot = function (u, dmg, sx, sy) {
    if (sx !== undefined && !u.dead) {
      let by = null; const i = Math.floor(sx), j = Math.floor(sy);
      if (inMap(i, j)) { const b = S.bAt[tIdx(i, j)] && getE(S.bAt[tIdx(i, j)]); if (b && !b.dead && b.owner !== u.owner) by = { o: b.owner, k: 'b:' + b.type }; }
      if (!by) { let nd = 2.25; for (const v of S.bots) { if (v.dead || v.owner === u.owner) continue; const d = dist2(v.x, v.y, sx, sy); if (d < nd) { nd = d; by = { o: v.owner, k: 'u:' + v.type }; } } }
      if (by) u._by = by;
    }
    return dmgB.apply(this, arguments);
  };
  const deaths = [], ownLost = [], attacks = [], when = () => r1((S.time - t0) / 60);
  const kill = killBot;
  killBot = (u, quiet) => {
    if (!u.dead && isArmy(u) && u.owner >= 0 && u.owner < S.players.length) {
      const x = Math.floor(u.x), y = Math.floor(u.y);
      const guns = S.buildings.filter((b) => !b.dead && b.built && b.owner === OWN && GUN.has(b.type) && dist2(b.x + 0.5, b.y + 0.5, u.x, u.y) <= 121).length;
      deaths.push({ t: when(), o: u.owner, type: u.type, x, y, onOwner: inMap(x, y) && S.owner[tIdx(x, y)] === OWN, guns, by: u._by || null, task: u.task ? u.task.type : '' });
    }
    return kill(u, quiet);
  };
  const wreck = destroyBuilding;
  destroyBuilding = (b, burn, quiet) => { if (!b.dead && b.owner === OWN && b.built && !b.gone && S.time - (b.lastHit || -99) < 3) ownLost.push({ t: when(), type: b.type, x: b.x, y: b.y }); return wreck(b, burn, quiet); };
  const take = captureBuilding;
  captureBuilding = (b, by) => { if (b.owner === OWN) ownLost.push({ t: when(), type: b.type, x: b.x, y: b.y, by, captured: true }); return take(b, by); };
  const send = sendAttack;
  sendAttack = (owner, target, ...rest) => { const n = send(owner, target, ...rest); if (owner !== OWN && n >= 3 && target && target.owner >= 0) attacks.push({ t: when(), o: owner, on: target.owner, n, target: target.type }); return n; };
  const rally = sendToRally;
  sendToRally = function (owner, i, j, count, rear) { const res = rally.apply(this, arguments); if (owner !== OWN && res && res.sent >= 3 && rear) attacks.push({ t: when(), o: owner, on: S.owner[tIdx(i, j)], n: res.sent, target: 'march@' + i + ',' + j }); return res; };
  const snaps = [];
  const snap = () => snaps.push({ m: when(), army: S.players.map((P) => S.bots.filter((u) => !u.dead && u.owner === P.id && isArmy(u)).length),
    made: S.players.map((P) => Math.round(sumValues(P.made || {}))), blds: S.players.map((P) => S.buildings.filter((b) => !b.dead && b.built && b.owner === P.id).length),
    land: S.players.map((P) => r1(landShare(P.id) * 100)), up: S.upHeld ? S.upHeld.slice() : null, out: S.players.map((P) => !!P.out) });
  snap();
  const end = S.tick + Math.round(MIN * 60 / SIM_STEP);
  let next = S.tick + Math.round(60 / SIM_STEP);
  while (S.tick < end && S.winner < 0) { simStep(SIM_STEP); if (S.tick >= next) { snap(); next += Math.round(60 / SIM_STEP); } }
  return { start, mode: MODE, minutes: MIN, winner: S.winner, snaps, attacks, deaths, ownLost };
`)(() => {}, save, Number(minArg), mode);
console.log(JSON.stringify(out));

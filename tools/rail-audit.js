// The rival's railways in an AI-vs-AI Versus game (rail signals, the owner's ask of Nov 29 2026): what each colony built
// (Rail Stations, track, loops, double track, Signals, Freight Trains), what its trains carried (goods delivered, trips),
// when it first saved up for a line and first laid one (firstSaved, firstLaid: Long haul), how long they waited at red signals, how often one gave way to another, collisions, and any train stuck waiting.
// node tools/rail-audit.js MAP SEED MINUTES [difficulty] [git-ref|-] [players] [peace]
// peace: every rival passive (it builds, grows and defends, never strikes first: P.passive), for an economy left to grow.
// e.g. node tools/rail-audit.js "Long haul" 11 60 normal
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const [shape, seedArg, minutesArg, difficulty = 'normal', revision = '-', playersArg = '2', peaceArg = ''] = process.argv.slice(2);
const peace = peaceArg === 'peace';
const players = Number(playersArg);
const seed = Number(seedArg), minutes = Number(minutesArg);
if (!shape || !Number.isInteger(seed) || !(minutes > 0)) throw new Error('Use: node tools/rail-audit.js MAP SEED MINUTES [difficulty] [git-ref|-]');
const root = path.join(__dirname, '..'), ref = revision === '-' ? null : revision;
const read = (file) => ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 4e6 }) : readFileSync(path.join(root, file), 'utf8');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((m) => read('js/' + m + '.js')).join('\n');
const run = new Function('sfx', source + `
  return ({ shape, seed, minutes, difficulty, players, peace }) => {
    const shapeId = SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase());
    if (shapeId < 0) throw new Error('Unknown map ' + shape);
    newGame({ shape: shapeId, seed, players, humans: [], mode: 'versus', difficulty, style: 'balanced', nuke: true, mega: true, events: false, murmur: 'active', victory: 'capture' });
    S.watch = true;
    if (peace) for (const P of S.players) P.passive = true;
    const C = S.players.map(() => ({ goods: 0, trips: 0, gave: 0, waitMax: 0 }));
    const haul = doHaul;
    doHaul = function (u, t, dt) {
      const rail = BOTS[u.type].rail && t.phase === 'toDst', n = (t.n || 1) + (t.mix ? sumValues(t.mix) : 0);
      haul(u, t, dt);
      if (rail && u.task !== t && !u.dead) { C[u.owner].goods += n; C[u.owner].trips++; }
    };
    const give = typeof trainGiveWay === 'function' ? trainGiveWay : null;
    if (give) trainGiveWay = function (y, x, r) { C[y.owner].gave++; return give(y, x, r); };
    const cap = Math.round(minutes * 60 / SIM_STEP);
    while (S.winner < 0 && S.tick < cap) {
      simStep(SIM_STEP);
      if (S.tick % 30 === 0) for (const u of S.bots) if (!u.dead && BOTS[u.type].rail && C[u.owner]) C[u.owner].waitMax = Math.max(C[u.owner].waitMax, u.rwaitT || 0);
      if (S.tick % 30 === 0) for (const P of S.players) if (C[P.id]) { // (when it first saved up for a line, and first laid one: Long haul, aiRail)
        if (P.railSave && C[P.id].saved == null) C[P.id].saved = S.time;
        if (P.rail && C[P.id].laid == null) C[P.id].laid = P.rail.t0;
        if (P.rail && P.rail.loops > (C[P.id].loops || 0)) C[P.id].loops = P.rail.loops;
        if (P.rail && P.rail.dbl) C[P.id].dbl = 1;
      }
    }
    const round = (v) => Math.round(v * 10) / 10;
    return { shape, seed, difficulty, minutes: round(S.time / 60), winner: S.winner < 0 ? null : S.winner + 1, railHits: S.railHits || 0,
      colonies: S.players.filter((P) => !isWild(P.id)).map((P) => {
        const p = P.id, B = typeof railBlocks === 'function' ? railBlocks() : null;
        let track = 0, sigs = 0;
        for (let t = 0; t < S.W * S.H; t++) if (S.rail[t] && wayOwner(t) === p) track++;
        for (const k in S.sig || {}) if (S.sig[k] === p) sigs++;
        const trains = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].rail);
        return { colony: p + 1, stations: S.buildings.filter((b) => !b.dead && b.owner === p && BDEFS[b.type].station && !BDEFS[b.type].terminal).length, track, signals: sigs,
          line: P.rail ? { tiles: P.rail.line.length, loops: P.rail.loops, double: P.rail.dbl, built: round(P.rail.t0 / 60), lastWait: P.rail.lastWait ?? null, yard: (getE(P.rail.a) || {}).yardStatus || '', ordered: ((getE(P.rail.a) || {}).yard || {}).freight || 0 } : null,
          firstSaved: C[p].saved == null ? null : round(C[p].saved / 60), firstLaid: C[p].laid == null ? null : round(C[p].laid / 60), loopsMax: C[p].loops || 0, doubled: !!C[p].dbl,
          trains: trains.length, goodsByTrain: C[p].goods, trips: C[p].trips, goodsPerMin: P.rail ? round(C[p].goods / Math.max(1, (S.time - P.rail.t0) / 60)) : 0,
          waitedPerTrainMin: trains.length && P.rail ? round((P.railWait || 0) / trains.length / Math.max(1, (S.time - P.rail.t0) / 60)) : 0, gaveWay: C[p].gave,
          maxWait: round(C[p].waitMax), stuckNow: trains.filter((u) => (u.rwaitT || 0) > 30).length };
      }) };
  };
`)(() => {});
console.log(JSON.stringify({ ref: ref || 'working tree', ...run({ shape, seed, minutes, difficulty, players, peace }), peace }));

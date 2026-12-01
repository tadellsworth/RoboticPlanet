// Workers based at Depots in AI-vs-AI games (the owner's ask of Dec 1 2026: "Keep N Workers here", crewDepots): how
// long the rivals' far construction sites wait for a builder. Both colonies are the computer at one level.
// For every construction site it records when its goods were first in (siteReady), when a builder first stood on it
// (progress), when it was finished, and how far it stands from its colony's Command Base; sites `far` tiles or more out
// are summed per colony (how many finished, the mean and median wait from goods-in to finished). Also each Depot set to
// keep Workers (when, how many) and how many Workers were based, sampled each minute.
// node tools/depot-workers-audit.js MAP SEED SIZE ROUGH MINUTES [difficulty] [git-ref|-] [far]
//   e.g. node tools/depot-workers-audit.js "Long haul" 11 3 2 45 hard
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const [shape, seedArg, sizeArg, roughArg, minutesArg, difficulty = 'hard', revision = '-', farArg = '20'] = process.argv.slice(2);
const seed = Number(seedArg), size = Number(sizeArg), rough = Number(roughArg), minutes = Number(minutesArg), far = Number(farArg);
if (!shape || !Number.isInteger(seed) || !Number.isInteger(size) || !Number.isInteger(rough) || !(minutes > 0)) throw new Error('Use: node tools/depot-workers-audit.js MAP SEED SIZE ROUGH MINUTES [difficulty] [git-ref|-] [far]');
const ref = revision === '-' ? null : revision, root = path.join(__dirname, '..');
const read = (file) => ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 4e6 }) : readFileSync(path.join(root, file), 'utf8');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((n) => read('js/' + n + '.js')).join('\n');
const game = new Function('sfx', source + `
  return ({ shape, seed, size, rough, minutes, difficulty, far }) => {
    const shapeId = SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase());
    if (shapeId < 0) throw new Error('Unknown map ' + shape);
    newGame({ shape: shapeId, seed, size, rough, players: 2, humans: [], mode: 'versus', difficulty, nuke: true, mega: true, events: false, murmur: 'active', victory: 'capture' });
    S.watch = true;
    const round = (v) => Math.round(v * 10) / 10;
    const sites = new Map(), depots = new Map(), based = [];
    const homeOf = (p) => getE(S.players[p].lander);
    const end = Math.round(minutes * 60 / SIM_STEP);
    for (let k = 0; k < end && S.winner < 0; k++) {
      simStep(SIM_STEP);
      if (k % 15) continue;
      for (const b of S.buildings) {
        if (b.owner < 0 || b.owner > 1 || BDEFS[b.type].barrier || BDEFS[b.type].earthwork) continue;
        let r = sites.get(b.id);
        if (!r) {
          if (b.built) continue;
          const L = homeOf(b.owner);
          r = { p: b.owner, type: b.type, d: L ? Math.hypot(b.x - L.x, b.y - L.y) : 0, born: S.time, ready: null, start: null, done: null, lost: false };
          sites.set(b.id, r);
        }
        if (r.done !== null) continue;
        if (b.dead) { r.lost = true; r.done = -1; continue; }
        if (r.ready === null && (siteReady(b) || b.built || b.progress > 0)) r.ready = S.time;
        if (r.start === null && (b.progress > 0 || b.built)) r.start = S.time;
        if (b.built) r.done = S.time;
        if (b.type === 'depot' && b.keepWk > 0 && !depots.has(b.id)) depots.set(b.id, { p: b.owner + 1, at: round(S.time), n: b.keepWk, d: round(r.d) });
      }
      for (const b of S.buildings) if (b.type === 'depot' && b.keepWk > 0 && !depots.has(b.id) && b.owner >= 0 && b.owner < 2) { const L = homeOf(b.owner); depots.set(b.id, { p: b.owner + 1, at: round(S.time), n: b.keepWk, d: L ? round(Math.hypot(b.x - L.x, b.y - L.y)) : 0 }); }
      if (k % 1800 === 0) based.push([0, 1].map((p) => S.bots.filter((u) => !u.dead && u.owner === p && u.base).length));
    }
    const per = [0, 1].map((p) => {
      const fs = [...sites.values()].filter((r) => r.p === p && r.d >= far && r.ready !== null);
      const done = fs.filter((r) => r.done > 0), waits = done.map((r) => r.done - r.ready).sort((a, b) => a - b);
      const toStart = fs.filter((r) => r.start !== null).map((r) => r.start - r.ready).sort((a, b) => a - b);
      const open = fs.filter((r) => r.done === null).length;
      return { colony: p + 1, far: fs.length, done: done.length, open, lost: fs.filter((r) => r.lost).length,
        waitMean: waits.length ? round(waits.reduce((a, b) => a + b, 0) / waits.length) : null, waitMedian: waits.length ? round(waits[waits.length >> 1]) : null,
        startMedian: toStart.length ? round(toStart[toStart.length >> 1]) : null,
        workers: S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'worker').length,
        // (its Depots at the end, how far out, and what its far sites were)
        allDepots: S.buildings.filter((b) => !b.dead && b.owner === p && b.type === 'depot').map((b) => { const L = homeOf(p); return L ? Math.round(Math.hypot(b.x - L.x, b.y - L.y)) : -1; }),
        farTypes: fs.reduce((o, r) => { o[r.type] = (o[r.type] || 0) + 1; return o; }, {}) };
    });
    return { shape, size: SIZE_PRESETS[size].name, seed, difficulty, far, winner: S.winner < 0 ? null : S.winner + 1, time: round(S.time / 60), per, depots: [...depots.values()], based };
  };
`)(() => {});
console.log(JSON.stringify({ ref: ref || 'working tree', ...game({ shape, seed, size, rough, minutes, difficulty, far }) }));

// Troop Carriers in AI-vs-AI games (the owner's design of Dec 1 2026): how fast the rivals' far marches get where they
// were sent, and how many carriers (and riders) are lost. Both colonies are the computer at one level.
// For each march (sendToRally from the garrisons, `rear`: the rivals' attacks, storms and pushes) it records when it set
// off, how far it had to go, and when 60% of the squad still alive stood within 6 tiles of its flag; for each ride, what
// rideOffer predicted (the walk, the ride), how long it took, how many rode, and whether it was let out short. Carriers
// built and lost, riders lost, and the game's end. And the Freight Trains' cars (TRAIN_CARS): fitted, rides, riders, liquid moved.
// node tools/troop-carrier-audit.js MAP SEED SIZE ROUGH MINUTES [difficulty] [git-ref|-]
//   e.g. node tools/troop-carrier-audit.js "Long haul" 11 3 2 60 warlord
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const [shape, seedArg, sizeArg, roughArg, minutesArg, difficulty = 'warlord', revision = '-'] = process.argv.slice(2);
const seed = Number(seedArg), size = Number(sizeArg), rough = Number(roughArg), minutes = Number(minutesArg);
if (!shape || !Number.isInteger(seed) || !Number.isInteger(size) || !Number.isInteger(rough) || !(minutes > 0)) throw new Error('Use: node tools/troop-carrier-audit.js MAP SEED SIZE ROUGH MINUTES [difficulty] [git-ref|-]');
const ref = revision === '-' ? null : revision, root = path.join(__dirname, '..');
const read = (file) => ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 4e6 }) : readFileSync(path.join(root, file), 'utf8');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((n) => read('js/' + n + '.js')).join('\n');
const game = new Function('sfx', source + `
  return ({ shape, seed, size, rough, minutes, difficulty }) => {
    const shapeId = SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase());
    if (shapeId < 0) throw new Error('Unknown map ' + shape);
    newGame({ shape: shapeId, seed, size, rough, players: 2, humans: [], mode: 'versus', difficulty, nuke: true, mega: true, events: false, murmur: 'active', victory: 'capture' });
    S.watch = true;
    const r1 = (x) => Math.round(x * 10) / 10;
    const marches = [], rides = [];
    const send = sendToRally;
    sendToRally = function (owner, i, j, count, rear, hurry, lead) {
      const res = send.apply(this, arguments);
      if (res && res.sent >= 3 && rear && S.players[owner].ai) {
        const ids = rallyMembers(res.rally.id).map((u) => u.id), L = getE(S.players[owner].lander);
        let far = 0; for (const id of ids) { const u = getE(id); far += Math.sqrt(dist2(u.x, u.y, i + 0.5, j + 0.5)); }
        marches.push({ p: owner + 1, t: r1(S.time), n: ids.length, ids, x: i, y: j, dist: Math.round(far / ids.length), rode: 0, at: null });
      }
      return res;
    };
    if (typeof rideEnd === 'function') {
      const end = rideEnd;
      rideEnd = function (R) {
        if (!R.man && !R.done) { R.done = 1; let n = 0; for (const id of R.cs) { const c = getE(id); if (c && !c.dead) n += (c.aboard || []).length; }
          rides.push({ p: R.owner + 1, t: r1(R.t0), took: r1(S.time - R.t0), tw: R.tw, tr: R.tr, n: R.us.length, short: R.why || '', g: R.g ? 1 : 0 }); }
        return end.apply(this, arguments);
      };
    }
    const cap = Math.round(minutes * 60 / SIM_STEP);
    while (S.winner < 0 && S.tick < cap) {
      simStep(SIM_STEP);
      if (S.tick % 30) continue;
      for (const m of marches) {
        if (m.at !== null) continue;
        const us = m.ids.map(getE).filter((u) => u && !u.dead);
        for (const u of us) if (u.ferryWait && u.ferryWait.car) m.rode = 1;
        if (!us.length) { m.at = -1; continue; }
        if (us.filter((u) => !u.ferryWait && dist2(u.x, u.y, m.x + 0.5, m.y + 0.5) <= 36).length >= 0.6 * us.length) m.at = r1(S.time - m.t);
        else if (S.time - m.t > 600) m.at = -2;
      }
    }
    const cols = S.players.filter((P) => !isWild(P.id));
    return { shape, seed, size, rough, difficulty, winner: S.winner < 0 ? null : S.winner + 1, time: r1(S.time / 60), ramps: S.players.map((P) => ({ sorties: P.stats.unramp || 0, broke: P.stats.tfunramp || 0, lost: P.stats.rampLost || 0, mend: P.stats.rampMend || 0, graders: (P.madeBots && P.madeBots.grader) || 0 })),
      troop: cols.map((P) => ({ p: P.id + 1, built: (P.madeBots && P.madeBots.carrier) || 0, rides: P.stats.rides || 0, rode: P.stats.rode || 0, short: P.stats.tcShort || 0, lost: P.stats.tcLost || 0, ridersLost: P.stats.tcRiders || 0 })),
      // (Train cars, TRAIN_CARS: cars fitted, Troop Car rides and who rode, Crude and Fuel moved by Tank Car.)
      cars: cols.map((P) => { const ts = S.bots.filter((u) => !u.dead && u.owner === P.id && BOTS[u.type].rail); const st = P.stats;
        return { p: P.id + 1, trains: ts.length, troop: ts.filter((u) => u.cars && u.cars.troop).length, tank: ts.filter((u) => u.cars && u.cars.tank).length, stream: ts.filter((u) => u.stream).length, wouldS: P.trWouldS || 0, would: P.trWould || 0,
          rides: st.trRides || 0, army: st.trArmy || 0, workers: st.trWk || 0, carried: st.trRiders || 0, short: st.trShort || 0, lost: st.trLost || 0, ridersLost: st.trLostRiders || 0, liquid: st.tankMoved || 0, railCut: st.railCut || 0, railMend: st.railMend || 0 }; }),
      marches: marches.map(({ ids, ...m }) => m), rides };
  };
`)(() => {});
console.log(JSON.stringify({ ref: ref || 'working tree', ...game({ shape, seed, size, rough, minutes, difficulty }) }));

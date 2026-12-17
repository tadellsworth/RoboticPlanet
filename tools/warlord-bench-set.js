// The big Warlord bench (Dec 6 2026): tools/warlord-bench.js over 24 games, Standard (Immense) and Long haul (Huge),
// Rugged, 12 seeds each, Warlord, Steward, 75 minutes, several games at a time; and a summary of a run, or of two side by
// side. Ten games could not tell a small change from noise (one game in three flipped between near-identical versions of
// the rival), so besides the winner it reports steadier measures from each game (warlord-bench.js `snaps`): at 30 and 45
// minutes each side's army, its Bot Foundry's share of 10-second looks at work, waiting for Alloy, for Chips, at the bot
// limit and without its Worker, and the Alloy and Chips made so far; and (Dec 6 2026, the lean-rival job) each side's
// civilians by kind at 20, 30 and 45 minutes, and the army's ledger to the end: army robots made and lost, the other
// side's killed, and what each of the rival's lost was doing (on a march or storm, an Army Group, an attack, at home, or
// out in the field by its task).
//   node tools/warlord-bench-set.js run OUTDIR [git-ref|-] [parallel=2] [seeds=all|a|b|lh]
//     (one JSON file a game in OUTDIR; games already there are skipped, so a run can be picked up again.
//      BENCH_JITTER=k is passed on: the noise check, see warlord-bench.js)
//     (seeds 's3,7,11' those seeds on both maps, 's3,7/lh' or 's3,7/std' on one; BENCH_DOCTRINE=raider the rival's doctrine
//      (Steward by default), BENCH_MINUTES the cap (75), BENCH_LEVEL the rival's level (warlord; sovereign: its opponent stays
//      a Warlord, with no Sovereign income, unless BENCH_OPP_LEVEL says otherwise); BENCH_OPP, BENCH_OPP_LEVEL, BENCH_JITTER
//      and BENCH_UPGRADES are passed on: warlord-bench.js)
//   node tools/warlord-bench-set.js show OUTDIR [OUTDIR2]
//     (a table a game and the means; with two runs, both side by side and the change)
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const MAPS = [['Standard', 4, 2], ['Long haul', 3, 2]];
const SEEDS = [3, 5, 7, 9, 11, 13, 17, 21, 25, 29, 33, 37];
const games = (half) => {
  // ('s3,7,11': those seeds only, both maps; 's3,7,11/lh' or '/std' one map: a lean set, Dec 10 2026)
  const pick = /^s([\d,]+)(?:\/(lh|std))?$/.exec(half || '');
  if (pick) return games('all').filter((g) => pick[1].split(',').map(Number).includes(g.s) && (!pick[2] || (pick[2] === 'lh') === (g.m === 'Long haul')));
  const seeds = half === 'a' ? SEEDS.filter((_, k) => k % 2 === 0) : half === 'b' ? SEEDS.filter((_, k) => k % 2) : SEEDS;
  const out = [];
  // ('lh': the 12 Long haul games only, the sealed opponent's set: a line seals the narrow map, not the wide one)
  for (const s of seeds) for (const [m, size, rough] of MAPS) if (half !== 'lh' || m === 'Long haul') out.push({ m, s, size, rough, file: m.replace(/ /g, '_') + '-' + s + '.json' });
  return out;
};

function run(dir, ref = '-', par = 2, half = 'all') {
  fs.mkdirSync(dir, { recursive: true });
  const todo = games(half).filter((g) => { try { return !fs.statSync(path.join(dir, g.file)).size; } catch { return true; } });
  let running = 0, done = 0;
  const next = () => {
    while (running < par && todo.length) {
      const g = todo.shift(), out = path.join(dir, g.file), tmp = out + '.tmp';
      // (another runner on the same OUTDIR has it, or has done it: skipped, so two runs can share one; a stale .tmp left
      // by a run that was stopped is deleted by hand)
      if (fs.existsSync(out) || fs.existsSync(tmp)) continue;
      const fd = fs.openSync(tmp, 'w');
      running++;
      const t0 = Date.now();
      const c = spawn(process.execPath, [path.join(__dirname, 'warlord-bench.js'), g.m, String(g.s), String(g.size), String(g.rough), process.env.BENCH_MINUTES || '75', process.env.BENCH_LEVEL || 'warlord', process.env.BENCH_DOCTRINE || 'balanced', ref], { stdio: ['ignore', fd, 'inherit'] });
      c.on('exit', (code) => {
        fs.closeSync(fd); running--; done++;
        if (code === 0) fs.renameSync(tmp, out); else console.error('failed: ' + g.file);
        console.error(`${done} done, ${todo.length} to go: ${g.m} ${g.s} (${Math.round((Date.now() - t0) / 60000)} min)`);
        next();
      });
    }
  };
  next();
}

const load = (dir) => {
  const o = {};
  for (const g of games('all')) { try { o[g.m + ' ' + g.s] = JSON.parse(fs.readFileSync(path.join(dir, g.file), 'utf8')); } catch { /* not run */ } }
  return o;
};
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const f1 = (x) => Number.isFinite(x) ? (Math.round(x * 10) / 10).toString() : '–';
const res = (j) => j ? (j.winner === 2 ? 'R' : j.winner === 1 ? 'T' : '–') + ' ' + j.time : '';
// A game's measure at minute m (or its end, for one over by then: the Foundry looks and goods so far, the army as it stood).
const at = (j, m) => j.snaps && j.snaps[m] ? j.snaps[m] : j.end;
function stats(run) {
  const js = Object.values(run), o = { n: js.length, R: 0, T: 0, cap: 0, minutes: mean(js.map((j) => j.time)) };
  for (const j of js) o[j.winner === 2 ? 'R' : j.winner === 1 ? 'T' : 'cap']++;
  for (const m of [20, 30, 45]) {
    const live = js.filter((j) => j.snaps && j.snaps[m]);
    o['live' + m] = live.length;
    for (const side of ['rival', 'turtler']) {
      // (army: games still on at m; the Foundry and goods: every game, up to m or its end)
      o[side + 'Army' + m] = mean(live.map((j) => j.snaps[m][side].army));
      for (const k of ['work', 'alloy', 'chips', 'limit', 'staff', 'off']) o[side + k + m] = mean(js.filter((j) => j.end).map((j) => at(j, m)[side].fd[k]));
      o[side + 'Alloy' + m] = mean(live.map((j) => j.snaps[m][side].alloy));
      o[side + 'Chips' + m] = mean(live.map((j) => j.snaps[m][side].chips));
    }
    o['lead' + m] = mean(live.map((j) => j.snaps[m].rival.army - j.snaps[m].turtler.army));
    // (the civilians and the army's ledger, Dec 6 2026: games still on at m; older runs have none)
    const civ = live.filter((j) => j.snaps[m].rival.civ);
    o['civ' + m] = mean(civ.map((j) => { const c = j.snaps[m].rival.civ; return c.worker + c.hauler + c.truck + c.other; }));
    o['workers' + m] = mean(civ.map((j) => j.snaps[m].rival.civ.worker));
    o['haulers' + m] = mean(civ.map((j) => j.snaps[m].rival.civ.hauler));
    o['tciv' + m] = mean(civ.map((j) => { const c = j.snaps[m].turtler.civ; return c.worker + c.hauler + c.truck + c.other; }));
  }
  // The army's ledger to each game's end: warbots made and lost, the turtler's army killed (sums over the games that have it).
  const led = js.filter((j) => j.end && j.end.rival.armyMade !== undefined);
  o.ledger = led.length;
  o.made = led.reduce((n, j) => n + j.end.rival.armyMade, 0); o.lost = led.reduce((n, j) => n + j.end.rival.armyLost, 0); o.killed = led.reduce((n, j) => n + j.end.rival.killed, 0);
  o.lostBy = {};
  for (const j of led) for (const k in j.end.rival.lostBy || {}) { o.lostBy[k] = (o.lostBy[k] || 0) + j.end.rival.lostBy[k]; if (/^f:/.test(k)) o.lostBy.field = (o.lostBy.field || 0) + j.end.rival.lostBy[k]; }
  // (Dec 7 2026, the Long haul job: goods made by 20 and 40 minutes, every game up to then or its end; the rival's railway
  // on Long haul, games that ever placed a Rail Station and stations / trains standing at 40 minutes or the end; Lance
  // shots by each side and the buildings they took, and games where the rival had a Shield Dome standing at the end)
  for (const m of [20, 40]) for (const side of ['rival', 'turtler']) o[side + 'Goods' + m] = mean(js.filter((j) => j.end && at(j, m)[side].goods !== undefined).map((j) => at(j, m)[side].goods));
  const lh = js.filter((j) => j.shape === 'Long haul' && j.end && j.end.rival.rail);
  o.lhN = lh.length; o.railGames = lh.filter((j) => j.waste.railSites && j.waste.railSites.length).length;
  o.railSt = mean(lh.map((j) => at(j, 40).rival.rail[0])); o.railTr = mean(lh.map((j) => at(j, 40).rival.rail[1]));
  o.railFirst = mean(lh.filter((j) => j.waste.railSites && j.waste.railSites.length).map((j) => j.waste.railSites[0]));
  const shots = (who) => js.flatMap((j) => (j.lances || []).filter((x) => x[1] === who));
  o.lanceT = shots('T').length; o.lanceTHit = shots('T').reduce((n, x) => n + x[2], 0); o.lanceR = shots('R').length; o.lanceRHit = shots('R').reduce((n, x) => n + x[2], 0);
  o.domes = js.filter((j) => j.end && (j.end.rival.megas || []).includes('dome')).length;
  return o;
}
function show(dirs) {
  const runs = dirs.map(load), keys = games('all').map((g) => g.m + ' ' + g.s);
  const fd = (j, m) => { if (!j || !j.end) return ''; const x = at(j, m).rival; return `${x.fd.work}/${x.fd.alloy}/${x.fd.chips}/${x.fd.limit} a${j.snaps && j.snaps[m] ? x.army : '-'}`; };
  console.log(['Game', ...dirs.flatMap((d) => [path.basename(d), 'Foundry to 45: work/Alloy/Chips/limit, army at 45'])].join(' | '));
  let flips = 0;
  for (const k of keys) {
    const row = runs.map((r) => r[k]);
    if (row.every((j) => !j)) continue;
    if (runs.length === 2 && row[0] && row[1] && row[0].winner !== row[1].winner) flips++;
    console.log([k, ...row.flatMap((j) => [res(j), fd(j, 45)])].join(' | '));
  }
  const st = runs.map(stats);
  const line = (name, f, d = 1) => console.log(name.padEnd(44) + st.map((s) => f(s).padStart(10)).join('') + (st.length === 2 && d ? ('  change ' + f1(numOf(f(st[1])) - numOf(f(st[0])))).padStart(16) : ''));
  const numOf = (x) => Number(String(x).replace(/%$/, ''));
  console.log('');
  line('games', (s) => String(s.n), 0);
  line('rival wins / turtler wins / to the cap', (s) => `${s.R}/${s.T}/${s.cap}`, 0);
  line('mean minutes', (s) => f1(s.minutes));
  for (const m of [30, 45]) {
    line(`games still on at ${m}`, (s) => String(s['live' + m]), 0);
    line(`  army at ${m}: rival`, (s) => f1(s['rivalArmy' + m]));
    line(`  army at ${m}: turtler`, (s) => f1(s['turtlerArmy' + m]));
    line(`  rival's lead in army at ${m}`, (s) => f1(s['lead' + m]));
    for (const side of ['rival', 'turtler']) {
      line(`  ${side} Foundry to ${m}: at work %`, (s) => f1(s[side + 'work' + m]));
      line(`    waiting Alloy/Chips/limit/Worker/off %`, (s) => [side + 'alloy', side + 'chips', side + 'limit', side + 'staff', side + 'off'].map((k) => Math.round(s[k + m])).join('/'), 0);
      line(`  ${side} Alloy made by ${m}`, (s) => f1(s[side + 'Alloy' + m]));
      line(`  ${side} Chips made by ${m}`, (s) => f1(s[side + 'Chips' + m]));
    }
  }
  for (const m of [20, 30, 45]) {
    line(`rival civilians at ${m} (games on)`, (s) => f1(s['civ' + m]));
    line(`  Workers / Haulers`, (s) => f1(s['workers' + m]) + '/' + f1(s['haulers' + m]), 0);
    line(`  turtler civilians at ${m}`, (s) => f1(s['tciv' + m]));
  }
  line('ledger games', (s) => String(s.ledger), 0);
  line('rival army made / lost / killed', (s) => `${s.made}/${s.lost}/${s.killed}`, 0);
  line('rival army lost per turtler army killed', (s) => (Math.round(100 * s.lost / Math.max(1, s.killed)) / 100).toString());
  line('rival lost on marches/groups/attacks/home/field', (s) => ['march', 'group', 'attack', 'home', 'field'].map((k) => s.lostBy[k] || 0).join('/'), 0);
  line('  in the field, by task', (s) => Object.entries(s.lostBy).filter(([k]) => /^f:/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => k.slice(2) + ' ' + v).join(', '), 0);
  for (const m of [20, 40]) line(`goods made by ${m}: rival / turtler`, (s) => Math.round(s['rivalGoods' + m]) + '/' + Math.round(s['turtlerGoods' + m]), 0);
  line('Long haul: rival railway placed (games of)', (s) => `${s.railGames} of ${s.lhN}`, 0);
  line('  its stations / trains at 40 min', (s) => f1(s.railSt) + '/' + f1(s.railTr), 0);
  line('  first station placed, minute', (s) => f1(s.railFirst));
  line('Lance shots: turtler (buildings taken)', (s) => `${s.lanceT} (${s.lanceTHit})`, 0);
  line('Lance shots: rival (buildings taken)', (s) => `${s.lanceR} (${s.lanceRHit})`, 0);
  line('games with a rival Shield Dome at the end', (s) => String(s.domes), 0);
  if (runs.length !== 2) return;
  console.log(`\ngames whose winner differs: ${flips} of ${keys.filter((k) => runs[0][k] && runs[1][k]).length}`);
  // (The owner's rule for draws, Dec 7 2026, game by game against the same seed: a rival loss turned draw is better, a
  // rival win turned draw worse; the totals scored as wins and half the draws.)
  const pts = (j) => (j.winner === 2 ? 1 : j.winner === 1 ? 0 : 0.5), done2 = keys.filter((k) => runs[0][k] && runs[1][k]);
  const better = done2.filter((k) => pts(runs[1][k]) > pts(runs[0][k])), worse = done2.filter((k) => pts(runs[1][k]) < pts(runs[0][k]));
  console.log(`rival's score (wins + half the draws): ${done2.reduce((n, k) => n + pts(runs[0][k]), 0)} -> ${done2.reduce((n, k) => n + pts(runs[1][k]), 0)} of ${done2.length};` +
    ` better in ${better.length} (${better.join(', ')}), worse in ${worse.length} (${worse.join(', ')})`);
  // Paired, game by game (the steadier read): the mean change and its standard error (sd / √n), on the games both runs
  // have (the Foundry: to m or the end; armies and goods: games on at m in both).
  console.log('\npaired change, game by game (mean ± standard error, games)');
  const both = keys.filter((k) => runs[0][k] && runs[1][k] && runs[0][k].end && runs[1][k].end);
  const paired = (name, f, live) => {
    const d = [];
    for (const k of both) {
      const [a, b] = runs.map((r) => r[k]);
      if (live && !(a.snaps && a.snaps[live] && b.snaps && b.snaps[live])) continue;
      d.push(f(b) - f(a));
    }
    const m = mean(d), sd = Math.sqrt(mean(d.map((x) => (x - m) ** 2)) * d.length / Math.max(1, d.length - 1));
    console.log(name.padEnd(44) + `${f1(m)} ± ${f1(sd / Math.sqrt(d.length || 1))}`.padStart(16) + `  (${d.length})`);
  };
  paired('minutes', (j) => j.time);
  for (const m of [20, 30, 45]) {
    for (const side of ['rival', 'turtler']) {
      paired(`${side} Foundry at work % to ${m}`, (j) => at(j, m)[side].fd.work);
      paired(`${side} army at ${m}`, (j) => j.snaps[m][side].army, m);
      paired(`${side} Alloy made by ${m}`, (j) => j.snaps[m][side].alloy, m);
      paired(`${side} Chips made by ${m}`, (j) => j.snaps[m][side].chips, m);
    }
    paired(`rival's lead in army at ${m}`, (j) => j.snaps[m].rival.army - j.snaps[m].turtler.army, m);
    if (both.every((k) => runs.every((r) => !r[k].snaps[m] || r[k].snaps[m].rival.civ))) paired(`rival civilians at ${m}`, (j) => { const c = j.snaps[m].rival.civ; return c.worker + c.hauler + c.truck + c.other; }, m);
  }
  if (both.every((k) => runs.every((r) => r[k].end.rival.armyMade !== undefined))) {
    paired('rival army lost to the end', (j) => j.end.rival.armyLost);
    paired('turtler army killed to the end', (j) => j.end.rival.killed);
    paired('rival army made to the end', (j) => j.end.rival.armyMade);
  }
}

// A game run with BENCH_DIAG=1 (warlord-bench.js `diag`), summed up per side at its last look: the chain's buildings,
// goods in store, made and used by each 10 minutes; what used the Alloy, Chips, Ore and Crystal (shares); each kind of
// building's states over the 10-second looks; and what its Haulers and Freight Trucks were doing, by good.
function diag(files) {
  const pc = (o, n = 8) => { const t = Object.values(o || {}).reduce((x, y) => x + y, 0) || 1; return Object.entries(o || {}).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => k + ' ' + Math.round(100 * v / t) + '%').join(', '); };
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!j.diag) { console.log(f + ': no diag (run it with BENCH_DIAG=1)'); continue; }
    console.log(`== ${j.shape} ${j.seed}: ${j.winner === 2 ? 'rival' : j.winner === 1 ? 'turtler' : 'no winner'} at ${j.time}`);
    for (const side of ['rival', 'turtler']) {
      const d = j.diag[side], ms = Object.keys(d).map(Number).sort((x, y) => x - y), L = d[ms[ms.length - 1]];
      console.log(`${side}: ${L.bots} robots, army ${L.army}, civilians ${JSON.stringify(L.civ)}`);
      for (const m of ms) console.log(`  ${m} min: ${Object.entries(d[m].cnt).map(([k, v]) => k + ' ' + v).join(', ')}; in store ${JSON.stringify(d[m].have)}; made ${JSON.stringify(d[m].made)}`);
      for (const g of ['alloy', 'chip', 'ore', 'crystal']) console.log(`  ${g} used by: ${pc(L.use[g])}`);
      for (const k of Object.keys(L.st)) if (k !== 'HAUL' && k !== 'FEED') console.log(`  ${k}: ${pc(L.st[k], 6)}`);
      const goods = {};
      for (const [k, v] of Object.entries(L.st.HAUL || {})) { const g = k.slice(0, 2) + k.slice(2).split('>')[0]; goods[g] = (goods[g] || 0) + v; }
      console.log(`  carriers: ${pc(goods, 12)}`);
    }
  }
}

const [cmd, ...a] = process.argv.slice(2);
if (cmd === 'diag' && a[0]) diag(a);
else if (cmd === 'run' && a[0]) run(a[0], a[1] || '-', Number(a[2] || 2), a[3] || 'all');
else if (cmd === 'show' && a[0]) show(a);
else throw new Error('Use: node tools/warlord-bench-set.js run OUTDIR [git-ref|-] [parallel] [all|a|b|lh] | show OUTDIR [OUTDIR2] | diag FILE...');

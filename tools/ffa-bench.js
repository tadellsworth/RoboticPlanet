// The free-for-all knockout bench (Dec 14 2026, the owner's ask: "in a three-way game against computers one of them builds
// a giant slug of warbots, runs into another's base and takes it very quickly"). Three computer colonies, every one a
// rival (no turtler, nobody's play changed), in a free-for-all to the capture win. It logs every assault on a Command
// Base and every Command Base taken:
// - an assault: from the moment one foe has ASSAULT.n or more armed army robots within ASSAULT.r tiles of a colony's
//   Command Base, to its fall (taken) or ASSAULT.quiet s with fewer than ASSAULT.end of any foe's there (beaten off).
//   For each: the attacker, the most it had there, the defender's armed army within ASSAULT.r and in all, its Mortar Pits,
//   Bunkers and other guns within ASSAULT.guns tiles, and how it ended.
// - a knockout (a colony's own Command Base taken): seconds from the assault's start, from the base's armor first under
//   half, from it first at 0 (the capture clock, if the rule has one), the attacker's army there and in all, the
//   defender's army at home and in all, its guns round the base, and the base's garrison then.
// Per game it prints one JSON line: the winner and minutes, when each colony fell, assaults and knockouts.
//   node tools/ffa-bench.js MAP SEED SIZE ROUGH MINUTES [difficulty=warlord] [doctrines=random] [git-ref|-]
//   e.g. node tools/ffa-bench.js Standard 3 3 2 60 warlord random
//   (doctrines: one for all, or three joined by commas, e.g. rusher,turtle,balanced)
//   (BENCH_PLAYERS=2 or 4: that many colonies, where the map takes them, e.g. The Redoubt: the hill and one to three
//   round it; BENCH_TEAMS=1: teams, on The Redoubt with three the hill against the two)
//   node tools/ffa-bench.js set OUTDIR [git-ref|-] [parallel=2] [games=std,wheel,crater:seeds]  (one JSON file a game)
//   node tools/ffa-bench.js show OUTDIR [OUTDIR2]  (knockout numbers, side by side)
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ASSAULT = { n: 5, r: 10, end: 3, quiet: 45, guns: 12 };
const root = path.join(__dirname, '..');
const SET = { maps: [['Standard', 3, 2], ['The Wheel', 3, 2], ['Crater', 3, 2]], seeds: [3, 7, 11, 21, 25, 29, 33, 37] };

function play(shape, seed, size, rough, minutes, difficulty, doctrines, ref) {
  const read = (file) => ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 8e6 }) : fs.readFileSync(path.join(root, file), 'utf8');
  const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((n) => read('js/' + n + '.js')).join('\n');
  return new Function('sfx', 'A', source + `
  return (({ shape, seed, size, rough, minutes, difficulty, doctrines, players, teams }) => {
    const shapeId = SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase());
    if (shapeId < 0) throw new Error('Unknown map ' + shape);
    const styles = doctrines.split(',');
    newGame({ shape: shapeId, seed, size, rough, players, humans: [], mode: 'versus', teams, difficulty, style: styles[0], styles: styles.length > 1 ? styles : undefined,
      nuke: true, mega: true, events: false, murmur: 'active', victory: 'capture', upgrades: 'off' });
    S.watch = true;
    // (the rivals' Mandate Arrays, MANDATE.ai: off by default; BENCH_MANDATE=sovereign for Sovereign, =1 from Warlord, =0 off)
    { const m = process.env.BENCH_MANDATE; if (m !== undefined && m !== '' && typeof MANDATE !== 'undefined') MANDATE.ai = m === '0' ? '' : m === '1' ? true : m; }
    const N = S.players.length, r1 = (x) => Math.round(x * 10) / 10, mins = () => r1(S.time / 60);
    const armed = (u) => !u.dead && !u.inside && isArmy(u) && botArmed(u) && !aloft(u);
    const armyOf = (q) => S.bots.filter((u) => !u.dead && u.owner === q && isArmy(u)).length;
    const near = (q, x, y, r) => S.bots.filter((u) => u.owner === q && armed(u) && dist2(u.x, u.y, x, y) <= r * r).length;
    const GUNS = new Set(['turret', 'minigun', 'disruptor', 'flak', 'keep']);
    const guns = (q, x, y) => { const o = { mortar: 0, bunker: 0, other: 0 }; for (const b of S.buildings) if (!b.dead && b.built && b.owner === q && dist2(b.x, b.y, x, y) <= A.guns * A.guns) { if (b.type === 'mortar') o.mortar++; else if (b.type === 'bunker') o.bunker++; else if (GUNS.has(b.type)) o.other++; } return o; };
    const home = S.players.slice(0, N).map((P) => P.lander);
    const st = home.map(() => ({ on: null, quietT: 0, half: null, zero: null }));
    const assaults = [], knockouts = [], fell = [];
    const take = captureBuilding;
    captureBuilding = (b, by) => {
      const old = b.owner, k = home.indexOf(b.id);
      if (b.type === 'lander' && k >= 0 && old === k && S.players[old].lander === b.id) {
        const c = st[k], a = c.on, L = b, x = L.x + 0.5, y = L.y + 0.5;
        const ko = { t: mins(), def: k + 1, by: by + 1, nAt: near(by, x, y, A.r), byArmy: armyOf(by), defNear: near(k, x, y, A.r), defArmy: armyOf(k),
          garrison: (L.garrison || []).length, guns: guns(k, x, y), sinceAssault: a ? Math.round(S.time - a.t0) : null, sinceHalf: c.half !== null ? Math.round(S.time - c.half) : null,
          sinceZero: c.zero !== null ? Math.round(S.time - c.zero) : null, maxN: a ? a.maxN : null };
        knockouts.push(ko);
        if (a) { a.end = 'taken'; a.secs = Math.round(S.time - a.t0); assaults.push(a); c.on = null; }
        fell.push([k + 1, mins(), by + 1]);
      }
      return take(b, by);
    };
    const cap = Math.round(minutes * 60 / SIM_STEP), sec = Math.round(1 / SIM_STEP), mdB = new Map();
    while (S.winner < 0 && S.tick < cap) {
      simStep(SIM_STEP);
      if (S.tick % sec) continue;
      if (S.tick % (sec * 10) === 0) for (const b of S.buildings) if (BDEFS[b.type].mandate) { // (each Mandate Array: its site, built, fallen)
        const m = mdB.get(b.id) || (mdB.set(b.id, { p: b.owner + 1, site: mins(), up: null, fell: null }), mdB.get(b.id));
        if (m.up === null && b.built && !b.dead) m.up = mins();
        if (m.fell === null && b.dead) m.fell = mins();
      }
      if (S.tick % (sec * 10) === 0) for (const [id, m] of mdB) if (m.fell === null && !getE(id)) m.fell = mins();
      for (let k = 0; k < N; k++) {
        const L = getE(home[k]), c = st[k];
        if (!L || L.dead || L.owner !== k || S.players[k].out) continue;
        const x = L.x + 0.5, y = L.y + 0.5, max = BDEFS.lander.armor;
        let top = -1, tn = 0;
        for (let q = 0; q < N; q++) if (q !== k && foes(q, k)) { const n = near(q, x, y, A.r); if (n > tn) { tn = n; top = q; } }
        if (!c.on && tn >= A.n) { c.on = { t: mins(), t0: S.time, def: k + 1, by: top + 1, maxN: tn, defNear: near(k, x, y, A.r), defArmy: armyOf(k), byArmy: armyOf(top), guns: guns(k, x, y), armor: Math.round(L.armor) }; c.quietT = 0; c.half = null; c.zero = null; }
        if (c.on) {
          if (tn > c.on.maxN) { c.on.maxN = tn; c.on.by = top + 1; }
          if (c.half === null && L.armor < max / 2) c.half = S.time;
          if (c.zero === null && L.armor <= 0.01) c.zero = S.time;
          c.on.minArmor = Math.min(c.on.minArmor ?? 99, Math.round(L.armor));
          if (tn < A.end) c.quietT++; else c.quietT = 0;
          if (c.quietT >= A.quiet) { c.on.end = 'beaten'; c.on.secs = Math.round(S.time - c.on.t0 - A.quiet); assaults.push(c.on); c.on = null; }
        }
      }
    }
    for (const c of st) if (c.on) { c.on.end = 'open'; c.on.secs = Math.round(S.time - c.on.t0); assaults.push(c.on); }
    return { shape, seed, size, rough, difficulty, styles: S.players.slice(0, N).map((P) => P.style), winner: S.winner < 0 ? null : S.winner + 1, time: mins(), how: S.endHow || null, md: (S.log || []).filter((e) => /^md/.test(e.k)).map((e) => [Math.round(e.t / 6) / 10, e.k, e.p, e.q ?? null]), mdArrays: [...mdB.values()], fell, knockouts, assaults: assaults.map(({ t0, ...a }) => a),
      end: S.players.slice(0, N).map((P, q) => ({ out: !!P.out, army: armyOf(q), bots: S.bots.filter((u) => !u.dead && u.owner === q).length })) };
  })`)(() => {}, ASSAULT)({ shape, seed, size, rough, minutes, difficulty, doctrines, players: Number(process.env.BENCH_PLAYERS) || 3, teams: !!process.env.BENCH_TEAMS });
}

const gamesOf = (spec) => {
  // ('std,wheel,crater:3,7,11' or 'all'; 'std:3,7' etc)
  const [m, s] = (spec || 'all').split(':');
  const pick = { std: 'Standard', wheel: 'The Wheel', crater: 'Crater' };
  const maps = !m || m === 'all' ? SET.maps : SET.maps.filter((x) => m.split(',').some((k) => pick[k] === x[0]));
  const seeds = s ? s.split(',').map(Number) : SET.seeds;
  const out = [];
  for (const sd of seeds) for (const [mp, size, rough] of maps) out.push({ m: mp, s: sd, size, rough, file: mp.replace(/ /g, '_') + '-' + sd + '.json' });
  return out;
};

function runSet(dir, ref = '-', par = 2, spec = 'all') {
  fs.mkdirSync(dir, { recursive: true });
  const todo = gamesOf(spec).filter((g) => !fs.existsSync(path.join(dir, g.file)) && !fs.existsSync(path.join(dir, g.file + '.tmp')));
  let running = 0;
  const next = () => {
    while (running < par && todo.length) {
      const g = todo.shift(), out = path.join(dir, g.file), tmp = out + '.tmp', fd = fs.openSync(tmp, 'w');
      running++;
      const t0 = Date.now();
      const c = spawn(process.execPath, [__filename, g.m, String(g.s), String(g.size), String(g.rough), process.env.BENCH_MINUTES || '60', process.env.BENCH_LEVEL || 'warlord', process.env.BENCH_DOCTRINE || 'random', ref], { stdio: ['ignore', fd, 'inherit'] });
      c.on('exit', (code) => {
        fs.closeSync(fd); running--;
        if (code === 0) fs.renameSync(tmp, out); else console.error('failed: ' + g.file);
        console.error(`${g.m} ${g.s} done (${Math.round((Date.now() - t0) / 60000)} min), ${todo.length} to go`);
        next();
      });
    }
  };
  next();
}

function show(dirs) {
  const med = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[(s.length - 1) >> 1]; };
  const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
  const f = (x) => Number.isFinite(x) ? String(Math.round(x * 10) / 10) : '-';
  for (const d of dirs) {
    const js = fs.readdirSync(d).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(fs.readFileSync(path.join(d, n), 'utf8')));
    const ko = js.flatMap((j) => j.knockouts), as = js.flatMap((j) => j.assaults);
    const decided = js.filter((j) => j.winner), firstKo = js.map((j) => j.knockouts[0]).filter(Boolean);
    console.log(`== ${d}: ${js.length} games, ${decided.length} won outright (mean ${f(mean(decided.map((j) => j.time)))} min), ${js.length - decided.length} to the clock`);
    console.log(`  knockouts ${ko.length} (${f(ko.length / js.length)} a game); first knockout at ${f(mean(firstKo.map((k) => k.t)))} min (median ${f(med(firstKo.map((k) => k.t)))})`);
    console.log(`  assault to capture: median ${f(med(ko.map((k) => k.sinceAssault).filter((x) => x !== null)))} s, mean ${f(mean(ko.map((k) => k.sinceAssault).filter((x) => x !== null)))}; armor half to capture median ${f(med(ko.map((k) => k.sinceHalf).filter((x) => x !== null)))} s; armor 0 to capture median ${f(med(ko.map((k) => k.sinceZero).filter((x) => x !== null)))} s`);
    console.log(`  attacker at the base: median ${f(med(ko.map((k) => k.nAt)))} (most ${f(med(ko.map((k) => k.maxN ?? k.nAt)))}), its army ${f(med(ko.map((k) => k.byArmy)))}; defender at home ${f(med(ko.map((k) => k.defNear)))}, army ${f(med(ko.map((k) => k.defArmy)))}, garrison ${f(med(ko.map((k) => k.garrison)))}; guns: mortar ${f(mean(ko.map((k) => k.guns.mortar)))}, bunker ${f(mean(ko.map((k) => k.guns.bunker)))}, other ${f(mean(ko.map((k) => k.guns.other)))}`);
    const tk = as.filter((a) => a.end === 'taken');
    console.log(`  taken assaults at their start: attacker's army ${f(med(tk.map((a) => a.byArmy)))}, defender's army ${f(med(tk.map((a) => a.defArmy)))} (at home ${f(med(tk.map((a) => a.defNear)))}); its guns there: mortar ${f(mean(tk.map((a) => a.guns.mortar)))}, bunker ${f(mean(tk.map((a) => a.guns.bunker)))}`);
    const big = as.filter((a) => a.end !== 'open');
    console.log(`  assaults ${as.length}: taken ${as.filter((a) => a.end === 'taken').length}, beaten off ${as.filter((a) => a.end === 'beaten').length}, open at the end ${as.filter((a) => a.end === 'open').length} (success ${f(100 * as.filter((a) => a.end === 'taken').length / Math.max(1, big.length))}%); beaten-off ones reached armor ${f(med(as.filter((a) => a.end === 'beaten').map((a) => a.minArmor)))} (median)`);
    console.log('  games: ' + js.map((j) => `${j.shape.slice(0, 3)}${j.seed}:${j.winner ? 'P' + j.winner : '-'}@${j.time}[${j.knockouts.map((k) => k.by + '>' + k.def + ' ' + k.t + 'm ' + (k.sinceAssault ?? '?') + 's n' + k.nAt).join(', ')}]`).join(' '));
  }
}

const [cmd, ...a] = process.argv.slice(2);
if (cmd === 'set') runSet(a[0], a[1] || '-', Number(a[2] || 2), a[3] || 'all');
else if (cmd === 'show') show(a);
else {
  const [shape, seed, size, rough, minutes, difficulty = 'warlord', doctrines = 'random', revision = '-'] = process.argv.slice(2);
  if (!shape || !(Number(minutes) > 0)) throw new Error('Use: node tools/ffa-bench.js MAP SEED SIZE ROUGH MINUTES [difficulty] [doctrines] [git-ref|-] | set OUTDIR [ref] [par] [games] | show OUTDIR...');
  const ref = revision === '-' ? null : revision;
  console.log(JSON.stringify({ ref: ref || 'working tree', ...play(shape, Number(seed), Number(size), Number(rough), Number(minutes), difficulty, doctrines, ref) }));
}

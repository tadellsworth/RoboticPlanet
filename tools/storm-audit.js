// The rivals' marches and storms in an AI-vs-AI game, and what became of each storm's band: when it set off and with
// how many (the army each side had, the enemy Command Base's garrison, armor and the guns over it), when it went in,
// and, for every one of its warbots destroyed, what by (an enemy robot or building near where the shot came from, a
// Mortar Pit's shell, the Murmur). Every minute, each colony's army, armed warbots and Alloy, Chips and Ammo in store.
// Made for the long late games of Dec 2026 (IDEAS, "Long late games"): why storms of a big army fail to finish.
// node tools/storm-audit.js MAP SEED SIZE ROUGH MINUTES [difficulty] [git-ref|-]
//   e.g. node tools/storm-audit.js "Long haul" 7 3 2 75 warlord
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const [shape, seedArg, sizeArg, roughArg, minutesArg, difficulty = 'warlord', revision = '-'] = process.argv.slice(2);
const seed = Number(seedArg), size = Number(sizeArg), rough = Number(roughArg), minutes = Number(minutesArg);
if (!shape || !Number.isInteger(seed) || !Number.isInteger(size) || !Number.isInteger(rough) || !(minutes > 0)) throw new Error('Use: node tools/storm-audit.js MAP SEED SIZE ROUGH MINUTES [difficulty] [git-ref|-]');
const ref = revision === '-' ? null : revision, root = path.join(__dirname, '..');
const read = (file) => ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 4e6 }) : readFileSync(path.join(root, file), 'utf8');
const source = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'].map((n) => read('js/' + n + '.js')).join('\n');
new Function('sfx', source + `
  return ({ shape, seed, size, rough, minutes, difficulty }) => {
    const shapeId = SHAPE_PRESETS.findIndex((p) => p.name.toLowerCase() === shape.toLowerCase());
    if (shapeId < 0) throw new Error('Unknown map ' + shape);
    newGame({ shape: shapeId, seed, size, rough, players: 2, humans: [], mode: 'versus', difficulty, nuke: true, mega: true, events: false, murmur: 'active', victory: 'capture' });
    S.watch = true;
    const T = () => (Math.round(S.time / 6) / 10).toFixed(1), lvl = DIFFICULTY[difficulty];
    const bands = {}; // storm flag id -> ids of every warbot that was in its band
    let shell = null;
    const march = aiMarch;
    aiMarch = function (p, l, enemy, army, enemyArmy, crushing, finish) {
      const P = S.players[p], had = P.stormOn, out = march.apply(this, arguments), eb = getE(S.players[enemy].lander);
      const fire = eb ? aiFire(aiGuards(eb.owner, eb.x, eb.y, 2, eb).filter((e) => aiDefReach(e.b)), 0) : 0;
      const info = 'army ' + army + ' vs ' + enemyArmy + (eb ? ', their base: needs ' + aiTakeNeed(eb, lvl, 0) + ', garrison ' + eb.garrison.length + ', armor ' + Math.round(eb.armor) + ', guns ' + Math.round(fire * 10) / 10 : '');
      if (P.stormOn && P.stormOn !== had) console.log(T(), 'colony ' + (p + 1), 'STORM of', P.stormOn.n, '(' + info + ')');
      else if (out) console.log(T(), 'colony ' + (p + 1), 'march of', P.fights[P.fights.length - 1].n, '(' + info + ')');
      return out;
    };
    const storm = aiStorm;
    aiStorm = function (p) {
      const P = S.players[p], st = P.stormOn, went = st.go, r = rallyById(st.id);
      const ids = bands[st.id] = bands[st.id] || [];
      if (r) for (const u of rallyMembers(r.id)) if (!ids.includes(u.id)) ids.push(u.id);
      const out = storm.apply(this, arguments);
      const alive = ids.map(getE).filter((u) => u && !u.dead), armed = alive.filter((u) => botArmed(u)).length;
      if (!went && st.go) console.log(T(), 'colony ' + (p + 1), 'storm GOES IN:', alive.length, 'of', ids.length, 'left,', armed, 'armed');
      if (!P.stormOn) console.log(T(), 'colony ' + (p + 1), 'storm over' + (st.go ? '' : ' (never went in)') + ':', alive.length, 'of', ids.length, 'left,', armed, 'armed');
      return out;
    };
    const impact = shellImpact;
    shellImpact = function (m) { shell = m; try { return impact.apply(this, arguments); } finally { shell = null; } };
    const near = (x, y, own, r2) => {
      let best = null, bd = r2;
      for (const e of S.bots) { if (e.dead || e.owner === own) continue; const d = dist2(e.x, e.y, x, y); if (d < bd) { bd = d; best = 'a ' + e.type; } }
      for (const e of S.buildings) { if (e.dead || e.owner === own) continue; const d = dist2(e.x + 0.5, e.y + 0.5, x, y); if (d < bd) { bd = d; best = 'a ' + e.type; } }
      return best;
    };
    const tally = {};
    const hurt = damageBot;
    damageBot = function (u, dmg, sx, sy, nat) {
      const was = u.hp, out = hurt.apply(this, arguments);
      if (was > 0 && u.hp <= 0 && isArmy(u) && Object.values(bands).some((l) => l.includes(u.id))) {
        const by = sx !== undefined ? near(sx, sy, u.owner, 4) : shell ? (near(shell.x0, shell.y0, -9, 9) || 'something') + "'s shell" : nat ? 'the planet' : 'the Murmur or a blast';
        const k = 'colony ' + (u.owner + 1) + ': ' + (by || 'unknown');
        tally[k] = (tally[k] || 0) + 1;
      }
      return out;
    };
    const cap = Math.round(minutes * 60 / SIM_STEP), minute = Math.round(60 / SIM_STEP);
    while (S.winner < 0 && S.tick < cap) {
      simStep(SIM_STEP);
      if (S.tick % (minute * 5)) continue;
      const row = [];
      for (const P of S.players) {
        if (isWild(P.id)) continue;
        let army = 0, armed = 0;
        for (const u of S.bots) if (!u.dead && u.owner === P.id && isArmy(u)) { army++; if (botArmed(u)) armed++; }
        const g = playerGoods(P.id);
        row.push('colony ' + (P.id + 1) + ': army ' + army + ' (' + armed + ' armed), Alloy ' + Math.round(g.alloy) + ', Chips ' + Math.round(g.chip) + ', Ammo ' + Math.round(g.ammo));
      }
      console.log(T(), '--', row.join(' | '));
    }
    console.log('Storm warbots destroyed, by what:', JSON.stringify(tally));
    console.log('End:', S.winner < 0 ? 'no winner' : 'colony ' + (S.winner + 1) + ' won', 'at', T(), 'minutes');
  };
`)(() => {})({ shape, seed, size, rough, minutes, difficulty });

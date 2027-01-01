// What the Missile and Air commanders get done against a real colony (STAFF in js/sim.js): a rival plays <minutes> alone, then a player's Silos and bombers
// near it work under their commanders for 6 minutes. Run: node tools/staff-bench.js <seed> [minutes]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam', 'territories', 'caves', 'hubs', 'deep'];
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const NEW = `const mkGame = (more) => { newGame({ shape: 0, seed: 11, size: 1, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', ...more }); S.players[1].ai = null; };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30) && S.winner < 0; k++) { simStep(SIM_STEP); if (fn) fn(); } };
  const h = () => hashState() >>> 0, base = (p) => getE(S.players[p].lander), O = (n, ...a) => applyOrder(0, n, a);
  /** A finished building of p's on free ground nearest (x, y). */
  const put = (p, type, x, y, ok) => { let best = -1, bd = Infinity; const f = BDEFS[type].foot || 1; for (let j = 1; j < S.H - f; j++) for (let i = 1; i < S.W - f; i++) { const d = dist2(i, j, x, y); if (d >= bd) continue; let free = true; for (let b = 0; b < f && free; b++) for (let a = 0; a < f; a++) { const t = tIdx(i + a, j + b); if (S.terrain[t] !== T_GROUND || S.bAt[t] || S.road[t]) { free = false; break; } } if (free && (!ok || ok(i, j))) { bd = d; best = tIdx(i, j); } }
    return addBuilding(p, type, best % S.W, (best / S.W) | 0, true); };
  const silo = (n, x, y) => { const b = put(0, 'silo', x, y); b.stock.warhead = n; return b; };
  const alive = (b) => !b.dead && S.buildings.includes(b);`;
const run = (code) => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return JSON.parse(vm.runInContext(`JSON.stringify((() => { ${NEW} ${code} })())`, c)); };

const seed = +process.argv[2] || 11, min = +process.argv[3] || 9;
console.log(JSON.stringify({ seed, ...run(`newGame({ shape: 0, seed: ${seed}, size: 1, rough: 1, rich: 2, players: 2, mode: 'versus', difficulty: 'hard', murmur: 'off', autoplay: true, nuke: true }); step(${min * 60}); if (S.winner >= 0) return { over: S.winner };
  S.players[0].ai = null; const A = base(0), B = base(1), mx = A.x + (B.x - A.x) * 0.55, my = A.y + (B.y - A.y) * 0.55, own = S.buildings.filter((b) => b.owner === 1 && !b.dead), n0 = own.length;
  const s = []; for (let k = 0; k < 4; k++) s.push(silo(4, mx, my)); const f = put(0, 'airfield', mx, my), us = []; f.stock.ammo = 60; f.stock.fuel = 90; for (let k = 0; k < 3; k++) { const u = addBot(0, 'bomber', f.x, f.y); u.home = f.id; u.inside = f.id; u.bat = 100; us.push(u); }
  for (const k of ['m', 'a']) O('staff', k, 'on', 1); O('staff', 'm', 'keep', 0);
  const shot = {}, bombs = {}, seen = new Set(), was = new Map(own.map((b) => [b.id, b.armor]));
  const arm = () => own.reduce((n, b) => n + (b.dead ? 0 : b.armor), 0), a0 = arm();
  for (let k = 0; k < 360 * 30 && S.winner < 0; k++) { if (k % 30 === 0) { f.stock.ammo = Math.max(f.stock.ammo, 20); f.stock.fuel = Math.max(f.stock.fuel, 40); } simStep(SIM_STEP); for (const m of S.missiles) if (m.owner === 0 && !m.shell && !seen.has(m)) { seen.add(m); const e = getE(m.target), t = m.road ? 'road' : e ? e.type : 'ground', L = m.bomb ? bombs : shot; L[t] = (L[t] || 0) + 1; } }
  return { was: n0, missiles: 16 - s.reduce((n, b) => n + (b.stock.warhead || 0), 0), shot, bombs, bombersLost: us.filter((u) => u.dead || !S.bots.includes(u)).length, killed: own.filter((b) => b.dead).map((b) => b.type).sort().join(), armor: [Math.round(a0), Math.round(arm())], say: ['m', 'a'].map((k) => S.players[0].staff[k].say), silosUp: s.filter((b) => !b.dead).length };`) }));

// Headless checks of Blackrock's dark and its Work Lights (js/blackrock.js, BROCK.dark), through the command path:
//  1. A new game is dark, tile by tile; rock stops light; other maps are as they were.
//  2. A Work Light keeps ground lit while it stands: an enemy there shows, and not once it is destroyed. 3. Its color is an order.
//  4. A Mortar Pit fires only into light. 5. Glowcaps found light their own ground. 6. Rivals put up lights. 7. Saves, with and without it.
// Run: node tools/blackrock-dark-test.js
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = fs.readFileSync(path.join(__dirname, 'caves-test.js'), 'utf8').match(/const files = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
if (!files.includes('blackrock')) files.splice(files.indexOf('caves') + 1, 0, 'blackrock', 'bombtruck');
if (!files.includes('blackrock-ai')) files.push('blackrock-ai');
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c);
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x).slice(0, 1500))); if (!ok) fails++; };
const NEW = `
  newGame({ shape: SHAPE_PRESETS.findIndex((P) => P.rock), seed: 11, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', nuke: true });
  for (const P of S.players) P.aiT = 1e9;
  const step = (secs) => { for (let k = 0; k < Math.round(secs * 30); k++) simStep(SIM_STEP); };
  const W = S.W, L = getE(S.players[0].lander), home = S.ug.c[S.brock.homes[0] - 1], at = (t) => [(t % W) + 0.5, ((t / W) | 0) + 0.5];
  const lit = (p) => { const s = new Set(); brockLook(p, (t) => s.add(t)); return s; };
  step(1);
`;
const a = run(`${NEW}
  const s = lit(0), own = ugTiles(home); let rock = 0, far = 0, through = 0;
  for (const t of s) if (S.terrain[t] === T_ROCK) rock++;
  for (const q of S.ug.c) if (q !== home) for (const t of ugTiles(q)) if (s.has(t)) through++;
  // the face of the rock only: no lit rock more than two tiles in
  for (const t of s) if (S.terrain[t] === T_ROCK) { let near = false; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (S.terrain[t + j * W + i] !== T_ROCK) near = true; if (!near) far++; }
  const same = fogLook.length && [...s].every((t) => fogSeen(0, t)), foe = getE(S.players[1].lander);
  return { dk: S.brock.dk, fog: !!S.fog, set: S.settings.fog, n: s.size, rock, far, through, same, block: fogBlock(), foe: fogSeen(0, tIdx(foe.x, foe.y)), share: fogShare(0), floor: own.filter((t) => s.has(t)).length, of: own.length };
`);
check('a new game is dark: a colony sees part of its own cavern and the face of the rock, nothing beyond', a.dk === 1 && a.fog && a.set && a.block === 1 && a.same && a.rock > 0 && !a.far && !a.through && !a.foe && a.floor > 50 && a.floor <= a.of && a.share < 20, a);
// (the lines brockShine keeps are the ones a shot takes)
const r = run(`${NEW} let bad = 0, n = 0; const T = ugTiles(home); for (let k = 0; k < T.length; k += 5) { const [x, y] = at(T[k]), s = new Set(); brockShine(x, y, 7, (t) => s.add(t)); for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { if (i * i + j * j > 7.3 * 7.3) continue; const q = T[k] + j * W + i; if (!inMap(q % W, (q / W) | 0)) continue; n++; if (s.has(q) === ugRock(x, y, ...at(q))) bad++; } } return { bad, n };`);
check('light goes where a shot would', !r.bad && r.n > 1000, r);
const w = run(`${NEW}
  const dark = () => { const s = lit(0); return ugTiles(home).filter((t) => !s.has(t) && S.terrain[t] === T_GROUND); };
  const d0 = dark().length, spot = dark().filter((t) => canPlace(0, 'worklight', t % W, (t / W) | 0).ok).sort((p, q) => dist2(...at(p), L.x, L.y) - dist2(...at(q), L.x, L.y))[0], put = applyOrder(0, 'place', ['worklight', spot % W, (spot / W) | 0]), B = getE(put.id); if (!B) return { put, d0, spot };
  const foe = S.bots.find((u) => u.owner === 1 && u.type === 'warbot'), t = dark().filter((q) => q !== spot && dist2(...at(q), ...at(spot)) < 30 && !ugRock(...at(q), ...at(spot)))[0];
  const hold = (secs) => { for (let k = 0; k < secs * 30; k++) { [foe.x, foe.y] = at(t); foe.path = null; foe.ammo = 0; for (const u of S.bots) if (u.owner === 0 && !u.inside && !(u.task && u.task.type === 'build')) { u.task = null; u.path = null; u.x = L.x + 0.5; u.y = L.y + 1.5; } simStep(SIM_STEP); } };
  hold(1); const before = fogKnows(0, foe); addBuilding(0, 'worklight', B.x, B.y, true);
  const M = S.buildings.filter((b) => !b.dead && b.type === 'worklight'); for (const b of M) b.built = true; hold(1); const during = fogKnows(0, foe), d1 = dark().length;
  const c0 = S.players[0].lamp, h0 = hashState(), why = [applyOrder(0, 'lampColor', ['orange']), applyOrder(0, 'lampColor', ['pink'])], c1 = S.players[0].lamp, same = h0 === hashState();
  const j = serializeGame(), h = hashState(); deserializeGame(j); const kept = [hashState() === h, S.players[0].lamp, S.brock.dk];
  const o = JSON.parse(j); let bad = 0; o.players[0].lamp = 'pink'; try { deserializeGame(JSON.stringify(o)); } catch (e) { bad = 1; } if (!bad && S.players[0].lamp === 'pink') bad = -1; deserializeGame(j);
  for (const b of S.buildings.filter((q) => q.type === 'worklight')) destroyBuilding(b, false, true); const f2 = getE(foe.id); for (let k = 0; k < 30; k++) { [f2.x, f2.y] = at(t); f2.path = null; f2.ammo = 0; for (const u of S.bots) if (u.owner === 0 && !u.inside) { u.task = null; u.path = null; u.x = L.x + 0.5; u.y = L.y + 1.5; } simStep(SIM_STEP); }
  return { ok: put.ok, d0, d1, before, during, after: fogKnows(0, f2), c0, c1, why, same, kept, bad, cost: BDEFS.worklight.cost };
`);
check('a Work Light lights dark ground: an enemy there shows while it stands, and not after', w.ok && w.kept && w.d1 < w.d0 && !w.before && w.during && !w.after, w);
check('its color is its owner\'s, for show: an order sets it, a save keeps it, a wrong one is refused', w.why && w.c0 === undefined && w.why[0] && !w.why[1] && w.c1 === 'orange' && w.same && w.kept[0] && w.kept[1] === 'orange' && w.kept[2] === 1 && w.bad === 1, w);
const m = run(`${NEW}
  const F = ugTiles(home).filter((t) => S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t]), s = lit(0); for (const u of S.bots) if (u.owner === 1) u.dead = true;
  let p = -1, q = -1; for (const t of F) { q = F.find((v) => { const d = dist2(...at(t), ...at(v)); return d > 30 && d < 80 && !s.has(v) && !ugRock(...at(t), ...at(v)); }); if (q !== undefined) { p = t; break; } }
  if (p < 0) return { none: 1 };
  const M = addBuilding(0, 'mortar', p % W, (p / W) | 0, true), v = addBot(1, 'warbot', 1, 1); M.stock = { ammo: 20 }; [v.x, v.y] = at(q);
  const shot = () => { S.missiles = []; fogTick(); for (let k = 0; k < 120 && !S.missiles.length; k++) { M.cd = 0; updateMortar(M, BDEFS.mortar, 1 / 30); } return S.missiles.length; };
  const no = shot(), near = F.filter((t) => t !== q && t !== p && dist2(...at(t), ...at(q)) < 20 && !ugRock(...at(t), ...at(q)))[0]; addBuilding(0, 'worklight', near % W, (near / W) | 0, true); return { no, yes: shot() };
`);
check('a Mortar Pit fires only at what its side has lit', !m.none && !m.no && m.yes > 0, m);
const g = run(`${NEW} const t = S.brock.grove[0], x = t % W, y = (t / W) | 0, was = lit(0).has(t), l = S.fog.seen[0]; l[t >> 5] |= 1 << (t & 31); const now = lit(0).has(t); S.res[t] = 0; return { was, now, cut: lit(0).has(t) };`);
check('Glowcaps a colony has found light their own ground until they are cut', !g.was && g.now && !g.cut, g);
const v = run(`newGame({ shape: SHAPE_PRESETS.findIndex((P) => P.rock), seed: 5, players: 2, mode: 'versus', difficulty: 'hard', murmur: 'off', humans: [0] }); while (S.time < 240) simStep(SIM_STEP);
  const l = S.buildings.filter((b) => !b.dead && b.owner === 1 && b.type === 'worklight'); return { n: l.length, mine: S.buildings.filter((b) => b.owner === 0 && b.type === 'worklight').length };`);
check('a rival puts up Work Lights', v.n >= 1 && v.n <= 9 && !v.mine, v);
const o = run(`${NEW} const j = JSON.parse(serializeGame()); delete j.brock.dk; delete j.fog; delete j.settings.fog; deserializeGame(JSON.stringify(j)); step(2); const foe = S.bots.find((u) => u.owner === 1); const old = { dark: brockDark(), fog: !!S.fog, knows: fogKnows(0, foe) };
  newGame({ shape: 0, seed: 3, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', caves: true, fog: true }); simStep(SIM_STEP); return { old, block: fogBlock(), dark: brockDark(), ban: worldBan('worklight', 50) };`);
check('a game from before has no dark; other maps keep their own fog and have no Work Light', !o.old.dark && !o.old.fog && o.old.knows && o.block === 2 && !o.dark && /only be built on Blackrock/.test(o.ban), o);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);

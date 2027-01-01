// Headless checks of the hidden menu's Knocked-out rivals and Rival truce (comeBack, setTruce in js/sim.js), one part at a time:
//   node tools/comeback-test.js [land|take|truce|cave|maps]     (all of them without a name)
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const T = fs.readFileSync(path.join(__dirname, 'caves-test.js'), 'utf8'), files = eval(/const files = (\[[^\]]*\](?:\.\w+\([^\n]*\))?);/.exec(T)[1]);
if (!files.includes('blackrock')) files.splice(files.indexOf('caves') + 1, 0, 'blackrock', 'bombtruck'); // (every map there is)
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {} }; vm.createContext(c); script.runInContext(c); return c; };
const HELP = `
  // (player 0 has nobody playing it: its Command Base is kept from being captured, and the game from ending)
  const guard = (k) => { if (k % 15) return; const L = getE(S.players[0].lander); if (L && L.owner === 0) for (const u of S.bots) if (!u.dead && !u.inside && u.owner > 0 && dist2(u.x, u.y, L.x, L.y) < 9) killBot(u, true); };
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { if (S.endless) S.winner = -1; guard(k); simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const G = (o) => { newGame({ mode: 'versus', seed: 7, shape: 0, size: 2, players: 3, difficulty: 'hard', murmur: 'off', caves: true, ...o }); S.endless = true; }; // (won or not, it plays on)
  const mine = (p) => S.buildings.filter((b) => !b.dead && b.owner === p), bots = (p) => S.bots.filter((u) => !u.dead && u.owner === p).length;
  const fall = (p, by) => { const L = getE(S.players[p].lander); L.owner = by; eliminate(p, by); };
  const near = (p) => { const L = getE(S.players[p].lander); let d = 1e9; for (const b of S.buildings) if (!b.dead && b.owner >= 0 && b.owner !== p && b.y < S.H) d = Math.min(d, dist(b.x, b.y, L.x, L.y)); return d; };
`;
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${HELP} ${code} })())`, c));
const only = process.argv[2], want = (k) => !only || only === k;
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

if (want('land')) {
  const c = mk();
  const a = run(c, `G({ size: 3 }); step(420); const no = comeBack(1, 'land'); const had = mine(1).length; fall(1, 2);
    const out = S.players[1].out, all = [2].map((q) => mine(q).length)[0], w1 = comeBack(1, 'land', true), L = getE(S.players[1].lander);
    return { no, had, out, all, w1, back: !S.players[1].out, L: !!L && L.owner === 1, near: near(1), bots: bots(1), n: mine(1).length, by2: mine(2).length, win: S.winner, ore: reachableRes(L.x, L.y, 9, R_ORE), cr: reachableRes(L.x, L.y, 9, R_CRYSTAL) };`);
  check('a rival still in the game can\'t be brought back', /still/.test(a.no), a);
  check('Fresh landing: a new Command Base on open ground, clear of everyone, its captor keeping the old colony', a.out && a.w1 === '' && a.back && a.L && a.near >= 8 && a.n === 1 && a.by2 === a.all && a.bots >= 8, a);
  check('...with Ore and Crystal beside it', a.ore > 0 && a.cr > 0, a);
  const b = run(c, `step(5); globalThis.SAVE = serializeGame(); step(480); return { n: mine(1).length, out: S.players[1].out, kinds: [...new Set(mine(1).map((b) => b.type))], made: S.players[1].madeBots, h: hashState() >>> 0 };`);
  check('it builds its colony up from there', !b.out && b.n >= 8, b);
  const c2 = mk(); c2.SAVE = vm.runInContext('SAVE', c);
  const d = run(c2, `deserializeGame(SAVE); step(480); return hashState() >>> 0;`);
  check('a save after it plays on to the same hash', d === b.h, { d, b: b.h });
}
if (want('take')) {
  const c = mk();
  const a = run(c, `G({ seed: 9 }); step(480); const ids = mine(1).filter((b) => b.built).map((b) => b.id), id = S.players[1].lander; fall(1, 2); step(20); const w = bots(2);
    const still = ids.filter((i) => getE(i) && !getE(i).dead).length, w1 = comeBack(1, 'take', true);
    return { n: ids.length, still, w1, same: S.players[1].lander === id, mine: mine(1).length, got: ids.filter((i) => getE(i) && getE(i).owner === 1).length, bots: bots(1), alloy: getE(id).stock.alloy };`);
  check('Take back its colony: all its buildings still standing are its own again, its Command Base too', a.w1 === '' && a.same && a.got === a.still && a.still > 5 && a.bots >= 30 && a.alloy >= 60, a);
  const b = run(c, `step(300); return { out: S.players[1].out, n: mine(1).length, L: getE(S.players[1].lander).owner };`);
  check('...and it holds them five minutes later', !b.out && b.L === 1 && b.n >= a.got * 0.7, { a, b });
  const e = run(c, `G({ seed: 9 }); step(300); fall(1, 0); const n0 = mine(0).length; delete S.players[1].fell; const old = fallenHas(1).length, L = getE(S.players[1].lander); const F = [L.x, L.y]; destroyBuilding(L, true);
    const none = comeBack(1, 'take'); S.players[1].fell = { by: 0, t: 0, x: F[0], y: F[1], ids: mine(0).filter((b) => b.type !== 'lander').slice(-4).map((b) => b.id) }; const w = comeBack(1, 'take'), N = getE(S.players[1].lander);
    return { old, none, w, n: mine(1).length, d: dist(N.x, N.y, F[0], F[1]) };`);
  check('a save from before the fall was noted still offers its Command Base', e.old >= 1 && /None/.test(e.none), e);
  check('its Command Base gone, a new one goes down near the old place', e.w === '' && e.n === 5 && e.d < 25, e);
}
if (want('truce')) {
  const c = mk();
  const a = run(c, `G({ seed: 7, players: 4, size: 3 }); step(420); const w = setTruce(true); const f = [foes(1, 2), foes(2, 3), foes(1, 0), foes(0, 3)];
    step(45); const hurt = {}; const hb = () => S.players.map((P) => ({ ...(P.hitBy || {}) })); const b0 = hb(); step(420); const b1 = hb();
    const amid = [], you = []; for (const p of [1, 2, 3]) for (const q of [0, 1, 2, 3]) if (b1[p][q] !== undefined && b1[p][q] !== b0[p][q]) (q ? amid : you).push([p, q]);
    const mine0 = b1[0], on0 = [1, 2, 3].filter((q) => mine0[q] !== undefined).length;
    return { w, f, amid, you, on0, out: S.players.map((P) => !!P.out), win: S.winner };`);
  check('with the truce on, the rivals are foes of yours and not of each other', a.w === '' && !a.f[0] && !a.f[1] && a.f[2] && a.f[3], a);
  check('none of them hits another for seven minutes, and they come for you', !a.amid.length && a.on0 > 0, a);
  const b = run(c, `if (S.winner >= 0) { S.endless = true; S.winner = -1; } const q = [1, 2, 3].find((p) => !S.players[p].out); const L = getE(S.players[q].lander); const by = 0; if (!S.players[0].out) fall(q, 0); const down = isDown(q); const w = comeBack(q, 'take'); const mid = [S.players[q].out, S.players[q].down, foes(q, q === 1 ? 2 : 1)];
    const e = setTruce(false); step(60); return { down, w, mid, e, teams: S.teams, f: foes(1, 2), was: S.buildings.some((b) => b.was !== undefined) };`);
  check('a rival that falls during it can come back, on the same side', b.w === '' && !b.mid[0] && !b.mid[1] && !b.mid[2], b);
  check('ended, each is on its own again', b.e === '' && !b.teams && b.f && !b.was, b);
  const d = run(c, `G({ players: 2 }); const one = truceOff(); newGame({ mode: 'colony', seed: 3 }); const col = [truceOff(), fallenRivals().length]; return { one, col };`);
  check('not with one rival, nor in Colony', /two/.test(d.one) && d.col[0] !== '' && d.col[1] === 0, d);
}
if (want('cave')) {
  const D = `newGame({ mode: 'versus', seed: 3, shape: 0, size: 2, players: 2, murmur: 'off', caves: true, moveBase: true }); S.endless = true; for (const P of S.players) P.aiT = 1e9; const L0 = getE(S.players[0].lander); L0.stock.fuel = 200;
    const floor = (q) => ugTiles(q).filter((t) => S.terrain[t] === T_GROUND && !tunEndWhy(t));`;
  const a = run(mk(), `${D} let r = null; for (const q of S.ug.c) { if (q.deep || r) continue; const f = floor(q)[0]; if (f === undefined) continue; ugLearn(0, q); const F = ugFold(f); for (let d = 3; d < 9 && !r; d++) { if (tunEndWhy(F - d)) continue; const l = []; for (let k = F - d; k < F; k++) l.push(k); l.push(f);
      const u = addBot(0, 'tunneler', (F - d) % S.W, ((F - d) / S.W) | 0); if (boreWhy(0, u, l)) killBot(u); else { applyOrder(0, 'bore', [u.id, l]); r = f; } } }
    const ok = step(300, () => S.tunnels && S.tunnels.some((T) => T.o === 0 && tunOpen(T))), T = S.tunnels.find((q) => q.o === 0), n = [r + S.W, r - S.W, r - 1, r + 1].find((t) => S.terrain[t] === T_GROUND && !S.bAt[t]);
    const j = t4Job(0, 'cave', n, ''); t4CaveIn(0, n); return { ok, j, open: tunOpen(T) };`);
  check('Cave in works from inside a cave, beside the portal', a.ok && a.j.k === 'cave' && !a.open, a);
  const b = run(mk(), `${D} let best = null; const cs = S.ug.c.filter((q) => !q.deep && floor(q).length > 5); for (const p of cs) for (const q of cs) { const d = dist(p.x, p.y, q.x, q.y) - p.r - q.r; if (p !== q && !ugKnows(0, q) && (!best || d < best.d)) best = { d, p, q }; }
    let at = -1, m = 1e9; for (const t of floor(best.p)) { const f = ugFold(t), d = dist(f % S.W, (f / S.W) | 0, best.q.x, best.q.y); if (d < m) { m = d; at = t; } }
    ugLearn(0, best.p); const u = addBot(0, 'tunneler', at % S.W, (at / S.W) | 0), k0 = ugKnows(0, best.q); applyOrder(0, 'survey', [u.id]); step(20); return { d: best.d, k0, k1: ugKnows(0, best.q) };`);
  check('a Survey down in a cave finds the next one', b.k0 === 0 && b.k1 === 1, b);
}
if (want('maps')) {
  const c = mk(), n = run(c, 'return SHAPE_PRESETS.map((s, i) => [i, s.name, !!s.removed]);');
  for (const [i, name, gone] of n) {
    if (gone) continue;
    const r = run(c, `try { newGame({ mode: 'versus', seed: 5, shape: ${i}, players: 2, size: 2, difficulty: 'normal' }); if (S.players.length < 2) return { skip: 1 }; step(20); fall(1, 0); if (S.winner >= 0) { S.endless = true; S.winner = -1; }
      const w = comeBack(1, 'land', true); if (w) { const t = fallenRivals().length ? comeBack(1, 'take', true) : 'off'; return { w, t }; } step(20); return { ok: !S.players[1].out, near: Math.round(near(1)), bots: bots(1) }; } catch (e) { return { err: String(e.stack).slice(0, 300) }; }`);
    check(`${name}: ${r.skip ? 'one colony' : r.ok ? `lands ${r.near} tiles clear` : `${r.w} (take back: ${r.t === '' ? 'yes' : r.t})`}`, r.skip || r.ok || (r.w && !r.err && (r.t === '' || r.t === 'off')), r);
  }
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);

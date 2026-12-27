// Headless checks for veterans (VET in js/defs.js; vetGain, vetUp, vetMend, vetFiring in js/sim.js):
//  1. A warbot that fights earns experience from the damage it deals and a bonus for each kill, and ranks up at VET.at:
//     more health (whole points, its hp too), weapons ready again faster; the rival's earn the same way.
//  2. Ranks in order, capped at Ace; an Ace mends itself once VET.quiet s go by without a hit, the others don't.
//  3. Rank and experience stay through a garrison (in and out), a repair to full and a save; the save's hash matches.
//  4. An old save (no xp, no vet) loads with everyone at no rank; a save with a bad rank is refused.
//  5. Two copies of the same fight end with the same hash (lockstep).
//  6. Gun slots earn nothing (the owner's call): warbots firing from a Bunker's slits or a Troop Car's windows deal their
//     damage but earn no experience; the same warbots fighting in the open (1) do.
// Run: node tools/veteran-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const script = new vm.Script(source, { filename: 'terrafall.js' });
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c);
  script.runInContext(c);
  return c;
};
const run = (c, code) => vm.runInContext(`(() => { ${code} })()`, c);
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

// A field fight: 4 of colony 0's warbots against 6 of colony 1's a tile off on open ground (mine Hold their tiles) between the bases, rivals asleep.
const FIGHT = `
  newGame({ seed: 7, shape: 0, players: 2, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false });
  for (const P of S.players) P.aiT = 1e9;
  const L0 = getE(S.players[0].lander), L1 = getE(S.players[1].lander);
  let mx = Math.round((L0.x + L1.x) / 2), my = Math.round((L0.y + L1.y) / 2), spot = -1;
  for (let r = 0; r < 30 && spot < 0; r++) for (let dx = -r; dx <= r && spot < 0; dx++) for (let dy = -r; dy <= r && spot < 0; dy++) {
    const i = mx + dx, j = my + dy; let ok = true;
    for (let a = -4; a <= 4 && ok; a++) for (let b = -2; b <= 2 && ok; b++) { const t = tIdx(i + a, j + b); ok = inMap(i + a, j + b) && walkable(t) && !S.bAt[t] && S.elev[t] === S.elev[tIdx(i, j)]; }
    if (ok) spot = tIdx(i, j);
  }
  mx = spot % S.W; my = (spot / S.W) | 0;
  const mine = [], theirs = [];
  for (let k = 0; k < 4; k++) { const u = addBot(0, 'warbot', mx - 1, my - 2 + k); mine.push(u); }
  for (let k = 0; k < 6; k++) { const u = addBot(1, 'warbot', mx, my - 3 + k); theirs.push(u); }
  for (const u of mine) u.task = { type: 'stand', x: Math.floor(u.x), y: Math.floor(u.y) };
  for (const u of mine) { u.ammo = 99; u.hp = u.maxHp = 40; } // (tough, so they live to see a second kill)
  globalThis.F = { mine: mine.map((u) => u.id), theirs: theirs.map((u) => u.id) };
`;
const fight = (c) => run(c, `${FIGHT}
  for (let k = 0; k < 40; k++) simStep(SIM_STEP);
  const early = F.theirs.map((id) => S.byId.get(id)).filter((u) => u && (u.xp || 0) > 0).length;
  for (let k = 0; k < 60 * 40; k++) simStep(SIM_STEP);
  const all = [...F.mine, ...F.theirs].map((id) => S.byId.get(id) || { dead: true, id });
  return { xp: all.map((u) => [u.id, u.owner, Math.round((u.xp || 0) * 100) / 100, u.vet || 0, u.dead ? 1 : 0, u.maxHp]), early, hash: hashState() >>> 0 };`);

// ---- 1. Earned in a fight.
const A = mk(), fa = fight(A);
{
  const earned = fa.xp.filter((r) => r[2] > 0), ranked = fa.xp.filter((r) => r[3] > 0);
  check('warbots that fought earned experience', earned.length >= 3, fa.xp);
  check('both colonies earn it', earned.some((r) => r[1] === 0) && fa.early >= 2, fa);
  check('one of them made a rank in the fight', ranked.length >= 1, fa.xp);
  check('a ranked warbot has the extra health', ranked.every((r) => r[5] === 40 + Math.round(12 * [0, 0.1, 0.2, 0.3][r[3]])), ranked);
}

// ---- 2. Ranks in order, capped; reload; an Ace mends.
{
  const c = mk();
  const r = run(c, `
    newGame({ seed: 7, shape: 0, players: 2, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false });
    const L0 = getE(S.players[0].lander), u = addBot(0, 'warbot', L0.x + 3, L0.y + 3), out = [];
    for (const n of [10, 14, 30, 60, 500]) { vetGain(u, n); out.push([u.xp, u.vet || 0, u.maxHp, vetReload(u)]); }
    const w = addBot(0, 'worker', L0.x + 3, L0.y + 4); vetGain(w, 50);
    // mending: an Ace hurt long ago heals, one hit just now doesn't; a Veteran never does
    u.hp = 5; u.hurtT = S.time; vetMend(u, 1); const fresh = u.hp;
    u.hurtT = S.time - VET.quiet - 1; vetMend(u, 10); const mended = u.hp;
    const v = addBot(0, 'warbot', L0.x + 4, L0.y + 3); vetGain(v, VET.at[1]); v.hp = 4; v.hurtT = -99; vetMend(v, 10);
    return { out, worker: [w.xp || 0, w.vet || 0], fresh, mended, vet: [v.vet, v.hp], msgs: S.msgs.filter((m) => /reached \w+ rank/.test(m.text || m.msg || '')).length };`);
  check('ranks come in order at VET.at', JSON.stringify(r.out.map((o) => o[1])) === '[0,1,1,2,3]', r.out);
  check('health grows by whole points per rank (12, 13, 14, 16)', JSON.stringify(r.out.map((o) => o[2])) === '[12,13,13,14,16]', r.out);
  check('experience stops at the top rank', r.out[4][0] === 120, r.out);
  check('reload quicker with rank', r.out[0][3] === 1 && r.out[4][3] > r.out[3][3] && r.out[3][3] > r.out[1][3] && r.out[1][3] > 1, r.out);
  check('only army robots earn it', r.worker[0] === 0 && r.worker[1] === 0, r.worker);
  check('an Ace hit just now does not mend', r.fresh === 5, r);
  check('an Ace mends once quiet', Math.abs(r.mended - (5 + 10 * 0.15)) < 1e-9, r);
  check('a Veteran does not mend itself', r.vet[0] === 1 && r.vet[1] === 4, r.vet);
}

// ---- 3. Through a garrison, a repair and a save.
{
  const c = mk();
  const r = run(c, `
    newGame({ seed: 7, shape: 0, players: 2, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false });
    const L0 = getE(S.players[0].lander), u = addBot(0, 'warbot', L0.x + 3, L0.y + 3);
    vetGain(u, 70); u.hp = 3;
    enterBuilding(u, L0); exitBuilding(u);
    u.hp = u.maxHp; // (a Repair Station mends to maxHp)
    const json = serializeGame(), h0 = hashState() >>> 0;
    deserializeGame(json);
    const v = getE(u.id);
    return { before: [70, 2, 14], after: [v.xp, v.vet, v.maxHp, v.hp], same: (hashState() >>> 0) === h0 };`);
  check('rank and experience kept through a garrison, a repair and a save', JSON.stringify(r.after) === '[70,2,14,14]', r);
  check('the loaded save hashes the same', r.same, r);
}

// ---- 4. An old save; a bad one.
{
  const c = mk();
  const r = run(c, `
    newGame({ seed: 7, shape: 0, players: 2, humans: [], mode: 'versus', difficulty: 'normal', murmur: 'off', events: false });
    const L0 = getE(S.players[0].lander), u = addBot(0, 'warbot', L0.x + 3, L0.y + 3);
    const o = JSON.parse(serializeGame()); for (const b of o.bots) { delete b.xp; delete b.vet; }
    deserializeGame(JSON.stringify(o));
    const old = S.bots.filter((b) => isArmy(b)).every((b) => vetRank(b) === 0);
    for (let k = 0; k < 120; k++) simStep(SIM_STEP);
    const o2 = JSON.parse(serializeGame()); o2.bots.find((b) => b.id === u.id).vet = 9;
    let refused = false; try { checkSave(o2); } catch (e) { refused = true; }
    return { old, refused };`);
  check('an old save loads with everyone at no rank', r.old, r);
  check('a save with a bad rank is refused', r.refused, r);
}

// ---- 5. Lockstep: the same fight twice, the same hash.
{
  const fb = fight(mk());
  check('the same fight ends the same way twice', fb.hash === fa.hash && JSON.stringify(fb.xp) === JSON.stringify(fa.xp), [fa.hash, fb.hash]);
}

// ---- 6. Gun slots earn nothing: a Bunker's garrison and a Troop Car's riders hit the enemy but gain no experience.
{
  const c = mk();
  const r = run(c, `${FIGHT}
    // colony 0's four warbots into a Bunker a tile off the enemy (built where they stood), the enemy stands still
    const bk = addBuilding(0, 'bunker', mx - 2, my, true);
    for (const id of F.mine) { const u = getE(id); u.task = null; enterBuilding(u, bk); }
    for (const id of F.theirs) { const u = getE(id); u.task = { type: 'stand', x: Math.floor(u.x), y: Math.floor(u.y) }; }
    const hp0 = F.theirs.reduce((n, id) => n + getE(id).hp, 0);
    for (let k = 0; k < 60 * 2; k++) simStep(SIM_STEP);
    const hp1 = F.theirs.reduce((n, id) => { const u = S.byId.get(id); return n + (u && !u.dead ? u.hp : 0); }, 0);
    const inside = F.mine.filter((id) => { const u = S.byId.get(id); return u && u.inside === bk.id; }).length;
    const xpIn = F.mine.map((id) => (S.byId.get(id) || {}).xp || 0);
    // a Troop Car: three warbots aboard a (stand-in) train within a Keep slot's reach of the enemy, its windows fire (assaultGuns)
    for (const id of F.mine) { const u = S.byId.get(id); if (u) u.dead = true; }
    const riders = [0, 1, 2].map((k) => { const u = addBot(0, 'warbot', mx - 3, my + k); u.ammo = 99; return u; });
    const T = { id: 999999, owner: 0, x: mx - 1.5, y: my + 0.5, inside: bk.id, aboard: riders.map((u) => u.id) };
    for (const u of riders) u.inside = bk.id;
    const hp2 = F.theirs.reduce((n, id) => { const u = S.byId.get(id); return n + (u && !u.dead ? u.hp : 0); }, 0);
    for (let k = 0; k < 20; k++) { S.tick++; assaultGuns(T, 1); }
    const hp3 = F.theirs.reduce((n, id) => { const u = S.byId.get(id); return n + (u && !u.dead ? u.hp : 0); }, 0);
    return { hp: [hp0, hp1, hp2, hp3], inside, xpIn, xpCar: riders.map((u) => u.xp || 0) };`);
  check('the Bunker garrison fired (the enemy lost health)', r.inside >= 3 && r.hp[1] < r.hp[0], r);
  check('gun-slot fire from a Bunker earns no experience', r.xpIn.every((x) => x === 0), r);
  check('the Troop Car riders fired (the enemy lost health)', r.hp[3] < r.hp[2], r);
  check('fire from a Troop Car window earns no experience', r.xpCar.every((x) => x === 0), r);
}

console.log(fails ? `\n${fails} FAILED` : '\nAll veteran checks passed.');
process.exit(fails ? 1 : 0);

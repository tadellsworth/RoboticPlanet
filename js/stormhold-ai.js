'use strict';
/*
 * How a rival plays Stormhold (js/ai.js runs the rest of it, and asks here for what this map alone has, js/stormhold.js):
 *   - It builds decks over the nearest deposits, in the order it needs them, then for room, then toward the abandoned
 *     platforms and its enemies (stiltAiGrow). Fields and ways are low decks at first; room for factories is raised.
 *   - It raises its low decks that hold buildings once it has the goods, and puts Lightning Rods by its factories.
 *   - From Officer up its robots leave low decks before a wave.
 *   - From Commander up its Destroyers and Mortar Pits shoot at the legs that cost an enemy the most (stiltAiCut).
 */
const AI_STILT = {
  want: ['ore', 'stone', 'crystal', 'oil', 'ore', 'crystal', 'ore', 'stone', 'crystal', 'oil', 'ore', 'crystal', 'ore'], // the fields it wants under its decks, in order
  from: 4, gap: 4, // (s: its first look, and how often)
  keep: { cement: 0, alloy: 1 }, // what it leaves in storage when it pays for a deck
  room: 26, // free tiles of its own to build on: with fewer it makes room
  out: { easy: 720, normal: 540, hard: 420, warlord: 330, sovereign: 270 }, // when it starts building toward the platforms and its enemies (s)
  // (wait: s without a new deck till it plans one it can't pay for yet)
  jobs: { easy: 1, normal: 2, hard: 2, warlord: 3, sovereign: 3 }, // decks at a time
  raise: 480, wait: 60, rod: { from: 330, most: 2 },
  cover: { normal: 14, hard: 24, warlord: 32, sovereign: 36 }, // s before a wave
  posts: [2, 300], // Outposts it has at most: so many, and one more every so many s
  first: [['grower', 1], ['harvester', 2], ['mine', 2], ['smelter', 2], ['grower', 2], ['kiln', 2]], // what comes before the rest of AI_PLAN once it has its Armory: nothing grows here by itself, and decks and robots both take Alloy
  port: { hard: 540, warlord: 420, sovereign: 360 }, ships: 2, // when it wants a Port, and how many Destroyers for shooting at legs
  cut: { hard: 600, warlord: 480, sovereign: 420 }, cutGap: 20,
};
const AI_STILT_RES = { ore: R_ORE, crystal: R_CRYSTAL, stone: R_BOULDER, oil: R_OIL };

/** Rival p, every think. P.stilt: { next (when it looks at its decks again), wave (the wave it has taken cover from), cutT }. */
function stiltAi(p, me, L) {
  const P = S.players[p], A = AI_STILT, lv = S.difficulty, w = S.stilt.wv, M = P.stilt || (P.stilt = { next: A.from, wave: 0, cutT: 0 });
  if (A.cover[lv] && w.said && w.at - S.time < A.cover[lv] && S.time < w.at + 1 && S.time >= (M.covT || 0)) { M.covT = S.time + 4; M.wave = w.n; stiltCover(p); }
  // A calm spell: from Commander up its army marches (as in the last hours before a freeze, aiFrost's push).
  const q = S.stilt.calm;
  if (A.cut[lv] && warOn() && !P.passive && q.said && M.calm !== q.n + 1 && S.time >= q.at - 15) { M.calm = q.n + 1; if (aiArmyOf(p) >= aiLevel(p).threshold) P.pushOn = Math.max(P.pushOn || 0, q.at + STILT.calm.lasts); }
  if (A.port[lv] && S.time >= A.port[lv]) stiltAiShips(p, me);
  if (S.time >= M.next) { M.next = S.time + A.gap; stiltAiGrow(p, me, L); }
  if (A.cut[lv] && warOn() && !P.passive && S.time >= A.cut[lv] && S.time >= M.cutT) { M.cutT = S.time + A.cutGap; stiltAiCut(p, me); }
}

/** What player p has in storage of good g, less what it keeps. */
function stiltAiHas(p, cost, more = 1) { for (const g in cost) if (goodTotal(p, g) < cost[g] + (AI_STILT.keep[g] || 0) * more) return false; return true; }
/** The cells of player p's own network, and how far (decks to build) each other cell is from it; prev: the way there. */
function stiltAiNet(p) {
  const G = S.stilt, n = G.k.length, far = new Array(n).fill(-1), prev = new Array(n).fill(-1), q = [];
  for (let c = 0; c < n; c++) if (stiltFrom(p, c) || (G.k[c] && stiltJob(c) && G.o[c] === p)) { far[c] = 0; q.push(c); }
  for (const b of S.buildings) if (!b.dead && b.dk && b.owner === p && far[b.dk[0]] < 0) { far[b.dk[0]] = 0; q.push(b.dk[0]); } // (on their way)
  for (let h = 0; h < q.length; h++) for (let d = 0; d < 4; d++) {
    const c = stiltNext(q[h], d);
    if (c < 0 || far[c] >= 0 || G.k[c] === 3) continue;
    far[c] = far[q[h]] + (G.k[c] ? 0 : 1); prev[c] = q[h];
    if (G.k[c] && G.o[c] >= 0 && foes(G.o[c], p)) continue; // (a foe's deck: as far as it goes)
    q.push(c);
  }
  return { far, prev };
}
/** The next deck to build on the way to cell c: the first of the way that is still sea; -1 for none. */
function stiltAiFirst(N, c) { let q = c, at = -1; while (q >= 0 && N.far[q] > 0) { if (!S.stilt.k[q]) at = q; q = N.prev[q]; } return at; }
/** What deposit most of cell c holds, on the seabed or on its deck: a kind of AI_STILT.want, or ''. */
function stiltAiField(c) {
  const G = S.stilt, n = {};
  for (const t of stiltTiles(c)) { const r = G.bed[t] ? G.bed[t][0] : S.res[t]; if (r) n[r] = (n[r] || 0) + 1; }
  for (const k in AI_STILT_RES) if (n[AI_STILT_RES[k]] >= 3) return k;
  return '';
}
/** One look at its decks: repairs, a field, room, a way out, raising, a rod. */
function stiltAiGrow(p, me, L) {
  const G = S.stilt, A = AI_STILT, lv = S.difficulty, J = STILT_JOB, P = S.players[p], jobs = S.buildings.filter((b) => !b.dead && b.dk && b.owner === p && b.dk[1] !== J.MEND);
  if (jobs.length >= (A.jobs[lv] || 2)) return;
  const N = stiltAiNet(p), have = {}, build = (c, k, plan) => { if (!stiltAiHas(p, stiltCost(k)) && (!plan || jobs.length || S.time - (P.stilt.at || 0) < A.wait)) return false; if (stiltBuild(p, c, k) !== '') return false; P.stilt.at = S.time; return true; }; // (short of goods for a while: it plans one all the same, and what comes in goes to that first)
  for (let c = 0; c < G.k.length; c++) if (N.far[c] === 0) { const f = stiltAiField(c); if (f) have[f] = (have[f] || 0) + 1; }
  // Room: raised, beside what it has, where most of its decks are around it.
  let free = 0;
  for (let c = 0; c < G.k.length; c++) if (N.far[c] === 0 && G.k[c] && !stiltAiField(c)) for (const t of stiltTiles(c)) if (S.owner[t] === p && !S.bAt[t] && !S.road[t] && !S.plan[t] && !S.res[t]) free++;
  const roomy = free >= A.room || jobs.some((b) => b.dk[1] === J.HIGH);
  // The next field on its list that it has none of yet.
  const need = { ...have };
  let want = '';
  const left = new Set(); for (let c = 0; c < G.k.length; c++) if (N.far[c] >= 1 && !G.k[c]) left.add(stiltAiField(c));
  for (const k of A.want) { if (need[k] > 0) { need[k]--; continue; } if (!left.has(k)) continue; want = k; break; } // (none left in the sea: the next kind)
  const early = S.time < (A.out[lv] || 540) + 60 && ['ore', 'stone', 'crystal'].some((k) => !have[k] && left.has(k)); // (a field dug out later on holds nothing up)
  if (!early && !roomy) {
    let best = -1, bs = -Infinity;
    for (let c = 0; c < G.k.length; c++) {
      if (G.k[c] || N.far[c] !== 1 || stiltAiField(c) || stiltWhy(p, c, J.HIGH)) continue;
      let s = -dist(...stiltMid(c), L.x, L.y) * 0.25;
      for (let d = 0; d < 4; d++) { const q = stiltNext(c, d); if (q >= 0 && N.far[q] === 0) s += 1.2; }
      if (s > bs) { bs = s; best = c; }
    }
    if (best >= 0 && build(best, J.HIGH)) return;
  }
  const out = S.time >= (A.out[lv] || 540) && !early;
  if (want && !(out && (P.stats.deckLow || 0) % 2)) {
    let best = -1, bd = Infinity;
    for (let c = 0; c < G.k.length; c++) {
      if (N.far[c] < 1 || G.k[c] || stiltAiField(c) !== want) continue;
      const d = N.far[c] + dist(...stiltMid(c), L.x, L.y) / 40;
      if (d < bd) { bd = d; best = c; }
    }
    const c = best < 0 ? -1 : stiltAiFirst(N, best);
    if (c >= 0) { if (build(c, J.LOW, true)) return; if (early) return; } // (it saves up for the first ones)
  }
  if (!out) return;
  // Raising the low decks with buildings on them; a sea wall is cheaper, but only holds one side.
  if (S.time >= A.raise && roomy && stiltAiHas(p, STILT.high.cost, 1.5)) {
    let best = -1, bn = 0;
    for (let c = 0; c < G.k.length; c++) { if (G.k[c] !== 1 || G.o[c] !== p || stiltWhy(p, c, J.HIGH)) continue; const n = me.filter((b) => b.built && !BDEFS[b.type].port && !BDEFS[b.type].pad && stiltOf(b.x, b.y) === c).length; if (n > bn && !me.some((b) => (BDEFS[b.type].port || BDEFS[b.type].pad) && stiltOf(b.x, b.y) === c)) { bn = n; best = c; } }
    if (best >= 0 && build(best, J.HIGH)) return;
  }
  // Toward the nearest abandoned platform it has not joined, else the nearest enemy.
  let best = -1, bd = Infinity;
  for (let c = 0; c < G.k.length; c++) {
    if (N.far[c] < 1) continue;
    const foe = G.k[c] > 0 && G.k[c] < 4 && G.o[c] >= 0 && foes(G.o[c], p);
    if (G.k[c] !== 4 && !foe) continue;
    const d = N.far[c] + (foe ? 1 : 0);
    if (d < bd) { bd = d; best = c; }
  }
  // (A home platform is never passed through: the sea beside it is as near as a deck can come.)
  if (best < 0) for (let c = 0; c < G.k.length; c++) { if (N.far[c] < 1 || G.k[c]) continue; for (let d = 0; d < 4; d++) { const q = stiltNext(c, d); if (q >= 0 && G.k[q] === 3 && G.o[q] >= 0 && foes(G.o[q], p) && !S.players[G.o[q]].out && N.far[c] < bd) { bd = N.far[c]; best = c; } } }
  const c = best < 0 ? -1 : stiltAiFirst(N, best);
  if (c >= 0) build(c, J.LOW, S.time - (P.stilt.at || 0) > 100);
  if (P.stats) P.stats.deckAi = (P.stats.deckAi || 0) + 1;
}
/** Add this map's own to what it plans to build (aiThink): Lightning Rods. */
function stiltPlan(p, me, counts, plan) {
  const A = AI_STILT.rod, lv = S.difficulty, most = AI_STILT.posts[0] + Math.floor(S.time / AI_STILT.posts[1]);
  plan = plan.filter(([t, n]) => t !== 'outpost' || n <= most);
  if (counts.armory) plan = [...AI_STILT.first, ...plan];
  if (AI_STILT.port[lv] && S.time >= AI_STILT.port[lv] && !counts.port) plan = [['port', 1], ...plan];
  const n = me.filter((b) => b.type === 'rod').length, uncovered = me.some((b) => b.built && BDEFS[b.type].make && !me.some((r) => r.type === 'rod' && dist2(r.x, r.y, b.x, b.y) <= STILT.bolt.rod * STILT.bolt.rod));
  return S.time >= A.from && n < A.most && counts.smelter && (uncovered || !n) ? [['rod', n + 1], ...plan] : plan;
}
/** How good tile (i, j) is for building `type` here (aiSpot), or undefined to leave it to the rest: rods among the factories that have none, factories off low decks. */
function stiltSpot(p, type, i, j, dHome) {
  if (type === 'rod') {
    let s = -dHome * 0.05;
    for (const b of S.buildings) { if (b.dead || b.owner !== p || !BDEFS[b.type].make) continue; const d = dist2(b.x, b.y, i, j); if (d <= STILT.bolt.near * STILT.bolt.near) s += 2; else if (d <= STILT.bolt.rod * STILT.bolt.rod) s += 0.5; }
    return s;
  }
  return BDEFS[type].make && !BDEFS[type].gather && !BDEFS[type].pump && S.stilt.k[stiltCell(tIdx(i, j))] === 1 ? -dHome - 12 : undefined;
}

/** Destroyers for shooting at legs, one at a time, once its army can spare the Alloy. */
function stiltAiShips(p, me) {
  const yard = me.find((b) => b.type === 'port' && b.built && !b.cut);
  if (!yard || botBanned(p, 'destroyer') || (yard.yard && yard.yard.destroyer > 0) || aiArmyOf(p) < aiLevel(p).threshold) return;
  if (S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'destroyer').length < AI_STILT.ships) orderAtYard(yard, 'destroyer', 1);
}

/** What it costs player q to lose the deck on cell c: its buildings, and those cut off from their base by it. */
function stiltAiWorth(q, c) {
  const G = S.stilt, L = getE(S.players[q].lander), on = new Map();
  if (!L) return 0;
  for (const b of S.buildings) if (!b.dead && b.owner === q && !b.dk) { const k = stiltOf(b.x, b.y); on.set(k, (on.get(k) || 0) + (BDEFS[b.type].barrier ? 0.2 : b.built ? 1 : 0.4)); }
  const seen = new Set([stiltOf(L.x, L.y)]), l = [...seen];
  for (let h = 0; h < l.length; h++) for (let d = 0; d < 4; d++) { const k = stiltNext(l[h], d); if (k >= 0 && k !== c && G.k[k] && !seen.has(k)) { seen.add(k); l.push(k); } }
  let s = (on.get(c) || 0) * 1.5;
  for (const [k, n] of on) if (k !== c && !seen.has(k)) s += n;
  return s / (G.k[c] === 2 ? 1.6 : 1);
}
/** Its Destroyers with nothing better to do, and its Mortar Pits in reach, at the deck that costs an enemy the most. */
function stiltAiCut(p, me) {
  const G = S.stilt, ships = S.bots.filter((u) => !u.dead && u.owner === p && isWarship(u) && dMag(u) > 4 && u.hp > u.maxHp * 0.5 && (!u.task || u.task.type === 'nhold' || u.task.type === 'patrol')), pits = me.filter((b) => b.built && BDEFS[b.type].mortar && b.iceT === undefined && !b.focus);
  if (!ships.length && !pits.length) return;
  const list = [];
  for (let c = 0; c < G.k.length; c++) if (!stiltLegWhy(p, c) && stiltOwn(c) >= 0) { const s = stiltAiWorth(stiltOwn(c), c); if (s > 0) list.push([s, c]); }
  list.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const b of pits) for (const [, c] of list.slice(0, 12)) if (stiltLegsOrder(p, [b.id], c).n) break;
  if (!ships.length) return;
  for (const [, c] of list.slice(0, 6)) { const [x, y] = stiltMid(c); if (navalSpot(ships[0], x, y, STILT.legs.range - 0.6) >= 0) { stiltLegsOrder(p, ships.slice(0, 4).map((u) => u.id), c); return; } }
}
function stiltAiHash(int, num) { for (const P of S.players) { const M = P.stilt; if (!M) continue; int(-118); int(P.id); num(M.next); int(M.wave); num(M.cutT); num(M.covT || 0); num(M.at || 0); int(M.calm || 0); } }
function stiltAiCheckSave(o, bad) { for (const P of o.players) { const M = P && P.stilt; if (M == null) continue; if (typeof M !== 'object' || !o.stilt || ![M.next, M.wave, M.cutT, M.covT ?? 0, M.at ?? 0, M.calm ?? 0].every((v) => Number.isFinite(v) && v >= 0)) bad(); } }

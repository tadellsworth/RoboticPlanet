'use strict';
/*
 * How a rival plays The Giant Forest (js/ai.js runs the rest of it, and asks here for what this map alone has, js/forest.js):
 *   - It doesn't know of robots or buildings hidden under the trees (kh: js/ai.js leaves them out where it counts them).
 *   - Its raids meet, and its storms form up, under the trees (woodShade; aiSides and aiStage favour them). From Commander
 *     up it lays ambushes there: those of The Grey Sound's kelp (seaAmbush, js/ocean-ai.js), a tree for each patch.
 *   - Mushrooms that light up near its buildings with nobody to be seen there: a few robots go and look (woodLook). So do
 *     they when Torches cut a tree that would fall on its buildings.
 *   - From Commander up, its Torches cut down a tree that falls on an enemy's guns or forts (woodDropPick), or across
 *     the ravine where no enemy gun reaches (woodBridgePick), and set light to the trees over a big army it has seen there
 *     (woodBurnPick); its Mortar Pits shoot down a tree that falls on something of the enemy's.
 *   - Its Workers clear trunks off its own land, and one that shuts its army in (woodTrunks).
 */
const AI_WOOD = {
  shade: 3, // tiles: how far from a spot on the way it looks for one under a tree
  // Mushrooms lit with nobody there, within `near` tiles of a building of its own: `n` robots look, `gap` s apart at least, and
  // stay `stay` s. None with fewer than `army` that fight. `clear`: tiles round a mushroom where a robot in sight explains it.
  look: { gap: { easy: 120, medium: 80, normal: 60, hard: 40, warlord: 30, sovereign: 30 }, n: { easy: 2, medium: 2, normal: 3, hard: 3, warlord: 4, sovereign: 4 }, near: 9, stay: 15, army: 6, clear: 4, fresh: 1, walk: 2.5 },
  // Its Torches: the first job from `from` s, `gap` s between looks for one. `torches` at most go, with this much charge and share
  // of their strength, and none to a tree with an enemy in sight within `foe` tiles of it.
  job: { from: { hard: 420, warlord: 330, sovereign: 300 }, gap: { hard: 60, warlord: 40, sovereign: 40 }, torches: 2, bat: 60, hp: 0.7, foe: 7, until: 150 },
  // A tree on a building: `worth` at least of what lies in its way (AI_WOOD_VALUE; `bot` for each robot that fights), `tile` less for each tile there.
  drop: { worth: 3.5, bot: 0.5, tile: 0.05 },
  // A tree across the ravine: it takes `gain` tiles off the army's way to the enemy at least (one under a gun counts as `hot`), with `army` robots that fight.
  bridge: { gain: 6, hot: 4, army: 8, clear: 1.5 },
  // Fire: as many robots that fight seen under one tree within the last `seen` s, `more` times its own under the trees that would burn; lit from `hops` trees off at most.
  burn: { n: { hard: 7, warlord: 6, sovereign: 5 }, seen: 40, more: 2, hops: 2 },
  trunks: { gap: 12, land: 3 }, // s between looks; tiles of a trunk on its own land
};
/** What a tree on each kind of building is worth: its guns above all (an Outpost or another garrison: 2.5; the rest: 0.4; walls: nothing). */
const AI_WOOD_VALUE = { turret: 6, mortar: 6, minigun: 5, disruptor: 5, flak: 4, coastal: 4, pdturret: 4, silo: 4, nukesilo: 6 };

/** Rival p in the forest, every think. P.wood: { look (the party out looking: { r, t, x, y } or null), lookT, jobT, trunkT (when it looks again), job (what its Torches are at: { t, k, on: 'drop' | 'bridge' | 'burn' } or null), big (most robots that fight it saw under each tree), bigT (when) }. */
function woodAi(p, L) {
  const P = S.players[p], lv = S.difficulty, n = S.forest.trees.length;
  const W = P.wood || (P.wood = { look: null, lookT: 0, jobT: AI_WOOD.job.from[lv] || 0, trunkT: 0, job: null, big: new Array(n).fill(0), bigT: new Array(n).fill(0) });
  if (S.time >= W.trunkT) { W.trunkT = S.time + AI_WOOD.trunks.gap; woodTrunks(p, L); }
  if (!warOn() || P.passive) return;
  const vs = seaFoeBots(p);
  woodBig(W, vs);
  woodLook(p, L, W, vs);
  if (AI_SEA.hide.from[lv] || (P.seaHide && P.seaHide.on)) seaAmbush(p, L);
  if (!AI_WOOD.job.from[lv]) return;
  const at = (u) => u.task && u.task.type === 'tideburn' && u.task.wood ? u.task : u.resume && u.resume.type === 'tideburn' && u.resume.wood ? u.resume : null;
  if (W.job) {
    const us = S.bots.filter((u) => !u.dead && u.owner === p && at(u));
    if (us.length && S.time - W.job.t <= AI_WOOD.job.until && (W.job.on === 'burn' || !(P.homeCall > S.time))) return;
    for (const u of us) { u.resume = null; if (u.task && u.task.wood) { cancelTask(u); u.path = null; } } // (it took too long, or home needs them)
    W.job = null; W.jobT = Math.max(W.jobT, S.time + AI_WOOD.job.gap[lv] / 2);
    return;
  }
  if (S.time < W.jobT) return;
  W.jobT = S.time + AI_WOOD.job.gap[lv];
  woodMortars(p);
  const us = P.triage ? [] : woodCrew(p, L);
  if (!us.length) return;
  const ids = us.map((u) => u.id), go = (on, k) => { W.job = { t: S.time, k, on }; };
  const b = woodBurnPick(p, L, W, vs, us[0]);
  if (b >= 0 && woodBurnOrder(p, ids.slice(0, 1), b).n) { go('burn', b); return; }
  if (P.homeCall > S.time || P.homeFirst > S.time) return; // (a fire helps at home; the rest waits)
  const d = woodDropPick(p, L, vs, us[0]);
  if (d && woodCutOrder(p, ids, d.k, d.a).n) { go('drop', d.k); return; }
  const c = woodBridgePick(p, L, vs, us[0]);
  if (c && woodCutOrder(p, ids, c.k, c.a).n) go('bridge', c.k);
}

/** The trees as places to lie in wait (seaLairs): the tile beside each trunk with the most open ground in the shade round it, on the side away from the map's edge. */
function woodLairs() {
  const F = S.forest;
  if (LAIR.of !== F) {
    LAIR.of = F;
    LAIR.at = F.trees.map(([x, y]) => {
      let best = tIdx(x, y), bs = -Infinity;
      for (let j = y - 3; j <= y + 2; j++) for (let i = x - 3; i <= x + 2; i++) {
        if (!inMap(i, j) || (F.ch.length && wood().trunk[tIdx(i, j)])) continue;
        let s = -dist(i, j, x - 0.5, y - 0.5) * 0.2;
        for (const [a, b] of RALLY_SPOTS) if (inMap(i + a, j + b)) { const q = tIdx(i + a, j + b); if (!wood().trunk[q] && !wood().ch[q]) s++; }
        if (s > bs) { bs = s; best = tIdx(i, j); }
      }
      const i = best % S.W, j = (best / S.W) | 0;
      return { i, j, x: i + 0.5, y: j + 0.5, l: [best] };
    });
  }
  return LAIR.at;
}
/** The nearest tile to t under a tree, within AI_WOOD.shade tiles, that p's army can stand on and that is no nearer the enemy's land; t if there is none. */
function woodShade(p, t) {
  if (woodCov(t) && !woodDue(t)) return t;
  const x = t % S.W, y = (t / S.W) | 0, R = AI_WOOD.shade;
  let best = t, bd = Infinity;
  for (let j = y - R; j <= y + R; j++) for (let i = x - R; i <= x + R; i++) {
    if (!inMap(i, j)) continue;
    const q = tIdx(i, j), d = dist2(i, j, x, y);
    if (d < bd && d <= R * R && woodCov(q) && !woodDue(q) && walkable(q) && !S.bAt[q] && S.zone[q] === S.zone[t] && !rivalLandNear(p, i, j, 4)) { bd = d; best = q; }
  }
  return best;
}

/* ------------------------------------------------------------------ looking */

/** The biggest band of theirs it has seen under each tree lately. */
function woodBig(W, vs) {
  const F = S.forest, n = new Array(F.trees.length).fill(0);
  for (const u of vs) {
    if (!isArmy(u) || u.khT === undefined) continue;
    const k = woodOver(u.x, u.y);
    if (k >= 0) n[k]++;
  }
  for (let k = 0; k < n.length; k++) if (n[k] && (n[k] >= W.big[k] || S.time - W.bigT[k] > AI_WOOD.burn.seen)) { W.big[k] = n[k]; W.bigT[k] = S.time; }
}
/** The nearest tree with its branches over (x, y), or -1. */
function woodOver(x, y) {
  const F = S.forest;
  let best = -1, bd = Infinity;
  F.trees.forEach((T, k) => { const d = dist2(T[0], T[1], x, y); if (d < bd && F.st[k] !== 2 && !F.bare[k] && d <= T[2] * T[2]) { bd = d; best = k; } });
  return best;
}
/** Mushrooms lit near what is its own with nobody in sight there: a few robots go and look, and come home. */
function woodLook(p, L, W, vs) {
  const P = S.players[p], F = S.forest, A = AI_WOOD.look, lv = S.difficulty, O = W.look;
  if (O) {
    const r = rallyById(O.r), us = r ? rallyMembers(O.r) : [];
    if (!r || !us.length) { W.look = null; return; }
    if (r.follow || r.target || r.first || r.sweep || r.raid || r.id === P.march || (P.raid && P.raid.id === r.id)) { W.look = null; return; } // (another job took its flag over)
    const them = vs.filter((v) => isArmy(v) && dist2(v.x, v.y, O.x, O.y) <= 64).length;
    if (P.homeCall > S.time || them > us.length + 1 || S.time > O.t + (them ? 2 : 1) * A.stay) { recallRally(r.id); W.look = null; W.lookT = S.time + A.gap[lv]; }
    return;
  }
  if (P.homeCall > S.time || P.homeFirst > S.time) return;
  // Their Torches at a tree that would come down on its buildings (it is told, as a player is: woodWarn): there at once.
  let best = -1, bd = A.near * A.near;
  const cut = S.bots.find((v) => !v.dead && v.owner >= 0 && foes(v.owner, p) && v.task && v.task.type === 'tideburn' && v.task.wood === 'cut' && v.task.on && F.cut[v.task.k] >= 2 && [...woodOn(v.task.k, v.task.a * Math.PI / 32)].some((id) => getE(id).owner === p));
  if (cut) best = tIdx(Math.floor(cut.x), Math.floor(cut.y));
  if (!cut && (S.time < W.lookT || seaStorms(p) || allyHeld(p) || aiArmyOf(p) < A.army)) return;
  if (!cut) F.caps.forEach((t, q) => {
    if (F.lit[q] <= S.time + FOREST.lit - A.fresh) return;
    const x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
    let d = Infinity;
    for (const b of S.buildings) if (!b.dead && b.built && b.owner === p) d = Math.min(d, dist2(b.x + 0.5, b.y + 0.5, x, y));
    if (d >= bd || S.zone[t] !== homeZone(p) || !walkable(t) || S.bots.some((u) => !u.dead && !u.inside && (u.kh !== 1 || !foes(u.owner, p)) && dist2(u.x, u.y, x, y) <= A.clear * A.clear)) return;
    bd = d; best = t;
  });
  if (best < 0) return;
  const i = best % S.W, j = (best / S.W) | 0, ids = seaParty(p, i, j, A.n[lv]);
  W.lookT = S.time + 5;
  if (ids.length < (cut ? 1 : 2) || (!cut && aiRouteHot(p, i, j)) || !orderMove(p, ids, i, j)) return;
  const u = ids.map(getE).find((q) => q.task && q.task.type === 'hold');
  if (!u) return;
  W.look = { r: u.task.rally, t: S.time + A.walk * dist(i, j, L.x, L.y), x: i + 0.5, y: j + 0.5 };
  P.stats.woodLooks = (P.stats.woodLooks || 0) + 1;
}

/* ------------------------------------------------------------------ its Torches at the trees */

/** Rival p's Torches that can go: AI_WOOD.job.torches at most, nearest to its Command Base first. */
function woodCrew(p, L) {
  const A = AI_WOOD.job;
  return S.bots.filter((u) => {
    if (u.dead || u.owner !== p || !BOTS[u.type].flame || u.fight || u.retreat || u.grp || (u.bat ?? 100) < A.bat || u.hp < u.maxHp * A.hp || !((u.gel ?? botTank(u.type, p).cap) > 0.5 * botTank(u.type, p).cap)) return false;
    if (u.inside) { const b = getE(u.inside); return !!b && freeToGo(u, b); }
    return !u.task || u.task.type === 'guard' || u.task.type === 'idle';
  }).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y) || a.id - b.id).slice(0, A.torches);
}
/** Can robots of p's stand at (x, y) out of the enemy's fire: no gun of theirs reaches it, or the trees hide it from those that do? */
function woodSafe(p, x, y, pad = 0) {
  const m = dangerMap(p), t = tIdx(Math.floor(x), Math.floor(y));
  if (!pad && !(m[t] & 1)) return true;
  const cov = woodCov(t);
  for (const g of DANGER.guns[p] || []) {
    const d = dist(g.b.x + 0.5, g.b.y + 0.5, x, y);
    if (d <= g.r + pad && !(cov && d > FOREST.sight + 0.7)) return false;
  }
  return true;
}
/** Can Torch u get to tree k and work there (falling the way a, if given), out of the enemy's fire and with none of `vs` near? */
function woodReach(p, u, k, vs, a) {
  const T = S.forest.trees[k], A = AI_WOOD.job, at = u.inside ? getE(u.inside) : null, ux = at ? at.x + 0.5 : u.x, uy = at ? at.y + 0.5 : u.y;
  if (vs.some((v) => isArmy(v) && dist2(v.x, v.y, T[0], T[1]) <= A.foe * A.foe)) return false;
  const to = woodStand(k, ux, uy, a);
  if (to < 0 || !woodSafe(p, (to % S.W) + 0.5, ((to / S.W) | 0) + 0.5)) return false;
  const way = squadRoute({ owner: p, type: u.type, x: ux, y: uy, fight: 0 }, tIdx(Math.floor(ux), Math.floor(uy)), to % S.W, (to / S.W) | 0);
  return !!way && way.every((t) => woodSafe(p, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5));
}
/** What tree k falling the way a does to p's enemies (AI_WOOD_VALUE): 0 with anything of its own or an ally's under it. */
function woodWorth(p, k, a, vs) {
  let v = 0;
  for (const id of woodOn(k, a)) {
    const b = getE(id), D = BDEFS[b.type];
    if (!foes(b.owner, p)) return 0;
    if (b.kh !== 1 && b.built) v += (AI_WOOD_VALUE[b.type] ?? (D.barrier || D.viaduct ? 0 : D.mil ? 2.5 : 0.4)) * Math.min(1, FOREST.hurt / Math.max(1, b.armor));
  }
  if (v) for (const b of S.buildings) if (!b.dead && b.owner >= 0 && !foes(b.owner, p)) { const c = bCentre(b); if (woodUnder(k, a, c.x, c.y)) return 0; }
  if (v) for (const u of vs) if (isArmy(u) && !(u.vel > 0.2) && woodUnder(k, a, u.x, u.y)) v += AI_WOOD.drop.bot;
  return v;
}
/** The tree to cut down on something of the enemy's: { k, a (in 64ths of a turn) }, or null. */
function woodDropPick(p, L, vs, u) {
  const A = AI_WOOD.drop, F = S.forest, out = [];
  F.trees.forEach((T, k) => {
    if (F.st[k] || F.fire[k]) return;
    const ways = new Set(); // (the ways that come down on one of theirs)
    for (const b of S.buildings) {
      if (b.dead || !b.built || b.kh === 1 || b.owner < 0 || b.type === 'lander' || !foes(b.owner, p) || !(AI_WOOD_VALUE[b.type] || BDEFS[b.type].mil)) continue;
      const c = bCentre(b);
      if (dist2(c.x, c.y, T[0], T[1]) > sq(FOREST.long)) continue;
      const w = Math.round(datan2(c.y - T[1], c.x - T[0]) * 32 / Math.PI) + 128;
      for (let q = -2; q <= 2; q++) ways.add((w + q) % 64);
    }
    let best = 0, ba = -1;
    for (const a of [...ways].sort((x, y) => x - y)) { const v = woodWorth(p, k, a * Math.PI / 32, vs); if (v > best + 1e-9) { best = v; ba = a; } }
    if (best >= A.worth) out.push({ k, a: ba, s: best - dist(T[0], T[1], L.x, L.y) * A.tile });
  });
  return woodFirst(p, out, u, vs);
}
/** The best of `out` ({ k, a, s }) Torch u can get to: the first four are tried. */
function woodFirst(p, out, u, vs) {
  out.sort((a, b) => b.s - a.s || a.k - b.k || a.a - b.a);
  for (const o of out.slice(0, 4)) if (woodReach(p, u, o.k, vs, o.a * Math.PI / 32)) return o;
  return null;
}
/** Steps from tile `from` to every tile for p's army (one an enemy gun reaches counts as AI_WOOD.bridge.hot more), or -1. */
function woodSteps(p, from) {
  const W = S.W, N = W * S.H, D = new Int32Array(N).fill(-1), m = dangerMap(p), hot = AI_WOOD.bridge.hot, B = [[from]];
  for (let c = 0; c < B.length; c++) for (const t of B[c] || []) {
    if (D[t] >= 0) continue;
    D[t] = c;
    const i = t % W, j = (t / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(i + dx, j + dy)) continue;
      const q = tIdx(i + dx, j + dy);
      if (D[q] >= 0 || !walkable(q) || !canStep(t, q)) continue;
      const n = c + 1 + (m[q] & 1 ? hot : 0);
      (B[n] = B[n] || []).push(q);
    }
  }
  return D;
}
/** The tree to cut down across the ravine: { k, a }, or null: the one that takes the most off its army's way, where no gun of the enemy's reaches. */
function woodBridgePick(p, L, vs, u) {
  const P = S.players[p], A = AI_WOOD.bridge, F = S.forest, foe = rivalOf(p), E = foe >= 0 ? getE(S.players[foe].lander) : null;
  if (!E || E.dead || aiArmyOf(p) < A.army || Object.keys(F.log).some((t) => F.by[F.log[t]] === p && woodSpan(+t))) return null; // (one bridge of its own at a time)
  const by = (b) => { for (const [i, j] of RALLY_SPOTS.slice(1)) if (inMap(b.x + i, b.y + j) && walkable(tIdx(b.x + i, b.y + j)) && !S.bAt[tIdx(b.x + i, b.y + j)]) return tIdx(b.x + i, b.y + j); return tIdx(b.x, b.y); };
  const a0 = by(L), e0 = by(E), from = woodSteps(p, a0), to = woodSteps(p, e0), now = from[e0] < 0 ? 999 : from[e0], out = [];
  F.trees.forEach((T, k) => {
    if (F.st[k] || F.fire[k] || !F.ch.some((t) => dist2(t % S.W, (t / S.W) | 0, T[0], T[1]) < sq(FOREST.long - 2))) return;
    let best = A.gain - 1e-9, ba = -1;
    for (let a = 0; a < 64; a++) {
      const line = woodLine(k, a * Math.PI / 32), i0 = line.findIndex((t) => S.terrain[t] === T_CHASM);
      if (i0 < 1) continue;
      let i1 = i0; for (let q = i0; q < line.length; q++) if (S.terrain[line[q]] === T_CHASM) i1 = q;
      if (i1 + 1 >= line.length || i1 - i0 < 1) continue;
      const s = line[i0 - 1], e = line[i1 + 1];
      if (from[s] < 0 || from[e] < 0 || to[s] < 0 || to[e] < 0) { if (now < 999 || !((from[s] >= 0 && to[e] >= 0) || (from[e] >= 0 && to[s] >= 0))) continue; }
      const way = Math.min(from[s] < 0 || to[e] < 0 ? 999 : from[s] + to[e], from[e] < 0 || to[s] < 0 ? 999 : from[e] + to[s]) + i1 - i0 + 2, gain = now - way;
      if (gain <= best) continue;
      if (line.some((t) => S.bAt[t] || S.road[t]) || !line.slice(i0 - 1, i1 + 2).every((t) => woodSafe(p, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5, A.clear))) continue;
      best = gain; ba = a;
    }
    if (ba >= 0) out.push({ k, a: ba, s: best - dist(T[0], T[1], L.x, L.y) * 0.1 });
  });
  return woodFirst(p, out, u, vs);
}
/** The tree to set alight so that a big band of the enemy's burns, or -1: theirs, or one the fire goes over from. */
function woodBurnPick(p, L, W, vs, u) {
  const A = AI_WOOD.burn, F = S.forest, n = F.trees.length, live = (k) => F.st[k] === 0 && !F.bare[k] && !F.fire[k], need = A.n[S.difficulty];
  let best = -1, bs = 0;
  for (let k = 0; k < n; k++) {
    if (!live(k) || W.big[k] < need || S.time - W.bigT[k] > A.seen || W.big[k] <= bs) continue;
    const hop = new Map([[k, 0]]), q = [k];
    for (let h = 0; h < q.length; h++) for (let o = 0; o < n; o++) if (!hop.has(o) && live(o) && woodTouch(q[h], o)) { hop.set(o, hop.get(q[h]) + 1); q.push(o); }
    let ours = 0; // (its own under all that would burn soon)
    for (const v of S.bots) if (!v.dead && !v.inside && v.owner >= 0 && !foes(v.owner, p) && q.some((o) => hop.get(o) <= A.hops + 2 && dist2(v.x, v.y, F.trees[o][0], F.trees[o][1]) <= sq(F.trees[o][2]))) ours++;
    if (W.big[k] < ours * A.more) continue;
    const from = q.filter((o) => hop.get(o) <= A.hops).sort((a, b) => hop.get(a) - hop.get(b) || dist2(F.trees[a][0], F.trees[a][1], L.x, L.y) - dist2(F.trees[b][0], F.trees[b][1], L.x, L.y) || a - b).slice(0, 6).find((o) => woodReach(p, u, o, vs));
    if (from === undefined) continue;
    bs = W.big[k]; best = from;
  }
  return best;
}
/** Rival p's Mortar Pits: one with a tree in reach that falls (away from it) on something of the enemy's shoots it down. */
function woodMortars(p) {
  const F = S.forest;
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner !== p || !BDEFS[b.type].mortar || b.iceT !== undefined || b.paused || !((b.shells || 0) + (b.stock.ammo || 0) > 0)) continue;
    let best = -1, bs = AI_WOOD.drop.worth - 1e-9;
    F.trees.forEach((T, k) => {
      if (F.st[k] || woodMortarWhy(b, T[0], T[1])) return;
      const v = woodWorth(p, k, datan2(T[1] - b.y - 0.5, T[0] - b.x - 0.5), []);
      if (v > bs) { bs = v; best = k; }
    });
    if (best >= 0) woodShoot(p, [b.id], best);
  }
}

/* ------------------------------------------------------------------ trunks in its way */

/** Trunks on its own land are cleared by a Worker, and one that shuts its army off from the enemy's Command Base (or, from Commander up, a Torch cuts through that one). */
function woodTrunks(p, L) {
  const F = S.forest, P = S.players[p], down = new Map();
  for (const s in F.log) { const t = +s, k = F.log[s], o = down.get(k) || { land: 0, span: 0, t, l: [] }; o.l.push(t); if (S.owner[t] === p) { o.land++; o.t = t; } if (S.terrain[t] === T_GROUND) o.span++; down.set(k, o); }
  if (!down.size || P.triage) return;
  const foe = rivalOf(p), E = foe >= 0 ? getE(S.players[foe].lander) : null, hz = homeZone(p), ez = E && !E.dead ? homeZone(foe) : hz;
  if (ez !== hz && hz >= 0 && ez >= 0) for (const [, o] of down) for (const t of o.l) {
    if (S.terrain[t] !== T_ROCK) continue;
    const z = new Set(); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (inMap(t % S.W + i, ((t / S.W) | 0) + j)) z.add(S.zone[tIdx(t % S.W + i, ((t / S.W) | 0) + j)]);
    if (!z.has(hz) || !z.has(ez)) continue;
    const us = AI_WOOD.job.from[S.difficulty] ? woodCrew(p, L) : [];
    if (us.length && woodGapOrder(p, us.map((u) => u.id), t).n) return;
    woodClearOrder(p, t);
    return;
  }
  for (const [, o] of down) if (o.land >= AI_WOOD.trunks.land && !o.span && woodClearOrder(p, o.t).n) return;
}

/* ------------------------------------------------------------------ the multiplayer check, and saves */

/** The rivals' part of it (forestHash). */
function woodAiHash(int, num) {
  for (const P of S.players) {
    const W = P.wood;
    if (!W) continue;
    int(-109); int(P.id); num(W.lookT); num(W.jobT); num(W.trunkT);
    if (W.look) { int(W.look.r); num(W.look.t); num(W.look.x); num(W.look.y); }
    if (W.job) { num(W.job.t); int(W.job.k); }
    W.big.forEach((v, k) => { if (v) { int(k); int(v); num(W.bigT[k]); } });
  }
  ambushHash(int, num); // (its ambushes: js/ocean-ai.js)
}
/** ...and of a save's (forestCheckSave). */
function woodAiCheckSave(o, bad) {
  const n = o.forest.trees.length, num = (v) => Number.isFinite(v), list = (l) => Array.isArray(l) && l.length === n && l.every(num);
  for (const P of o.players || []) {
    const W = P && P.wood;
    if (W == null) continue;
    if (typeof W !== 'object' || !['lookT', 'jobT', 'trunkT'].every((k) => num(W[k])) || !list(W.big) || !list(W.bigT)) bad();
    if (W.look != null && (typeof W.look !== 'object' || !Number.isSafeInteger(W.look.r) || !['t', 'x', 'y'].every((k) => num(W.look[k])))) bad();
    if (W.job != null && (typeof W.job !== 'object' || !num(W.job.t) || !Number.isInteger(W.job.k) || W.job.k < 0 || W.job.k >= n || !['drop', 'bridge', 'burn'].includes(W.job.on))) bad();
  }
  ambushCheckSave(o, bad);
}

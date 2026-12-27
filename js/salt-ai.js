'use strict';
/*
 * How a rival plays The Salt Mirror (js/ai.js runs the rest of it, and asks here for what this map alone has, js/salt.js). It is
 * under the same shimmer as everyone: it knows of a robot only while something of its own is within SALT.sight tiles of it.
 *   - From Commander up its armies spread out on the salt (saltAiSpread); below that they march in a column, and break it.
 *   - From Commander up a party follows a fresh trail that comes near its land (saltAiHunt).
 *   - From Commander up its Mortar Pits and Warbots break the crust in front of an army that comes at it (saltAiCrack).
 *   - The hardest now and then sends a Worker out on the salt and back, to leave a trail that leads nowhere (saltAiFool).
 */
const AI_SALT = {
  // An army this many strong, with this far to go (tiles), spreads out.
  spread: { hard: 1, warlord: 1, sovereign: 1, least: 6, way: 12 },
  // A trail: the first from `from` s, `gap` s between two; one this fresh (s) and this near to something of its own (tiles); `least` robots go, one more than made it, `most` at most, for `until` s.
  hunt: { from: { hard: 240, warlord: 180, sovereign: 150 }, gap: { hard: 70, warlord: 45, sovereign: 40 }, fresh: 22, near: 13, reach: 26, least: 3, most: 9, until: 110, army: 7 },
  // Breaking the crust under them: `n` robots in a bunch (tiles across), hit where they will be in `lead` s; robots of its own within `reach` tiles help, `us` at most; `gap` s between two.
  crack: { n: { hard: 4, warlord: 3, sovereign: 3 }, wide: 1.6, lead: { pit: 3.4, gun: 5 }, reach: 8, us: 5, gap: 9 },
  // A false trail: from `from` s, every `gap` s or so; that far out (tiles), with at least `trail` of them on the salt.
  fool: { from: { sovereign: 200 }, gap: 170, out: [9, 17], trail: 7 },
};

/** Rival p, every think. P.salt: { huntT, crackT, foolT (when it looks again), job (the party on a trail: { t, r (its flag) } or null) }. */
function saltAi(p, L) {
  const P = S.players[p], lv = S.difficulty, A = AI_SALT;
  const M = P.salt || (P.salt = { huntT: A.hunt.from[lv] || 0, crackT: 0, foolT: A.fool.from[lv] || 0, job: null });
  if (A.spread[lv]) saltAiSpread(p);
  if (M.job && !saltAiHuntOn(p, M.job)) { recallRally(M.job.r); M.job = null; M.huntT = S.time + A.hunt.gap[lv]; }
  if (A.fool.from[lv] && S.time >= M.foolT) { M.foolT = S.time + A.fool.gap * (0.7 + 0.6 * hash2(S.tick, p, 71)); saltAiFool(p, L); }
  if (!warOn() || P.passive || !A.hunt.from[lv]) return;
  if (S.time >= M.crackT && saltAiCrack(p, seaFoeBots(p))) M.crackT = S.time + A.crack.gap;
  if (M.job || S.time < M.huntT || P.triage || P.homeCall > S.time || P.homeFirst > S.time || seaStorms(p) || allyHeld(p) || aiArmyOf(p) < A.hunt.army) return;
  M.job = saltAiHunt(p);
  M.huntT = S.time + (M.job ? A.hunt.gap[lv] : 6);
}

/** Its robots on their way together somewhere far off spread out. */
function saltAiSpread(p) {
  const A = AI_SALT.spread, by = new Map();
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || u.inside || u.fight || u.grp || !isArmy(u) || u.wide || !u.path || u.path.length - u.pi < A.way || !saltWalks(u)) continue;
    const k = saltErrand(u), l = by.get(k);
    if (k) { if (l) l.push(u); else by.set(k, [u]); }
  }
  for (const l of by.values()) if (l.length >= A.least) { for (const u of l) saltSpread(u); const s = S.players[p].stats; s.saltSpread = (s.saltSpread || 0) + 1; }
}

/** A fresh trail near something of its own that nothing of its own has in sight: a party goes along it. The job, or null. */
function saltAiHunt(p) {
  const A = AI_SALT.hunt, G = S.salt, hz = homeZone(p), mine = S.buildings.filter((b) => !b.dead && b.owner === p && !BDEFS[b.type].barrier), L = getE(S.players[p].lander);
  let best = null, bs = -1;
  for (const q of G.tr) {
    if (!foes(q[2], p) || S.time - q[7] > A.fresh || !saltOpen(q[0]) || S.zone[q[0]] !== hz) continue;
    const x = q[0] % S.W, y = (q[0] / S.W) | 0;
    if (L && dist2(x, y, L.x, L.y) > sq(A.reach) || !mine.some((b) => dist2(b.x, b.y, x, y) <= sq(A.near))) continue;
    if (S.bots.some((u) => !u.dead && !u.inside && u.owner === q[2] && u.kh === 0 && dist2(u.x, u.y, x, y) <= sq(SALT.sight))) continue; // (they are seen: its guards see to them)
    const s = q[8] + (1 - (S.time - q[7]) / A.fresh);
    if (s > bs) { bs = s; best = q; }
  }
  if (!best) return null;
  const i = best[0] % S.W, j = (best[0] / S.W) | 0, n = clamp(Math.ceil(best[8] / 2) + 1, A.least, A.most), ids = seaParty(p, i, j, n);
  if (ids.length < A.least || aiRouteHot(p, i, j) || !saltFollowOrder(p, ids, i, j).n) return null;
  const u = ids.map(getE).find((v) => v.task && v.task.type === 'hold');
  return u ? { t: S.time, r: u.task.rally } : null;
}
/** The party on it, every think. False when it is over. */
function saltAiHuntOn(p, J) {
  const r = rallyById(J.r), P = S.players[p];
  if (!r || r.target || r.first || r.sweep || r.raid || r.id === P.march || (P.raid && P.raid.id === r.id)) return false; // (another job took its flag over)
  return S.time - J.t < AI_SALT.hunt.until && !(P.homeCall > S.time) && rallyMembers(J.r).length > 0 && !!(r.follow || S.salt.hunts.some((h) => h.r === J.r));
}

/** An army of theirs on the crust: what can reach the spot it is coming to breaks it there. True if so. */
function saltAiCrack(p, vs) {
  const A = AI_SALT.crack, on = vs.filter((u) => isArmy(u) && !u.saltT && saltWalks(u) && S.salt.firm[tIdx(Math.floor(u.x), Math.floor(u.y))] === 0);
  if (on.length < A.n[S.difficulty]) return false;
  const spot = (u, s) => { const v = Math.min(u.vel || 0, 2.2) * s, x = Math.floor(u.x + dcos(u.face) * v), y = Math.floor(u.y + dsin(u.face) * v); return inMap(x, y) && saltThin(tIdx(x, y)) ? tIdx(x, y) : -1; };
  const pick = (s) => {
    let best = -1, bs = A.n[S.difficulty] - 0.01; const at = on.map((u) => spot(u, s));
    for (const t of new Set(at)) {
      if (t < 0) continue;
      const x = t % S.W, y = (t / S.W) | 0; let n = 0;
      for (const q of at) if (q >= 0 && dist2(q % S.W, (q / S.W) | 0, x, y) <= sq(A.wide)) n++;
      if (S.bots.some((u) => !u.dead && !u.inside && u.owner >= 0 && !foes(u.owner, p) && dist2(u.x, u.y, x + 0.5, y + 0.5) <= 2)) continue; // (not under its own)
      if (n > bs) { bs = n; best = t; }
    }
    return best;
  };
  const p0 = pick(A.lead.pit), pits = p0 < 0 ? [] : S.buildings.filter((b) => !b.dead && b.built && b.owner === p && BDEFS[b.type].mortar && b.iceT === undefined && !b.focus && !b.paused && !saltPitWhy(b, p0));
  let n = pits.length ? saltBreakOrder(p, pits.map((b) => b.id), p0).n : 0;
  const g0 = pick(A.lead.gun), x = g0 % S.W, y = (g0 / S.W) | 0;
  if (g0 >= 0) {
    const us = S.bots.filter((u) => !u.dead && u.owner === p && !u.inside && !u.grp && !u.fight && !u.saltT && saltGun(u) && (!u.task || u.task.type === 'guard' || u.task.type === 'hold' || u.task.type === 'idle') && dist2(u.x, u.y, x, y) <= sq(A.reach))
      .sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y) || a.id - b.id).slice(0, A.us);
    if (us.length > 1) n += saltBreakOrder(p, us.map((u) => u.id), g0).n;
  }
  if (n) { const s = S.players[p].stats; s.saltCracks = (s.saltCracks || 0) + 1; }
  return n > 0;
}

/** A Worker with nothing to do walks out on the salt and back, away from everything of its own: its trail leads nowhere. */
function saltAiFool(p, L) {
  const A = AI_SALT.fool, hz = homeZone(p), w = S.bots.find((u) => !u.dead && u.owner === p && u.type === 'worker' && (!u.task || u.task.type === 'idle') && !u.saltT && (u.bat ?? 100) > 70);
  if (!w || S.players[p].triage || S.players[p].homeCall > S.time) return false;
  const mine = S.buildings.filter((b) => !b.dead && b.owner === p), n = S.W * S.H, from = Math.floor(hash2(S.tick, p, 73) * n);
  let tries = 0;
  for (let k = 0; k < 400 && tries < 5; k++) {
    const t = (from + k * 977) % n, x = t % S.W, y = (t / S.W) | 0, d = dist2(x, y, L.x, L.y);
    if (d < sq(A.out[0]) || d > sq(A.out[1]) || !saltThin(t) || !walkable(t) || S.zone[t] !== hz || mine.some((b) => dist2(b.x, b.y, x, y) < 25)) continue;
    let salty = 0; // (the last stretch straight home from there, over open salt?)
    for (let n = 0; n < A.trail; n++) { const c = n / Math.sqrt(d); if (saltOpen(tIdx(Math.floor(x + 0.5 + (L.x - x) * c), Math.floor(y + 0.5 + (L.y - y) * c)))) salty++; }
    if (salty < A.trail - 1) continue;
    tries++;
    const at = w.inside ? getE(w.inside) : w, way = findPath(Math.floor(at.x), Math.floor(at.y), x, y, p, routeOpts(w));
    if (!way || way.filter(saltOpen).length < A.trail) continue;
    w.task = { type: 'tideburn', salt: t, to: t, lure: 1 }; w.path = null;
    const s = S.players[p].stats; s.saltFools = (s.saltFools || 0) + 1;
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ the multiplayer check, and saves */

/** The rivals' part of it (saltHash). */
function saltAiHash(int, num) { for (const P of S.players) { const M = P.salt; if (!M) continue; int(-114); int(P.id); num(M.huntT); num(M.crackT); num(M.foolT); if (M.job) { num(M.job.t); int(M.job.r); } } }
/** ...and of a save's (saltCheckSave). */
function saltAiCheckSave(o, bad) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  for (const P of o.players || []) {
    const M = P && P.salt;
    if (M == null) continue;
    if (typeof M !== 'object' || !['huntT', 'crackT', 'foolT'].every((k) => num(M[k]))) bad();
    if (M.job != null && (typeof M.job !== 'object' || !num(M.job.t) || !Number.isSafeInteger(M.job.r))) bad();
  }
}

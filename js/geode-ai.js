'use strict';
/*
 * How a rival plays The Geode (js/ai.js runs the rest of it, and asks here for what this map alone has, js/geode.js):
 *   - It puts what works faster in the light there, and keeps Depots and the like out of it (gemSpotAi).
 *   - It points its own crystals where its buildings gain the most: back again when you turn one, away when the Heart
 *     would burn what is its own (gemMindOwn). A free Worker does it, or a Warbot.
 *   - From Commander up a party goes to the Heart, or to one of your crystals, and turns it to burn what is yours or take
 *     your light (gemRaid); and its robots and Mortar Pits shoot a heap or a crystal when yours stand beside it (gemAmbush).
 * Its robots step out of burning light, as anyone's idle ones do (gemClear, js/geode.js).
 */
const AI_GEM = {
  // A building spot in the light, for what works faster there; for anything else.
  spot: { work: 5, gun: 2, other: -3 },
  // Its own crystals: seconds between looks; what turning one has to gain; what pointing the way it did at the start counts for; each lit tile of its land.
  own: { gap: 6, gain: 1.5, start: 1.5, land: 0.02, foe: 5 },
  // What light does (gemWorth): to a building that works, a gun, anything else; burning one that is no fort, a fort, a robot standing there. `theirs`: taking theirs counts for this much.
  worth: { work: 1, gun: 0.6, other: 0.05, burn: 2.5, fort: 0.7, bot: 0.4, theirs: 0.5, mine: 1.5 },
  // A party to a crystal: the first from `from` s, `gap` s between looks; `n` robots, `least` at least, with `army` that fight; what turning the Heart or theirs has to gain; it goes home after `until` s, or with `more` times as many of theirs about.
  raid: { from: { hard: 420, warlord: 330, sovereign: 300 }, gap: { hard: 60, warlord: 40, sovereign: 40 }, n: { hard: 4, warlord: 5, sovereign: 6 }, least: 3, army: 9, gain: 4, until: 200, more: 1.5, near: 7 },
  // A blast: as many of their robots beside it, or `worth` of their buildings, and nothing of its own; `gap` s between two; the robots that shoot it come from within `reach` tiles, `n` at most.
  blast: { bots: { hard: 4, warlord: 3, sovereign: 3 }, worth: 4, gap: 20, reach: 13, n: 5, pad: 0.4 },
};

/** Rival p, every think. P.gem: { ownT, raidT, blastT (when it looks again), job (the party that is out: { t, k, a, r (its flag), u (who turns it) } or null) }. */
function geodeAi(p, L) {
  const P = S.players[p], lv = S.difficulty;
  const M = P.gem || (P.gem = { ownT: 20, raidT: AI_GEM.raid.from[lv] || 0, blastT: 0, job: null });
  if (S.time >= M.ownT) { M.ownT = S.time + AI_GEM.own.gap; gemMindOwn(p, L); }
  if (!warOn() || P.passive || !AI_GEM.raid.from[lv]) return;
  const vs = seaFoeBots(p);
  if (S.time >= M.blastT && gemAmbush(p, vs)) M.blastT = S.time + AI_GEM.blast.gap;
  if (M.job) { if (!gemRaidOn(p, M.job, vs)) { recallRally(M.job.r); M.job = null; M.raidT = S.time + AI_GEM.raid.gap[lv]; } return; }
  if (S.time < M.raidT || P.triage || P.homeCall > S.time || P.homeFirst > S.time || seaStorms(p) || allyHeld(p) || aiArmyOf(p) < AI_GEM.raid.army) return;
  M.raidT = S.time + AI_GEM.raid.gap[lv];
  M.job = gemRaid(p, L, vs);
}

/** What the light is worth to a building of `type` standing on (i, j), for rival p's search of a spot (aiSearchSpot). */
function gemSpotAi(type, i, j) {
  const A = AI_GEM.spot, n = gemAt(tIdx(i, j));
  if (!n) return 0;
  return n > 1 ? -30 : gemWorks(type) ? A.work : DEFENCE_TYPES.has(type) ? A.gun : A.other;
}
/** Does a building of `type` make something, so that light speeds it up? */
function gemWorks(type) { const D = BDEFS[type]; return !!(D.work || D.gather || D.plant || D.farm || type === 'lab'); }

/** What the light is worth to p as it would be with crystal k pointing the way a (k -1: as it is). `own`: only what it does to p's own. */
function gemWorth(p, k, a, own) {
  const A = AI_GEM.worth, on = k < 0 ? gem().on : gemSpread(gemLight(k, a));
  let v = 0;
  for (const b of S.buildings) {
    if (b.dead || b.owner < 0 || b.type === 'lander') continue;
    const n = gemCount(on[tIdx(b.x, b.y)]), foe = foes(b.owner, p);
    if (!n || (own && foe)) continue;
    const D = BDEFS[b.type], w = n > 1 ? (D.mil || D.barrier ? A.fort : A.burn) : gemWorks(b.type) ? A.work : DEFENCE_TYPES.has(b.type) ? A.gun : A.other;
    v += n > 1 ? (foe ? w : -w * A.mine) : foe ? -w * A.theirs : w;
  }
  if (!own) for (const u of S.bots) {
    if (!gemBare(u) || u.owner < 0 || u.vel > 0.2 || !isArmy(u) || gemCount(on[tIdx(Math.floor(u.x), Math.floor(u.y))]) < 2) continue;
    v += foes(u.owner, p) ? A.bot : -A.bot;
  }
  return v;
}
/** The tiles of p's land in the light of one crack, with crystal k pointing the way a. */
function gemLand(p, k, a) { const on = gemSpread(gemLight(k, a)); let n = 0; for (let t = 0; t < on.length; t++) if (on[t] && S.owner[t] === p && gemCount(on[t]) === 1) n++; return n; }

/** Is a robot of p's turning crystal k, or on its way to? */
function gemTurning(p, k) { return S.bots.some((u) => !u.dead && u.owner === p && [u.task, u.resume].some((t) => t && t.type === 'tideburn' && t.gem === 'turn' && t.k === k)); }
/** Rival p's own crystals: the one that gains most by pointing another way is turned. */
function gemMindOwn(p, L) {
  const G = S.geode, A = AI_GEM.own, P = S.players[p], own = !AI_GEM.raid.from[S.difficulty], out = [];
  const turned = G.gems.some((g, k) => g[3] === 'turn' && gemHome(k) === p && !G.gone[k] && G.a[k] !== g[2]), hot = S.buildings.some((b) => !b.dead && b.owner === p && b.type !== 'lander' && gemOn(b) > 1);
  if (!turned && !hot && (S.tick / 30 | 0) % 5) return; // (all is as it should be: a look now and then)
  G.gems.forEach((g, k) => {
    if (g[3] !== 'turn' || gemHome(k) !== p || G.gone[k] || gemTurning(p, k)) return;
    const say = (a) => gemWorth(p, k, a, own) + (a === g[2] ? A.start : 0) + gemLand(p, k, a) * A.land, now = say(G.a[k]);
    let best = now + A.gain, ba = -1;
    for (let a = 0; a < 8; a++) if (a !== G.a[k]) { const v = say(a); if (v > best) { best = v; ba = a; } }
    if (ba >= 0) out.push([best - now, k, ba]);
  });
  out.sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (const [, k, a] of out) {
    const [x, y] = gemPlace(k), foe = S.bots.filter((u) => !u.dead && !u.inside && isArmy(u) && u.owner >= 0 && foes(u.owner, p) && dist2(u.x, u.y, x, y) <= sq(A.foe)).length;
    if (!foe && gemTurnOrder(p, [], k, a).n) return;
    const to = gemStand(k, L.x, L.y), ids = to >= 0 && !P.triage ? seaParty(p, to % S.W, (to / S.W) | 0, foe + 1).filter((id) => gemHands(getE(id))) : [];
    if (ids.length > foe && gemTurnOrder(p, ids, k, a).n) return;
  }
}

/** The party to send: which crystal and which way, and off it goes. The job, or null. */
function gemRaid(p, L, vs) {
  const G = S.geode, A = AI_GEM.raid, now = gemWorth(p, -1, 0), out = [];
  G.gems.forEach((g, k) => {
    if (G.gone[k] || !(g[3] === 'heart' || (g[3] === 'turn' && gemHome(k) !== p))) return;
    for (let a = g[3] === 'heart' ? -1 : 0; a < 8; a++) if (a !== G.a[k]) { const v = gemWorth(p, k, a) - now; if (v >= A.gain) out.push([v - dist(g[0], g[1], L.x, L.y) * 0.05, k, a]); }
  });
  out.sort((x, y) => y[0] - x[0] || x[1] - y[1] || x[2] - y[2]);
  const done = new Set();
  for (const [, k, a] of out) {
    if (done.has(k)) continue;
    done.add(k);
    const to = gemStand(k, L.x, L.y), i = to % S.W, j = (to / S.W) | 0;
    if (to < 0) continue;
    const them = vs.filter((v) => isArmy(v) && dist2(v.x, v.y, i, j) <= sq(A.near)).length, ids = seaParty(p, i, j, Math.max(A.n[S.difficulty], them + 2));
    if (ids.length < Math.max(A.least, them) || !ids.some((id) => gemHands(getE(id))) || aiRouteHot(p, i, j) || !orderMove(p, ids, i, j)) continue;
    const u = ids.map(getE).find((q) => q.task && q.task.type === 'hold');
    if (!u) continue;
    const s = S.players[p].stats; s.gemRaids = (s.gemRaids || 0) + 1;
    return { t: S.time, k, a, r: u.task.rally, u: 0 };
  }
  return null;
}
/** The party's work, every think: up to the crystal together, one turns it, the rest stand by. False when it is over. */
function gemRaidOn(p, J, vs) {
  const G = S.geode, A = AI_GEM.raid, r = rallyById(J.r), P = S.players[p];
  if (!r || r.follow || r.target || r.first || r.sweep || r.raid || r.id === P.march || (P.raid && P.raid.id === r.id)) return false; // (another job took its flag over)
  if (G.a[J.k] === J.a || G.gone[J.k] || S.time - J.t > A.until + (G.gems[J.k][3] === 'heart' ? GEODE.heart : 0)) return false;
  const us = rallyMembers(J.r), w = getE(J.u), at = w && !w.dead && [w.task, w.resume].some((t) => t && t.type === 'tideburn' && t.gem === 'turn' && t.k === J.k);
  if (!us.length && !at) return false;
  const them = vs.filter((v) => isArmy(v) && dist2(v.x, v.y, r.x, r.y) <= sq(A.near)).length;
  if (P.homeCall > S.time || them > (us.length + (at ? 1 : 0)) * A.more) return false;
  if (at) return true;
  const here = us.filter((u) => dist2(u.x, u.y, r.x, r.y) <= 16), hand = here.filter((u) => gemHands(u) && !u.fight);
  if (hand.length && here.length >= us.length * 0.6 && gemTurnOrder(p, hand.map((u) => u.id), J.k, J.a).n) { const t = S.bots.find((u) => !u.dead && u.owner === p && u.task && u.task.type === 'tideburn' && u.task.gem === 'turn' && u.task.k === J.k); J.u = t ? t.id : 0; }
  return true;
}

/** Something of theirs beside a heap or a crystal, and nothing of its own: what can shoot it does. True if so. */
function gemAmbush(p, vs) {
  const A = AI_GEM.blast, W = AI_GEM.worth, R2 = sq(GEODE.reach - A.pad); let best = null;
  for (const c of gemList()) {
    const [x, y] = gemPlace(c), by = (u) => dist2(u.x, u.y, x, y) <= R2;
    let n = 0, v = 0;
    for (const u of vs) if (isArmy(u) && !(u.vel > 0.6) && by(u)) n++;
    let mine = S.bots.some((u) => !u.dead && !u.inside && u.owner >= 0 && !foes(u.owner, p) && dist2(u.x, u.y, x, y) <= sq(GEODE.reach));
    for (const b of S.buildings) {
      if (b.dead || b.owner < 0 || b.type === 'lander') continue;
      const m = bCentre(b);
      if (dist2(m.x, m.y, x, y) > sq(GEODE.reach)) continue;
      if (!foes(b.owner, p)) mine = true; else if (b.built) v += (BDEFS[b.type].mil ? W.fort : W.burn) * Math.min(1, GEODE.hurt / Math.max(1, b.armor));
    }
    if (mine || (n < A.bots[S.difficulty] && v < A.worth)) continue;
    if (!best || n + v > best.s) best = { c, s: n + v, x, y };
  }
  if (!best) return false;
  const near = S.bots.filter((u) => !u.dead && u.owner === p && !u.inside && !u.grp && !u.fight && gemGun(u) && (!u.task || u.task.type === 'guard' || u.task.type === 'hold' || u.task.type === 'idle') && dist2(u.x, u.y, best.x, best.y) <= sq(A.reach))
    .sort((a, b) => dist2(a.x, a.y, best.x, best.y) - dist2(b.x, b.y, best.x, best.y) || a.id - b.id).slice(0, A.n);
  const pits = S.buildings.filter((b) => !b.dead && b.built && b.owner === p && BDEFS[b.type].mortar && b.iceT === undefined && !b.paused && !gemPitWhy(b, best.c));
  let ids = [...near, ...pits].map((e) => e.id);
  if (!ids.length && aiArmyOf(p) >= AI_GEM.raid.army && !aiRouteHot(p, Math.floor(best.x), Math.floor(best.y) + (S.players[p].lander && getE(S.players[p].lander).y > best.y ? 4 : -4))) ids = seaParty(p, Math.floor(best.x), Math.floor(best.y), 3);
  if (!ids.length || !gemShootOrder(p, ids, best.c).n) return false;
  const s = S.players[p].stats; s.gemShots = (s.gemShots || 0) + 1;
  return true;
}

/* ------------------------------------------------------------------ the multiplayer check, and saves */

/** The rivals' part of it (geodeHash). */
function gemAiHash(int, num) { for (const P of S.players) { const M = P.gem; if (!M) continue; int(-111); int(P.id); num(M.ownT); num(M.raidT); num(M.blastT); if (M.job) { num(M.job.t); int(M.job.k); int(M.job.a); int(M.job.r); int(M.job.u); } } }
/** ...and of a save's (geodeCheckSave). */
function gemAiCheckSave(o, bad) {
  const n = o.geode.gems.length, num = (v) => typeof v === 'number' && Number.isFinite(v);
  for (const P of o.players || []) {
    const M = P && P.gem;
    if (M == null) continue;
    if (typeof M !== 'object' || !['ownT', 'raidT', 'blastT'].every((k) => num(M[k]))) bad();
    const J = M.job;
    if (J != null && (typeof J !== 'object' || !num(J.t) || !Number.isInteger(J.k) || J.k < 0 || J.k >= n || !Number.isInteger(J.a) || J.a < -1 || J.a > 7 || !Number.isSafeInteger(J.r) || !Number.isSafeInteger(J.u))) bad();
  }
}

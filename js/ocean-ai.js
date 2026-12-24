'use strict';
/*
 * How a rival plays The Grey Sound (js/ai.js runs the rest of it, and asks here for what this map alone has; every line
 * that asks starts with S.ocean, so nothing changes on any other map):
 *   - Its domes come first (seaAi, every think). Broken glass is raised again as soon as no enemy stands inside the ring,
 *     then every flooded factory is mended; cracked glass is mended for Cement. From AI_SEA.keep.from s it keeps the
 *     Stone to raise one back, its Cement Works resting for it.
 *   - A Pressure Dome of its own (seaNewDome): over factories left flooded with no dome, when a factory it wants finds no
 *     room under glass, and, Pioneer and up, one from AI_SEA.dome.at s so that not all of them stand under one glass.
 *   - Torpedo Turrets round its domes (AI_SEA.turret) once an enemy has a Sub Pen or a Pike, spread out, the enemy's side first.
 *   - A Sub Pen and Pikes from Colonist up (AI_SEA.pikes): they gather off the target's least guarded side, out of its
 *     turrets' reach, and go in together (seaRaid). With two turrets covering every side of it, something else is raided.
 *   - When a squid rises under one of its submarines, that one's engines go off, and on again when it has sunk away.
 *   - It doesn't know of robots hidden in the kelp: seaHid, asked where js/ai.js counts the enemies near a place.
 * It uses no sea cave and hides none of its own robots yet.
 */
const AI_SEA = {
  keep: { from: 300, cement: 12 },  // (the Stone kept back: OCEAN.dome.raise.cost; its Cement Works rest for it with this much Cement in store)
  mend: 0.8,                        // glass under this share of its strength is mended
  dome: { at: 600, most: 3 },
  pen: { normal: 480, hard: 420, warlord: 330, sovereign: 300 }, pen2: 1080, // a Sub Pen from here on (s), and a second where it wants more Pikes than one is home to
  pikes: { easy: 0, medium: 0, normal: 2, hard: 3, warlord: 4, sovereign: 4 },
  turret: { most: 4, off: 1.7 },    // (`off`: how far outside the glass one stands)
  // Raids: the first at `from` s, `gap` s between them; they wait `ready` s for one another to load, and `gather` s to meet `back`
  // tiles further out than where they fire from. `army`: no Pike is ordered with fewer robots that fight. `clear`: tiles kept off a turret's reach. `until`: a raid is over by then.
  raid: { from: { normal: 900, hard: 780, warlord: 660, sovereign: 600 }, gap: { normal: 120, hard: 90, warlord: 60, sovereign: 60 }, ready: 60, gather: 25, army: 8, rest: 150, behind: 4, back: [6, 4, 2.5], clear: 0.6, until: 150 },
};
/** What a raid is worth on each kind of building outside a dome (the rest: 2). A dome: `dome`, and `dry` for each factory under it. */
const AI_SEA_VALUE = { dome: 6, dry: 2.5, subpen: 8, torpturret: 5, mine: 5, tap: 5, pump: 4, charger: 4, harvester: 4, farm: 4, quarry: 3, depot: 3, outpost: 3 };

/** Rival p's domes, submarines and Stone, every think. */
function seaAi(p, me, lander, lvl) {
  const P = S.players[p], O = OCEAN.dome, have = playerGoods(p), easy = S.difficulty === 'easy';
  let down = 0;
  for (const b of me) {
    if (!b.gl || b.dead || !b.built) continue;
    const G = b.gl;
    if (!G.up) { down++; if (seaPend(b) <= 0) seaGlassWork(p, b, true); continue; }
    seaMendAll(p, b);
    const n = G.hp < seaRing(b).hp * AI_SEA.mend && (!easy || S.time - G.hit > 6) ? seaMendCost(b) : 0;
    if (n && (have.cement || 0) >= n + (b.type === 'lander' ? 0 : 4)) seaGlassWork(p, b, false);
    // Robots breaking a dome near home bring the army back, as at the Command Base itself (torpedoes don't: no one could reach the subs).
    if (!easy && b !== lander && S.time - G.hit < 30 && b.lastHit !== b.torpHit && dist2(b.x, b.y, lander.x, lander.y) <= 400) P.homeCall = S.time + 20;
  }
  seaNewDome(p, me, lander, have);
  // The Stone to raise a dome: the Cement Works rest while there's less in store (and Cement enough, unless a dome is down).
  const want = (O.raise.cost.stone || 0) + (P.seaDome > S.time ? BDEFS.pdome.cost.stone : 0);
  const rest = S.time >= AI_SEA.keep.from && (have.stone || 0) < want && (down > 0 || (have.cement || 0) >= AI_SEA.keep.cement);
  for (const b of me) {
    if (b.type !== 'kiln' || !b.built || b.sunk) continue;
    if (rest) { if (!b.paused) { setPaused(b, true); b.seaRest = 1; } } else if (b.seaRest) { delete b.seaRest; if (b.paused) setPaused(b, false); }
  }
  seaSquidAi(p);
  if (AI_SEA.pikes[S.difficulty] && warOn()) seaRaid(p, me, lander);
}

/** Rival p's submarines and the squid: engines off while one rises under them, on again once it has sunk away. */
function seaSquidAi(p) {
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || !BOTS[u.type].sub || !u.sf) continue;
    const q = squidOn(u);
    if (q && q.ph === 'rise') { if (!u.quiet) subQuiet(p, [u.id], true); } else if (!q && u.quiet) subQuiet(p, [u.id], false);
  }
}

/** Rival p's flooded factories that no dome of its stands over any more (the Airlock went with the glass). */
function seaLost(p) { return S.buildings.filter((b) => !b.dead && b.sunk && b.owner === p && !seaDome(tIdx(b.x, b.y))); }

/**
 * A Pressure Dome for rival p when one is due: over what lies flooded in the open, for a factory that found no room under
 * glass (P.noSpot: aiFindSpot), or the second dome. Paid straight from storage, it takes no place among its sites.
 */
function seaNewDome(p, me, lander, have) {
  const P = S.players[p], mine = me.filter((b) => BDEFS[b.type].glass && !b.dead), lost = seaLost(p).length > 0, tried = P.seaFor ? getE(P.seaFor) : null;
  if (lost && tried && !tried.dead && tried.gl && tried.gl.up) { for (const b of seaLost(p)) demolish(b); P.seaFor = 0; return; } // (a dome went up for them and doesn't reach them: they make way, and the plan builds new ones under glass)
  if (mine.length >= AI_SEA.dome.most || mine.some((b) => !b.built)) return;
  const full = Object.keys(P.noSpot || {}).some((t) => SEA_DRY.has(t) && S.time < P.noSpot[t].until);
  if (!lost && !full && (mine.length || S.difficulty === 'easy' || S.time < AI_SEA.dome.at)) return;
  P.seaDome = S.time + 10; // (Stone saved for it: seaAi)
  if ((have.stone || 0) < BDEFS.pdome.cost.stone + (lost || S.time < AI_SEA.keep.from ? 0 : OCEAN.dome.raise.cost.stone)) return;
  const q = aiFindSpot(p, 'pdome', lander), r = q && placeSite(p, 'pdome', q.x, q.y);
  if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; P.seaFor = lost ? r.building.id : 0; }
}

/** Rival p's build plan with what this map asks for put first (aiThink). */
function seaPlan(p, me, counts, plan) {
  const front = [], k = (t) => counts[t] || 0;
  if (warOn()) {
    // Torpedo Turrets, one for an enemy's first Pen or Pike and one more for each Pike after.
    let foe = 0, pen = 0;
    for (const u of S.bots) if (!u.dead && u.type === 'pike' && foes(u.owner, p)) foe++;
    for (const b of S.buildings) if (!b.dead && b.built && b.type === 'subpen' && foes(b.owner, p)) pen = 1;
    const tn = Math.min(AI_SEA.turret.most, Math.max(pen, foe));
    if (k('torpturret') < tn && k('smelter')) front.push(['torpturret', tn]);
    // A Sub Pen for its Pikes.
    const pikes = AI_SEA.pikes[S.difficulty] || 0;
    const pn = !pikes || S.time < AI_SEA.pen[S.difficulty] || !k('foundry') || !k('fab') ? 0 : pikes > SPACE.holds && S.time >= AI_SEA.pen2 ? 2 : 1;
    if (k('subpen') < pn) front.push(['subpen', pn]);
  }
  return front.length ? front.concat(plan) : plan;
}
/** May rival p start a `type` with its Alloy and Chips still to come (they go straight into its robots, and never lie in store)? */
function seaNow(p, type) { return (type === 'subpen' || type === 'torpturret') && aiAffordable(p, type, ['alloy', 'chip']); }

/** How good tile (i, j) is for this map's own buildings (aiSearchSpot): undefined for any other. (ex, ey): the enemy's Command Base. */
function seaSpot(p, type, i, j, dHome, ex, ey) {
  if (type === 'subpen') return -Math.abs(dHome - 9) * 0.7 + dist(i, j, ex, ey) * 0.1; // (behind the base, out of the way of its roads)
  if (type === 'torpturret') { // beside its domes: the enemy's side first, then well apart
    let near = 99, apart = 9;
    for (const b of S.buildings) {
      if (b.dead || b.owner !== p) continue;
      if (b.gl) near = Math.min(near, Math.abs(dist(i, j, b.x, b.y) - seaRing(b).r - AI_SEA.turret.off));
      if (b.type === type) apart = Math.min(apart, dist(i, j, b.x, b.y));
    }
    return -near * 2 + apart - dist(i, j, ex, ey) * 0.25;
  }
  if (type !== 'pdome') return undefined;
  let open = 0, taken = 0, sunk = 0;
  seaDisc(tIdx(i, j), OCEAN.dome.pdome.r, (t) => {
    const b = S.bAt[t] ? getE(S.bAt[t]) : null;
    if (b) { if (b.sunk && b.owner === p) sunk++; } else if (S.res[t] || S.fert[t]) taken++; else open++;
  });
  return sunk * 12 + open * 0.35 - taken * 0.5 - dHome * 0.45 + Math.min(dist(i, j, ex, ey), 60) * 0.1;
}

/* ------------------------------------------------------------------ its Pikes */

/** How many enemy Torpedo Turrets reach a submarine of p's at (x, y). */
function seaGuns(p, x, y) {
  let n = 0;
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].torp || !foes(b.owner, p)) continue;
    const r = BDEFS[b.type].range + AI_SEA.raid.clear;
    if (dist2(b.x + 0.5, b.y + 0.5, x, y) <= r * r) n++;
  }
  return n;
}
/** The side to come at enemy building b from, for submarines of p's from (hx, hy): { a (the angle off it), n (turrets that reach there), x, y (where they gather) }. */
function seaSide(p, b, hx, hy) {
  const o = torpAim(b, hx, hy), keep = SUB.pike.hold + o.r, a0 = datan2(hy - o.cy, hx - o.cx), at = (a, r) => [o.cx + dcos(a) * r, o.cy + dsin(a) * r];
  const on = (q) => q[0] >= 1 && q[1] >= 1 && q[0] <= S.W - 1 && q[1] <= S.H - 1;
  let best = null;
  for (let k = 0; k < 12; k++) {
    const a = wrapAngle(a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6)), q = at(a, keep); // (the near side first, then round it either way)
    if (!on(q)) continue;
    const n = seaGuns(p, q[0], q[1]);
    if (best && n >= best.n) continue;
    let g = null;
    for (const r of AI_SEA.raid.back) { const w = at(a, keep + r); if (on(w) && !seaGuns(p, w[0], w[1])) { g = w; break; } }
    best = { a, n, x: g ? g[0] : -1, y: g ? g[1] : -1 };
    if (!n && g) break;
  }
  return best;
}
/** What `n` Pikes of rival p's go for: { b, side }, or null: the richest dome or building none (or, for three of them, one) of the enemy's turrets covers. */
function seaRaidPick(p, L, n) {
  let best = null, bs = 0.5;
  const dry = new Map();
  for (const b of S.buildings) if (!b.dead && b.built && SEA_DRY.has(b.type) && !b.sunk) { const d = seaOver(b); if (d) dry.set(d.id, (dry.get(d.id) || 0) + 1); }
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner < 0 || isWild(b.owner) || !foes(b.owner, p) || BDEFS[b.type].barrier || BDEFS[b.type].viaduct || (!(b.gl && b.gl.up) && (seaOver(b) || captureOnly(b) || BDEFS[b.type].glass)) || torpWhy(b)) continue;
    const v = b.gl && b.gl.up ? AI_SEA_VALUE.dome + AI_SEA_VALUE.dry * (dry.get(b.id) || 0) - Math.max(0, b.gl.hp / SUB.pike.dome - n * SUB.pike.tubes) * 0.4 : AI_SEA_VALUE[b.type] || 2;
    const most = v - dist(b.x, b.y, L.x, L.y) * 0.04;
    if (most <= bs) continue;
    const side = seaSide(p, b, L.x + 0.5, L.y + 0.5);
    if (!side || side.n > (n >= 3 ? 1 : 0)) continue;
    const s = most - side.n * 5;
    if (s > bs) { bs = s; best = { b, side }; }
  }
  return best;
}
/** Rival p's Pikes: ordered, loaded, and sent out together (P.seaRaid: { ids, tgt, a, ph: 'gather' | 'go', x, y, t }). */
function seaRaid(p, me, L) {
  const P = S.players[p], A = AI_SEA.raid, lv = S.difficulty, want = AI_SEA.pikes[lv];
  if (aiCraftCount(p, me, 'pike') < want && S.time - (P.seaPikeT ?? -999) >= 15 && aiArmyOf(p) >= A.army) { P.seaPikeT = S.time; aiOrderCraft(p, me, 'pike'); }
  for (const b of me) if (b.type === 'subpen' && b.built) { if (b.yard && b.yard.pike > 0) b.prio = 'high'; else if (b.prio === 'high') delete b.prio; } // (its Foundry takes every bit of Alloy first otherwise, and the first Pike took ten minutes)
  // While a Sub Pen, or the Pike in its yard, waits for Alloy or Chips, the Bot Foundry rests (P.navRest: aiThink): A.rest s at most
  // for each, and not while the enemy has the bigger army or is at the door.
  const pen = me.find((b) => b.type === 'subpen' && (!b.built || (b.yard && b.yard.pike > 0))), army = aiArmyOf(p);
  if (!pen) P.penRest = 0;
  else {
    const K = pen.built ? BOTS.pike.round || {} : BDEFS.subpen.cost, got = (g) => (pen.stock[g] || 0) - (pen.built ? pen.res[g] || 0 : 0) + (pen.inc[g] || 0);
    if (P.penOf !== pen.id * 2 + (pen.built ? 1 : 0)) { P.penOf = pen.id * 2 + (pen.built ? 1 : 0); P.penRest = 0; }
    if (['alloy', 'chip'].some((g) => got(g) < (K[g] || 0)) && (P.penRest || 0) < A.rest && army >= A.army && army >= aiArmyOf(rivalOf(p)) - A.behind && !(P.homeCall > S.time)) { P.navRest = S.time; P.penRest = (P.penRest || 0) + Math.min(5, S.time - (P.penAt ?? S.time)); }
    P.penAt = S.time;
  }
  const R = P.seaRaid;
  if (R) {
    const us = R.ids.map(getE).filter((u) => u && !u.dead && u.owner === p && !u.rl && u.sf), T = getE(R.tgt);
    if (!us.length || !T || T.dead || !foes(T.owner, p) || torpWhy(T) || S.time - R.t > A.until) {
      delete P.seaRaid;
      P.seaNext = S.time + A.gap[lv];
      orderGunships(p, us.filter((u) => !u.task || u.task.type === 'hold').map((u) => u.id), 'home');
      return;
    }
    if (R.ph !== 'gather' || (S.time - R.t < A.gather + dist(R.x, R.y, L.x, L.y) / 2 && us.some((u) => dist2(u.x, u.y, R.x, R.y) > 4))) return;
    R.ph = 'go';
    seaStrike(p, us, T, R.a);
    return;
  }
  if (S.time < (A.from[lv] ?? 900) || S.time < (P.seaNext || 0)) return;
  const all = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'pike'), set = all.filter((u) => !u.sf && !u.task && pikeReady(u, getE(u.home)));
  if (!set.length) { P.seaWait = 0; return; }
  if (!P.seaWait) P.seaWait = S.time;
  if (set.length < Math.max(2, all.length) && (set.length < 2 || S.time - P.seaWait < A.ready)) return; // (together: they wait for one another to load)
  const G = seaRaidPick(p, L, set.length);
  if (!G) { P.seaNext = S.time + 20; return; }
  P.seaWait = 0;
  const ids = set.map((u) => u.id), sd = G.side;
  P.seaRaid = { ids, tgt: G.b.id, a: sd.a, ph: sd.x >= 0 ? 'gather' : 'go', x: sd.x, y: sd.y, t: S.time };
  if (sd.x >= 0) orderGunships(p, ids, 'hold', 0, sd.x, sd.y); else seaStrike(p, set, G.b, sd.a);
}
/** Pikes `us` of rival p's go in at enemy building b from angle a, fanned out a little. */
function seaStrike(p, us, b, a) {
  orderGunships(p, us.map((u) => u.id), 'attack', b.id);
  us.forEach((u, k) => { if (u.task) u.task.a = wrapAngle(a + (k - (us.length - 1) / 2) * 0.16); });
}

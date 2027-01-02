'use strict';
/*
 * Rivals on Blackrock (js/blackrock.js). The economy and the army are js/ai.js's, thinking about the caves as its map (brockThink);
 * this file is what only this map asks of them: survey, dig to the next cave, dig to an enemy, hold or fill in what an enemy digs.
 * A rival knows what a person in its place would: the caves its surveys found, the digs it heard, and where the home caverns lie
 * (the map is the same from every side). It gives the same orders as a person (survey, bore, breach, terraform, place).
 *
 * P.brk: { t: when it last looked, sv: caves it surveyed from, job: 'survey' | 'dig' | '', c: the cave that is for, go: a drive's end
 *   (s), nx: no new dig before then, war: digs begun toward enemies, wt: when the last of those was, wars: their tunnels' ids, lorry: 1 with one begun wide enough for its Warhead Hauler, no: { cave id: not before },
 *   pt: when it last stopped a dig for want of Fuel, gt: when it last filled in a tunnel, ft: when it last looked at its farms }
 */
const BROCK_AI = {
  every: 2, fuel: 3, // seconds between looks; Fuel it keeps beyond a dig's own
  rest: { easy: 260, medium: 180, normal: 120, hard: 60, warlord: 25, sovereign: 25 }, // seconds between one dig and the next
  war: { easy: 1200, medium: 1020, normal: 840, hard: 660, warlord: 540, sovereign: 540 }, // no dig toward an enemy before this
  army: { easy: 14, medium: 12, normal: 12, hard: 12, warlord: 12, sovereign: 12 }, // nor with fewer warbots
  again: 420, ways: 3, // seconds after one dig toward an enemy before a second way in; how many at most
  lamp: { from: 60, look: 12, most: 9, home: 2, apart: 7 }, // Work Lights: from when, seconds between looks, at most, in its home cavern (one in every other cave it builds in), tiles between two
  mine: { look: 6, again: 420, most: 2, from: 540, mark: 45, near: 11, keep: { ammo: 8, alloy: 6, chip: 2 } }, // Seismic Charges, from Commander up: seconds between looks, and between two (long enough that a second dig soon after gets through); at most; from when one guards its home cavern; how old and how far off a dig it heard may be; what it keeps of each thing one costs
  farm: { from: 150, look: 8, per: 7, most: 6, each: 2, least: 12 }, // Bio Farms: from when, seconds between looks, robots a farm keeps, farms at most and to a lamp; open tiles a lamp wants
  truck: { look: 10, army: 8, close: 2.6, least: 8, last: 5, after: 200, gap: 0.7 }, // the Warhead Hauler: seconds between looks for a target; warbots at home before it goes; how close it drives; what a blast must be worth there, and on the way; for how long after one a storm makes do with less, and with what part of it
  bold: 2000, dare: 0.65, // seconds in which the army it wants for that falls by all of its enemy's, and to what part of it at the least
  late: { lead: 1200, nerve: 1800, over: 1200, less: 0.4, all: 1500 }, post: 90, // seconds from which a smaller lead will do, and less than all a storm takes; over how many it falls; by how much; from when a storm takes every garrison. Tiles of floor from which a cave has room for two Outposts, not one
  scout: { from: 420, every: 30, lost: 60, army: 5, trip: 120, again: 200 }, // a warbot sent to look into a cave: from when, seconds between looks, and more after one is lost, warbots it keeps first, seconds it has, seconds before it looks there again
  lost: 240, seen: 8, // a dig its Tunneler was destroyed at waits this long; tiles an enemy near a face keeps it away
  stall: 120, drive: 90, refuse: 150, near: 7, // a dig without Fuel; a drive's longest; a cave no route was found to; tiles round a mouth that count as held
};

/** A rival's think on Blackrock (simStep): the caves are its map, so S.H reaches to their last row while it thinks. */
function brockThink(p) {
  const h = S.H;
  S.H = S.ug.k + ugTop();
  try { if (S.fog) fogThink(p); else aiThink(p); } finally { S.H = h; }
  const P = S.players[p];
  if (P.out || P.absent || S.winner >= 0) return;
  const A = P.brk || (P.brk = { t: -99, sv: [], job: '', c: 0, go: 0, nx: 0, war: 0, wt: -1e4, no: {}, pt: -1e4, gt: -1e4, ep: -1e4 });
  if (S.time - A.t < BROCK_AI.every) return;
  A.t = Math.round(S.time * 1000) / 1000;
  const L = getE(P.lander);
  if (!L || L.dead) return;
  brockFarms(p, A, L);
  brockLamps(p, A);
  brockBury(p, A);
  brockDefend(p, A);
  brockTruck(p, A, L);
  brockDrill(p, A, L);
  brockScout(p, A);
}
/** One warbot goes to look into a cave its robots can drive to and it knows nothing of, an enemy's home before the rest: it can't march on what it hasn't seen (ugHides). */
function brockScout(p, A) {
  const K = BROCK_AI.scout, W = S.W;
  if (A.sc) {
    const u = getE(A.sc.u);
    if (u && !u.dead && ugKnows(p, S.ug.c[A.sc.c - 1]) < 3 && S.time - A.sc.t < K.trip) return;
    if (!u || u.dead) { // (lost on the way: a longer wait, and a second one lost had seen where the way goes)
      const k = `l${A.sc.c}`; A.no[k] = (A.no[k] || 0) + 1; A.sct = Math.round(S.time) + K.lost;
      if (A.no[k] >= 2) ugLearn(p, S.ug.c[A.sc.c - 1]);
    }
    recallRally(A.sc.r); delete A.sc; return;
  }
  if (S.time < K.from || S.time - (A.sct || 0) < K.every || S.players[p].homeCall > S.time || brockArmy(p) < K.army) return;
  A.sct = Math.round(S.time);
  const z = homeZone(p), us = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'warbot' && botArmed(u) && u.bat > 50 && !(u.task && u.task.rally) && !(u.inside && BDEFS[getE(u.inside).type].bunker));
  const spot = (c) => { const l = ugTiles(c).filter((t) => S.zone[t] === z && walkable(t) && !S.bAt[t]); return l.length ? l.sort((a, b) => dist2(a % W, ((a / W) | 0) - S.ug.k, c.x, c.y) - dist2(b % W, ((b / W) | 0) - S.ug.k, c.x, c.y) || a - b)[0] : -1; };
  const todo = S.ug.c.filter((c) => !c.deep && ugKnows(p, c) < 3 && !(A.no[`s${c.id}`] > S.time)).map((c) => [S.brock.homes.includes(c.id) ? 0 : 1, c, spot(c)]).filter((q) => q[2] >= 0).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id)[0];
  if (!todo || !us.length) return;
  const [, c, t] = todo, x = t % W, y = (t / W) | 0, u = us.sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y) || a.id - b.id)[0];
  A.no[`s${c.id}`] = S.time + K.again;
  if (orderMove(p, [u.id], x, y)) A.sc = { u: u.id, c: c.id, t: Math.round(S.time), r: u.task.rally };
}

/** Its Fuel: Farm Lamps in its caves with Bio Farms round them, as many as its robots burn (seeps run dry, farms don't). One site at a time. */
function brockFarms(p, A, L) {
  const K = BROCK_AI.farm;
  if (S.time < K.from || S.time - (A.ft || -99) < K.look) return;
  A.ft = Math.round(S.time);
  const me = S.buildings.filter((b) => !b.dead && b.owner === p), of = (t) => me.filter((b) => b.type === t), lamps = of('farmlamp'), farms = of('farm');
  if (!me.some((b) => b.built && b.type === 'foundry') || lamps.some((b) => !b.built) || farms.some((b) => !b.built)) return;
  const civ = S.bots.reduce((n, u) => n + (!u.dead && u.owner === p && !isArmy(u) ? 1 : 0), 0), want = Math.min(K.most, Math.ceil(civ / K.per)), have = playerGoods(p), z = homeZone(p), W = S.W;
  const pays = (type) => Object.keys(BDEFS[type].cost).every((g) => (have[g] || 0) >= BDEFS[type].cost[g]);
  const put = (type, t) => { const r = placeSite(p, type, t % W, (t / W) | 0); if (r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; } return r.ok; };
  // (a farm by a lamp that has fewer than K.each: where most of the lamp's ground is in its reach)
  if (farms.length < want) for (const l of lamps) {
    if (farms.filter((b) => dist2(b.x, b.y, l.x, l.y) <= 26).length >= K.each || lampSoil(l)[0] < 14) continue;
    let best = -1, bs = 0;
    lampEach(l.x, l.y, (t, d) => {
      if (d < 3 || S.zone[t] !== z || S.bAt[t]) return;
      let s = -farms.filter((b) => dist2(b.x, b.y, t % W, (t / W) | 0) < 16).length * 6; const r = BDEFS.farm.radius;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = t + j * W + i; if (i * i + j * j <= r * r + 0.3 && S.fert[u] && !S.bAt[u] && !S.road[u]) s++; }
      if (s > bs && canPlace(p, 'farm', t % W, (t / W) | 0).ok) { bs = s; best = t; }
    });
    if (best >= 0) { if (pays('farm')) put('farm', best); return; }
  }
  if (lamps.length * K.each >= want || !pays('farmlamp')) return;
  let best = -1, bs = K.least;
  for (const c of brockMine(p)) for (const t of ugTiles(c)) {
    if (S.zone[t] !== z || S.bAt[t] || S.res[t] || lamps.some((b) => dist2(b.x, b.y, t % W, (t / W) | 0) < 36)) continue;
    let s = -dist(t % W, (t / W) | 0, L.x, L.y) * 0.4;
    lampEach(t % W, (t / W) | 0, (u) => { if (lampSoilOk(u, p, z)) s++; });
    if (s > bs && canPlace(p, 'farmlamp', t % W, (t / W) | 0).ok) { bs = s; best = t; }
  }
  if (best >= 0) put('farmlamp', best);
}

/** Its Work Lights, in the dark: where an enemy's tunnel opened by its buildings first, then its home cavern, then the other caves it builds in; each where it lights the most floor nothing of its own lights yet. */
function brockLamps(p, A) {
  const K = BROCK_AI.lamp, W = S.W;
  if (!brockDark() || S.time < K.from || S.time - (A.lt ?? -99) < K.look) return;
  A.lt = Math.round(S.time);
  const me = S.buildings.filter((b) => !b.dead && b.owner === p), lamps = me.filter((b) => b.type === 'worklight'), cost = BDEFS.worklight.cost;
  if (lamps.length >= K.most || lamps.some((b) => !b.built) || Object.keys(cost).some((g) => goodTotal(p, g) < cost[g] + 4)) return;
  const at = (b) => ugCaveAt(tIdx(b.x, b.y)), home = S.brock.homes[p], spots = [];
  for (const T of S.tunnels || []) {
    if (T.nat || T.deep || !T.op || !T.wk || !foes(T.o, p) || !wkKnows(p, T)) continue;
    for (const f of [wkFloor(T, 0), wkFloor(T, T.p.length - 1)]) { const c = ugCaveAt(f); if (c && me.some((b) => at(b) === c)) spots.push([c, f % W, (f / W) | 0]); }
  }
  for (const c of S.ug.c) if (!c.deep && me.some((b) => b.type !== 'worklight' && at(b) === c)) for (let n = lamps.filter((b) => at(b) === c).length; n < (c.id === home ? K.home : 1); n++) spots.push([c, -1, -1]);
  for (const [c, x, y] of spots) {
    if (x >= 0 && lamps.some((b) => dist2(b.x, b.y, x, y) <= 36)) continue;
    let best = -1, bs = 0;
    for (const t of ugTiles(c)) {
      const i = t % W, j = (t / W) | 0;
      if ((i + j) % 2 || S.bAt[t] || S.res[t] || S.road[t] || (x >= 0 && (dist2(i, j, x, y) > 25 || dist2(i, j, x, y) < 4)) || lamps.some((b) => dist2(b.x, b.y, i, j) < K.apart * K.apart) || !canPlace(p, 'worklight', i, j).ok) continue;
      let s = 0; brockShine(i + 0.5, j + 0.5, BDEFS.worklight.light, (u) => { if (S.terrain[u] !== T_ROCK && !S.bAt[u]) s++; });
      if (s > bs) { bs = s; best = t; }
    }
    if (best >= 0) { placeSite(p, 'worklight', best % W, (best / W) | 0); return; }
  }
}

/** Its Seismic Charges: by an enemy dig it has heard, as a person would, and later on one in its home cavern, on the side of the nearest enemy. */
function brockBury(p, A) {
  const K = BROCK_AI.mine, W = S.W, cost = BDEFS.seismic.cost;
  if (!diffAtLeast('normal') || S.mode === 'colony' || S.time - (A.mt ?? -99) < K.look) return;
  A.mt = Math.round(S.time);
  const mine = S.buildings.filter((b) => !b.dead && b.owner === p && b.type === 'seismic');
  if (mine.length >= K.most || mine.some((b) => !b.built) || S.time - (A.mb ?? -1e4) < K.again || Object.keys(cost).some((g) => goodTotal(p, g) < cost[g] + K.keep[g])) return;
  const spots = (S.drills || []).filter((d) => d.p === p && S.time - d.t <= K.mark).map((d) => [d.x, d.y + S.ug.k, K.near]), home = S.ug.c[S.brock.homes[p] - 1];
  if (S.time >= K.from) {
    const foe = S.players.filter((Q) => !Q.out && !Q.absent && !isWild(Q.id) && foes(Q.id, p) && getE(Q.lander)).map((Q) => getE(Q.lander)).sort((a, b) => dist2(a.x, a.y, home.x, home.y + S.ug.k) - dist2(b.x, b.y, home.x, home.y + S.ug.k) || a.id - b.id)[0];
    if (foe) { const hy = home.y + S.ug.k, d = Math.max(1, dist(foe.x, foe.y, home.x, hy)); spots.push([home.x + ((foe.x - home.x) * 7) / d, hy + ((foe.y - hy) * 7) / d, 6]); }
  }
  const z = homeZone(p), r = BDEFS.seismic.trig;
  for (const [x, y, far] of spots) {
    if (mine.some((b) => dist2(b.x, b.y, x, y) <= (r - 1) * (r - 1))) continue;
    let best = -1, bd = far * far;
    for (const c of S.ug.c) {
      if (c.deep || dist2(c.x, c.y + S.ug.k, x, y) > (far + 12) * (far + 12)) continue;
      for (const t of ugTiles(c)) { const i = t % W, j = (t / W) | 0, d = dist2(i, j, x, y); if (d < bd && S.zone[t] === z && !S.bAt[t] && !S.res[t] && !S.road[t] && canPlace(p, 'seismic', i, j).ok) { bd = d; best = t; } }
    }
    if (best >= 0 && placeSite(p, 'seismic', best % W, (best / W) | 0).ok) { A.mb = Math.round(S.time); return; }
  }
}

/** Warbots of colony q. */
/** 0 early in a game, 1 late: its armies are cut off and even, so the longer a game goes the smaller a lead a storm of a Command Base takes (aiMarch). */
function brockLate(from, over) { return clamp((S.time - from) / over, 0, 1); }
/** The army it wants, against one of n, before it goes for a Command Base; and the part of what a storm takes that it settles for. */
function brockLead(n) { const k = brockLate(BROCK_AI.late.lead, BROCK_AI.late.over); return n * (1.5 - 0.55 * k) + 4 * (1 - k); }
function brockNerve(p) { const A = S.players[p].brk; return (1 - BROCK_AI.late.less * brockLate(BROCK_AI.late.nerve, BROCK_AI.late.over)) * (A && S.time - (A.bl ?? -1e9) < BROCK_AI.truck.after ? BROCK_AI.truck.gap : 1); }
/** Does it send every garrison with a storm? Once the game is late and it has the larger army: its warbots stand in a dozen caves by then. */
function brockAllOut(p, army, theirs) { return S.time >= BROCK_AI.late.all && army >= brockLead(theirs) && !(S.players[p].homeCall > S.time); }
/** Is tile t no place for another Outpost of rival p's: a tunnel, or a cave with enough of them (each keeps warbots from its army)? */
function brockPosted(p, t) {
  const c = ugCaveAt(t);
  if (!c) return true;
  let n = 0;
  for (const b of S.buildings) if (!b.dead && b.owner === p && (b.type === 'outpost' || b.type === 'keep' || b.type === 'lander') && ugCaveAt(tIdx(b.x, b.y)) === c) n++;
  return n >= (c.n >= BROCK_AI.post ? 2 : 1);
}
function brockArmy(q) { return aiArmyOf(q); }
/** The caves with floor rival p's robots can drive to from its Command Base. */
function brockMine(p) { const z = homeZone(p); return S.ug.c.filter((c) => !c.deep && ugTiles(c).some((t) => S.zone[t] === z)); }

/** What its Tunneler does. */
function brockDrill(p, A, L) {
  const K = BROCK_AI, P = S.players[p], tn = S.bots.find((u) => !u.dead && u.owner === p && BOTS[u.type].tunneler);
  if (!tn) { // (lost at a dig: another, and that dig waits a while)
    if (A.at) { A.no[`t${A.at}`] = S.time + K.lost; A.nx = Math.max(A.nx, S.time + 60); A.at = 0; }
    A.job = ''; brockOrder(p, 'tunneler'); return;
  }
  if (tn.tnF || (tn.task && tn.task.type === 'bore')) {
    const T = tn.tnF ? tunById(tn.tnF) : null;
    if (T) { A.at = T.id; if (A.job === 'war') { A.wars = A.wars || []; if (!A.wars.includes(T.id)) A.wars.push(T.id); } }
    if (T && A.job === 'war' && diffAtLeast('normal') && !brockBreachWhy(p, tn) && brockAhead(T).n >= 2) brockBreach(p, tn);
    // (no Fuel for a while: up again, and back to it later)
    if (/Fuel/.test(tn.bStat || '')) { if (!A.fw) A.fw = S.time; else if (S.time - A.fw > K.stall) { boreStop(tn); delete A.fw; A.pt = S.time; } } else delete A.fw;
    return;
  }
  delete A.fw; A.at = 0;
  if (tn.task && tn.task.type === 'survey') return;
  const here = ugCaveAt(botTile(tn)), mine = brockMine(p);
  if (tn.task && tn.task.type === 'park') { if (S.time < A.go) return; tn.task = null; }
  if (S.time - A.pt < 40) return;
  // A dig of its own left unfinished or caved in: on with it, once no enemy stands where it stopped. One it can't get back to is given up.
  for (const T of (S.tunnels || []).slice()) {
    if (T.o !== p || T.nat || T.deep || !(T.op ? T.cv && T.cv.length : 1) || A.cut === T.id || (T.u && T.u !== tn.id && getE(T.u))) continue; // (cut: it filled that one in itself; u: another Tunneler is at it)
    const key = `t${T.id}`, left = T.cv && T.cv.length ? T.cv.reduce((n, c) => n + c[1] - c[0] + 1, 0) : T.p.length - T.d;
    if (A.no[key] > S.time) continue;
    if (goodTotal(p, 'fuel') < Math.min(left, 12) * (T.wide ? 2 : 1)) return;
    const f = wkFloor(T, clamp(wkFace(T, 0), 0, T.p.length - 1));
    if (brockFoesBy(p, f % S.W, (f / S.W) | 0, !(A.wars && A.wars.includes(T.id)))) { // (one toward an enemy ends by its guns anyway)
      A.no[key] = S.time + 60; continue; }
    for (const e of [0, 1]) if (boreResumable(p, T.p[e ? T.p.length - 1 : 0]) && !orderBore(p, tn, [T.p[e ? T.p.length - 1 : 0]])) { A.job = A.wars && A.wars.includes(T.id) ? 'war' : 'dig'; A.at = T.id; return; }
    A.bad = A.bad || {}; A.bad[T.id] = (A.bad[T.id] || 0) + 1;
    A.no[key] = S.time + 20;
    if (A.bad[T.id] >= 3 && (T.op || tunCancel(p, T.id, 1))) A.no[key] = S.time + 300;
  }
  if (S.time >= Math.max(A.nx, K.late.lead) && !(P.homeCall > S.time) && brockWar(p, A, L, tn, mine)) return; // (late in the game an enemy comes before more caves)
  // Survey from each cave it holds or can get to, the nearest first.
  if (here && !A.sv.includes(here.id)) { if (!ugSurveyOrder(p, tn)) { A.sv.push(here.id); A.job = 'survey'; } return; }
  const next = mine.filter((c) => !A.sv.includes(c.id) && ugKnows(p, c) >= 3 && !(A.no[-c.id] > S.time)).sort((a, b) => dist2(a.x, a.y, tn.x, tn.y - S.ug.k) - dist2(b.x, b.y, tn.x, tn.y - S.ug.k) || a.id - b.id)[0];
  if (next) {
    const t = ugTiles(next).filter((u) => S.zone[u] === botZone(tn) && walkable(u) && !S.bAt[u]).sort((a, b) => dist2(a % S.W, ((a / S.W) | 0) - S.ug.k, next.x, next.y) - dist2(b % S.W, ((b / S.W) | 0) - S.ug.k, next.x, next.y) || a - b)[0];
    if (t !== undefined && orderPark(p, [tn.id], t % S.W, (t / S.W) | 0)) { A.job = 'survey'; A.go = S.time + K.drive; A.no[-next.id] = S.time + K.drive * 2; return; }
    A.no[-next.id] = S.time + K.drive * 2;
  }
  if (S.time < A.nx || P.homeCall > S.time) return;
  if (brockWar(p, A, L, tn, mine)) return;
  brockDig(p, A, L, tn, mine);
}

/** An order for one `type` robot at its Bot Foundry, if it can have one and none is ordered. */
function brockOrder(p, type) {
  if (botBanned(p, type) || botCount(p) >= botCap(p) - 1 || S.bots.some((u) => !u.dead && u.owner === p && u.type === type)) return;
  const f = S.buildings.find((b) => !b.dead && b.built && b.owner === p && b.type === 'foundry');
  if (!f || (f.orders && f.orders[type] > 0)) return;
  (f.orders || (f.orders = {}))[type] = 1;
}

/** Every tile of the rock and floor a straight dig from cave tile s to (x, y) on the plan goes through, the last one down in the caves' rows. */
function brockLine(s, x, y) {
  const list = aiTunnelLine(ugFold(s), clamp(y, 1, ugTop() - 2) * S.W + clamp(x, 1, S.W - 2)); // (on the plan)
  list[0] = s; list[list.length - 1] += S.ug.k * S.W;
  return list;
}
/** Dig `list` ends on the first clear floor of cave c it comes to. */
function brockCut(list, c, p) {
  for (let k = 2; k < list.length - 1; k++) { const t = ugFold(list[k]) + S.ug.k * S.W; if (S.terrain[t] === T_GROUND && ugCaveAt(t) === c && !wkEndWhy(p, t)) { list.length = k + 1; list[k] = t; return; } }
}
/** Does dig `list` leave the floor it starts from with nothing in its way, and not come up in a cave it can reach anyway (`thru`: it may)? */
function brockClear(list, p, thru, wide) {
  let rock = 0; const z = homeZone(p);
  for (let k = 0; k < list.length - 1; k++) {
    const t = ugFold(list[k]) + S.ug.k * S.W;
    if (S.terrain[t] === T_ROCK) { rock = 1; continue; }
    for (const u of wide ? [t, t + 1, t + S.W, t + S.W + 1] : [t]) if (S.bAt[u] && !(getE(S.bAt[u]) || {}).tf) return false;
    if (!walkable(t) || (rock && !thru && S.zone[t] === z)) return false;
  }
  return true;
}
/** Is an armed enemy robot, or a gun of theirs, close to (x, y)? */
function brockFoesBy(p, x, y, guns = true) {
  const r2 = BROCK_AI.seen * BROCK_AI.seen;
  return S.bots.some((u) => !u.dead && !u.inside && foes(u.owner, p) && isArmy(u) && dist2(u.x, u.y, x + 0.5, y + 0.5) <= r2 && brockSees(p, botTile(u)) && fogKnows(p, u)) || (guns && gunCovers(p, tIdx(x, y)));
}
/** The shortest dig for Tunneler tn from floor it can stand on to (x, y) on the plan: a list for orderBore, or null. `from`: only out of these caves; `to`: a cave whose floor it ends on as soon as it meets it; `thru`: it may cross other caves on its way. */
function brockRoute(p, tn, from, x, y, wide, shun, to, thru) {
  const W = S.W, k = S.ug.k, z = botZone(tn), opts = [];
  for (const c of from) for (const t of ugTiles(c)) {
    if (S.zone[t] !== z || wkEndWhy(p, t) || S.road[t] || (S.owner[t] >= 0 && S.owner[t] !== p) || ugNatAt(t)) continue;
    let d = dist2(t % W, ((t / W) | 0) - k, x, y);
    if (shun && shun.some((q) => dist2(t % W, ((t / W) | 0) - k, q[0], q[1]) < 36)) d += 900;
    opts.push([d, t]);
  }
  opts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, t] of opts.slice(0, 6)) { const list = brockLine(t, x, y); if (to) brockCut(list, to, p); if (list.length >= 3 && brockClear(list, p, thru, wide) && !boreWhy(p, tn, list, wide)) return list; }
  return null;
}
/** A dig that winds past what stands in the way, where no straight one will do: the shortest for Tunneler tn out of caves `from` to the floor of cave `to`, or null. */
function brockWind(p, tn, from, to, wide, shun) {
  const W = S.W, k = S.ug.k, N = W * ugTop(), z = botZone(tn), prev = new Int32Array(N).fill(-2), q = [], at = (t) => ugCaveAt(t + k * W), m = wide ? 3 : 2;
  const clear = (t) => {
    const x = t % W, y = (t / W) | 0;
    if (x < 1 || y < 1 || x > W - m || y > ugTop() - m) return false;
    for (const f of wide ? [t, t + 1, t + W, t + W + 1] : [t]) {
      const u = f + k * W;
      if (!tunUnder(f) || ugNatAt(u) || (S.terrain[u] !== T_ROCK && !walkable(u)) || (S.bAt[u] && !(getE(S.bAt[u]) || {}).tf)) return false;
    }
    return true;
  };
  for (const c of from) for (const u of ugTiles(c)) {
    const t = u - k * W;
    if (S.zone[u] !== z || wkEndWhy(p, u) || S.road[u] || (S.owner[u] >= 0 && S.owner[u] !== p) || !clear(t)) continue;
    if (shun && shun.some((g) => dist2(t % W, (t / W) | 0, g[0], g[1]) < 36)) continue;
    prev[t] = -1; q.push(t);
  }
  for (let h = 0, tries = 0; h < q.length && tries < 20; h++) {
    const t = q[h];
    if (at(t) === to) { // (there: back along the way it came)
      if (S.terrain[t + k * W] !== T_GROUND || wkEndWhy(p, t + k * W)) continue;
      const list = []; for (let u = t; u >= 0; u = prev[u]) list.push(u);
      list.reverse(); list[0] += k * W; list[list.length - 1] += k * W; tries++;
      if (list.length >= 3 && !boreWhy(p, tn, list, wide)) return list;
      continue;
    }
    for (const d of [1, -1, W, -W]) { const u = t + d; if (prev[u] === -2 && clear(u)) { prev[u] = t; q.push(u); } }
  }
  return null;
}
/** The Fuel for dig `list` in hand, and what it keeps? A long one starts with part of it: more comes while it digs. */
function brockFuel(p, list, wide) { return goodTotal(p, 'fuel') >= Math.min(list.length, 14) * (wide ? TUNNEL.wideFuel : TUNNEL.fuel) + BROCK_AI.fuel; }

/** Its next cave: of those it knows and can't get to, not an enemy's, the best for its size, its nearness and what it is seen to hold. */
function brockDig(p, A, L, tn, mine) {
  const K = BROCK_AI, W = S.W, k = S.ug.k, homes = S.brock.homes;
  let best = null, bs = -Infinity;
  for (const c of S.ug.c) {
    if (c.deep || !ugKnows(p, c) || mine.includes(c) || A.no[c.id] > S.time) continue;
    if (homes.includes(c.id) && S.players.some((Q) => !Q.out && !Q.absent && homes[Q.id] === c.id && foes(Q.id, p))) continue; // (an enemy's home: brockWar's)
    if (S.buildings.some((b) => !b.dead && b.owner >= 0 && b.owner !== p && !isWild(b.owner) && ugRow(b.y) && ugKnows(p, c) >= 3 && ugCaveAt(tIdx(b.x, b.y)) === c)) continue;
    const q = ugPatch(c), nest = ugNest(c); // (its Survey said whether anything moved in there, and whether there is oil)
    if (nest && brockArmy(p) < 14) continue;
    let near = Infinity; for (const m of mine) near = Math.min(near, dist(m.x, m.y, q.x, q.y) - m.r - q.r);
    let s = (c.kn[p] < 3 && ugOil(c) ? 25 : 0) + q.r * 2 - near * 1.2 - dist(L.x, L.y - k, q.x, q.y) * 0.35 - (nest ? 8 : 0);
    if (ugKnows(p, c) >= 2) for (const t of ugTiles(c)) { const r = S.res[t]; if (r && S.amt[t]) s += r === R_OIL || r === R_URANIUM ? 1 : 0.3; }
    if (s > bs) { bs = s; best = c; }
  }
  if (!best) return;
  const q = ugPatch(best), list = brockRoute(p, tn, mine, Math.floor(q.x), Math.floor(q.y), 0);
  if (!list) { A.no[best.id] = S.time + K.refuse; return; }
  if (!brockFuel(p, list, 0)) return;
  if (orderBore(p, tn, list)) { A.no[best.id] = S.time + K.refuse; return; }
  A.job = 'dig'; A.c = best.id; A.nx = S.time + K.rest[S.difficulty];
}

/** Has rival p a Warhead Hauler, or a Silo to build one, and no way for it out of its home cavern to an enemy's? */
function brockLorry(p, A) {
  if (S.nukesOff || A.lorry || !diffAtLeast('warlord') || !(btruckOf(p) || S.buildings.some((b) => !b.dead && b.built && b.owner === p && b.type === 'nukesilo'))) return false;
  return true;
}
/** Its army can walk to some enemy's Command Base? */
function brockThere(p, q) { const B = getE(S.players[q].lander), z = homeZone(p); return !!B && !B.dead && S.zone[tIdx(B.x, B.y)] === z; }
/** A dig toward an enemy: the first once it is strong enough, another later on if that one didn't win it. True if it began one, or is saving for it. */
function brockWar(p, A, L, tn, mine) {
  const K = BROCK_AI, d = S.difficulty, army = brockArmy(p);
  if (S.mode === 'colony' || S.time < K.war[d] || army < K.army[d] || (!brockLorry(p, A) && (A.war >= K.ways || S.time - A.wt < K.again))) return false;
  let foe = -1, fd = Infinity;
  for (const Q of S.players) {
    const B = getE(Q.lander);
    if (Q.id === p || Q.out || Q.absent || isWild(Q.id) || !foes(Q.id, p) || !B || B.dead) continue;
    const s = dist(B.x, B.y, L.x, L.y) + brockArmy(Q.id) * 1.5 + (rivalOf(p) === Q.id ? 0 : 15);
    if (s < fd) { fd = s; foe = Q.id; }
  }
  if (foe < 0) return false;
  const there = brockThere(p, foe), theirs = brockArmy(foe);
  // (not while the weaker of the two, which would only open the enemy's way in; but it waits less and less for that)
  if (army < theirs * Math.max(K.dare, (there ? 0.95 : 1.05) - (S.time - K.war[d]) / K.bold)) return false;
  const B = getE(S.players[foe].lander), bx = B.x, by = B.y - S.ug.k;
  // Large enough for its big machines, where it has any or can: Commander and up.
  const wide = diffAtLeast('hard') && S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].jugg) || (diffAtLeast('warlord') && S.buildings.some((b) => !b.dead && b.owner === p && b.type === 'nukesilo')) ? 1 : 0;
  // (a second way: away from where its others come out)
  const shun = (S.tunnels || []).filter((T) => T.o === p && A.wars && A.wars.includes(T.id)).map((T) => { const f = ugFold(T.p[0]); return [f % S.W, (f / S.W) | 0]; });
  const off = A.war % 3 === 0 ? 0 : A.war % 3 === 1 ? 5 : -5, l = Math.max(1, dist(L.x, L.y, B.x, B.y)), tx = Math.round(bx - ((B.y - L.y) / l) * off + ((L.x - B.x) / l) * 5), ty = Math.round(by + ((B.x - L.x) / l) * off + ((L.y - B.y) / l) * 5);
  const H = S.ug.c[S.brock.homes[foe] - 1];
  if (H && !ugKnows(p, H)) H.kn[p] = 1; // (every home lies as its own does)
  // (with a Warhead Hauler or one coming: all the way from its own home cavern, wide enough for it, unless it has such a way)
  const lorry = wide && brockLorry(p, A);
  const list = brockRoute(p, tn, lorry ? S.ug.c.filter((c) => c.id === S.brock.homes[p]) : mine.filter((c) => c !== H), lorry ? bx : tx, lorry ? by : ty, wide, lorry ? null : shun, H, lorry) || (H && brockWind(p, tn, lorry ? S.ug.c.filter((c) => c.id === S.brock.homes[p]) : mine.filter((c) => c !== H), H, wide, lorry ? null : shun));
  if (!list) return false;
  if (!brockFuel(p, list, wide)) return true;
  if (orderBore(p, tn, list, wide)) return false;
  A.job = 'war'; A.c = H ? H.id : 0; if (lorry) A.lorry = 1; else A.war++; A.wt = S.time; A.nx = S.time + K.rest[d];
  return true;
}

/** What it does about the enemy's digging: fills in a tunnel that opened into its land while it is the weaker, and puts up a gun by it. */
function brockDefend(p, A) {
  const K = BROCK_AI, W = S.W;
  if (!diffAtLeast('medium') || S.mode === 'colony') return;
  if (S.tick % 4 || S.time - A.gt < 45) return;
  for (const T of S.tunnels || []) {
    if (T.nat || T.deep || !T.op || !T.wk || !foes(T.o, p) || !wkKnows(p, T) || (T.cv && T.cv.length)) continue;
    const n = T.p.length;
    for (const e of [0, 1]) {
      const f = wkFloor(T, e ? n - 1 : 0), x = f % W, y = (f / W) | 0;
      if (!S.buildings.some((b) => !b.dead && b.owner === p && dist2(b.x, b.y, x, y) <= K.near * K.near)) continue;
      if (brockArmy(p) >= brockArmy(T.o) * 1.2) continue; // (strong enough: it is a way in for its own army)
      A.gt = S.time;
      if (!S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].grader)) { brockOrder(p, 'grader'); return; }
      for (let k = 2; k < Math.min(6, n - 1); k++) { const t = wkFloor(T, e ? n - 1 - k : k); if (S.cave[t] > 2 && tfPlace(p, 'cave', [t]).placed) return; }
    }
  }
}

/**
 * Its Warhead Hauler: to the enemy Command Base it can drive to, else the enemy buildings that lie thickest, once it has an army to go with it;
 * set off there, or on the way when it is nearly destroyed with enough of the enemy's round it. Never near its own Command Base.
 */
function brockTruck(p, A, L) {
  const u = btruckOf(p);
  if (!u || S.nukesOff || !diffAtLeast('warlord')) return;
  const K = BROCK_AI.truck, r2 = BTRUCK.radius * BTRUCK.radius, own = dist(u.x, u.y, L.x + 0.5, L.y + 0.5) <= BTRUCK.radius + 3;
  const worth = (x, y) => { // (what a blast at (x, y) would do, its own losses twice over)
    let s = 0;
    for (const b of S.buildings) if (!b.dead && b.owner >= 0 && dist2(b.x + 0.5, b.y + 0.5, x, y) <= r2) s += (b.type === 'lander' ? 12 : BDEFS[b.type].mil ? 3 : BDEFS[b.type].barrier ? 0.5 : 1) * (foes(b.owner, p) ? 1 : -2);
    for (const v of S.bots) if (!v.dead && !v.inside && v !== u && dist2(v.x, v.y, x, y) <= r2) s += foes(v.owner, p) ? 0.7 : v.owner === p || allies(v.owner, p) ? -0.7 : 0;
    return s;
  };
  if (!own) {
    const w = worth(u.x, u.y), B = A.tg ? getE(A.tg) : null;
    if ((B && !B.dead && footDist(B, u.x, u.y) <= K.close && w >= K.least) || (u.hp <= u.maxHp * 0.5 && w >= K.last)) { btruckFire(p, u); A.tg = 0; A.bl = Math.round(S.time); return; }
  }
  if ((u.task && u.task.type === 'park') || S.time - (A.bt || -99) < K.look || brockArmy(p) < K.army) return;
  A.bt = Math.round(S.time);
  const opts = [];
  for (const b of S.buildings) if (!b.dead && b.owner >= 0 && foes(b.owner, p) && !isWild(b.owner) && brockSees(p, tIdx(b.x, b.y)) && fogKnows(p, b) && (b.type === 'lander' || BDEFS[b.type].mil)) opts.push([worth(b.x + 0.5, b.y + 0.5), b]);
  opts.sort((a, b) => b[0] - a[0] || a[1].id - b[1].id);
  for (const [w, b] of opts.slice(0, 3)) {
    if (w < K.least) break;
    let t = -1, bd = Infinity;
    for (let j = -3; j <= 4; j++) for (let i = -3; i <= 4; i++) { const q = tIdx(b.x + i, b.y + j); if (!inMap(b.x + i, b.y + j) || !walkable(q) || S.bAt[q] || S.zone[q] !== botZone(u)) continue; const d = footDist(b, b.x + i + 0.5, b.y + j + 0.5); if (d < bd) { bd = d; t = q; } }
    if (t < 0 || bd > K.close || !findPath(Math.floor(u.x), Math.floor(u.y), t % S.W, (t / S.W) | 0, undefined, routeOpts(u))) continue;
    if (orderPark(p, [u.id], t % S.W, (t / S.W) | 0)) { A.tg = b.id; return; }
  }
  // (something worth it, no way there, and none being dug: its way came to nothing, so another one: brockLorry)
  if (A.lorry && opts.length && opts[0][0] >= K.least && A.job !== 'war' && !(S.tunnels || []).some((T) => T.o === p && T.wide && !T.nat && (!T.op || (T.cv && T.cv.length)))) A.lorry = 0;
  A.tg = 0;
}

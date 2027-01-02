'use strict';
/*
 * Terrafall: the Ironback (BOTS.juggernaut, numbers: JUGG in js/defs.js), the giant walking war robot. Titanium on only
 * (advOn). The rules, no screens: js/juggernaut-ui.js draws it.
 *
 * Built at the Bot Foundry like any robot, each of its rounds of parts taking JUGG.ti Titanium more (jugNeeds, jugRound).
 * JUGG.most a colony, each filling JUGG.places under the robot limit (jugMayBuild, asked by botBanned; botCount).
 *
 * An army robot that takes every army order, but with its own guns: a turret that turns slowly (JUGG.gun) and four light
 * guns, two a side (JUGG.side). They pick their own targets and fire as it walks (jugGuns), so the common army code never
 * shoots for it: its u.cd is kept above 0. It runs on its own power (no charging). It fits in no building: it reloads and
 * is repaired standing by one. It climbs a cliff one level high (jugClimb; findPath's opts.climb). It takes Plate from
 * storage and gives it to army robots near it (jugPlate).
 *
 * js/sim.js hands over to here in a few places: jugAct (first in warbotAct), jugHurt (damageBot), jugNeeds (advNeeds in
 * js/world.js), jugRound and jugShort (produce), jugBuilt (spawnFromFoundry), jugMark (strikeBuilding, breachHit).
 *
 * Kept with the game: u.j (JUG_KEYS, numbers only). Hashed in jugHash, checked in jugCheckSave.
 */

/**
 * u.j: a where the turret points, h where the hull points (radians); g s until the heavy gun can fire; s0 to s3 the same for
 * the light guns; f the turret's target (id), n when it last looked for one; b a building it was told to shoot, bt when;
 * p Plate aboard, pt s until the next piece; m the Repair Station mending it; c0, c1 the tiles it climbs from and to, ct s
 * climbed (c1 -1: not climbing); gt when the heavy gun last fired.
 */
const JUG_KEYS = ['a', 'h', 'g', 's0', 's1', 's2', 's3', 'f', 'n', 'b', 'bt', 'p', 'pt', 'm', 'c0', 'c1', 'ct', 'gt'];
function jugState(u) {
  if (!u.j) u.j = { a: u.face || 0, h: u.face || 0, g: 0, s0: 0, s1: 0, s2: 0, s3: 0, f: 0, n: 0, b: 0, bt: -9, p: 0, pt: 0, m: 0, c0: -1, c1: -1, ct: 0, gt: -9 };
  return u.j;
}

/* ------------------------------------------------------------------ building one */

/** Player p's Ironbacks on the map. */
function jugCount(p) { let n = 0; for (const u of S.bots) if (!u.dead && u.owner === p && u.type === 'juggernaut') n++; return n; }
/** Why player p can't have one built now: '' if it can. */
function jugWhy(p) {
  if (!advOn() || !warOn()) return 'It takes Titanium, which is off in this game.';
  if (!advOpen()) return `Opens ${Math.round(ADV.at / 60)} minutes into a game, with the Plate Mill.`;
  if (jugCount(p) >= JUGG.most) return `You have ${JUGG.most}, the most a colony can have.`;
  return '';
}
function jugMayBuild(p) { return !jugWhy(p); }
/** How many Foundry b may have on order: what player p has room for, less those on order at its others. */
function jugLeft(p, b) {
  let n = jugMayBuild(p) ? JUGG.most - jugCount(p) : 0;
  for (const c of S.buildings) if (c !== b && !c.dead && c.owner === p && c.orders && c.orders.juggernaut) n -= c.orders.juggernaut;
  return Math.max(0, n);
}
/**
 * Is rival p (Commander or Warlord) after an Ironback: late in the game (JUGG.rival), with an army behind it and none of its
 * own?
 */
function jugWants(p) {
  const R = JUGG.rival;
  if (!advOn() || S.time < R.at || !aiTiOn(p) || !jugMayBuild(p) || jugCount(p) || S.players[p].homeCall > S.time) return false;
  return aiArmyOf(p) >= Math.max(R.army, aiLevel(p).threshold);
}
/**
 * Does its Plate Mill rest for one? Only with JUGG.rival.plate Plate in store already: Plate comes first, and what Titanium it mines after that is saved up.
 * (It rested all the time from minute 20 on, and with no Chips to spare for an Ironback the Titanium lay unused: Dec 30 2026.)
 */
function jugSaving(p) { return jugWants(p) && goodTotal(p, 'plate') >= JUGG.rival.plate; }
/**
 * Its Foundry b orders one with the Titanium in hand: one at a time. With no room under the robot limit, Warbots at rest are
 * recycled for it. (It takes the Ramps: routeOpts.)
 */
function jugRival(p, b) {
  const R = JUGG.rival;
  if (!jugWants(p) || (b.orders && b.orders.juggernaut > 0) || S.buildings.some((c) => !c.dead && c.owner === p && c.orders && c.orders.juggernaut > 0)) return;
  if (goodTotal(p, 'titanium') < JUGG.ti * BOTS.juggernaut.parts || goodTotal(p, 'alloy') < R.keep || goodTotal(p, 'chip') < R.chip) return;
  const over = botCount(p) + JUGG.places - botCap(p);
  if (over > 0) recycleSpare(p, 'warbot', 0, over);
  (b.orders || (b.orders = {})).juggernaut = 1;
}
/** Is Bot Foundry b's next robot an Ironback? */
function jugNext(b) { return !!BDEFS[b.type].bots && nextBotKind(b) === 'juggernaut'; }
/** The Titanium Foundry b wants brought for it: for the rounds still to do, JUGG.load at most at a time. */
function jugNeeds(b, out) {
  if (!b.built || !jugNext(b)) return;
  const left = Math.min(JUGG.load, (BOTS.juggernaut.parts - foundryParts(b, 'juggernaut')) * JUGG.ti) - (b.stock.titanium || 0) - (b.inc.titanium || 0);
  if (left > 0) out.push(['titanium', left]);
}
/** Has Foundry b too little Titanium for the next round of one? */
function jugShort(b) { return jugNext(b) && (b.stock.titanium || 0) < JUGG.ti; }
/** A round of one is done: its Titanium is used. */
function jugRound(b) { if (!jugNext(b)) return; bump(b.stock, 'titanium', -JUGG.ti); usedGood(b.owner, 'titanium', JUGG.ti); }
/** One is off the Foundry floor: its owner is told, and every enemy. */
function jugBuilt(u) {
  jugState(u);
  const i = Math.floor(u.x), j = Math.floor(u.y);
  postMsg(u.owner, 'Your Ironback is ready. Select it and give it orders like a warbot. It is slow, but it can climb a cliff one level high.', i, j, 'good');
  for (const P of S.players) if (P.id !== u.owner && !P.absent && !P.out && foes(P.id, u.owner)) postMsg(P.id, `${playerName(u.owner, true)} has built an Ironback. Railgunners, Mortar Pits and Missiles do the most damage to it.`, undefined, undefined, 'bad');
}

/* ------------------------------------------------------------------ its turn */

function jugCalm(u, s) { return S.time - (u.hurtT ?? -99) >= s; }
/** Angle h turned toward `to` by at most `by`. */
function jugTurn(h, to, by) { const d = wrapAngle(to - h); return Math.abs(d) <= by ? to : wrapAngle(h + Math.sign(d) * by); }

/** Ironback u's step before the common army code (warbotAct). True: that was its whole turn. */
function jugAct(u, dt) {
  if (BOTS[u.type].shaker) return shkAct(u, dt); // (js/deep.js)
  const j = jugState(u);
  u.bat = 100;
  if (j.c1 >= 0) { u.cd = 9; jugClimbing(u, j, dt); return true; }
  j.g = Math.max(0, j.g - dt * vetReload(u) * (S.terr ? supRate(u) : 1));
  for (let k = 0; k < 4; k++) j['s' + k] = Math.max(0, j['s' + k] - dt * vetReload(u));
  jugGuns(u, j, dt);
  // (An enemy's earthwork in its way: the common code shoots it down, at the heavy gun's pace.)
  if (S.ewK && u.path && u.path[u.pi] !== undefined && ewFoeBlock(u, u.path[u.pi]) && j.g <= 0) { u.cd = 0; j.g = JUGG.gun.reload; j.gt = S.time; } else u.cd = 9;
  if (S.tick % 10 === u.id % 10) jugStock(u, j);
  jugPlate(u, j, dt);
  const t = u.task;
  jugTight(u, t);
  if (j.m && !(t && t.type === 'repair')) j.m = 0;
  if (t && t.type === 'repair') { jugMend(u, j, t, dt); return true; }
  if (t && ['garrison', 'topup', 'loot', 'board', 'refill'].includes(t.type)) { cancelTask(u); u.path = null; }
  if (u.path && jugClimb(u, j)) return true;
  // Its hull turns slowly: it stands and turns before it walks off another way.
  const nx = u.path ? u.path[u.pi] : undefined;
  if (nx !== undefined && nx !== tIdx(Math.floor(u.x), Math.floor(u.y))) u.face = datan2(((nx / S.W) | 0) + 0.5 - u.y, (nx % S.W) + 0.5 - u.x);
  j.h = jugTurn(j.h, u.face, JUGG.turn * dt);
  if (nx !== undefined && Math.abs(wrapAngle(u.face - j.h)) > JUGG.stand) { u.vel = 0; return true; }
  if (!u.task && !u.fight) { jugHome(u, j, dt); return true; }
  return false;
}

/**
 * Sent somewhere by its player: can it get there? If not, u.tk is 1, and its commander counts without it (agOnFlag, cmdOff). If only a narrow tunnel keeps
 * it from there it says where, once every five minutes at most (u.ts).
 */
function jugTight(u, t) {
  if (u.tk && !(t && t.type === 'hold')) delete u.tk;
  if (!S.ug || !t || t.type !== 'hold' || (u.path && u.path.length > 1) || u.fight || S.tick % 30 !== u.id % 30 || (u.tl || 0) > S.time || S.players[u.owner].ai) return;
  const r = rallyById(t.rally); if (!r) return;
  const i = Math.floor(u.tk ? r.x : t.cx ?? r.x), j = Math.floor(u.tk ? r.y : t.cy ?? r.y);
  if (!inMap(i, j)) return;
  if (dist2(i + 0.5, j + 0.5, u.x, u.y) < 9) { delete u.tk; return; }
  u.tl = S.time + 15;
  const s = agSpot(i, j, 1) || [i, j];
  if (findPath(Math.floor(u.x), Math.floor(u.y), s[0], s[1], undefined, routeOpts(u))) { delete u.tk; return; }
  u.tk = 1;
  jugNarrow(u, s[0], s[1], 300);
}
/** Giant u was sent to (i, j) and can't get there: if a narrow tunnel is all that stops it, its player is told where, once in `gap` s at most. */
function jugNarrow(u, i, j, gap) {
  if (!S.ug || (u.ts || 0) > S.time || S.players[u.owner].ai) return;
  const at = wkTight(u, i, j); if (at < 0) return;
  u.ts = S.time + gap;
  postMsg(u.owner, `Your ${BOTS[u.type].name} doesn't fit: the tunnel is one tile wide here. Bore a second one right beside it.`, at % S.W, (at / S.W) | 0, 'warn');
}

/**
 * A rival's attacks are made up of the robots in its buildings (sendToRally), and an Ironback is in none: a sound one
 * goes along with a march (P.march) that set out less than JUGG.rival.join s ago, if there is a way there. True if it does.
 */
function jugMarch(u) {
  const P = S.players[u.owner];
  if (!P || !P.ai || !P.march || u.hp < u.maxHp * 0.6 || S.time - (P.lastMarch ?? -999) > JUGG.rival.join || P.homeCall > S.time) return false;
  const r = rallyById(P.march);
  if (!r || S.zone[tIdx(Math.floor(r.x), Math.floor(r.y))] !== S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))]) return false;
  u.task = { type: 'hold', rally: r.id, slot: rallyMembers(r.id).length }; u.path = null;
  return true;
}

/** With no order: back to its Command Base, where it stands guard. Hurt, to a Repair Station first. */
function jugHome(u, j, dt) {
  if (S.tick % 30 === u.id % 30 && jugMarch(u)) return;
  if (S.tick % 30 === u.id % 30 && u.hp < u.maxHp * 0.95 && jugCalm(u, 6) && goRepair(u)) return;
  const L = getE(S.players[u.owner].lander);
  if (L && !L.dead) {
    const f = nearestEnemyBot(u.owner, u.x, u.y, JUGG.guard, true, true, true, armedThreat);
    if (f && dist2(f.x, f.y, L.x + 0.5, L.y + 0.5) <= sq(JUGG.guard + 3)) { u.task = null; if (!armyInRange(u, f)) travel(u, Math.floor(f.x), Math.floor(f.y), dt); else u.path = null; return; }
  }
  if (!L || L.dead) { u.path = null; u.vel = 0; return; }
  if (footDist(L, u.x, u.y) <= JUGG.home && !S.bAt[tIdx(Math.floor(u.x), Math.floor(u.y))]) { u.path = null; u.vel = 0; return; }
  if (S.bAt[tIdx(Math.floor(u.x), Math.floor(u.y))] && footDist(L, u.x, u.y) <= JUGG.home + 2) { jugStepOff(u, dt); return; } // (just off the Foundry floor)
  travel(u, L.x, L.y, dt);
}
/** Off the building it stands on, to the nearest open tile. */
function jugStepOff(u, dt) {
  const i = Math.floor(u.x), j = Math.floor(u.y);
  if (u.path) { moveAlong(u, dt); return; }
  for (let r = 1; r <= 3; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !inMap(i + di, j + dj)) continue;
    const t = tIdx(i + di, j + dj);
    if (!S.bAt[t] && !S.road[t] && walkable(t) && goTo(u, i + di, j + dj)) return;
  }
}

/** Standing by a building of its owner's that keeps Ammo, it reloads (a round's worth every third of a second). */
function jugStock(u, j) {
  if ((u.ammo ?? botMag(u.type, u.owner)) >= botMag(u.type, u.owner)) return;
  for (const b of S.buildings) if (!b.dead && b.built && b.owner === u.owner && BDEFS[b.type].mil && dist2(b.x + 0.5, b.y + 0.5, u.x, u.y) <= sq(JUGG.by) && reloadAmmo(u, b)) return;
}

/** Repaired standing by Repair Station t.bld (updateRepairStation: j.m). */
function jugMend(u, j, t, dt) {
  const c = getE(t.bld);
  if (!c || c.dead || c.owner !== u.owner || repairDry(c) || u.hp >= u.maxHp - 0.01) { j.m = 0; u.path = null; u.task = null; resumeAfterRepair(u); return; }
  if (dist2(u.x, u.y, c.x + 0.5, c.y + 0.5) <= sq(JUGG.by)) { u.path = null; u.vel = 0; j.m = c.id; return; }
  j.m = 0;
  if (!BOTS[u.type].shaker && jugClimb(u, j)) return;
  if (travel(u, c.x, c.y, dt) === null) { u.task = null; resumeAfterRepair(u); }
  j.h = jugTurn(j.h, u.face, JUGG.turn * dt);
}

/** Its Plate: JUGG.plate pieces at most, taken aboard by a building that keeps it, given to bare army robots near by when nobody shoots at them. */
function jugPlate(u, j, dt) {
  j.pt = Math.max(0, j.pt - dt);
  if (j.pt > 0 || typeof plateBare !== 'function' || S.tick % 10 !== u.id % 10 || !jugCalm(u, PLATE.calm)) return;
  if (j.p < JUGG.plate) for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner !== u.owner || !PLATE.at.includes(b.type) || !((b.stock.plate || 0) - (b.res.plate || 0) >= 1) || dist2(b.x + 0.5, b.y + 0.5, u.x, u.y) > sq(JUGG.by)) continue;
    bump(b.stock, 'plate', -1); j.p++; j.pt = 0.5; return;
  }
  if (j.p < 1 || plateFoe(u.owner, u.x, u.y)) return;
  for (const v of S.bots) {
    if (v.dead || v.inside || v.owner !== u.owner || v === u || !plateBare(v) || !plateCalm(v) || dist2(v.x, v.y, u.x, u.y) > sq(JUGG.hand)) continue;
    v.pl = plateFull(v.type); usedGood(u.owner, 'plate', 1); j.p--; j.pt = 0.5; return;
  }
}

/* ------------------------------------------------------------------ its guns */

/** The commonly picked target, a building (strikeBuilding, breachHit): the heavy gun takes it when no robot is in the way. */
function jugMark(u, b) { const j = jugState(u); j.b = b.id; j.bt = Math.round(S.time * 1000) / 1000; }

/** How far robot v's body is from u (the Harrow: from its edge). */
function jugGap(u, v) { return Math.max(0, dist(u.x, u.y, v.x, v.y) - botBodyR(v)); }
function jugCan(u, v) {
  return v && !v.dead && v.owner >= 0 && foes(v.owner, u.owner) && !v.inside && !v.dropping && !v.under && !BOTS[v.type].air && !BOTS[v.type].sea && !(BOTS[v.type].craft && (v.alt || 0) > 0.3) && !aloft(v) &&
    !((S.forest || S.salt || S.cald) && leafMiss(v, u.x, u.y)) && !(S.ocean && (seaMiss(v) || seaApart(u.x, u.y, v.x, v.y))) &&
    !(S.ug && dist2(u.x, u.y, v.x, v.y) < 400 && ugRock(u.x, u.y, v.x, v.y));
}

/** Is it told to hold its fire (its Army Group's Hold fire)? */
function jugHush(u) {
  const t = u.task, r = t && t.type === 'hold' ? rallyById(t.rally) : null, g = r && r.grp && u.grp === r.grp ? agById(r.grp) : null;
  return !!g && agHoldFire(g, u);
}

/** What the heavy gun should aim at: a robot, or a building. The Harrow, then whatever most of the shell is spent on with the least turning. */
function jugAim(u, j) {
  const G = JUGG.gun, out = [];
  for (const v of S.bots) { if (dist2(v.x, v.y, u.x, u.y) > sq(G.range + 2) || !jugCan(u, v)) continue; const d = jugGap(u, v); if (d <= G.range && (d >= G.min || BOTS[v.type].behemoth)) out.push(v); }
  let best = null, bs = -Infinity;
  for (const v of out) {
    let s = Math.min(G.dmg, v.hp) + (armedThreat(v) ? 6 : 0) + (BOTS[v.type].behemoth ? 40 : 0) + (v.id === u.fight ? 3 : 0) + (v.id === j.f ? 2 : 0);
    for (const w of out) if (w !== v && dist2(w.x, w.y, v.x, v.y) <= G.blast * G.blast) s += Math.min(G.dmg * G.splash, w.hp);
    s -= Math.abs(wrapAngle(datan2(v.y - u.y, v.x - u.x) - j.a)) * 3;
    if (s > bs || (s === bs && v.id < best.id)) { bs = s; best = v; }
  }
  if (best && (armedThreat(best) || !(S.time - j.bt < 1))) return best;
  const o = S.time - j.bt < 1 ? getE(j.b) : null;
  if (o && !o.dead && foes(o.owner, u.owner) && o.armor > 0.01) return o;
  let hard = null, hd = G.bldReach * G.bldReach;
  for (const b of S.buildings) {
    if (b.dead || !(b.owner >= 0) || !DEFENCE_TYPES.has(b.type) || !b.built || !foes(b.owner, u.owner) || !(b.armor > 0.01)) continue;
    const d = dist2(b.x + 0.5, b.y + 0.5, u.x, u.y);
    if (d < hd) { hd = d; hard = b; }
  }
  return hard || best;
}

/** Its guns, each step: the turret turns to its target and fires once it points there; each light gun shoots the nearest robot in its arc. */
function jugGuns(u, j, dt) {
  const G = JUGG.gun, L = JUGG.side, hush = jugHush(u);
  if (S.time >= j.n) { j.n = Math.round((S.time + 0.4) * 1000) / 1000; const e = hush ? null : jugAim(u, j); j.f = e ? e.id : 0; }
  const e = j.f ? getE(j.f) : null, bld = !!e && e.ent !== 'u';
  if (!e || e.dead || !foes(e.owner, u.owner) || (!bld && !jugCan(u, e))) { j.f = 0; j.a = jugTurn(j.a, j.h, G.turn * dt); } // (nothing to shoot: it swings back to the front)
  else {
    const tx = bld ? e.x + 0.5 : e.x, ty = bld ? e.y + 0.5 : e.y, to = datan2(ty - u.y, tx - u.x);
    j.a = jugTurn(j.a, to, G.turn * dt);
    if (j.g <= 0 && Math.abs(wrapAngle(to - j.a)) < 0.06 && botArmed(u) && (bld ? footDist(e, u.x, u.y) <= G.bldReach : jugGap(u, e) <= G.range) && useAmmo(u)) jugFire(u, j, e, bld, tx, ty);
  }
  if (hush) return;
  for (let k = 0; k < 4; k++) {
    if (j['s' + k] > 0) continue;
    const at = j.h + L.at[k];
    let v = null, vd = Infinity;
    for (const w of S.bots) {
      if (dist2(w.x, w.y, u.x, u.y) > sq(L.range + HARROW.r) || !jugCan(u, w) || !(armedThreat(w) || w.id === u.fight || !v)) continue;
      const d = jugGap(u, w) + (armedThreat(w) ? 0 : 5);
      if (jugGap(u, w) > L.range || d >= vd || Math.abs(wrapAngle(datan2(w.y - u.y, w.x - u.x) - at)) > L.arc) continue;
      v = w; vd = d;
    }
    if (!v) { j['s' + k] = 0.1 + 0.02 * k; continue; }
    j['s' + k] = L.reload; u.fought = 1;
    damageBot(v, L.dmg, u.x, u.y, false, true);
    shotFx(u.x + dcos(at) * 0.45, u.y + dsin(at) * 0.45, v.x, v.y, { color: PLAYER_COLORS[u.owner], pulse: true });
    if (isMe(u.owner) || isMe(v.owner)) sfx('hit', u.x, u.y);
  }
}

/** When shell q of a salvo leaves, in seconds after the first: the two barrels all but together, then again. */
function jugShellAt(q) { return Math.floor(q / 2) * JUGG.gun.gap + (q % 2) * 0.05; }

/** How far off the middle shell q of a salvo lands (drawn only). */
function jugSpread(seed, q) { return q === JUGG.gun.shells - 1 ? [0, 0] : [(hash2(seed, q, 5) - 0.5) * 0.8, (hash2(seed, q, 6) - 0.5) * 0.8]; }

/** The heavy gun fires at e (`bld`: a building) at (tx, ty): it, and less to every other enemy robot within JUGG.gun.blast. A Bulwark's shield stops it like any shot. */
function jugFire(u, j, e, bld, tx, ty) {
  const G = JUGG.gun;
  j.g = G.reload; j.gt = Math.round(S.time * 1000) / 1000; u.fought = 1;
  const mx = u.x - dcos(j.h) * 0.16 + dcos(j.a) * 1.44, my = u.y - dsin(j.h) * 0.16 + dsin(j.a) * 1.44; // (the muzzle)
  // (Seen as JUGG.gun.shells big red shells, a pair from its two barrels and then another: drawJugSalvo. The hit is counted once, here.)
  const fly = dist(mx, my, tx, ty) / G.fly, seed = Math.floor(hash2(u.id, S.tick, 31) * 1000), end = jugShellAt(G.shells - 1), ca = dcos(j.a), sa = dsin(j.a);
  addFx('jugsalvo', mx, my, { x2: tx, y2: ty, a: j.a, life: end + fly + 0.5, seed, fly });
  for (let q = 0; q < G.shells; q += 2) for (let n = 0; n < 3; n++) addFx('puff', mx + ca * 0.35 * n - sa * (n - 1) * 0.22, my + sa * 0.35 * n + ca * (n - 1) * 0.22, { r: 0.75 - 0.12 * n, life: 1.3, t: -(jugShellAt(q) + 0.05 * n) });
  for (let q = 0; q < G.shells; q++) { const [dx, dy] = jugSpread(seed, q), last = q === G.shells - 1; addFx('boom', tx + dx, ty + dy, { r: G.blast * (last ? 0.75 : 0.5), life: last ? 0.6 : 0.45, t: -(jugShellAt(q) + fly) }); }
  sfx('juggun', u.x, u.y);
  const near = [];
  for (const v of S.bots) if (v !== e && dist2(v.x, v.y, tx, ty) <= sq(G.blast + (BOTS[v.type].behemoth ? HARROW.r : 0)) && jugCan(u, v)) near.push(v);
  if (bld) hitBuilding(e, (BDEFS[e.type].barrier ? G.wall : DEFENCE_TYPES.has(e.type) ? G.fort : G.bld), u.owner, u);
  else damageBot(e, G.dmg * (BOTS[e.type].behemoth ? G.harrow : 1), u.x, u.y);
  for (const v of near) if (!v.dead) damageBot(v, G.dmg * G.splash, u.x, u.y);
}

/**
 * Harrow h (its task t) goes after the nearest Ironback that shot at it in the last few seconds, in a straight line over open
 * ground, and leaves the colony's buildings alone meanwhile. True if it does.
 */
function jugLure(h, t, dt) {
  let v = null, bd = JUGG.lure * JUGG.lure;
  for (const u of S.bots) {
    if (!u.j || u.dead || u.inside || u.j.f !== h.id || u.j.c1 >= 0 || S.time - u.j.gt > JUGG.gun.reload + 2) continue;
    const d = dist2(u.x, u.y, h.x, h.y); if (d < bd) { bd = d; v = u; }
  }
  if (!v) return false;
  const d = Math.sqrt(bd);
  h.face = datan2(v.y - h.y, v.x - h.x);
  t.path = null; t.pi = 0;
  if (d <= HARROW.reach * 0.9) return true; // (it bites as its claw comes ready)
  const s = Math.min(d, BOTS.harrow.speed * dt), nx = h.x + dcos(h.face) * s, ny = h.y + dsin(h.face) * s, n = tIdx(Math.floor(h.x + dcos(h.face) * 0.6), Math.floor(h.y + dsin(h.face) * 0.6));
  if (!harrowGround(n) || S.bAt[n]) return false; // (something in the way: on at the colony)
  const was = tIdx(Math.floor(h.x), Math.floor(h.y));
  h.x = nx; h.y = ny; h.moved = 1;
  if (tIdx(Math.floor(h.x), Math.floor(h.y)) !== was) harrowFurrow(h);
  return true;
}

/** One lost: its hull lies there a while (drawn only: js/juggernaut-ui.js). */
function jugFell(u) {
  if (BOTS[u.type].shaker) { shkFell(u); return; }
  addFx('jugwreck', u.x, u.y, { a: u.j.h, life: 45 });
  for (let k = 0; k < 3; k++) addFx('boom', u.x + (hash2(u.id, k, 21) - 0.5) * 1.6, u.y + (hash2(u.id, k, 22) - 0.5) * 1.1, { r: 0.7, t: -0.18 * k });
  addFx('smoke', u.x, u.y, { r: 1.4, life: 4 });
  sfx('jugdown', u.x, u.y);
}

/** What a hit for `dmg` does to it: more while it climbs. */
function jugHurt(u, dmg) { return u.j && u.j.c1 >= 0 ? dmg * JUGG.climb.takes : dmg; }

/* ------------------------------------------------------------------ cliffs */

/** Is the step from tile a to its neighbour b a cliff it can climb: open ground both, one level apart, no ramp, nothing built there, not High Relay's peak? */
function jugCliff(a, b) {
  const d = S.elev[a] - S.elev[b];
  if ((d !== 1 && d !== -1) || S.ramp[a] || S.ramp[b] || S.terrain[a] !== T_GROUND || S.terrain[b] !== T_GROUND || S.bAt[b] || !walkable(b)) return false;
  return !(S.summit && dist2(b % S.W, (b / S.W) | 0, S.summit.x, S.summit.y) <= sq(S.summit.rd + 1));
}
/** At the foot (or the edge) of a cliff its route goes over: it starts to climb. True if it did. */
function jugClimb(u, j) {
  const t = u.path ? u.path[u.pi] : undefined;
  if (t === undefined) return false;
  const a = tIdx(Math.floor(u.x), Math.floor(u.y));
  if (t === a || Math.abs((t % S.W) - (a % S.W)) + Math.abs(((t / S.W) | 0) - ((a / S.W) | 0)) !== 1 || canStep(a, t)) return false;
  if (!jugCliff(a, t)) return false;
  const ax = (a % S.W) + 0.5, ay = ((a / S.W) | 0) + 0.5;
  u.face = datan2(((t / S.W) | 0) + 0.5 - ay, (t % S.W) + 0.5 - ax);
  if (Math.abs(wrapAngle(u.face - j.h)) > 0.05) { j.h = jugTurn(j.h, u.face, JUGG.turn / 30); u.vel = 0; return true; } // (it faces the cliff first)
  u.x = ax; u.y = ay; u.vel = 0;
  j.c0 = a; j.c1 = t; j.ct = 0;
  sfx('jugclimb', u.x, u.y);
  // Whoever has robots or buildings near enough to see it hears of it.
  for (const P of S.players) {
    if (P.id === u.owner || P.absent || P.out || !foes(P.id, u.owner)) continue;
    const see = S.bots.some((v) => !v.dead && v.owner === P.id && dist2(v.x, v.y, u.x, u.y) <= sq(JUGG.climb.seen)) || S.buildings.some((b) => !b.dead && b.owner === P.id && dist2(b.x + 0.5, b.y + 0.5, u.x, u.y) <= sq(JUGG.climb.seen));
    if (see) { postMsg(P.id, 'An enemy Ironback is climbing a cliff near you. It can\'t shoot until it is up, and it takes half as much damage again.', Math.floor(u.x), Math.floor(u.y), 'bad'); if (isMe(P.id)) sfx('alert'); }
  }
  return true;
}
/** On the cliff: JUGG.climb.secs from one tile's middle to the next one's. */
function jugClimbing(u, j, dt) {
  const s = JUGG.climb.secs;
  j.ct = Math.min(s, j.ct + dt);
  const k = j.ct / s, ax = (j.c0 % S.W) + 0.5, ay = ((j.c0 / S.W) | 0) + 0.5, bx = (j.c1 % S.W) + 0.5, by = ((j.c1 / S.W) | 0) + 0.5;
  u.x = ax + (bx - ax) * k; u.y = ay + (by - ay) * k;
  u.face = datan2(by - ay, bx - ax); j.h = u.face; j.a = jugTurn(j.a, j.h, JUGG.gun.turn * dt);
  u.moved = 1; u.vel = 0;
  if (j.ct < s) return;
  u.x = bx; u.y = by; j.c0 = -1; j.c1 = -1; j.ct = 0;
  if (u.path && u.path[u.pi] !== undefined) u.path = null; // (it looks for its way again from up there)
}

/* ------------------------------------------------------------------ the fingerprint, saves */

function jugHash(int, num, str) { for (const u of S.bots) if (u.j) { int(-155); int(u.id); for (const k of JUG_KEYS) num(u.j[k]); } }
function jugCheckSave(o, bad) {
  const N = o.W * o.H * 4;
  for (const u of o.bots || []) {
    if (!u || u.j == null) continue;
    const j = u.j;
    if (!(BOTS[u.type] && BOTS[u.type].jugg) || typeof j !== 'object' || Object.keys(j).length !== JUG_KEYS.length || !JUG_KEYS.every((k) => Number.isFinite(j[k]))) { bad(); continue; }
    if (![j.c0, j.c1].every((t) => Number.isInteger(t) && t >= -1 && !(t >= N)) || (j.c1 >= 0) !== (j.c0 >= 0) || j.p < 0 || j.p > 99) bad();
  }
}

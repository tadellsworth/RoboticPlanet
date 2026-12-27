'use strict';
/*
 * Terrafall: the four special units (CONTINGENCY.md, Special units): one a callsign, in a Contingency battle only. COBALT's
 * Quartermaster, RUBICON's Crucible, VIRIDIAN's Rainmaker and TYRIAN's Landing Beacon. The rules only, no screens:
 * js/contingency-units-ui.js draws them. The robots themselves are in BOTS (js/defs.js, `special`), the numbers here.
 *
 * Each is built at the Bot Foundry for BOTS parts, CONT_UNIT.most a battle and one at a time (contMayBuild, asked by
 * botBanned). They are army robots without a gun: selected and sent like warbots, never garrisoned, never short of
 * charge. With no order a unit keeps behind your biggest band out on the map (contUnitBand, contUnitSpot).
 *
 * js/sim.js hands over to here in a few places: contUnitAct (a unit's turn, in place of warbotAct's), contTossed (a robot a
 * Rainmaker's jet knocked over), contArmor (what a Quartermaster takes off a hit), contMayBuild, spawnFromFoundry (its count
 * of units built) and hashState; js/world.js tells of a robot destroyed (contFell). contUnitsTick is called from contBattleCheck, once a second.
 *
 * Kept with the game: u.sp on a unit (numbers: where it stands to, its clocks), u.toss on a robot knocked over ([from x, y,
 * to x, y, when]), S.contingency.sp (each seat's: units built, robots melted toward the next cast, casts, calls made) and
 * S.contingency.calls (landings on their way: [seat, when, x, y, warbots]). Saves from before have none of them.
 */

/** What's the same for all four: how many a battle, how far off they look for the enemy, how close a mate counts as in the band. */
const CONT_UNIT = { most: 2, look: 11, band: 5, least: 3, home: 2.5 };
/**
 * Each unit's own numbers. cs: its callsign. gap: how far behind the band it keeps, from the enemy; back: the same with enemy guns or walls ahead.
 * Quartermaster: r (tiles), ammo (s a shot given), tank (of a Torch's or Arc Caster's load a second), fire (how much faster the
 * guns near it come ready), armor (the share of each hit it takes off).
 * Crucible: r, per (enemy robots a cast), max (casts a battle), pour (s a cast takes).
 * Rainmaker: reach, every (s), splash (tiles), most (robots a jet), toss (tiles), fly and down (s), dry (s more before a robot knocked over can shoot), lee (tiles round a Bulwark), soak (s a gun is out).
 * Landing Beacon: first and every (s), calls (a battle), bots, warn (s from the call to the landing), off (tiles from an enemy Command Base), reach.
 */
const CONT_UNITS = {
  quartermaster: { cs: 0, gap: 1.2, back: 2.8, r: 4, ammo: 0.5, tank: 0.12, fire: 0.33, armor: 1 / 3 },
  crucible:      { cs: 1, gap: 1.2, back: 2.5, r: 5, per: 2, max: 8, pour: 2 },
  rainmaker:     { cs: 2, gap: 1.5, back: 1.5, reach: 4.5, every: 1.4, splash: 1, most: 6, toss: 1.5, fly: 0.5, down: 1.2, dry: 1.7, lee: 1.2, soak: 3 },
  landbeacon:    { cs: 3, gap: 3, back: 3, first: 20, every: 60, calls: 3, bots: 4, warn: 10, off: 8, reach: 4 },
};
const CONT_UNIT_KEYS = Object.keys(CONT_UNITS);
/** C.sp[p]'s places: units built, enemy robots melted toward the next cast, casts, calls. */
const CSP = { built: 0, melted: 1, cast: 2, calls: 3 };
/** The guns a Rainmaker's jet shorts out. */
const CONT_WET_GUNS = ['turret', 'minigun', 'bunker', 'keep', 'mortar', 'coastal', 'pdturret'];

/** Callsign cs's special unit. */
function contUnitKey(cs) { return CONT_UNIT_KEYS.find((k) => CONT_UNITS[k].cs === cs) || null; }
/** Seat p's special unit in this battle, or null (a battle begun before the factions has none). */
function contUnitOf(p) { const C = S.contingency; return C && C.cs && C.cs[p] !== undefined ? contUnitKey(C.cs[p]) : null; }
/** Seat p's tally of its units in this battle (CSP). */
function contSp(p) { const C = S.contingency; if (!C.sp) C.sp = S.players.map(() => [0, 0, 0, 0]); return C.sp[p] || (C.sp[p] = [0, 0, 0, 0]); }
/** The same to look at only: the screens read it here, so that a game is never changed by being drawn (its fingerprint is taken, hashState). */
function contSpSee(p) { const C = S.contingency; return (C && C.sp && C.sp[p]) || CONT_SP_NONE; }
const CONT_SP_NONE = Object.freeze([0, 0, 0, 0]);
/** Seat p's special unit on the map now, or null. */
function contUnitLive(p, k = contUnitOf(p)) { return k ? S.bots.find((u) => !u.dead && u.type === k && u.owner === p) || null : null; }
/** Why seat p can't build unit k now: '' if it can. */
function contUnitWhy(p, k) {
  if (contUnitOf(p) !== k) return 'Only one callsign can build this, and only in a Contingency battle.';
  if (contUnitLive(p, k)) return 'You can have only one at a time.';
  if (contSpSee(p)[CSP.built] >= CONT_UNIT.most) return `You have built all ${CONT_UNIT.most} you can have in a battle.`;
  return '';
}
/** Each in a line, for its callsign's file (js/contingency-setup.js, js/contingency-orders-ui.js). */
const CONT_UNIT_LINE = {
  quartermaster: 'army robots near it fight better and never run out of Ammo or charge.',
  crucible: 'every two enemy robots destroyed near it become a new warbot.',
  rainmaker: 'its water jet knocks robots back and disables guns.',
  landbeacon: 'your landing kit and extra warbots land where it stands.',
};
/** What to do about each when a rival has one, for the message that says so. */
const CONT_UNIT_WARN = {
  quartermaster: 'Enemy robots within 4 tiles of it fight better. Destroy it first.',
  crucible: 'Every two of your robots destroyed within 5 tiles of it become an enemy warbot. Fight farther away, or destroy it first.',
  rainmaker: 'Its jet knocks robots back and disables guns. It can\'t knock back Bulwarks, or robots close to one with its shield up.',
  landbeacon: 'Reinforcements will land where it stands. Destroy it before they do.',
};
/** Special unit u is off the Foundry floor (spawnFromFoundry): counted, and everyone told. */
function contBuilt(u) {
  contSp(u.owner)[CSP.built]++;
  postMsg(u.owner, `Your ${BOTS[u.type].name} is ready. It stays behind your army by itself. To place it yourself, give it orders like a warbot.`, Math.floor(u.x), Math.floor(u.y), 'good');
  for (const P of S.players) if (P.id !== u.owner && !P.absent && foes(P.id, u.owner)) postMsg(P.id, `${callsign(u.owner)} has a ${BOTS[u.type].name} in the field. ${CONT_UNIT_WARN[u.type]}`, Math.floor(u.x), Math.floor(u.y), 'warn');
}
/** May seat p's Bot Foundry build special unit k now (botBanned)? */
function contMayBuild(p, k) { return !contUnitWhy(p, k); }

/* ------------------------------------------------------------------ keeping with the army */

/** The robots of u's owner that count as its army out on the map: no other special unit, no one inside or aboard anything. */
function contMates(u) { return S.bots.filter((v) => !v.dead && v !== u && v.owner === u.owner && isArmy(v) && !BOTS[v.type].special && !v.inside && !v.dropping && !v.ferryWait && !v.under); }
/** The band unit u keeps with: those on the same order, else (with no order) the thickest band that's out on one. */
function contUnitBand(u) {
  const t = u.task, M = contMates(u);
  if (t && t.type === 'hold') return M.filter((v) => v.task && v.task.type === 'hold' && v.task.rally === t.rally);
  if (t && t.type === 'attack') return M.filter((v) => v.task && v.task.type === 'attack' && v.task.target === t.target);
  const out = M.filter((v) => v.fight || (v.task && (v.task.type === 'attack' || v.task.type === 'hold' || v.task.type === 'defend' || v.task.type === 'stand'))), r2 = CONT_UNIT.band * CONT_UNIT.band;
  let best = null, bn = 0;
  for (const v of out) {
    let n = 0;
    for (const w of out) if (dist2(v.x, v.y, w.x, w.y) <= r2) n++;
    n -= 0.05 * dist(u.x, u.y, v.x, v.y); // (of two alike, the nearer)
    if (n > bn) { bn = n; best = v; }
  }
  const band = best ? out.filter((v) => dist2(v.x, v.y, best.x, best.y) <= r2) : [];
  return band.length >= CONT_UNIT.least ? band : [];
}
/** The nearest enemy to (x, y) within r tiles, an enemy defence or Command Base (`b`) before a robot or creature that fights. */
function contNearFoe(p, x, y, r) {
  let best = null, bd = r * r, hard = null, hd = r * r;
  for (const v of S.bots) { if (v.dead || v.inside || !foes(v.owner, p) || !(isArmy(v) || BOTS[v.type].wild) || aloft(v)) continue; const d = dist2(v.x, v.y, x, y); if (d < bd) { bd = d; best = { x: v.x, y: v.y, b: false }; } }
  for (const b of S.buildings) { if (b.dead || b.owner < 0 || !foes(b.owner, p) || !(DEFENCE_TYPES.has(b.type) || BDEFS[b.type].mil)) continue; const d = dist2(b.x + 0.5, b.y + 0.5, x, y); if (d < hd) { hd = d; hard = { x: b.x + 0.5, y: b.y + 0.5, b: true }; } }
  return hard || best; // (from the guns, with any about: they reach further, and stay put)
}
/** Can a robot stand at (x, y)? */
function contStand(x, y) { const i = Math.floor(x), j = Math.floor(y); return inMap(i, j) && walkable(tIdx(i, j)) && !S.bAt[tIdx(i, j)]; }
/** Where unit u ought to be now: { x, y }, or null to stay where it is. */
function contUnitSpot(u) {
  const X = CONT_UNITS[u.type], t = u.task, band = contUnitBand(u);
  if (!band.length) {
    const r = t && t.type === 'hold' ? rallyById(t.rally) : null;
    if (t && (t.type === 'attack' || (r && r.follow))) { cancelTask(u); return null; } // (after an enemy with nobody left to do the shooting: it lets it go)
    if (t && t.type === 'hold') return r ? { x: r.x, y: r.y } : null;
    const L = getE(S.players[u.owner].lander); // (nobody out: it waits by the Command Base)
    if (!L || L.dead || footDist(L, u.x, u.y) <= CONT_UNIT.home) return null;
    return { x: L.x + 0.5, y: L.y + 0.5 };
  }
  let mx = 0, my = 0;
  for (const v of band) { mx += v.x; my += v.y; }
  mx /= band.length; my /= band.length;
  const near = band.reduce((a, v) => (dist2(v.x, v.y, mx, my) < dist2(a.x, a.y, mx, my) ? v : a)); // (the one in the middle of them: on ground they can walk)
  const f = contNearFoe(u.owner, mx, my, CONT_UNIT.look);
  if (f) {
    const d = dist(mx, my, f.x, f.y) || 1;
    for (let g = f.b ? X.back : X.gap; g > 0.4; g -= 0.5) { const x = mx - ((f.x - mx) / d) * g, y = my - ((f.y - my) / d) * g; if (contStand(x, y) && clearLine(near.x, near.y, x, y)) return { x, y }; } // (as far back as there's open ground)
  }
  return { x: near.x, y: near.y };
}
/** Unit u on its way to (x, y): straight over the last few tiles, by path before. */
function contUnitGo(u, x, y, dt) {
  const d2 = dist2(u.x, u.y, x, y);
  if (d2 < 0.03) { u.path = null; u.vel = 0; return; }
  if (d2 <= 9 && clearLine(u.x, u.y, x, y) && moveDirect(u, x, y, dt)) { u.path = null; return; }
  if (travel(u, Math.floor(x), Math.floor(y), dt) === null) u.sp.no = Math.round((S.time + 3) * 1000) / 1000; // (no way there: it looks again in a while)
}

/** Special unit u's turn (js/sim.js, in place of warbotAct): its orders, its place behind the army, and what it does. */
function contUnitAct(u, dt) {
  const q = u.sp || (u.sp = { x: u.x, y: u.y, no: 0, at: Math.round((S.time + (CONT_UNITS[u.type].first || 0)) * 1000) / 1000, gun: 0, gun2: 0, pour: 0, tile: -1 });
  let t = u.task;
  u.bat = 100; u.fight = 0;
  if (t && t.type === 'recycle') { doRecycle(u, t, dt); return; }
  if (t && t.type === 'repair') { // (to a Repair Station, as a warbot goes)
    const c = getE(t.bld), r = !c || c.dead || c.owner !== u.owner || repairDry(c) ? null : travel(u, c.x, c.y, dt);
    if (r === null) u.task = null; else if (r) enterBuilding(u, c);
    return;
  }
  if (t && t.type === 'garrison') { // (it fits in none, and takes nobody's place: it goes there and waits outside. Called home with the whole army, it's free to go out with it again)
    const b = getE(t.bld), ok = b && !b.dead && b.owner === u.owner, there = ok && footDist(b, u.x, u.y) <= CONT_UNIT.home;
    u.post = 0;
    if (!ok || there || travel(u, b.x, b.y, dt) === null) { cancelTask(u); u.path = null; if (there && usesPosts(u.owner) && (b.id !== S.players[u.owner].lander || contUnitBand(u).length)) u.task = { type: 'stand', i: Math.floor(u.x), j: Math.floor(u.y) }; q.x = u.x; q.y = u.y; }
    t = u.task;
    if (t && t.type === 'garrison') { contUnitWork(u, dt); return; }
  }
  if (t && !['hold', 'attack', 'stand'].includes(t.type)) { cancelTask(u); t = null; }
  if (t && t.type === 'stand') { q.x = t.i + 0.5; q.y = t.j + 0.5; }
  else if (S.tick % 15 === u.id % 15) { const s = S.time < q.no ? null : contUnitSpot(u); if (s) { q.x = s.x; q.y = s.y; } else { q.x = u.x; q.y = u.y; } }
  if (S.time >= q.no) contUnitGo(u, q.x, q.y, dt);
  contUnitWork(u, dt);
}
function contUnitWork(u, dt) {
  if (u.type === 'quartermaster') quartermasterWork(u, dt);
  else if (u.type === 'crucible') crucibleWork(u);
  else if (u.type === 'rainmaker') rainmakerWork(u);
  else if (u.type === 'landbeacon') beaconWork(u);
}

/* ------------------------------------------------------------------ COBALT: the Quartermaster */

/** Robots of its owner's near Quartermaster u: charged, their Ammo made up, their guns ready sooner; and it lays road as it goes. */
function quartermasterWork(u, dt) {
  const X = CONT_UNITS.quartermaster, r2 = X.r * X.r, give = S.tick % Math.round(X.ammo / SIM_STEP) === 0;
  for (const v of S.bots) {
    if (v.dead || v.inside || v.owner !== u.owner || !isArmy(v) || BOTS[v.type].special || dist2(v.x, v.y, u.x, u.y) > r2) continue;
    if (v.cd > 0) v.cd -= dt * X.fire;
    v.bat = 100;
    if (!give || BOTS[v.type].shield) continue;
    const tk = botTank(v.type, v.owner);
    if (tk) v.gel = Math.min(tk.cap, (v.gel ?? tk.cap) + tk.cap * X.tank * X.ammo);
    else if ((v.ammo ?? 0) < botMag(v.type, v.owner)) v.ammo = (v.ammo ?? 0) + 1;
  }
  // the road behind it: on open ground that isn't a rival's, clear of anything there; both tiles of a step across a corner
  const t = tIdx(Math.floor(u.x), Math.floor(u.y)), q = u.sp;
  if (t === q.tile) return;
  const was = q.tile, i = t % S.W, j = (t / S.W) | 0, wi = was % S.W, wj = (was / S.W) | 0;
  q.tile = t;
  if (was >= 0 && Math.abs(wi - i) === 1 && Math.abs(wj - j) === 1 && !contLay(u.owner, i, wj)) contLay(u.owner, wi, j);
  contLay(u.owner, i, j);
}
/** Road on tile (i, j) for seat p, if it's open ground with nothing on it. Is there road on it now? */
function contLay(p, i, j) {
  if (!inMap(i, j)) return false;
  const t = tIdx(i, j);
  if (S.road[t]) return true;
  if (S.terrain[t] !== T_GROUND || S.res[t] || S.ramp[t] || S.bAt[t] || (S.rail && S.rail[t]) || (S.owner[t] >= 0 && S.owner[t] !== p) || !canRoad(p, i, j)) return false;
  if (S.plan[t]) cancelPlan(t);
  setRoad(i, j, true, p);
  return true;
}
/** What's left of a hit on army robot u with a Quartermaster of its own near (damageBot): a factor. */
function contArmor(u) {
  const C = S.contingency;
  if (!C.sp || !isArmy(u) || contUnitOf(u.owner) !== 'quartermaster' || u.type === 'quartermaster') return 1;
  const X = CONT_UNITS.quartermaster, q = contUnitLive(u.owner, 'quartermaster');
  return q && !q.inside && dist2(q.x, q.y, u.x, u.y) <= X.r * X.r ? 1 - X.armor : 1;
}

/* ------------------------------------------------------------------ RUBICON: the Crucible */

/** A robot was destroyed (killBot): an enemy colony's near a Crucible goes into it. (And a word when it's a special unit itself.) */
function contFell(v) {
  const C = S.contingency;
  if (!C || !C.cs || BOTS[v.type].wild || v.owner < 0) return;
  if (BOTS[v.type].special) postMsg(v.owner, `Your ${BOTS[v.type].name} is lost. ${contSp(v.owner)[CSP.built] < CONT_UNIT.most ? 'The Bot Foundry can build one more this battle.' : `That was the last of the ${CONT_UNIT.most}.`}`, Math.floor(v.x), Math.floor(v.y), 'warn');
  const X = CONT_UNITS.crucible;
  for (let p = 0; p < C.cs.length; p++) {
    if (C.cs[p] !== X.cs || !foes(p, v.owner)) continue;
    const u = contUnitLive(p, 'crucible');
    if (!u || u.inside || dist2(u.x, u.y, v.x, v.y) > X.r * X.r || contSp(p)[CSP.cast] >= X.max) continue;
    contSp(p)[CSP.melted]++;
    addFx('meltin', v.x, v.y, { x2: u.x, y2: u.y, life: 0.9 });
  }
}
/** Crucible u: enough melted, it pours, and a new warbot walks off the mold. */
function crucibleWork(u) {
  const X = CONT_UNITS.crucible, n = contSp(u.owner), q = u.sp;
  if (q.pour) {
    if (S.time < q.pour) return;
    q.pour = 0;
    const l = contLandAt(u.owner, u.x, u.y, 1, 3);
    if (l.length) { contJoin(u, l); n[CSP.cast]++; if (isMe(u.owner)) sfx('complete', u.x, u.y); addFx('ring', u.x, u.y, { color: PLAYER_COLORS[u.owner], r: 1.2 }); }
    return;
  }
  if (n[CSP.melted] < X.per || n[CSP.cast] >= X.max) return;
  n[CSP.melted] -= X.per;
  q.pour = Math.round((S.time + X.pour) * 1000) / 1000;
}

/* ------------------------------------------------------------------ VIRIDIAN: the Rainmaker */

/** Can a jet of seat p's knock robot v over? Not a Bulwark, nor those behind one with its shield up, nor what's too heavy, up in the air or down already. */
function contWettable(p, v, B) {
  const bt = BOTS[v.type];
  if (v.dead || v.inside || v.toss || v.asr || v.trr || v.tcr || v.tnI || !foes(v.owner, p) || !(isArmy(v) || bt.wild) || bt.special || bt.shield || bt.behemoth || bt.smash || bt.sea || bt.craft || bt.air || aloft(v) || v.ferryWait || v.deck || v.ride >= 0) return false;
  const r2 = CONT_UNITS.rainmaker.lee * CONT_UNITS.rainmaker.lee;
  return !B.some((w) => w.owner === v.owner && dist2(w.x, w.y, v.x, v.y) <= r2);
}
/** Rainmaker u: every so often a jet, at the nearest gun in reach that's still working, else at the thickest knot of enemy robots. */
function rainmakerWork(u) {
  const X = CONT_UNITS.rainmaker, q = u.sp;
  for (const k of ['gun', 'gun2']) { const g = q[k] ? getE(q[k]) : null; if (g && shorted(g)) g.status = 'Disabled by a Rainmaker for a few seconds'; else q[k] = 0; }
  if (S.time < q.at) return;
  let g = null, gd = X.reach;
  for (const b of S.buildings) {
    if (b.dead || !b.built || !foes(b.owner, u.owner) || b.owner < 0 || !CONT_WET_GUNS.includes(b.type) || (b.shortT || 0) > S.time + 0.5) continue;
    if (BDEFS[b.type].bunker && !b.garrison.length) continue; // (an empty Bunker: nobody in it to quiet)
    const d = footDist(b, u.x, u.y);
    if (d <= gd) { gd = d; g = b; }
  }
  if (g) {
    g.shortT = Math.round((S.time + X.soak) * 1000) / 1000;
    if (BDEFS[g.type].bunker || BDEFS[g.type].keep) g.gcd = Math.max(g.gcd || 0, X.soak); // (its gun slots too)
    if (q.gun !== g.id) { q.gun2 = q.gun || 0; q.gun = g.id; } // (two can be out at once)
    contJet(u, g.x + 0.5, g.y + 0.5);
    return;
  }
  const B = S.bots.filter((w) => !w.dead && !w.inside && BOTS[w.type].shield && w.sh > 0), F = S.bots.filter((v) => contWettable(u.owner, v, B)), s2 = X.splash * X.splash;
  let best = null, bn = 0;
  for (const v of F) {
    const d2 = dist2(v.x, v.y, u.x, u.y);
    if (d2 > X.reach * X.reach) continue;
    let n = 0;
    for (const w of F) if (dist2(w.x, w.y, v.x, v.y) <= s2) n++;
    n -= Math.sqrt(d2) * 0.01;
    if (n > bn) { bn = n; best = v; }
  }
  if (!best) return;
  const bx = best.x, by = best.y, d = dist(u.x, u.y, bx, by) || 1, dx = (bx - u.x) / d, dy = (by - u.y) / d;
  const hit = F.filter((v) => dist2(v.x, v.y, bx, by) <= s2).sort((a, b) => dist2(a.x, a.y, bx, by) - dist2(b.x, b.y, bx, by) || a.id - b.id).slice(0, X.most);
  for (const v of hit) contToss(v, dx, dy, X.toss);
  contJet(u, bx, by);
}
/** The jet itself: its clock, its look and sound. */
function contJet(u, x, y) {
  u.sp.at = Math.round((S.time + CONT_UNITS.rainmaker.every) * 1000) / 1000;
  u.sp.aim = datan2(y - u.y, x - u.x);
  addFx('rainjet', u.x, u.y, { x2: x, y2: y, life: 0.7 });
  addFx('puddle', x, y, { life: 7, r: 1, seed: hash2(u.id, S.tick, 41) });
  sfx('jet', x, y);
}
/** Robot v thrown up to `len` tiles along (dx, dy), as far as it could have walked that way; it drops its fight and its path. */
function contToss(v, dx, dy, len) {
  let x = v.x, y = v.y;
  for (let s = 0.25; s <= len + 1e-9; s += 0.25) { const nx = v.x + dx * s, ny = v.y + dy * s; if (!contStand(nx, ny) || !clearLine(v.x, v.y, nx, ny)) break; x = nx; y = ny; } // (never into a building's tile: it would walk off on the far side)
  v.toss = [v.x, v.y, x, y, S.time];
  v.path = null; v.fight = 0; v.vel = 0;
  if (v.rc) { v.rc = 0; v.rcTo = 0; } // (a Railgunner's charge is lost)
}
/** Robot u is over from a jet (js/sim.js: nothing else moves it, and it does nothing): on its way through the air, then on its back a while. */
function contTossed(u) {
  const X = CONT_UNITS.rainmaker, [x0, y0, x1, y1, t0] = u.toss, k = Math.min(1, (S.time - t0) / X.fly);
  if (S.time - t0 <= X.fly + 2 * SIM_STEP) { u.x = x0 + (x1 - x0) * k; u.y = y0 + (y1 - y0) * k; } // (then it lies where it fell, or where it has been taken: aboard a Ferry, say)
  u.cd = Math.max(u.cd || 0, X.dry);
  if (S.time - t0 >= X.fly + X.down) delete u.toss;
}

/* ------------------------------------------------------------------ TYRIAN: the Landing Beacon */

/** Landing Beacon u: every so often it calls a few warbots down where it stands. */
function beaconWork(u) {
  const X = CONT_UNITS.landbeacon, n = contSp(u.owner), q = u.sp;
  if (S.time < q.at || n[CSP.calls] >= X.calls) return;
  q.at = Math.round((S.time + X.every) * 1000) / 1000;
  n[CSP.calls]++;
  contCall(u.owner, X.bots);
}
/** Seat p's Beacon calls k warbots down where it stands now, to land in a while (contUnitsTick). False with no Beacon in the field. */
function contCall(p, k) {
  const C = S.contingency, X = CONT_UNITS.landbeacon, u = C && contUnitOf(p) === 'landbeacon' ? contUnitLive(p) : null;
  if (!u || u.inside) return false;
  // (never on top of an enemy Command Base: back along the line from it, to X.off tiles)
  let x = u.x, y = u.y;
  for (const Q of S.players) {
    const E = !Q.absent && !Q.out && foes(Q.id, p) ? getE(Q.lander) : null;
    if (!E || E.dead) continue;
    const ex = E.x + 0.5, ey = E.y + 0.5, d = dist(x, y, ex, ey);
    if (d < X.off) { const f = X.off / (d || 1); x = ex + (x - ex) * f; y = ey + (y - ey) * f; }
  }
  if (!contStand(x, y) || S.zone[tIdx(Math.floor(x), Math.floor(y))] !== botZone(u)) { x = u.x; y = u.y; }
  (C.calls || (C.calls = [])).push([p, Math.round((S.time + X.warn) * 1000) / 1000, x, y, k]);
  if (isMe(p)) sfx('order');
  return true;
}
/** Up to `most` warbots of seat p's down on open ground they can walk off, within `reach` tiles of (x, y). Those that are. */
function contLandAt(p, x, y, most, reach) {
  const i = Math.floor(x), j = Math.floor(y), z = inMap(i, j) ? S.zone[tIdx(i, j)] : -1;
  const l = [];
  for (let r = 0; r <= reach && l.length < most; r++) for (let b = j - r; b <= j + r && l.length < most; b++) for (let a = i - r; a <= i + r && l.length < most; a++) {
    if (Math.max(Math.abs(a - i), Math.abs(b - j)) !== r || !inMap(a, b)) continue;
    const t = tIdx(a, b);
    if (S.terrain[t] !== T_GROUND || S.bAt[t] || !walkable(t) || S.zone[t] !== z) continue;
    l.push(addBot(p, 'warbot', a, b));
  }
  return l;
}
/**
 * New warbots l beside special unit u take up its band's order (the same flag, the same target), so they don't walk home from
 * the front. With no such order there, or on an Army Group's flag, a person's get a flag of their own where they stand; with
 * nobody out and the unit at home they go in as any new warbot does, and a computer sends its own.
 */
function contJoin(u, l) {
  const band = contUnitBand(u), at = l[0], t = band.map((v) => v.task).find((q) => q && (q.type === 'attack' || q.type === 'hold')), r = t && t.type === 'hold' ? rallyById(t.rally) : null;
  if (!at) return;
  if (t && t.type === 'attack') for (const v of l) v.task = { type: 'attack', target: t.target };
  else if (r && !r.grp) { let k = rallyMembers(r.id).length; for (const v of l) v.task = { type: 'hold', rally: r.id, slot: k++ }; }
  else if (!S.players[u.owner].ai && (band.length || (u.task && (u.task.type === 'stand' || u.task.type === 'hold')))) orderMove(u.owner, l.map((v) => v.id), Math.floor(at.x), Math.floor(at.y));
}

/* ------------------------------------------------------------------ once a second (contBattleCheck) */

/** n warbots, in words. */
function contBots(n) { return `${n} warbot${n === 1 ? '' : 's'}`; }
/** The landings on their way, orders for a unit that can't be built (any more) dropped, and the computers' own units. */
function contUnitsTick() {
  const C = S.contingency;
  if (!C.cs) return;
  for (const b of S.buildings) {
    if (b.dead || b.type !== 'foundry' || !b.orders) continue;
    for (const k of CONT_UNIT_KEYS) if (b.orders[k]) { if (!contMayBuild(b.owner, k)) delete b.orders[k]; else if (b.orders[k] > 1) b.orders[k] = 1; }
    if (!hasOrders(b)) delete b.orders;
  }
  for (const u of S.bots) if (u.grp && !u.dead && BOTS[u.type].special) { // (nobody else left in an Army Group with a commander, or on its way at the enemy: it would be sent in alone)
    const g = agById(u.grp);
    if (g && (cmdOn(g) || ['attack', 'raid', 'patrol'].includes(g.ord.k)) && agMembers(g).every((v) => BOTS[v.type].special)) { cancelTask(u); u.path = null; delete u.grp; delete u.grpNew; delete u.grpGo; }
  }
  for (const c of (C.calls || []).slice()) {
    if (S.time < c[1]) continue;
    C.calls.splice(C.calls.indexOf(c), 1);
    const [p, , x, y, k] = c, P = S.players[p], L = P && !P.out && getE(P.lander);
    if (!L || L.dead) continue;
    // (the Beacon lost meanwhile: they come down at the base after all)
    const u = contUnitLive(p, 'landbeacon'), l = u ? contLandAt(p, x, y, k, CONT_UNITS.landbeacon.reach) : [], n = l.length;
    if (n) contJoin(u, l);
    for (let a = n; a < k; a++) enterBuilding(addBot(p, 'warbot', L.x, L.y), L);
    if (n) addFx('ring', x, y, { color: PLAYER_COLORS[p], r: 3 });
    postMsg(p, n ? `${contBots(n)} landed at the Landing Beacon.` : `The Landing Beacon is lost, so ${contBots(k)} landed at your base.`, n ? Math.floor(x) : L.x, n ? Math.floor(y) : L.y, n ? 'good' : 'warn');
  }
  for (let p = 0; p < C.cs.length; p++) if (S.players[p] && S.players[p].ai && !S.players[p].out && !S.players[p].absent) contAiUnit(p);
}
/** Computer seat p's special unit: ordered at its Bot Foundry once it has an army to go with it; and Bulwarks against a Rainmaker. */
function contAiUnit(p) {
  const k = contUnitOf(p), at = CONT_AI_UNIT;
  if (S.time < at.from || Math.round(S.time) % at.every !== (p * 7) % at.every) return;
  const F = S.buildings.filter((b) => !b.dead && b.built && b.owner === p && b.type === 'foundry' && !b.paused);
  if (!F.length) return;
  const n = {};
  for (const u of S.bots) if (!u.dead && u.owner === p) n[u.type] = (n[u.type] || 0) + 1;
  const ask = (t, most) => { const o = F[0].orders || (F[0].orders = {}); if (!(o[t] > 0) && (n[t] || 0) < most && !F.some((b) => b.orders && b.orders[t] > 0)) o[t] = 1; };
  if (k && contMayBuild(p, k) && (n.warbot || 0) >= at.army && botCount(p) < botCap(p)) ask(k, 1);
  if (S.bots.some((u) => !u.dead && u.type === 'rainmaker' && foes(u.owner, p)) && !botBanned(p, 'bulwark')) ask('bulwark', at.bulwarks);
}
const CONT_AI_UNIT = { from: 150, every: 20, army: 5, bulwarks: 2 };

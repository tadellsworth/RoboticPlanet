'use strict';
/*
 * The Gray Sound's submarines (the map's own rules are in js/ocean.js; their look and panels in js/ocean-subs-ui.js).
 * They take the place of planes: a Sub Pen (BDEFS.subpen) builds them and is home to two, and they go straight over
 * trenches, Walls and rock. They are spacecraft underneath (BOTS craft: js/sim.js, "spacecraft"): the same way of casting
 * off, sailing, setting down, refuelling and mending, and the same jobs. What is theirs alone is here:
 *   - the Cargo Sub (BOTS.cargosub: what a Shuttle does, without the towing) and the Troop Sub (BOTS.troopsub: a Dropship's
 *     work) set down on open floor only, never in a sea cave or under a dome (seaNoLand);
 *   - the Pike (BOTS.pike), the attack sub: it takes a Gunship's orders, and fires torpedoes (SUB.pike) it has to go home
 *     to load;
 *   - torpedoes (S.sea.tp): they travel, and follow what they were fired at. Whole glass takes the ones fired at anything
 *     under it, the rock of a sea cave lets none in, and none can finish off a flooded factory;
 *   - the Torpedo Turret (BDEFS.torpturret), the answer to them all;
 *   - engines off (u.quiet): a sub hangs where it is, burns nothing and can't fire, and after SUB.hush seconds no gun or
 *     enemy sub that isn't right beside it knows where it is (subHeard). People still see it.
 */

/**
 * The submarines' numbers. `burn`: Fuel in the tank (0-100) used a second under way. `hush`: seconds with the engines off
 * until guns and enemy subs lose it, but for those within `near` tiles. `guard`: a Pike in its pen goes out after an enemy
 * sub this many tiles from it. `apart`: Pikes of a side sent to one spot hold this many tiles from each other.
 * `pike`: `tubes` torpedoes, one Ammo and `load` seconds each to load in the pen; it fires one every `reload` s at what is
 * within `range` tiles, hanging `hold` tiles off it. What one does: `dome` to whole glass, `sub` to a submarine, `bld` to
 * a building, `bot` to a robot, `scar` to the floor (the reach of its scar: War scars). A torpedo does `run` tiles a second.
 * `turret`: `dmg` to a submarine, one every `reload` s, `shots` an Ammo; it turns at `turn` radians a second.
 */
const SUB = {
  burn: 0.8, hush: 5, near: 2, guard: 8, apart: 1.6,
  pike: { tubes: 6, load: 20 / 6, range: 4.5, hold: 3.3, reload: 2.1, run: 6, dome: 12, sub: 9, bld: 9, bot: 5, scar: 0.4 },
  turret: { dmg: 7, reload: 4.8, shots: 3, run: 7, turn: 4 },
};

/** The sea's own changing state (S.sea; S.ocean itself never changes): the torpedoes on their way (`tp`), and the squid (`sq`: js/ocean-squid.js). */
function seaState() { return S.sea || (S.sea = { tp: [] }); }

/* ------------------------------------------------------------------ where they go, and who hears them */

/** Can no sub set down on tile t: in a sea cave or its rock, under whole glass or on a dome's wall, on a bridge, a vent or hiding kelp? (craftLandable asks.) */
function seaNoLand(t) { const w = seaWall(t); return !!S.cave[t] || !!seaAt(t) || (!!w && (seaDome(t) !== w || (!!w.gl && w.gl.up))); }
/** Is sub v heard at (x, y): with its engines on, or off for no more than SUB.hush seconds, or right beside it? Guns and enemy subs ask. */
function subHeard(v, x, y) { return !v.quiet || S.time - v.quiet <= SUB.hush || dist2(v.x, v.y, x, y) <= SUB.near * SUB.near; }
/** Is u under way (off the floor)? */
function subUp(u) { const d = BOTS[u.type]; return !!d && !!d.sub && (u.alt || 0) > 0.3; }

/** Turn the engines of player p's subs `ids` off (`off`), or on again. How many took it: only one under way can, and none the squid has. */
function subQuiet(p, ids, off) {
  let n = 0;
  for (const id of ids) {
    const u = getE(id);
    if (!u || u.dead || u.owner !== p || !BOTS[u.type].sub || !u.sf) continue;
    if (!off) { if (u.quiet) { u.quiet = 0; n++; } continue; }
    if (u.quiet || (u.sf.ph !== 'go' && u.sf.ph !== 'hold') || squidHas(u)) continue;
    u.quiet = S.time; n++;
  }
  return n;
}

/** Each tick, for a submarine (updateCraft): true when that is all it does this tick. */
function subTick(u, dt) {
  if (squidHas(u)) return true; // (in the squid's arms: squidTick)
  if (u.quiet) { // (engines off: it runs on a little and hangs there, or goes with a current)
    u.vel = Math.max(0, (u.vel || 0) - BOTS[u.type].brake * 0.6 * dt);
    const s = u.vel * dt;
    if (S.reef && s > 0 && reefAt(u.x + dcos(u.face || 0) * (s + 0.3), u.y + dsin(u.face || 0) * (s + 0.3)) && !reefOver()) u.vel = 0; // (it stops short of coral)
    else if (s > 0) { u.x = clamp(u.x + dcos(u.face || 0) * s, 0.5, S.W - 0.5); u.y = clamp(u.y + dsin(u.face || 0) * s, 0.5, S.H - 0.5); u.moved = 1; }
    if (S.ocean) seaDrift(u, dt);
    return true;
  }
  if (!BOTS[u.type].gunship) return false;
  pikeTick(u, dt);
  return true;
}

/* ------------------------------------------------------------------ torpedoes */

/** Why a Pike's torpedoes can do nothing to e, an enemy's building or robot ('' if they can). */
function torpWhy(e) {
  if (S.stilt) return stiltTorpWhy(e); // (Stormhold: ships, and decks' legs)
  const i = e.ent === 'b' ? e.x : Math.floor(e.x), j = e.ent === 'b' ? e.y : Math.floor(e.y), t = inMap(i, j) ? tIdx(i, j) : -1;
  if (t >= 0 && S.cave[t] === 1 && !subUp(e)) return 'Torpedoes can\'t reach into a sea cave. Send robots in.';
  if (e.ent !== 'b') return subUp(e) || !seaMiss(e) ? '' : seaMissWhy(e);
  if (seaGlass(t)) return '';
  if (e.sunk) return 'It\'s flooded: torpedoes can\'t finish it off. Send robots in.';
  if (captureOnly(e) && e.armor <= missileFloor(e) + 0.01) return `Torpedoes can do no more to a ${BDEFS[e.type].name}: send warbots in to take it.`;
  return BDEFS[e.type].wild ? 'Torpedoes can\'t reach that.' : '';
}

/** Where a torpedo fired from (x, y) at e goes in, and how far that is: the near side of the whole glass over a building, else its edge. { x, y, d, cx, cy, r }: (cx, cy) and r, the middle and half-width of what it hits. */
function torpAim(e, x, y) {
  if (e.ent !== 'b') return { x: e.x, y: e.y, d: dist(e.x, e.y, x, y), cx: e.x, cy: e.y, r: 0 };
  const D = seaOver(e), c = D ? { x: D.x + 0.5, y: D.y + 0.5 } : bCentre(e), L = dist(c.x, c.y, x, y);
  const r = D ? seaRing(D).r + 0.3 : Math.max(0, L - footDist(e, x, y)), k = L > 0.01 ? Math.min(1, r / L) : 0;
  return { x: D ? c.x + (x - c.x) * k : c.x, y: D ? c.y + (y - c.y) * k : c.y, d: Math.max(0, L - r), cx: c.x, cy: c.y, r };
}

/** `owner` fires a torpedo from (x, y) at e: kind 1 a Pike's, 2 a Torpedo Turret's. */
function torpFire(kind, owner, from, x, y, e) {
  const a = torpAim(e, x, y), run = kind === 2 ? SUB.turret.run : SUB.pike.run;
  seaState().tp.push({ k: kind, o: owner, from: from.id, tgt: e.id, t: 0, dur: Math.max(0.15, dist(x, y, a.x, a.y) / run), x0: x, y0: y, x1: a.x, y1: a.y });
  if (isMe(owner) || isMe(e.owner)) sfx('torpfire', x, y);
}

/** Each tick (simStep): the torpedoes run on, after what they were fired at, and go off when they get there. */
function torpTick(dt) {
  const L = S.sea ? S.sea.tp : null;
  if (!L || !L.length) return;
  for (const m of L) {
    const e = getE(m.tgt);
    if (e && !e.dead && e.ent !== 'b' && !e.inside) { m.x1 = e.x; m.y1 = e.y; }
    m.t += dt;
    if (m.t >= m.dur) torpHit(m, e);
  }
  S.sea.tp = S.sea.tp.filter((m) => m.t < m.dur);
}

/** Torpedo m goes off on the floor: a shell hole and a small scorch, and what lives there dies (War scars). Not over a trench or on a dome. */
function torpScar(m) { const i = Math.floor(m.x1), j = Math.floor(m.y1); if (inMap(i, j) && !seaDome(tIdx(i, j))) scarBlast(m.x1, m.y1, SUB.pike.scar, { ice: false }); }

/** Torpedo m has got where it was going: at e, if that is still there to hit. */
function torpHit(m, e) {
  if (S.stilt) { stiltTorp(m, e); return; }
  if (m.k === 5) { reefTorp(m); return; } // (fired at coral on purpose: The Sunlit Reef)
  if (m.k > 2) { iceTorp(m); return; } // (fired at the ice on purpose: Under the Ice)
  addFx('torphit', m.x1, m.y1, { life: 0.9, seed: (m.x1 * 7.1 + m.y1 * 3.3) % 1 });
  sfx('torphit', m.x1, m.y1);
  if (m.tgt < 0) { squidHit(m.tgt, m.k === 2 ? SUB.turret.dmg : SUB.pike.sub); return; }
  if (S.ice) iceBlast(m.x1, m.y1, SUB.pike.scar, m.o);
  if (S.reef) reefBlast(m.x1, m.y1, SUB.pike.scar);
  if (!e || e.dead || e.owner < 0 || !foes(e.owner, m.o) || e.inside || (e.ent !== 'b' && (e.dropping || e.under))) { torpScar(m); return; } // (nothing left to hit: into the floor)
  const P = SUB.pike;
  if (e.ent !== 'b' && BOTS[e.type].sub) { craftHit(e, m.k === 2 ? SUB.turret.dmg : P.sub, m.o, m.x0, m.y0); return; }
  if (torpWhy(e)) return;
  torpScar(m);
  if (e.ent !== 'b') { if (seaApart(m.x0, m.y0, e.x, e.y)) damageBot(e, P.bot); else damageBot(e, P.bot, m.x0, m.y0); return; } // (fired from over a dome: from above the glass, not through it)
  const D = seaOver(e);
  if (D) seaHurt(D, P.dome, m.o); else laserHit(e, P.bld, m.o);
  (D || e).torpHit = S.time; // (a rival's army doesn't come home for these: js/ai.js)
}

/* ------------------------------------------------------------------ Cargo and Troop Subs */

const SUB_FAR = 15, SUB_BAND = 8;
/** Are robots `vs` all out in the field, further than SUB_FAR tiles from pen b? A Troop Sub goes to fetch them, then: every floor of this map joins up, so they could walk, right across it. */
function subFar(b, vs) { return vs.length > 0 && vs.every((v) => !v.inside && isArmy(v) && dist2(v.x, v.y, b.x + 1, b.y + 1) > SUB_FAR * SUB_FAR); }
/** Of robots `vs`, the ones a Troop Sub at pen b fetches in one trip (orderFetch): far from it, and close to the nearest of them. */
function subFetch(b, vs) {
  let lead = null, bd = SUB_FAR * SUB_FAR;
  const far = vs.filter((v) => dist2(v.x, v.y, b.x + 1, b.y + 1) > SUB_FAR * SUB_FAR);
  for (const v of far) { const d = dist2(v.x, v.y, b.x + 1, b.y + 1); if (!lead || d < bd) { bd = d; lead = v; } }
  return far.filter((v) => dist2(v.x, v.y, lead.x, lead.y) <= SUB_BAND * SUB_BAND);
}
/** Player p's selection `us`, one of p's Sub Pens clicked: with nothing but submarines in it, those under way go home (spaceCommand). Null: not that order. */
function subsHome(p, us, b) {
  if (!b || b.dead || b.owner !== p || !BDEFS[b.type].pad || !us.length || us.some((u) => !BOTS[u.type].sub)) return null;
  const n = us.filter((u) => (u.sf || u.mission || u.task) && recallCraft(u)).length;
  return { kind: 'craft', n, guns: 0, squad: 0, caps: 0, home: n, why: n ? '' : 'It is already in a Sub Pen, or on its way to one.' };
}
/** Cargo or Troop Sub u, under way, turns back for its pen with what it carries (recallCraft): the squad climbs out there, supplies go back into it, a Drop Outpost's kit into storage. */
function subBack(u) {
  const M = u.mission;
  if (!BOTS[u.type].sub || !u.sf) return false;
  if (!M || M.phase === 'back' || M.done) { if (!u.quiet || squidHas(u)) return false; u.quiet = 0; craftHome(u); return true; } // (on its way home already, hanging there with its engines off: it goes on)
  if (M.kind === 'supply') { const c = getE(M.to); if (c) for (const g in u.cargo || {}) bump(c.inc, g, -u.cargo[g]); }
  if (M.kind === 'fetch' && M.flag) { S.rallies = S.rallies.filter((q) => q.id !== M.flag); for (const v of S.bots) if (!v.dead && v.task && v.task.rally === M.flag) v.task = null; M.flag = 0; } // (robots coming to it stand down)
  if (M.kind === 'outpost') { refundRoad(u.owner, BDEFS.dropost.cost, Math.floor(u.x), Math.floor(u.y)); u.mission = null; } else M.phase = 'back';
  u.quiet = 0;
  craftHome(u);
  return true;
}

/* ------------------------------------------------------------------ the Pike */

/** Can Pike u, with no pen to go in, carry out the order it has? (Its last torpedoes, before it is stuck where it is.) */
function subFit(u) { return !!u.task && u.torp > 0 && u.bat >= SPACE.low && u.hp >= u.maxHp * SPACE.hurt; }

/** Has Pike u all it needs to go out again: Fuel, a sound hull, and its torpedoes (all of them, or what there is when its pen has no Ammo)? */
function pikeReady(u, pen) {
  const n = u.torp || 0;
  return u.bat >= SPACE.low + 20 && u.hp >= u.maxHp * Math.min(1, SPACE.hurt + 0.3) && (n >= SUB.pike.tubes || (n > 0 && !(pen && (pen.stock.ammo || 0) - (pen.res.ammo || 0) >= 1)));
}

/** What Pike u, holding a spot with nothing particular to do, fires at: enemy subs it hears, then buildings and domes, then robots. Null for nothing. */
function pikePick(u, still) {
  const R = SUB.pike.range;
  let best = null, bs = Infinity;
  for (const v of S.bots) {
    if (v.dead || v.owner < 0 || !foes(v.owner, u.owner) || v.inside || v.dropping || v.under) continue;
    const sub = !!BOTS[v.type].sub, d = dist2(v.x, v.y, u.x, u.y);
    if (d > R * R || (!sub && !still) || (sub && !subHeard(v, u.x, u.y)) || (!sub && torpWhy(v)) || (S.reef && !reefClear(u.x, u.y, v.x, v.y))) continue;
    const s = d + (sub ? 0 : 200);
    if (s < bs) { bs = s; best = v; }
  }
  if (!still || (best && BOTS[best.type].sub)) return best;
  for (const b of S.buildings) {
    if (b.dead || b.owner < 0 || !foes(b.owner, u.owner) || dist2(b.x, b.y, u.x, u.y) > 144) continue;
    const a = torpAim(b, u.x, u.y);
    if (a.d > R || torpWhy(b) || (S.reef && !reefClear(u.x, u.y, a.x, a.y))) continue;
    const s = a.d * a.d + 100;
    if (s < bs) { bs = s; best = b; }
  }
  return best;
}

/** Pike u, on its way with another submarine of its side as good as on top of it (one with a lower id): it slides off to that one's side, so two sent together go abreast. */
function pikeAbreast(u, dt) {
  const on = (o) => !o.dead && !!o.sf && (o.sf.ph === 'go' || o.sf.ph === 'up'), v = on(u) ? S.bots.find((o) => o.id < u.id && o.owner === u.owner && BOTS[o.type].sub && on(o) && dist2(o.x, o.y, u.x, u.y) < sq(SUB.apart * 0.8)) : null;
  if (!v) return;
  const sx = -dsin(u.face || 0), sy = dcos(u.face || 0), c = sx * (u.x - v.x) + sy * (u.y - v.y), k = (Math.abs(c) > 0.05 ? Math.sign(c) : u.id % 2 ? 1 : -1) * 0.8 * dt;
  if (S.reef && reefAt(u.x + sx * k * 8, u.y + sy * k * 8) && !reefOver()) return; // (not onto coral)
  u.x = clamp(u.x + sx * k, 0.5, S.W - 0.5); u.y = clamp(u.y + sy * k, 0.5, S.H - 0.5);
}
/** Pike u is to hold a spot (its order T) where another of its side, with a lower id, holds already: one beside it. */
function pikeApart(u, T) {
  const v = S.bots.find((o) => o.id < u.id && !o.dead && o.owner === u.owner && o.type === u.type && o.sf && o.task && o.task.type === 'hold' && dist2(o.task.x, o.task.y, T.x, T.y) < sq(SUB.apart * 0.9));
  if (!v) return;
  const a = wrapAngle(u.id * 2.4 + S.tick * 0.1);
  if (S.reef && !reefAt(T.x, T.y) && reefAt(v.task.x + dcos(a) * SUB.apart, v.task.y + dsin(a) * SUB.apart)) return; // (not onto coral: another way next time)
  T.x = clamp(v.task.x + dcos(a) * SUB.apart, 0.5, S.W - 0.5); T.y = clamp(v.task.y + dsin(a) * SUB.apart, 0.5, S.H - 0.5);
}

/** Each tick, for a Pike: in its pen (loading, or out after a sub that comes near), on its order, or on its way home to load. As a Gunship (updateGunship). */
function pikeTick(u, dt) {
  const K = SUB.pike, base = craftPad(u);
  u.cd = (u.cd || 0) - dt;
  if (u.task && u.task.type !== 'attack' && u.task.type !== 'hunt' && u.task.type !== 'hold' && !(S.ice && u.task.type === 'ice') && !(S.reef && u.task.type === 'reef') && !(S.stilt && u.task.type === 'nlegs')) u.task = null; // (nothing else is an order it can carry out)
  if (u.torp === undefined) u.torp = K.tubes; // (new from the yard: loaded)
  if (!u.sf) {
    if (!base || u.inside !== base.id) {
      if (!u.inside && subFit(u)) { u.rl = 0; craftLaunch(u, u.x, u.y, false); return; } // (its pen was wrecked round it, and it was given an order)
      if (S.tick % 30 === u.id % 30) { const b = freePad(u); if (b) { u.home = b.id; if (u.inside === b.id) parkCraft(u, b); else { exitBuilding(u); u.sf = { ph: (u.alt || 0) > 0 ? 'go' : 'up', tx: b.x + 1, ty: b.y + 1, land: true, pad: b.id }; } } }
      return;
    }
    if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + SPACE.mend * dt);
    if (u.bat < 100 - SPACE.fill + 1 && S.tick % 15 === u.id % 15) fuelCraft(u, base, 100 - SPACE.fill + 1);
    if (u.torp < K.tubes) {
      u.ldT = (u.ldT || 0) + dt;
      if (u.ldT >= K.load) {
        if ((base.stock.ammo || 0) - (base.res.ammo || 0) >= 1) { bump(base.stock, 'ammo', -1); usedGood(u.owner, 'ammo', 1); u.torp++; u.ldT = 0; } else u.ldT = K.load;
      }
    } else u.ldT = 0;
    if (!pikeReady(u, base)) return;
    u.rl = 0;
    if (!u.task && warOn() && S.tick % 15 === u.id % 15) { // (on guard: an enemy sub near its pen)
      let foe = null, fd = SUB.guard * SUB.guard;
      for (const v of S.bots) {
        if (v.dead || v.owner < 0 || !foes(v.owner, u.owner) || v.inside || !BOTS[v.type].sub || !subHeard(v, base.x + 1, base.y + 1)) continue;
        const d = dist2(v.x, v.y, base.x + 1, base.y + 1);
        if (d < fd) { fd = d; foe = v; }
      }
      if (foe) u.task = { type: 'hunt', target: foe.id, guard: 1 };
    }
    if (u.task) craftLaunch(u, u.x, u.y, false);
    return;
  }
  if (u.sf.ph === 'ground') { // (no pen had room for it: down on the floor)
    if (!subFit(u)) { if (S.tick % 30 === u.id % 30 && freePad(u)) craftHome(u); return; }
    u.rl = 0; u.sf.ph = 'up';
  }
  // Out of torpedoes, low on Fuel or holed: home, whatever it was sent to do (an order given on the way it carries out once it's loaded).
  if (!u.rl && (u.torp <= 0 || u.bat < SPACE.low || u.hp < u.maxHp * SPACE.hurt)) {
    u.rl = 1;
    if (u.task && isMe(u.owner) && S.time - (u.lowMsg ?? -99) > 30) { u.lowMsg = S.time; postMsg(u.owner, `A Pike is heading home to ${u.torp <= 0 ? 'load torpedoes' : u.bat < SPACE.low ? 'refuel' : 'repair'}.`, Math.floor(u.x), Math.floor(u.y), 'info'); }
    u.task = null;
  }
  let goal = u.rl ? null : gunshipGoal(u);
  if (goal && (torpWhy(goal) || (goal.ent !== 'b' && BOTS[goal.type].sub && !subHeard(goal, u.x, u.y)))) goal = null;
  if (goal && u.task.guard && base && dist2(u.x, u.y, base.x + 1, base.y + 1) > sq(SUB.guard * 1.5)) goal = null; // (on guard: no further than this from its pen)
  const was = u.task;
  if (!u.rl && was && (was.type === 'attack' || was.type === 'hunt') && !goal) { // (done with, or lost: the next building close by, else it hangs where it is; one on guard goes back in)
    let nb = null, nd = 6;
    if (was.type === 'attack') for (const b of S.buildings) {
      if (b.dead || b.owner < 0 || !foes(b.owner, u.owner) || dist2(b.x, b.y, u.x, u.y) > 144 || torpWhy(b)) continue;
      const d = torpAim(b, u.x, u.y).d;
      if (d < nd) { nd = d; nb = b; }
    }
    u.task = nb ? { type: 'attack', target: nb.id } : was.guard ? null : { type: 'hold', x: u.x, y: u.y };
    goal = nb;
  }
  let T = u.rl ? null : u.task;
  if (T && T.type === 'nlegs' ? !stiltPike(u, T) : T && T.type === 'ice' ? !icePike(u, T) : T && T.type === 'reef' && !reefPike(u, T)) T = u.task = { type: 'hold', x: u.x, y: u.y }; // (down, or through: it hangs where it is)
  if (!T) { if (!u.sf.land || !u.sf.pad) craftHome(u); }
  else if (T.type === 'hold') { if (S.tick % 15 === u.id % 15) pikeApart(u, T); u.sf.tx = T.x; u.sf.ty = T.y; u.sf.land = false; u.sf.pad = 0; if (u.sf.ph === 'down') u.sf.ph = 'up'; }
  else if (goal) {
    // Up to SUB.pike.hold off it, on the side it comes from; each a little apart, so a raid fans out.
    const a = torpAim(goal, u.x, u.y), keep = K.hold + a.r;
    if (S.reef && goal.ent === 'b') reefStation(u, goal, T, a);
    if (goal.ent === 'b' && T.a === undefined) T.a = wrapAngle(datan2(u.y - a.cy, u.x - a.cx) + ((u.id % 5) - 2) * 0.13);
    if (a.d > K.hold + 0.4 || a.d < K.hold - 1.2) {
      const b = goal.ent === 'b' ? T.a : datan2(u.y - a.cy, u.x - a.cx);
      u.sf.tx = a.cx + dcos(b) * keep; u.sf.ty = a.cy + dsin(b) * keep;
      if (u.sf.ph === 'hold') u.sf.ph = 'go';
    }
    u.sf.land = false; u.sf.pad = 0;
    if (u.sf.ph === 'down') u.sf.ph = 'up';
  }
  pikeAbreast(u, dt);
  const ev = craftFly(u, dt);
  if (ev === 'down') { const b = u.sf.pad ? getE(u.sf.pad) : null; if (b && !b.dead && b.owner === u.owner && BDEFS[b.type].pad) { parkCraft(u, b); u.ldT = 0; } else u.sf.ph = 'ground'; return; }
  // Fire: at what it was sent at and nothing else; holding a spot, at what is in reach; on its way anywhere, at subs alone.
  const held = reefStuck(u); // (The Sunlit Reef: stuck on the coral, it still fires)
  if (((u.alt || 0) < 0.9 && !held) || !warOn() || u.torp <= 0 || u.rl) return;
  if (T && T.type === 'reef') { reefPikeFire(u, T, dt); return; }
  if (T && T.type === 'ice') { icePikeFire(u, T, dt); return; }
  if (T && T.type === 'nlegs') { stiltPikeFire(u, T, dt); return; }
  const tg = goal || squidFoe(u.owner, u.x, u.y, K.range) || (T && T.type !== 'hold' ? null : pikePick(u, held || (!!T && u.sf.ph === 'hold'))); // (a squid with a sub of its side before anything but its order)
  if (!tg) return;
  const a = torpAim(tg, u.x, u.y);
  if (a.d > K.range || (S.reef && !reefClear(u.x, u.y, a.x, a.y))) return;
  const off = wrapAngle(datan2(a.cy - u.y, a.cx - u.x) - (u.face || 0));
  if (u.sf.ph === 'hold' || held) u.face = wrapAngle((u.face || 0) + clamp(off, -SPACE.turn * dt, SPACE.turn * dt));
  if (u.cd > 0 || Math.abs(off) > 0.5) return; // (its tubes are in its nose)
  u.cd = K.reload;
  u.torp--;
  torpFire(1, u.owner, u, u.x + dcos(u.face) * 0.7, u.y + dsin(u.face) * 0.7, tg);
}

/* ------------------------------------------------------------------ the Torpedo Turret */

/** The enemy submarine a Torpedo Turret of `owner` at (x, y) fires at: one it hears within `range`, Pikes first, then the nearest. */
function torpMark(owner, x, y, range) {
  let best = null, bs = Infinity;
  for (const v of S.bots) {
    if (v.dead || v.owner < 0 || !BOTS[v.type].sub || !foes(v.owner, owner) || v.inside) continue;
    const d = dist2(v.x, v.y, x, y);
    if (d > range * range || !subHeard(v, x, y) || (S.reef && !reefClear(x, y, v.x, v.y))) continue;
    const s = d - (BOTS[v.type].gunship ? 1000 : 0);
    if (s < bs) { bs = s; best = v; }
  }
  return best;
}
/** A Torpedo Turret, each tick (updatePD): it turns to a submarine in reach and fires a torpedo every SUB.turret.reload s, SUB.turret.shots of them an Ammo. */
function torpTurret(b, def, dt) {
  const K = SUB.turret, cx = b.x + 0.5, cy = b.y + 0.5, range = def.range + auraRange(b), f = focusTarget(b, range);
  const good = (v) => !!v && !v.dead && v.ent === 'u' && !!BOTS[v.type].sub && foes(v.owner, b.owner) && !v.inside && dist2(v.x, v.y, cx, cy) <= range * range && subHeard(v, cx, cy) && !(S.reef && !reefClear(cx, cy, v.x, v.y));
  const sq = squidFoe(b.owner, cx, cy, range); // (a squid with a sub of its side comes first)
  let tg = sq || (good(f) ? f : b.tgt ? getE(b.tgt) : null);
  b.scanT = (b.scanT || 0) - dt;
  if (!sq && !good(tg)) tg = null;
  if (!tg && b.scanT <= 0) { b.scanT = 0.25; tg = torpMark(b.owner, cx, cy, range); }
  b.tgt = tg && !sq ? tg.id : 0;
  b.cd = Math.max(0, (b.cd || 0) - dt);
  const n = (b.rounds || 0) + (b.stock.ammo || 0) * K.shots;
  if (!tg) { b.status = n > 0 ? `Listening for submarines (${Math.round(range)} tiles out; ${n} torpedo${n === 1 ? '' : 'es'})` : 'No Ammo: haulers bring it from storage'; return; }
  const want = datan2(tg.y - cy, tg.x - cx), off = wrapAngle(want - (b.aim ?? want));
  b.aim = wrapAngle((b.aim ?? want) + clamp(off, -K.turn * dt, K.turn * dt));
  b.working = true;
  if (n <= 0) { b.status = 'Out of Ammo'; return; }
  if (Math.abs(off) > 0.3) { b.status = 'Turning to a submarine'; return; }
  b.status = sq ? 'Firing at the giant squid' : `Firing at an enemy ${BOTS[tg.type].name}`;
  if (b.cd > 0) return;
  b.cd = K.reload * auraRate(b);
  if (!(b.rounds > 0)) { bump(b.stock, 'ammo', -1); usedGood(b.owner, 'ammo', 1); b.rounds = K.shots; }
  b.rounds--;
  b.flash = S.time;
  torpFire(2, b.owner, b, cx + dcos(b.aim) * 0.5, cy + dsin(b.aim) * 0.5, tg);
}

/* ------------------------------------------------------------------ the Sub Pen, words, saves */

/** What Sub Pen b keeps besides its subs' Fuel (padKeep, into w): the torpedoes of the Pikes based there. */
function subKeep(b, w) {
  const n = S.bots.filter((u) => !u.dead && u.home === b.id && u.type === 'pike').length;
  if (n) w.ammo = (w.ammo || 0) + n * SUB.pike.tubes;
  return w;
}
/** A Sub Pen's status line. */
function subPenSay(b) {
  const L = padCraft(b), here = L.filter((u) => u.inside === b.id).length;
  return L.length ? `Home to ${L.length} submarine${L.length === 1 ? '' : 's'} (${here} in the pen); ${b.stock.fuel || 0} Fuel${L.some((u) => u.type === 'pike') ? ` and ${b.stock.ammo || 0} Ammo` : ''} for them` : 'No submarines yet: order one on its panel';
}

const SEA_WORDS = [
  ['Dropship\'s pad', 'Troop Sub\'s pen'], ['parked on its Launch Pad', 'in its Sub Pen'], ['stalk groves', 'Lantern Kelp'],
  ['open ground on a deck or hulk nobody holds', 'open floor nobody holds'], ['flat, free ground anywhere', 'open floor, not in a sea cave or under a dome'],
  ['Point-Defense Turret', 'Torpedo Turret'], ['Launch Pad', 'Sub Pen'], ['Dropship', 'Troop Sub'], ['Shuttle', 'Cargo Sub'], ['Gunship', 'Pike'],
  ['(no building, slope, bridge or deposit)', '(not in a cave or under glass; no building, bridge or deposit)'], ['(no building, road, deposit or slope)', '(not in a cave or under glass; no building, road or deposit)'],
  ['Land it on a deck or a hulk: open, flat ground.', 'Set it down on the open sea floor.'], ['The pad is full: it is home to', 'The pen is full: it is home to'], ['its pad', 'its pen'],
  ['You shot down', 'You sank'], ['was shot down', 'was sunk'], ['lifted off the', 'cast off from the'], ['lifted off', 'cast off'], ['lifts off', 'casts off'], ['spacecraft', 'submarines'],
  ['stands ready on', 'is ready in'], ['Supply by air', 'Supply by sub'], ['supplied by air', 'supplied by sub'], ['on a flight', 'on a run'], ['a flight', 'a run'], ['flies', 'sails'], ['flying', 'sailing'], ['open ground or space', 'open floor'], ['open space', 'open water'],
];
/** The spacecraft's words as they are on the ocean floor: what the shared code says of a craft or its pad (postMsg, and the screen's toasts, banners and panels). */
function seaWords(s) {
  if (typeof s !== 'string') return s;
  for (const [a, b] of SEA_WORDS) if (s.includes(a)) s = s.split(a).join(b);
  return iceWords(s);
}

/** The submarines, their torpedoes and turrets, for hashState. */
function seaHash(int, num, str) {
  for (const m of S.sea ? S.sea.tp : []) { int(-103); int(m.k); int(m.o); int(m.tgt); num(m.t); num(m.dur); num(m.x0); num(m.y0); num(m.x1); num(m.y1); }
  for (const u of S.bots) if (!u.dead && BOTS[u.type].sub) {
    int(u.id); num(u.alt); num(u.vel); num(u.ramp); str(u.sf && u.sf.ph); num(u.sf && u.sf.tx); num(u.sf && u.sf.ty); str(u.mission && u.mission.kind); str(u.mission && u.mission.phase);
    num(u.cd); int(u.home || 0); int(u.torp ?? -1); num(u.ldT || 0); num(u.quiet || 0); int(u.rl || 0);
    for (const id of u.aboard || []) int(id);
  }
  if (S.ice) iceHash(int, num);
  if (S.reef) reefHash(int, num);
  squidHash(int, num, str);
  hideHash(int, num);
  ambushHash(int, num); // (a rival's ambush: js/ocean-ai.js)
  for (const b of S.buildings) if (!b.dead && BDEFS[b.type].torp) { num(b.aim); num(b.cd); int(b.rounds || 0); int(b.tgt || 0); }
}

/** A save's submarines and torpedoes (oceanCheckSave). */
function subCheckSave(o, bad) {
  const num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z, P = o.players.length;
  if (o.sea != null) {
    if (typeof o.sea !== 'object' || !Array.isArray(o.sea.tp) || o.sea.tp.length > 2000) bad();
    for (const m of o.sea.tp) if (!m || !(m.k === 1 || m.k === 2 || (o.ice != null && (m.k === 3 || m.k === 4)) || (o.reef != null && m.k === 5)) || !Number.isInteger(m.o) || m.o < 0 || m.o >= P || !Number.isSafeInteger(m.tgt) || !Number.isSafeInteger(m.from) || !num(m.t, 0, 60) || !num(m.dur, 0, 60) || !['x0', 'y0', 'x1', 'y1'].every((k) => num(m[k], -4, 1e4))) bad();
  }
  squidCheckSave(o, bad);
  hideCheckSave(o, bad);
  ambushCheckSave(o, bad);
  for (const u of o.bots) {
    if (!u || !BOTS[u.type]) continue;
    if (u.torp != null && !(Number.isInteger(u.torp) && u.torp >= 0 && u.torp <= SUB.pike.tubes)) bad();
    if ((u.quiet != null && !num(u.quiet, 0, 1e9)) || (u.ldT != null && !num(u.ldT, 0, 60)) || (u.rl != null && u.rl !== 0 && u.rl !== 1)) bad();
  }
}

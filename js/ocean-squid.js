'use strict';
/*
 * The Gray Sound's currents and its giant squid (the map's own rules are in js/ocean.js, the submarines' in
 * js/ocean-subs.js; how these look, and the squid's alarm, in js/ocean-squid-ui.js). Part of the simulation.
 *
 * The currents (OCEAN.current): a strip down each side of the map, up the left edge and down the right one. They carry
 * a submarine that has its engines off, and nothing else. Each colony has the one that runs toward its enemy on its left.
 *
 * The squid: one lives in each trench (S.sea.sq: the far trench's first). It hunts by sound: a submarine that sets out
 * over its trench with its engines on has one chance in SQUID.odds of calling it up, rolled once a crossing. Then
 *   rise   it comes up for SQUID.warn seconds, starting SQUID.lead seconds before the sub is over the trench. The sub's
 *          engines off, or the sub not over the trench when it gets there: it sinks away.
 *   hold   it has the sub: it crushes it, one point of its hull a second (a Pike lasts 14 s, a Cargo Sub 18, a Troop Sub
 *          28), till the sub is gone or SQUID.hp points of torpedoes have driven it off, whoever fires them.
 *   sink   it goes down again, SQUID.sink seconds.
 * It never comes in the first SQUID.first seconds of a game nor twice within SQUID.rest; it can't be killed, leaves
 * nothing behind and never touches a robot. Pikes that aren't on an attack and Torpedo Turrets fire at one that holds a
 * sub of their own side.
 */
const SQUID = { odds: 15, first: 480, rest: 240, lead: 2, warn: 4, hp: 30, sink: 3 };

/** Which way the current runs at x: -1 up the map, 1 down it, 0 none there. */
function seaCurrent(x) { return !S.ocean || S.reef ? 0 : x < OCEAN.current.w ? -1 : x > S.W - OCEAN.current.w ? 1 : 0; }

/** A submarine with its engines off, each tick (subTick): the current it hangs in takes it along, sooner the longer it has been still. */
function seaDrift(u, dt) {
  const c = (u.alt || 0) > 0.3 ? seaCurrent(u.x) : 0;
  if (!c) return;
  const y = clamp(u.y + c * OCEAN.current.run * Math.min(1, (S.time - u.quiet) / 2) * dt, 1.5, S.H - 1.5);
  if (y !== u.y) { u.y = y; u.moved = 1; }
}

/** The two squid, the far trench's (the top of the map) first. */
function squids() {
  const s = seaState();
  return s.sq || (s.sq = [0, 1].map(() => ({ ph: '', t: 0, tgt: 0, hp: 0, next: SQUID.first, x: 0, y: 0 })));
}
/** Which trench (x, y) is over, its bridges too: 1 the top one, 2 the bottom one, 0 neither. */
function trenchAt(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  if (!inMap(i, j)) return 0;
  const t = tIdx(i, j);
  return S.terrain[t] === T_CHASM || seaAt(t) === SEA_BRIDGE ? (y < S.H / 2 ? 1 : 2) : 0;
}
/** The squid that is after submarine u ('rise') or has it ('hold'), or null. */
function squidOn(u) { const Q = S.sea && S.sea.sq; return (Q && Q.find((q) => q.tgt === u.id && (q.ph === 'rise' || q.ph === 'hold'))) || null; }
/** Would submarine u, a squid rising under it, get away by turning back now? It is steered home in a copy, to where it would be when the squid is up. (The card offers Turn back while it works; after that only its engines off save it.) */
function squidTurn(u) {
  const q = squidOn(u), P = craftPad(u);
  if (!q || q.ph !== 'rise' || u.quiet || !u.sf || !P || (u.sf.land && u.sf.pad === P.id)) return false;
  const v = Object.assign({}, u, { sf: { ph: 'go', tx: P.x + 1, ty: P.y + 1, land: true } });
  for (let t = q.t + 0.2; t < SQUID.warn && v.sf.ph === 'go'; t += 0.05) craftFly(v, 0.05);
  return !trenchAt(v.x, v.y);
}
/** Has a squid got submarine u? */
function squidHas(u) { const q = squidOn(u); return !!q && q.ph === 'hold'; }

/** Each tick (simStep): who sets out over a trench, and what the squid do. */
function squidTick(dt) {
  const Q = squids();
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].sub) continue;
    const F = u.sf;
    if (!F || !((u.alt || 0) > 0.3)) { if (u.trq) u.trq = 0; continue; }
    if (u.quiet) continue; // (no sound)
    let k = trenchAt(u.x, u.y);
    if (!k && F.ph === 'go') { // (what it is coming to in SQUID.lead seconds)
      const dx = F.tx - u.x, dy = F.ty - u.y, d = dhypot(dx, dy), l = Math.min(d, SQUID.lead * craftSpeed(u));
      if (d > 0.1) k = trenchAt(u.x + (dx / d) * l, u.y + (dy / d) * l);
    }
    if (!k) u.trq = 0;
    else if (!u.trq) { u.trq = k; squidCall(Q[k - 1], u, k); }
  }
  for (const q of Q) {
    if (!q.ph) continue;
    q.t += dt;
    const u = q.ph === 'sink' ? null : getE(q.tgt), live = !!u && !u.dead && !!u.sf;
    if (q.ph === 'sink') { if (q.t >= SQUID.sink) { q.ph = ''; q.tgt = 0; } } else if (q.ph === 'rise') {
      const lost = !live || u.quiet;
      if (!lost && q.t < SQUID.warn) continue;
      if (lost || trenchAt(u.x, u.y) !== Q.indexOf(q) + 1) { if (live) postMsg(u.owner, u.quiet ? 'The giant squid can\'t hear it any more and sank away. Press Engines on to move again.' : 'The giant squid came up too late and sank away.', Math.floor(u.x), Math.floor(u.y), 'info'); squidSink(q); continue; }
      q.ph = 'hold'; q.t = 0; q.hp = SQUID.hp; q.x = u.x; q.y = u.y; u.vel = 0;
      postMsg(u.owner, `The giant squid has your ${BOTS[u.type].name}! Shoot the squid with torpedoes, from Pikes or nearby Torpedo Turrets.`, Math.floor(u.x), Math.floor(u.y), 'bad');
      if (isMe(u.owner)) sfx('alert');
      sfx('squidgrip', q.x, q.y);
    } else if (!live) squidSink(q);
    else if (q.hp <= 0) { postMsg(u.owner, `The giant squid let go of your ${BOTS[u.type].name}.`, Math.floor(u.x), Math.floor(u.y), 'good'); squidSink(q); } else {
      u.x = q.x; u.y = q.y; u.vel = 0;
      u.hp -= dt; u.hurtT = S.time;
      if (u.hp <= 0) {
        const n = ferryAboard(u).length;
        postMsg(u.owner, `The giant squid crushed your ${BOTS[u.type].name}${n ? `, and the ${n === 1 ? 'robot' : `${n} robots`} aboard` : ''}.`, Math.floor(u.x), Math.floor(u.y), 'bad');
        addFx('torphit', u.x, u.y, { life: 0.9, seed: 0.5 });
        sfx('subsink', u.x, u.y, 1.2);
        killBot(u, true);
        squidSink(q);
      }
    }
  }
}

/** Submarine u sets out over trench k with its engines on: does that trench's squid hear it? */
function squidCall(q, u, k) {
  if (!warOn() || q.ph || S.time < SQUID.first || S.time < q.next) return;
  if (hash2(u.id * 8 + k, S.tick, S.seed ^ 0x59d1d) * SQUID.odds >= 1) return;
  const F = u.sf, dx = F.tx - u.x, dy = F.ty - u.y, d = dhypot(dx, dy), v = craftSpeed(u);
  // where the sub will be when it is up: over the trench
  let x = u.x, y = u.y;
  for (let l = Math.min(d, v * SQUID.warn); l > 0 && d > 0.1; l -= 0.5) if (trenchAt(u.x + (dx / d) * l, u.y + (dy / d) * l) === k) { x += (dx / d) * l; y += (dy / d) * l; break; }
  q.ph = 'rise'; q.t = 0; q.tgt = u.id; q.hp = SQUID.hp; q.next = S.time + SQUID.rest; q.x = x; q.y = y;
  postMsg(u.owner, `A giant squid is rising under your ${BOTS[u.type].name}: turn its engines off, or turn back at once!`, Math.floor(u.x), Math.floor(u.y), 'bad');
  if (isMe(u.owner)) sfx('alert');
  sfx(isMe(u.owner) ? 'squidrise' : 'squidnear', x, y, SQUID.warn);
}
function squidSink(q) { q.ph = 'sink'; q.t = 0; sfx('squidsink', q.x, q.y); }

/** The squid that player p's Pike or turret at (x, y) should fire at: one that has a sub of its own side within `range`. As torpFire's target (its `id` is below 0), or null. */
function squidFoe(p, x, y, range) {
  const Q = S.sea && S.sea.sq;
  if (!Q) return null;
  for (let k = 0; k < Q.length; k++) {
    const q = Q[k], u = q.ph === 'hold' ? getE(q.tgt) : null;
    if (u && !u.dead && !foes(u.owner, p) && dist2(q.x, q.y, x, y) <= range * range) return { id: -1 - k, x: q.x, y: q.y, owner: -1 };
  }
  return null;
}
/** A torpedo fired at a squid gets there: `dmg` off what it takes to drive it off, if it still has a sub. */
function squidHit(id, dmg) { const q = S.sea.sq && S.sea.sq[-1 - id]; if (q && q.ph === 'hold') q.hp -= dmg; }

/** The squid, for hashState, and the crossings the subs are on. */
function squidHash(int, num, str) {
  for (const q of (S.sea && S.sea.sq) || []) { str(q.ph); num(q.t); int(q.tgt); num(q.hp); num(q.next); num(q.x); num(q.y); }
  for (const u of S.bots) if (!u.dead && u.trq) { int(u.id); int(u.trq); }
}
/** A save's squid (subCheckSave). */
function squidCheckSave(o, bad) {
  const num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z, Q = o.sea && o.sea.sq;
  if (Q != null) {
    if (!Array.isArray(Q) || Q.length !== 2) bad();
    for (const q of Q) if (!q || !['', 'rise', 'hold', 'sink'].includes(q.ph) || !num(q.t, 0, 1e4) || !Number.isSafeInteger(q.tgt) || !num(q.hp, -1e4, SQUID.hp) || !num(q.next, 0, 1e9) || !num(q.x, 0, 1e4) || !num(q.y, 0, 1e4)) bad();
  }
  for (const u of o.bots) if (u && u.trq != null && ![0, 1, 2].includes(u.trq)) bad();
}

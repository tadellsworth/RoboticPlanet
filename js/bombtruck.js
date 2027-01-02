'use strict';
/*
 * The Warhead Hauler (BOTS.bombtruck, BTRUCK; the owner's design, Dec 31 2026): how the Nuclear race is fought on Blackrock, where no
 * missile flies. The Nuclear Silo (`nukesilo`) is called the Warhead Bunker there, and builds one instead of a missile, one at a time a colony. It is slow, thin-skinned, too wide for
 * an ordinary tunnel, and driven by hand like a Tunneler (right-click). It goes off when it is told to, or when it is destroyed:
 *   - every building and robot within BTRUCK.radius tiles is lost (a Command Base is left almost without armor, its garrison dead),
 *   - dug tunnels there cave in and the caves' roof comes down (tunnelsFall, roofFall: js/caves.js), and radiation stays (RAD.bomb).
 * A colony that sees an enemy's is told ("Warhead Hauler"), again after BTRUCK.tell s.
 * S.brock.bomb: blasts due this tick [{ x, y, p }] (a robot can fall in the middle of anyone's step: the blast waits for tunTick).
 * u.bsn: when each colony last was told of it, by its number (S.time, or -1).
 */
const BTRUCK = { parts: { fissile: 3, alloy: 4, chip: 2 }, secs: 60, radius: 4, see: 9, tell: 45 };

/**
 * The Nuclear Silo's name and texts on Blackrock. Not enumerable: gameVersion (js/net.js) measures BDEFS, and has to come out the same on every map.
 */
const BTRUCK_GARAGE = { name: 'Warhead Bunker', desc: 'Builds one Warhead Hauler at a time from 3 Enriched Uranium, 4 Alloy and 2 Chips, in 60 seconds. The truck drives out beside it. A colony can have one Warhead Hauler. Nuclear race only.' };
for (const k of ['name', 'desc']) { const was = BDEFS.nukesilo[k]; Object.defineProperty(BDEFS.nukesilo, k, { get: () => (S && S.brock ? BTRUCK_GARAGE[k] : was), enumerable: false, configurable: true }); }
{ const was = FLAVOR.nukesilo; Object.defineProperty(FLAVOR, 'nukesilo', { get: () => (S && S.brock ? 'One bay, one truck. Nobody has asked for a second parking space.' : was), enumerable: true, configurable: true }); }

/** Colony p's Warhead Hauler, or null. */
function btruckOf(p) { return S.bots.find((u) => !u.dead && u.owner === p && u.type === 'bombtruck') || null; }
/** A Warhead Bunker's step (updateNukeSilo). */
function btruckBuild(b, dt) {
  const parts = BTRUCK.parts, missing = Object.keys(parts).filter((g) => (b.stock[g] || 0) < parts[g]);
  if (missing.length) { b.status = 'Waiting for ' + missing.map((g) => `${parts[g] - (b.stock[g] || 0)} ${GOOD[g].name}`).join(', '); b.timer = 0; return; }
  if (btruckOf(b.owner) || S.buildings.some((o) => o !== b && !o.dead && o.owner === b.owner && o.type === 'nukesilo' && o.timer > 0)) { b.status = 'Waiting: a colony can have one Warhead Hauler at a time'; b.timer = 0; return; }
  b.working = true; b.timer = (b.timer || 0) + dt;
  b.status = `Building a Warhead Hauler (${Math.max(0, Math.ceil(BTRUCK.secs - b.timer))}s)`;
  if (b.timer < BTRUCK.secs) return;
  const t = brockBeside(b);
  if (t < 0) { b.timer = BTRUCK.secs; b.status = 'No room beside the Bunker for the Warhead Hauler'; return; }
  for (const g in parts) { bump(b.stock, g, -parts[g]); usedGood(b.owner, g, parts[g]); }
  b.timer = 0; b.status = '';
  const u = addBot(b.owner, 'bombtruck', t % S.W, (t / S.W) | 0), P = S.players[b.owner];
  u.face = datan2(((t / S.W) | 0) - b.y, (t % S.W) - b.x);
  if (P && P.stats) P.stats.bombtrucks = (P.stats.bombtrucks || 0) + 1;
  addFx('ring', u.x, u.y, { color: '#9dff3a', r: 1.6, life: 1.2 });
  postMsg(b.owner, 'Your Warhead Hauler is ready. Right-click to drive it. Press Detonate to set it off. It also goes off when it is destroyed.', b.x, b.y, 'good');
}
/** A free tile of floor beside building b, or -1. */
function brockBeside(b) {
  for (const r of [1, 2]) for (const [i, j] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = b.x + i * r, y = b.y + j * r; if (inMap(x, y) && walkable(tIdx(x, y)) && !S.bAt[tIdx(x, y)]) return tIdx(x, y);
  }
  return -1;
}

/** It drives where it was sent and waits there (updateWorker). */
function updateBombtruck(u, dt) {
  const t = u.task; u.bat = 100;
  if (!t || t.type !== 'park') { u.task = null; u.path = null; u.vel = 0; u.drive = 0; return; }
  if (!t.go) { t.go = 1; if (!goTo(u, t.i, t.j)) { const at = wkTight(u, t.i, t.j); u.task = null; postMsg(u.owner, at < 0 ? 'The Warhead Hauler can\'t get there.' : 'The Warhead Hauler doesn\'t fit: the tunnel is one tile wide here. Bore a second one right beside it.', at < 0 ? t.i : at % S.W, at < 0 ? t.j : (at / S.W) | 0, 'warn'); return; } }
  if (!u.path || moveAlong(u, dt)) { u.task = null; u.path = null; u.vel = 0; }
}
/** ORDERS.detonate: '' or why not. */
function btruckFire(p, u) {
  if (!u || u.dead || u.owner !== p || u.type !== 'bombtruck') return 'That Warhead Hauler is gone.';
  if (S.nukesOff) return 'Nukes are switched off (Boosts).';
  u.boom = 1; killBot(u); return '';
}
/** A Warhead Hauler is gone (killBot): its blast is due. */
function btruckFell(u) { if (S.brock && !S.nukesOff) (S.brock.bomb = S.brock.bomb || []).push({ x: u.x, y: u.y, p: u.owner }); }

/** Every tick (tunTick): the blasts due; once a second: who sees an enemy's. */
function btruckTick() {
  const G = S.brock;
  if (G.bomb) { const L = G.bomb; delete G.bomb; for (const e of L) btruckBlast(e); } // (one that sets off another: that one next tick)
  if (S.tick % 30 !== 3) return;
  for (const u of S.bots) {
    if (u.dead || u.type !== 'bombtruck') continue;
    const t = botTile(u), r2 = BTRUCK.see * BTRUCK.see, z = S.zone[t];
    for (const P of S.players) {
      const p = P.id; if (p === u.owner || isWild(p) || P.out || P.absent || !foes(p, u.owner)) continue;
      const last = u.bsn && u.bsn[p] >= 0 ? u.bsn[p] : -1e9; if (S.time - last < BTRUCK.tell) continue;
      const near = (e) => !e.dead && e.owner === p && dist2(e.x, e.y, u.x, u.y) <= r2 && S.zone[tIdx(Math.floor(e.x), Math.floor(e.y))] === z;
      if (!S.bots.some((v) => !v.inside && near(v)) && !S.buildings.some((b) => b.built && near(b))) continue;
      if (!u.bsn) u.bsn = S.players.map(() => -1);
      u.bsn[p] = Math.round(S.time * 1000) / 1000;
      postMsg(p, `Warhead Hauler! ${playerName(u.owner)} is driving one near you. It destroys everything within ${BTRUCK.radius} tiles. Shoot it while it is far away.`, Math.floor(u.x), Math.floor(u.y), 'bad');
      if (isMe(p)) sfx('siren');
    }
  }
}

/** The blast e: { x, y, p }. */
function btruckBlast(e) {
  const { x, y, p } = e, r = BTRUCK.radius, R2 = r * r, W = S.W, lost = S.players.map(() => 0), bots = S.players.map(() => 0);
  addFx('nuke', x, y, { life: 2, r }); sfx('cavenuke', x, y);
  LAND_HOLD = 1;
  try {
    for (const b of S.buildings.slice()) {
      if (b.dead || b.owner < 0 || footDist(b, x, y) > r) continue;
      if (foes(b.owner, p)) hitByNow(b.owner, p);
      if (b.type === 'lander') {
        for (const id of b.garrison.slice()) { const v = getE(id); if (v) killBot(v); }
        b.garrison.length = 0;
        for (const v of S.bots) if (!v.dead && v.inside === b.id) killBot(v);
        b.armor = 1; b.lastHit = S.time;
      } else { if (lost[b.owner] !== undefined) lost[b.owner]++; if (foes(b.owner, p)) fortTaken(b, p); destroyBuilding(b, true); }
    }
    for (const v of S.bots.slice()) if (!v.dead && !v.inside && dist2(v.x, v.y, x, y) <= R2) { if (bots[v.owner] !== undefined) bots[v.owner]++; killFrom(p, v); }
    for (let j = Math.floor(y - r); j <= Math.floor(y + r); j++) for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) {
      if (!inMap(i, j) || dist2(i + 0.5, j + 0.5, x, y) > R2) continue;
      const t = tIdx(i, j);
      if (S.plan[t]) cancelPlan(t);
      if (S.road[t]) wreckRoad(t, -1, '');
      if (S.pipe[t] || S.pipePlan[t]) { setPipe(t, 0); dropWayPlans('pipePlan', t); }
      if (S.res[t] === R_STALK) { S.grow[t] = 0; markDirty(i, j); }
    }
  } finally { LAND_HOLD = 0; computeZones(); }
  radAdd(x, y, 'bomb', p);
  const k = S.ug.k, deep = !ugRow(y) || ucRow(y);
  if (!deep) { tunnelsFall(x, y - k, r, p, 'a Warhead Hauler'); roofFall(x, y, r, p, 'A Warhead Hauler'); }
  computeTerritory();
  for (const P of S.players) {
    const q = P.id; if (P.absent || P.out || isWild(q)) continue;
    const own = `${lost[q]} building${lost[q] === 1 ? '' : 's'} and ${bots[q]} robot${bots[q] === 1 ? '' : 's'}`, theirs = [lost, bots].map((l) => l.reduce((a, n, o) => a + (o !== q && foes(o, q) ? n : 0), 0));
    if (q === p) postMsg(q, `Your Warhead Hauler went off: ${theirs[0]} enemy building${theirs[0] === 1 ? '' : 's'} and ${theirs[1]} enemy robot${theirs[1] === 1 ? '' : 's'} destroyed.${lost[q] || bots[q] ? ` You lost ${own}.` : ''}`, Math.floor(x), Math.floor(y), 'good');
    else if (lost[q] || bots[q]) postMsg(q, `A Warhead Hauler went off. You lost ${own}. Radiation stays there for about ${Math.round(RAD.bomb.life / 60)} minutes.`, Math.floor(x), Math.floor(y), 'lost');
    else postMsg(q, 'A Warhead Hauler went off somewhere underground.', undefined, undefined, 'warn');
  }
}

/** hashState's part, and what a save may hold of it. */
function btruckHash(int, num) {
  for (const e of S.brock.bomb || []) { num(e.x); num(e.y); int(e.p); }
  for (const u of S.bots) if (u.bsn) { int(u.id); for (const v of u.bsn) num(v); }
}
function btruckCheckSave(o, bad) {
  const L = o.brock && o.brock.bomb;
  if (L !== undefined && !(Array.isArray(L) && L.length <= 64 && L.every((e) => e && Number.isFinite(e.x) && Number.isFinite(e.y) && e.x >= 0 && e.y >= 0 && e.x < o.W && e.y < o.ug.rows && Number.isInteger(e.p) && e.p >= 0 && e.p < o.players.length))) bad();
  for (const u of o.bots || []) if (u && u.bsn !== undefined && !(Array.isArray(u.bsn) && u.bsn.length <= 16 && u.bsn.every(Number.isFinite))) bad();
}

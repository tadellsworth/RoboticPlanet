'use strict';
/*
 * Machine Parts: the automation of the Titanium switch (advOn in js/world.js; a game setting, off unless it was turned
 * on). A Machine Shop makes them (BDEFS.machineshop), Haulers carry them, and a mine or factory fitted with them runs
 * with no Worker. Numbers: PARTS in js/defs.js. In the code the good is 'mparts': "parts" is a robot's Alloy and Chips.
 * Part of the simulation, but for the words at the end: they read the game and never change it.
 *
 * What the game calls (from js/world.js, js/ui.js and js/render.js; each only with the switch on, but for partsCheckSave):
 *   partsStep(dt)            each step, before the robots are given work (advStep)
 *   partsNeeds(b, out)       what a finished building wants brought for it: out.push(['mparts', n]) (advNeeds, at the end of needsOf)
 *   partsHash(int, num, str) its state in the game's fingerprint: a building's or colony's new fields
 *   partsCheckSave(o, bad)   its fields in a save: bad() refuses it. Asked of every save, the switch on or off.
 *   partsPanel(b, mine)      rows for a building's panel ([html], advPanel); partsButtons(b) html made once as it opens, partsBind(b) its clicks
 *   partsDraw(ctx, b, x, y, z)  on a finished building on the map, over it, its middle at screen point x, y, z px a tile
 *   partsDrawOver(ctx, ox, oy, z, inView)  once a frame, over the robots and buildings (tile i, j is at ox + i * z, oy + j * z)
 * For a machine that digs, a Worker's own rules: digPick, digTime and digDone (js/sim.js).
 *
 * How it goes. A building has a place among the PARTS.most (b.mpOn: since when; partsPlan hands them out), a Part in use
 * (b.mpT: seconds left of it) and Parts waiting (b.stock.mparts). With a place and a Part in use it runs by itself
 * (selfRun), and no Worker is wanted (partsMans, noHand in sim.js) until its last minute with nothing more on the way
 * (partsLow). Off for this building: b.mpOff; for the colony: P.mpOff (ORDERS.selfRun, selfRunAll). A machine that digs
 * keeps its job in b.mpDig, as a Worker would in his task. The rival uses none (P.ai).
 *   b.mpAsk   how many Parts may be brought to it now (partsPlan: the first in line, while there are any)
 *   b.mpIdle  seconds it has held its place without running (stopped, or waiting for a Part nobody has)
 *   b.mpFull  1 or 0: was its stock limit reached, or did it rest, when it was last looked at (partsLook: twice a second)
 *   P.mpSay, P.mpSpare  when the colony was last told that they ran out, that it has Workers to spare
 */
const PARTS_SET = new Set(PARTS.types);
const PARTS_LOW = 60;   // s left on the last Part when a Worker is called
const PARTS_HOLD = 60;  // s a building keeps its place while it can't run
const PARTS_GUN = 'An enemy gun covers it: its machines stand still until the gun is gone (or turn on Work under fire, U)';
const PARTS_SPARE = { n: 3, every: 600 }; // the "Workers to spare" message: from this many on, at most this often (s)

/** Can building b run on Machine Parts at all (its kind: PARTS.types)? */
function partsKind(b) { return PARTS_SET.has(b.type); }

/** Does building b run on Machine Parts now, with no Worker? */
function selfRun(b) {
  if (!b || !(b.mpT > 0) || b.mpOn === undefined || b.mpOff || !advOn()) return false;
  const P = S.players[b.owner];
  return !!P && !P.ai && !P.mpOff;
}
/** Is building b on its last Machine Part, PARTS_LOW s or less of it, with no other in it or on the way? Then a Worker is called. */
function partsLow(b) { return !((b.mpT || 0) > PARTS_LOW) && !(partsIn(b) >= 1) && !(((b.inc && b.inc.mparts) || 0) > 0); }
/** Do its Machine Parts stand in for building b's Worker: it runs by itself, and will for a while? */
function partsMans(b) { return selfRun(b) && !partsLow(b); }
/** Does building b stand still with a Part begun in it? It waits for no Worker: it takes its place back once it can run. */
function partsRests(b) {
  if (!(b.mpT > 0) || b.mpOff || !advOn()) return false;
  const P = S.players[b.owner];
  return !!P && !P.ai && !P.mpOff && !partsDry(b) && partsStill(b);
}
/** Is building b run by its machines and nobody else just now, at work or standing still? */
function partsHere(b) { return selfRun(b) || partsRests(b); }

/** Machine Parts waiting in building b that no Hauler was promised. */
function partsIn(b) { return Math.max(0, (b.stock.mparts || 0) - ((b.res && b.res.mparts) || 0)); }

/** Is building b stopped, so that a Part's clock stops too: off, cut off, broken down in the Underway (js/deep.js), flooded, at its stock limit, resting, or an enemy gun over it? */
function partsStill(b) {
  if (b.paused || b.cut || (S.uc && ucBroken(b)) || b.fldT > S.time) return true;
  if (b.mpFull !== 0 && partsMayFill(b) && (b.mpFull === 1 || partsFull(b))) return true;
  return underGuns(b) && !braveB(b);
}
/** Could building b stand at its stock limit, or rest: between two rounds of a factory with a limit, or a gatherer that said it rests? */
function partsMayFill(b) { return (!b.timer && stockLimit(b) < Infinity) || !!(b.rest && !b.mpDig?.good); }
/** Does it? This counts the colony's whole store of what it makes, robots' loads too. (A Quarry rests with plenty of Stone about: BDEFS.quarry.bedrock.rest.) */
function partsFull(b) { return (!b.timer && atLimit(b)) || !!(b.rest && !b.mpDig?.good && stallWhy(b)); }
/**
 * Building b's answer to that, kept on it (b.mpFull). Asked by every building that runs on Parts in every step, the count was
 * half of what Titanium cost a big game; so it is taken twice a second, each building in its own turn, and at once when a
 * round ends or a rest begins (there is no answer then), when a Part is about to be begun or used up, and when the player
 * sets its limit (partsAsk). The rest of partsStill is cheap, and as true as ever in each step. Kept by the game alone, never by a screen
 * that asks; it is in the save and the fingerprint, so everybody has the same one, whoever comes back into a game too.
 */
function partsLook(b) {
  if (!partsMayFill(b)) { if (b.mpFull !== undefined) b.mpFull = undefined; return; } // (not deleted: that slows every use of the building)
  const turn = b.mpFull === 0 && (b.mpT > 0 ? b.mpT <= SIM_STEP : partsIn(b) >= 1);
  if (b.mpFull === undefined || turn || (S.tick + b.id) % 15 === 0) b.mpFull = partsFull(b) ? 1 : 0;
}
/** Building b's answer doesn't hold any more (an order set its stock limit): partsLook takes it anew, and until then whoever asks counts for himself. */
function partsAsk(b) { if (b.mpFull !== undefined) b.mpFull = undefined; }
/** Is there nothing left for building b to work: its ground empty, its oil seep dry? */
function partsDry(b) { return !!b.depleted || pumpDry(b); }

/** How many of player p's buildings have a place (at most PARTS.most). */
function partsPlaces(p) {
  let n = 0;
  for (const b of partsAll()) if (b.mpOn !== undefined && !b.dead && b.owner === p && b.built) n++;
  return n;
}
/** How many of player p's buildings run by themselves now, with no Worker wanted. */
function partsRunning(p) {
  let n = 0;
  for (const b of S.buildings) if (b.mpT > 0 && !b.dead && b.owner === p && b.built && partsMans(b)) n++;
  return n;
}
/** Workers player p keeps when it recycles spare ones, for the buildings that run by themselves: one for every PARTS.reserve of them. */
function partsReserve(p) { return Math.ceil(partsRunning(p) / PARTS.reserve); }
/** How many buildings of each Workforce row of player p run by themselves ({ row: n }). */
function partsRows(p) {
  const n = {};
  for (const b of S.buildings) if (b.mpT > 0 && !b.dead && b.owner === p && b.built && partsMans(b)) { const k = wfRowOf(b.type); n[k] = (n[k] || 0) + 1; }
  return n;
}
/** Machine Parts of player p in storage and in its Machine Shops, promised to nobody. */
function partsStore(p) {
  let n = 0;
  for (const b of S.buildings) if (!b.dead && b.owner === p && b.built && b.stock.mparts > 0) n += Math.max(0, supplyOf(b, 'mparts'));
  return Math.floor(n);
}

/** Building b gives up its place. What is left of the Part in use stays with it. */
function partsLeave(b) { if (b.mpOn !== undefined) b.mpOn = undefined; if (b.mpAsk) b.mpAsk = undefined; if (b.mpIdle !== undefined) b.mpIdle = undefined; } // (set to nothing, never deleted: a building with a field deleted is slower in every use after that)

/** Building b's Worker (or the one on his way) is free: its machine takes over. A machine's trip under way goes on. */
function partsFree(b) {
  const dig = b.mpDig;
  if (dig) b.mpDig = undefined; // (unstaff would call it off)
  try { unstaff(b); } finally { if (dig) b.mpDig = dig; }
  delete b.wfBack;
}

/** The buildings of a kind that can run on Parts, of all players, in the order of S.buildings. (Listed anew when that one is: it only ever grows, or is made anew without the dead.) */
const PARTS_ALL = { of: null, n: 0, list: [] };
function partsAll() {
  const B = S.buildings, K = PARTS_ALL;
  if (K.of !== B || K.n !== B.length) { K.of = B; K.n = B.length; K.list = B.filter((b) => PARTS_SET.has(b.type)); }
  return K.list;
}

function partsStep(dt) {
  const places = {}; // (counted when first asked for)
  const full = (p) => (places[p] === undefined ? (places[p] = partsPlaces(p)) : places[p]) >= PARTS.most;
  const B = partsAll();
  for (let k = 0; k < B.length; k++) {
    const b = B[k];
    if (b.mpOn === undefined && !(b.mpT > 0) && !b.mpDig && !(b.stock.mparts > 0) && !b.loot) { partsAsk(b); continue; } // (most of them, in every step: so this first)
    if (b.dead || !b.built) continue;
    const P = S.players[b.owner];
    if (P) partsTick(b, dt, P, full, places);
  }
  if (S.tick % 30 === 16) for (const P of S.players) if (!P.ai && !P.out && !P.absent && !isWild(P.id)) partsPlan(P);
}

function partsTick(b, dt, P, full, places) {
  const off = !!b.mpOff || !!P.mpOff || !!P.ai, dry = partsDry(b);
  if (off || dry) partsAsk(b); else partsLook(b);
  const still = !off && !dry && partsStill(b);
  if (b.mpDig && (b.paused || b.cut || dry || (S.uc && ucBroken(b)))) partsDigOff(b);
  // Its place: given up at once when it is switched off or its ground is empty, and after a while when it stands still or
  // waits for a Part nobody has or can bring. With a Part in use it takes one back as soon as it can run and there is one.
  if (b.mpOn !== undefined) {
    if (off || dry) partsLeave(b);
    else if (still || (!(b.mpT > 0) && !(b.stock.mparts > 0) && !((b.inc.mparts || 0) > 0))) {
      b.mpIdle = (b.mpIdle || 0) + dt;
      if (b.mpIdle >= PARTS_HOLD && (S.tick + b.id) % 15 === 0 && (still || b.unlinked || !reachable(b) || !partsStore(b.owner))) partsLeave(b); // (twice a second is enough: it counts the whole store)
    } else if (b.mpIdle !== undefined) b.mpIdle = undefined;
    if (b.mpOn === undefined && places[b.owner] !== undefined) places[b.owner]--;
  } else if (b.mpT > 0 && !off && !dry && !still && !full(b.owner)) { b.mpOn = S.time; places[b.owner]++; }
  // The ones waiting in it go back to storage (as goods to fetch, b.loot) when it has no use for them; stopped, it keeps them.
  if (b.stock.mparts > 0 && (off || dry || (b.mpOn === undefined && !still))) { if (!b.loot) b.loot = {}; b.loot.mparts = b.stock.mparts; }
  else if (b.loot && b.loot.mparts !== undefined) { delete b.loot.mparts; if (!Object.keys(b.loot).length) delete b.loot; }
  const u = getE(b.staff), t = u && u.task && u.task.type === 'staff' && u.task.bld === b.id ? u.task : null;
  // A Worker who came in the last minute waits inside until the machine is done and its last trip is home.
  if (t && t.phase === 'in' && BDEFS[b.type].gather && (b.mpDig || (b.mpT > 0 && b.mpOn !== undefined))) t.wait = Math.max(t.wait || 0, dt * 2);
  if (b.mpOn === undefined) return;
  if (!still) {
    if (!(b.mpT > 0)) {
      // The first Part: a Worker out digging brings in what he has first.
      if (partsIn(b) >= 1 && !(t && (t.phase === 'toNode' || t.phase === 'work' || t.phase === 'dig' || t.phase === 'back'))) partsUse(b);
    } else {
      // (the last one doesn't give out in the middle of a round nobody is there to finish)
      if (!(b.mpT <= dt && b.timer > 0 && b.working && !(u && u.inside === b.id) && partsIn(b) < 1)) b.mpT -= dt;
      if (b.mpT <= 0) { if (partsIn(b) >= 1) partsUse(b); else b.mpT = undefined; }
    }
  }
  if (b.mpT > 0) {
    if (partsMans(b)) { if (b.staff || b.staffInc) partsFree(b); }
    else if (!b.staff && !b.staffInc && wfHolds(b)) b.wfBack = 1; // (a building the player keeps staffed gets its Worker first: dispatch)
  }
}

/** Building b starts on its next Machine Part. */
function partsUse(b) {
  bump(b.stock, 'mparts', -1);
  usedGood(b.owner, 'mparts', 1);
  b.mpT = Math.max(0, b.mpT || 0) + PARTS.life;
}

/**
 * Once a second: who in player P's colony gets Machine Parts. The line: High priority, then those it keeps staffed, then
 * the busiest, then the nearest to a Machine Shop. First the buildings with a place, those about to run out before the
 * rest, are sent two each while there are any (b.mpAsk). Then, with PARTS.start left over (or PARTS.share of the
 * buildings that run, if that is more), the next in line gets a place. With all of them taken, one the player put ahead
 * in the line, or one that can work, takes the place of the last or of one that has stood waiting for goods.
 */
function partsPlan(P) {
  const p = P.id, on = [], cand = [], shops = [];
  let store = 0;
  for (const b of S.buildings) {
    if (b.dead || b.owner !== p || !b.built) continue;
    if (b.stock.mparts > 0) store += Math.max(0, supplyOf(b, 'mparts'));
    if (b.type === 'machineshop') shops.push(b);
    if (!PARTS_SET.has(b.type) || b.mpOff || P.mpOff) continue;
    if (b.mpOn !== undefined) on.push(b);
    else if (!b.unlinked && reachable(b) && !partsDry(b) && !partsStill(b) && !stallWhy(b)) cand.push(b);
  }
  store = Math.floor(store);
  if (!on.length && !(cand.length && store > 0)) return;
  const L = getE(P.lander), from = shops.length ? shops : L ? [L] : [];
  const word = new Map(), line = new Map(); // (what the player said of it; then how busy it is and how far)
  for (const b of on.concat(cand)) {
    let d = Infinity;
    for (const s of from) d = Math.min(d, ugD2(s.x, s.y, b.x, b.y));
    word.set(b, prioRank(b) * 2 + (wfHolds(b) ? 0 : 1));
    line.set(b, [-Math.round(10 * (b.upT > 30 ? Math.min(1, (b.useT || 0) / b.upT) : 0.5)), d]);
  }
  const first = (a, c) => word.get(a) - word.get(c) || line.get(a)[0] - line.get(c)[0] || line.get(a)[1] - line.get(c)[1] || a.id - c.id;
  const low = (b) => (partsLow(b) ? 0 : 1);
  if (on.length > PARTS.most) for (const b of on.sort(first).splice(PARTS.most)) partsLeave(b); // (a save from before there were fewer places)
  on.sort((a, c) => low(a) - low(c) || first(a, c));
  cand.sort(first);
  let out = 0;
  for (const b of on) {
    if (b.mpAsk) b.mpAsk = undefined;
    if ((b.stock.mparts || 0) + ((b.inc && b.inc.mparts) || 0) > 0 || partsStill(b)) continue;
    const n = Math.min(PARTS.spare, store);
    if (n > 0) { b.mpAsk = n; store -= n; } else if (b.mpT > 0 && partsLow(b)) out++;
  }
  while (on.length < PARTS.most && cand.length && store >= Math.max(PARTS.start, Math.ceil(PARTS.share * on.length))) {
    const b = cand.shift();
    b.mpOn = S.time; b.mpAsk = PARTS.spare; store -= PARTS.spare;
    on.push(b);
  }
  if (on.length >= PARTS.most && cand.length && store >= 1) {
    const c = cand[0], last = on.slice().sort(first).pop();
    const stuck = on.filter((b) => b.stallSince != null && S.time - b.stallSince >= PARTS_HOLD && stallWhy(b) && word.get(b) >= word.get(c)).sort((a, b) => a.stallSince - b.stallSince || a.id - b.id)[0];
    const w = word.get(c) < word.get(last) ? last : stuck;
    if (w) { partsLeave(w); c.mpOn = S.time; c.mpAsk = Math.min(PARTS.spare, store); }
  }
  if (out) partsOutMsg(P, on);
  if (on.length && S.tick % 300 === 16) partsSpareMsg(P);
}

/** The colony is told that its Machine Parts have run out: once for all its buildings, every PARTS.say s at most. */
function partsOutMsg(P, on) {
  if (S.time - (P.mpSay ?? -1e9) < PARTS.say) return;
  P.mpSay = S.time;
  let free = 0;
  for (const u of S.bots) if (!u.dead && u.owner === P.id && u.type === 'worker' && isIdleWorker(u)) free++;
  const need = on.filter((b) => !b.staff && !b.staffInc).length, left = need - free, at = on.find(partsLow) || on[0];
  postMsg(P.id, `Machine Parts have run out. Workers go back to ${on.length === 1 ? 'the building that ran' : `the ${on.length} buildings that ran`} on them, each as its last one is used up.` +
    (left > 0 ? ` ${free ? `Only ${free} ${free === 1 ? 'is' : 'are'} free` : 'None is free'}: ${left} would have nobody.` : ''), at.x, at.y, 'warn');
}

/** At the robot limit, with Workers who have nothing to run any more: the player is told where to recycle them (never by themselves: it can't be undone). */
function partsSpareMsg(P) {
  if (S.time - (P.mpSpare ?? -1e9) < PARTS_SPARE.every || botCount(P.id) < botCap(P.id)) return;
  let have = 0;
  for (const u of S.bots) if (!u.dead && u.owner === P.id && u.type === 'worker' && !recycling(u)) have++;
  const n = have - workersWanted(P.id);
  if (n < PARTS_SPARE.n) return;
  P.mpSpare = S.time;
  const L = getE(P.lander);
  postMsg(P.id, `${n} Workers have no building to run, and you are at the robot limit. Recycle them to make room: open Your robots (Shift+B), then Recycle spare Workers.`, L ? L.x : undefined, L ? L.y : undefined, 'info');
}

/** The Parts building b may be brought now (b.mpAsk): the last goods in line as a rule, as urgent as a factory's inputs once it is about to run out. */
function partsNeeds(b, out) {
  if (!(b.mpAsk > 0) || b.mpOn === undefined || !partsKind(b)) return;
  const n = b.mpAsk - (b.stock.mparts || 0) - (b.inc.mparts || 0);
  if (n > 0) out.push(partsLow(b) && (b.mpT > 0 || !b.staff) ? ['mparts', n] : ['mparts', n, true]);
}

/* ------------------------------------------------------------------ a machine that digs */

/**
 * Building b's machine digs (called each tick for a finished gatherer that isn't stopped or empty): the same spot, the same
 * time there and the same walk out and back as a Worker of its own would have, only that nobody walks: b.mpDig is its
 * job, { phase, timer, wait, node, ... } like a Worker's task (doStaff), and the cart on the map is only drawn. True
 * while it is at it (a trip begun is finished even if the Part is used up on the way).
 */
function partsDig(b, dt) {
  let t = b.mpDig;
  const on = partsHere(b), def = BDEFS[b.type], p = b.owner, brave = braveB(b);
  if (!on && !t) return false;
  if (!brave && underGuns(b)) { partsDigOff(b); if (on) b.status = PARTS_GUN; return on; }
  if (!t) t = b.mpDig = { phase: 'in', node: -1, timer: 0, wait: 0.3 };
  // Enemies turned up: it turns back, empty-handed, as a Worker does.
  if (!brave && (t.phase === 'toNode' || t.phase === 'work') && (foesAt(b) || hotFor(p, t.node))) {
    const gone = t.phase === 'work' ? t.walk : t.walk - t.timer;
    S.resRes[t.node] = 0; t.node = -1; t.phase = 'back'; t.timer = Math.max(0, gone); delete t.good; delete t.n;
  }
  switch (t.phase) {
    case 'in': {
      if (!on) { b.mpDig = undefined; return false; }
      t.wait -= dt;
      if (t.wait > 0) return true;
      if (!brave && foesAt(b)) { b.status = `${S.wildlife && S.mode === 'colony' ? 'The Murmur are' : 'Enemies are'} nearby: its machines stay in until they leave`; t.wait = 1; return true; }
      const node = digPick(b, t);
      if (node < 0) return true; // (it says why, and when to look again; a Quarry out of boulders digs where it stands)
      const path = findPath(b.x, b.y, node % S.W, (node / S.W) | 0, p, { who: p });
      if (!path) { t.wait = 2; return true; }
      noteStall(b, false);
      if (b.rest) b.rest = 0;
      S.resRes[node] = 1;
      t.node = node; t.path = path.slice(); t.walk = partsWalk(b, path); t.timer = t.walk; t.phase = 'toNode';
      return true;
    }
    case 'toNode':
      b.working = true;
      t.timer -= dt * partsPace(b);
      if (t.timer <= 0) { t.phase = 'work'; t.timer = digTime(b, t); }
      return true;
    case 'work': {
      b.working = true;
      t.timer -= dt * S.players[p].mult * contFx('work', p, b) * cityBoost(p, b.x + 0.5, b.y + 0.5) * radWork(b) * (b.crack ? SUNDER.crackWork : 1); // (a Worker's own: doStaff)
      if (t.timer > 0) return true;
      const node = t.node;
      S.resRes[node] = 0; t.node = -1;
      const got = digDone(b, t, node);
      if (got) { t.good = got.good; t.n = got.n; }
      t.phase = 'back'; t.timer = t.walk;
      return true;
    }
    case 'dig': // (Stone out of the ground beside a Quarry: slow, and it never runs out)
      b.working = true;
      if ((b.stock.stone || 0) >= def.out.stone) { b.status = 'Storage full, waiting for pickup'; t.phase = 'in'; t.wait = 1; return true; }
      t.timer -= dt * S.players[p].mult;
      if (t.timer > 0) return true;
      { const n = boonYield(p, 'stone', 1); bump(b.stock, 'stone', n); madeGood(p, 'stone', n); }
      t.phase = 'in'; t.wait = 0.3;
      return true;
    default: // 'back'
      if (t.good) b.working = true;
      t.timer -= dt * partsPace(b);
      if (t.timer > 0) return true;
      if (t.good) bump(b.stock, t.good, t.n || 1);
      delete t.good; delete t.n; delete t.path;
      t.phase = 'in'; t.wait = 0.3;
      return true;
  }
}

/** Building b's machine is called off (the building stopped, moved, wrecked or lost): its spot is let go, and what it was bringing in is in. */
function partsDigOff(b) {
  const t = b.mpDig;
  if (!t) return;
  if (t.node >= 0) S.resRes[t.node] = 0;
  if (t.good) bump(b.stock, t.good, t.n || 1);
  b.mpDig = undefined;
}
/** Building b goes, or changes hands (releaseBotsFrom): its machine's spot is let go, its place and its old owner's switch with it. */
function partsGone(b) { partsDigOff(b); partsLeave(b); partsAsk(b); if (b.mpOff) b.mpOff = undefined; }

/** Seconds a Worker digging for building b walks along `path`, at the pace moveAlong has him go (no slower off the road: harvestTrip). */
function partsWalk(b, path) {
  const v = BOTS.worker.speed;
  const pace = (t) => {
    if (S.road[t]) { const q = S.pave[t] || 1; return q >= 2 ? asphaltSpeed(S.wear[t]) : PAVE[q].speed; }
    return S.ramp[t] ? SLOPE_SPEED : S.res[t] ? 0.75 : 1;
  };
  let a = tIdx(b.x, b.y), s = 0.5 * v * (1 / BOT_ACCEL + 1 / BOT_BRAKE); // (setting off and stopping)
  for (const t of path) {
    const dx = (t % S.W) - (a % S.W), dy = ((t / S.W) | 0) - ((a / S.W) | 0);
    s += Math.sqrt(dx * dx + dy * dy) * 0.5 * (1 / pace(a) + 1 / pace(t)) / v;
    a = t;
  }
  return s;
}
/** What else quickens or slows a Worker round building b now (storms, mud, Quick Motors): speedMul for one standing there. */
function partsPace(b) { return speedMul({ x: b.x + 0.5, y: b.y + 0.5, owner: b.owner, type: 'worker' }); }

/* ------------------------------------------------------------------ fingerprint and saves */

function partsHash(int, num, str) {
  for (const b of S.buildings) {
    if (b.mpOn === undefined && b.mpT === undefined && !b.mpOff && !b.mpDig && b.mpFull === undefined && !(b.loot && b.loot.mparts)) continue;
    int(-152); int(b.id); num(b.mpOn ?? -1); num(b.mpT ?? -1); num(b.mpIdle ?? -1); int(b.mpAsk || 0); int(b.mpOff || 0); int(b.mpFull ?? -1); num((b.loot && b.loot.mparts) || 0);
    const t = b.mpDig;
    if (t) { str(t.phase); int(t.node); num(t.timer); num(t.wait); num(t.walk ?? -1); str(t.good); num(t.n || 0); int(t.gtype || 0); int(t.tide ? 1 : 0); int(t.face ? 1 : 0); }
  }
  for (const P of S.players) if (P.mpOff || P.mpSay !== undefined || P.mpSpare !== undefined) { int(-153); int(P.id); int(P.mpOff || 0); num(P.mpSay ?? -1); num(P.mpSpare ?? -1); }
}

function partsCheckSave(o, bad) {
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi, whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const N = o.W * o.H;
  for (const b of o.buildings || []) {
    if (!b || typeof b !== 'object') continue; // (refused already)
    if (b.mpOn != null && !(num(b.mpOn, 0, 1e9) && PARTS_SET.has(b.type))) bad();
    if (b.mpT != null && !num(b.mpT, 0, 2 * PARTS.life)) bad();
    if (b.mpIdle != null && !num(b.mpIdle, 0, 1e9)) bad();
    if (b.mpAsk != null && !whole(b.mpAsk, 0, PARTS.spare)) bad();
    if (b.mpOff != null && b.mpOff !== 1) bad();
    if (b.mpFull != null && b.mpFull !== 0 && b.mpFull !== 1) bad();
    const t = b.mpDig;
    if (t == null) continue;
    if (typeof t !== 'object' || !ownKey(BDEFS, b.type) || !BDEFS[b.type].gather || !['in', 'toNode', 'work', 'back', 'dig'].includes(t.phase)) bad();
    if (!whole(t.node, -1, N - 1) || !num(t.timer, -10, 1e5) || !num(t.wait, -10, 1e5) || (t.walk != null && !num(t.walk, 0, 1e5))) bad();
    if ((t.phase === 'toNode' || t.phase === 'work') && (t.node < 0 || t.walk == null)) bad();
    if (t.good != null && !(ownKey(GOOD, t.good) && num(t.n, 0, 1e4))) bad();
    if (t.gtype != null && !(whole(t.gtype, 1, 255) && RES[t.gtype])) bad();
    if (t.path != null && !(Array.isArray(t.path) && t.path.length <= N && t.path.every((q) => whole(q, 0, N - 1)))) bad();
  }
  for (const P of o.players || []) {
    if (!P || typeof P !== 'object') continue;
    if (P.mpOff != null && P.mpOff !== 1) bad();
    for (const k of ['mpSay', 'mpSpare']) if (P[k] != null && !num(P[k], 0, 1e9)) bad();
  }
}

/* ------------------------------------------------------------------ what the player sees (reads only) */

/** s seconds of Machine Parts in words: "11 minutes", or "40 seconds" of less than a minute and a half. */
function partsSpan(s) { return s < 90 ? `${Math.max(1, Math.ceil(s))} seconds` : `${Math.round(s / 60)} minutes`; }
/** Seconds building b can still run by itself on the Machine Parts in it. */
function partsLeft(b) { return Math.max(0, b.mpT || 0) + PARTS.life * partsIn(b); }
/** Does player p's colony have anything to do with Machine Parts yet: a Machine Shop, some Parts, a building running on them? Until then nothing speaks of them. */
function partsKnown(p) { return S.buildings.some((b) => !b.dead && b.owner === p && (b.type === 'machineshop' || b.mpT > 0 || b.stock.mparts > 0)); }
/** The Worker's row in the panel of building b that runs by itself (noHand), in his place. */
function partsRow(b) {
  const stop = partsStill(b), on = (b.inc && b.inc.mparts) || 0;
  return `<div class="kv mp-row"><span>Runs by itself</span><span>${partsSpan(partsLeft(b))} of Machine Parts${stop ? ', stopped for now' : ''}${on ? `, ${on} more on the way` : ''}</span></div>`;
}
/** "9 buildings run by themselves. 11 in store." (the Workforce panel, the Machine Shop's). */
function partsLine(p) {
  const n = partsRunning(p), s = partsStore(p);
  return `${n} building${n === 1 ? ' runs by itself' : 's run by themselves'}. ${s} in store.`;
}

/** Player p's buildings that have Machine Parts in use or are to get some, a kind at a time (so no row changes place as the clocks run). */
function partsUsers(p) {
  return S.buildings.filter((b) => !b.dead && b.built && b.owner === p && partsKind(b) && (b.mpOn !== undefined || partsHere(b))).sort((a, b) => PARTS.types.indexOf(a.type) - PARTS.types.indexOf(b.type) || a.id - b.id);
}
/** How building b in that list stands, in a few words. */
function partsSay(b) {
  const inc = (b.inc && b.inc.mparts) || 0;
  if (partsHere(b)) return `${partsSpan(partsLeft(b))} left${partsStill(b) ? ', stopped' : ''}`;
  return partsIn(b) >= 1 ? 'Starting' : inc ? `${inc} on the way` : 'Waiting for more';
}
/** The Machine Shop's list: where the Machine Parts are, a row for each building, with Show (partsBind). */
function partsList(shop) {
  const L = partsUsers(shop.owner);
  return `<div class="section-label">Using Machine Parts</div>` + (L.length ? L.map((b) => `<div class="kv army-row mp-use"><span><b>${BDEFS[b.type].name}</b> ${dirText(shop, b)}</span><span>${partsSay(b)} <button class="btn small ghost" data-mpshow="${b.id}" aria-label="Show this ${BDEFS[b.type].name}">Show</button></span></div>`).join('')
    : `<p class="hint">${S.players[shop.owner].mpOff ? 'None: Machine Parts are off for the colony.' : 'None yet.'}</p>`);
}

/** Building b's rows: at the Machine Shop how the colony stands, at a mine or factory what its Machine Parts are doing. */
function partsPanel(b, mine) {
  if (!mine || !b.built) return [];
  const P = S.players[b.owner];
  if (b.type === 'machineshop') return [`<div class="kv"><span>On Machine Parts</span><span>${partsPlaces(b.owner)} of ${PARTS.most} buildings</span></div>`, `<div class="kv"><span>In store</span><span>${goodTag('mparts', partsStore(b.owner))}</span></div>`, partsList(b)];
  if (!partsKind(b) || b.depleted || !partsKnown(b.owner)) return [];
  if (noHand(b)) return []; // (its row stands where the Worker's was: partsRow)
  const here = b.stock.mparts || 0, inc = (b.inc && b.inc.mparts) || 0, left = partsLeft(b);
  let say;
  if (b.mpOff || P.mpOff) say = `Off ${b.mpOff ? 'here' : 'for the colony'}${left ? `, ${partsSpan(left)} left` : ''}`;
  else if (selfRun(b)) say = `Runs by itself for ${partsSpan(left)} more, then its Worker takes over`;
  else if (b.mpOn !== undefined) say = here ? 'It starts on them once its Worker is back in' : inc ? `${inc} on the way` : 'None left: its Worker runs it';
  else if (partsPlaces(b.owner) >= PARTS.most) say = `${PARTS.most} of ${PARTS.most} buildings run on them already`;
  else say = partsStore(b.owner) > 0 ? 'None here yet: it waits its turn' : 'None here, and none to spare';
  return [`<div class="kv"><span>Machine Parts</span><span>${say}</span></div>`];
}

/** Your own building b's switch: the colony's at the Machine Shop, this building's at a mine or factory. */
function partsButtons(b) {
  if (b.owner !== ME || !b.built) return '';
  const P = S.players[ME];
  if (b.type === 'machineshop') return `<button class="btn${P.mpOff ? '' : ' primary'}" id="sh-mpall" aria-pressed="${!P.mpOff}">Run buildings on Machine Parts: ${P.mpOff ? 'off' : 'on'}</button>
    <p class="hint">${P.mpOff ? 'Off: every building has its Worker, and the Machine Parts wait in storage.' : `Haulers take them where they help most: High priority and Keep staffed first, then the busiest. Each runs a mine or factory for ${PARTS.life / 60} minutes with no Worker, at most ${PARTS.most} buildings at once.`} Worth it from about five buildings: with fewer, making and moving the parts takes as many Workers and Haulers as it frees.</p>`;
  if (!partsKind(b) || !partsKnown(ME)) return '';
  return `<button class="btn${b.mpOff ? '' : ' primary'}" id="sh-mp" aria-pressed="${!b.mpOff}">Machine Parts: ${b.mpOff ? 'off' : 'on'}</button>
    <p class="hint">${b.mpOff ? 'Off: its Worker runs it. Turn this on and Haulers bring it Machine Parts when there are some.' : `While it has Machine Parts it runs by itself and its Worker is free. When they run out, a Worker comes back.${P.mpOff ? ' <b>They are off for the whole colony now</b> (the Machine Shop\'s panel).' : ''}`}</p>`;
}
function partsBind(b) {
  const again = () => { sfx('click'); if (!b.dead) openBuildingSheet(b); };
  if (b.type === 'machineshop' && $('sh-dyn')) $('sh-dyn').addEventListener('click', (e) => { // (Show in partsList: the rows are made again at every refresh)
    const k = e.target.closest('[data-mpshow]'), c = k && getE(+k.dataset.mpshow);
    if (c && !c.dead) { sfx('click'); centerOn(c.x + 0.5, c.y + 0.5); openBuildingSheet(c); }
  });
  if ($('sh-mpall')) $('sh-mpall').onclick = () => act('selfRunAll', [!!S.players[ME].mpOff], again);
  if ($('sh-mp')) $('sh-mp').onclick = () => act('selfRun', [b.id, !!b.mpOff], again);
}

/*
 * The mark of a building that runs by itself (ART_GUIDE Batch 77, look A): a steel cog lying on its roof, turning while the
 * building works; gold, slower and catching while it is on its last Machine Part's last minute with no more on the way.
 */
const PARTS_COG = {
  from: 14, r: 0.105, // (px a tile: any smaller and it isn't drawn; across its teeth, half, in tiles)
  turn: 0.9, low: [0.35, 0.31, 2.6], // (how fast it turns, in radians a second; at the end so fast, give or take so much, so often)
  // The middle of the roof it lies on, in parts of each building's picture (1.4 tiles wide, the tile's middle at 0.5, 0.615), and its size where that
  // roof is small. Clear of the marks drawn over a building (render: High or Low priority at the upper left, the hard hat and the pause sign at the
  // upper right, a Quarry's out of boulders at the top).
  at: {
    harvester: [0.43, 0.436, 0.9], quarry: [0.24, 0.217, 0.8], mine: [0.7, 0.366, 0.95], tap: [0.268, 0.69, 0.9], pump: [0.362, 0.556, 0.85], refinery: [0.614, 0.735, 0.85],
    smelter: [0.742, 0.55, 0.86], fab: [0.66, 0.55, 0.84], kiln: [0.801, 0.377, 0.75], tarworks: [0.757, 0.205, 0.92], armory: [0.539, 0.358, 0.92],
  },
  aside: { mine: 0.3, kiln: 0.3, smelter: -0.07, fab: -0.06 }, // (where the marks at the upper right would cover it, they go so far down (or up), in tiles, while it is there)
};
const PARTS_TURN = new Map(); // (building id -> { a: how far its cog has turned, at: R.time it was last drawn }: looks only)
/** How far building b's cog has turned by now. It stands where it stopped while the building does (or the game is paused), and with less motion asked for. */
function partsTurn(b, low) {
  if (PARTS_TURN.of !== S) { PARTS_TURN.clear(); PARTS_TURN.of = S; } // (ids start again with each game)
  let c = PARTS_TURN.get(b.id);
  if (!c) PARTS_TURN.set(b.id, (c = { a: b.id % 7, at: R.time }));
  const dt = Math.min(0.25, Math.max(0, R.time - c.at)) * Math.min(4, (UI.inGame && UI.speed) || 1), [v, w, f] = PARTS_COG.low; // (as fast as the game goes)
  c.at = R.time;
  if (b.working && !gameStands() && !(LESS_MOTION && LESS_MOTION.matches)) c.a = (c.a + dt * (low ? v + w * dcos(R.time * f) : PARTS_COG.turn)) % (Math.PI * 2);
  return c.a;
}
/** On a finished building b, over its picture: the cog on its roof, if it runs by itself. Returns how far down the marks at its upper right step aside for it, in tiles. */
function partsDraw(ctx, b, x, y, z) {
  const at = PARTS_COG.at[b.type];
  if (!at || R.clean >= 2 || z < PARTS_COG.from || !selfRun(b)) return 0;
  const low = partsLow(b);
  ctx.save();
  partsCog(ctx, x + (at[0] - 0.5) * z * 1.4, y + (at[1] - 0.615) * z * 1.4, Math.max(2.7, z * PARTS_COG.r * (at[2] || 1)), partsTurn(b, low), low, z);
  ctx.restore();
  return PARTS_COG.aside[b.type] || 0;
}
/** The cog lying flat, its middle at (x, y), r px from there to its teeth, turned by a; low: gold. */
function partsCog(ctx, x, y, r, a, low, z) {
  const flat = 0.76, th = r * 0.34, n = 8, night = fxNight(), P = [];
  for (let k = 0; k < n; k++) for (const [q, f] of [[-0.3, 0.74], [-0.2, 1], [0.2, 1], [0.3, 0.74]]) { const w = a + ((k + q) / n) * Math.PI * 2; P.push([dcos(w) * r * f, dsin(w) * r * f * flat]); }
  const cog = (dy) => { ctx.beginPath(); for (const [px, py] of P) ctx.lineTo(x + px, y + dy + py); ctx.closePath(); };
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(6,9,14,0.55)'; ctx.beginPath(); ctx.ellipse(x + r * 0.16, y + th * 0.45, r * 1.06, r * 1.04 * flat, 0, 0, Math.PI * 2); ctx.fill(); // (its shadow on the roof)
  // its thickness: the same cog lower down, dark, then its top face
  ctx.strokeStyle = '#0c1118'; ctx.lineWidth = Math.max(0.6, r * 0.07); ctx.fillStyle = low ? '#8a430a' : plateInk('#525d6e', 0.5);
  cog(0); ctx.stroke(); ctx.fill(); cog(-th * 0.5); ctx.fill();
  cog(-th); ctx.lineWidth = Math.max(0.5, r * 0.045); ctx.stroke();
  const g = ctx.createLinearGradient(x - r * 0.7, y - th - r * 0.7, x + r * 0.7, y - th + r * 0.7);
  g.addColorStop(0, low ? '#ffd584' : plateInk('#f1f5fa', 0.85)); g.addColorStop(1, low ? '#ff9a1f' : plateInk('#93a2b6', 0.72));
  ctx.fillStyle = g; ctx.fill();
  const hub = (f, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y - th, r * f, r * f * flat, 0, 0, Math.PI * 2); ctx.fill(); }; // (its hub: a dark hole with a small light in it)
  hub(0.4, '#10161f'); hub(0.2, low ? '#fff0cf' : '#eaf4ff');
  if (low) { fxGlow(ctx, x, y - th, r * 2.2, '#ffa42e', 0.3 + 0.3 * night); fxGround(ctx, x, y, z * 0.4, '#ffa42e', 0.35); } else fxGlow(ctx, x, y - th, r * 0.8, '#eaf4ff', 0.1 + 0.35 * night);
}

/*
 * The cart a gatherer that runs by itself sends out (ART_GUIDE Batch 82): one body, with its building's tool in front and what it dug in its tray.
 * tool: the picture; reach: how far its tip is from the cart's middle, in tiles.
 */
const DIGCART = {
  size: 0.74, turn: 0.5, step: 1 / 30, // tiles across the picture; s to turn round at the deposit; tiles driven to a frame of its tracks
  tools: { mine: ['drill', 0.34], quarry: ['drum', 0.28], harvester: ['reaper', 0.28], tap: ['laser', 0.32] },
  loads: new Set(['ore', 'stone', 'uranium', 'titanium', 'fiber', 'crystal']),
};
/** Where building b's cart is on its way: { x, y, a (where it points), d (tiles driven, for its tracks), out (0 at its building, 1 clear of it) }, or null when it's in. */
function partsCartAt(b) {
  const t = b.mpDig;
  if (!t || !t.path || !t.path.length || !(t.walk > 0) || (t.phase !== 'toNode' && t.phase !== 'work' && t.phase !== 'back')) return null;
  const back = t.phase === 'back', f = Math.max(0, Math.min(1, t.phase === 'work' ? 1 : back ? t.timer / t.walk : 1 - t.timer / t.walk));
  const pts = [[b.x + 0.5, b.y + 0.5]];
  for (const q of t.path) pts.push([(q % S.W) + 0.5, ((q / S.W) | 0) + 0.5]);
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.sqrt(dist2(pts[i][0], pts[i][1], pts[i - 1][0], pts[i - 1][1])));
  const len = L[L.length - 1], end = Math.max(len * 0.5, len - (DIGCART.tools[b.type] || DIGCART.tools.mine)[1] - 0.12), d = f * end; // (it stops with its tool at the deposit)
  const at = (q) => {
    q = Math.max(0, Math.min(len, q)); let i = 1; while (i < L.length - 1 && q > L[i]) i++;
    const l = L[i] - L[i - 1], k = l ? (q - L[i - 1]) / l : 0; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
  };
  const [x, y] = at(d), p = at(d - 0.25), n = at(d + 0.25); // (it leans into its corners)
  let a = datan2(n[1] - p[1], n[0] - p[0]);
  if (back) { const e = f > 0.5 && t.good ? Math.min(1, (t.walk - t.timer) / DIGCART.turn) : 1; a += Math.PI * e * e * (3 - 2 * e); }
  return { x, y, a, d: back ? -d : d, out: Math.max(0, Math.min(1, (d - 0.3) / 0.35)) };
}

/** Draw the cart c (partsCartAt) of building b at screen point x, y, s px a tile. */
function partsCart(ctx, x, y, s, c, b) {
  const t = b.mpDig, [tool] = DIGCART.tools[b.type] || DIGCART.tools.mine, work = t.phase === 'work', sz = s * DIGCART.size;
  const fr = (v) => ((Math.floor(v) % 4) + 4) % 4, body = artFor('digcart', b.owner), turn = work ? fr(R.time * (tool === 'laser' ? 0 : 14) + b.id) : 0;
  const car = ART[`digcart@${artTeam(b.owner)}-f${fr(c.d / DIGCART.step)}`] || body, top = ART[`digcart-${tool}-f${turn}`], load = t.good && DIGCART.loads.has(t.good) ? ART['digcart-load-' + t.good] : null;
  if (work && tool !== 'laser') { const j = dsin(R.time * 34) * 0.008 * s; x += dcos(c.a) * j; y += dsin(c.a) * j; }
  ctx.save(); ctx.globalAlpha *= c.out;
  drawBotShadow(ctx, { face: c.a }, x, y, s * 0.27, s * 0.18);
  if (car) drawArt(ctx, car, x, y, sz, c.a);
  else { // (its picture isn't in yet)
    ctx.save(); ctx.translate(x, y); ctx.rotate(c.a); ctx.fillStyle = '#c08a24'; ctx.fillRect(-s * 0.26, -s * 0.15, s * 0.4, s * 0.3); ctx.fillStyle = PLAYER_COLORS[b.owner] || '#9ba4b4'; ctx.fillRect(-s * 0.2, -s * 0.13, s * 0.26, s * 0.04); ctx.fillRect(-s * 0.2, s * 0.09, s * 0.26, s * 0.04); ctx.restore();
  }
  if (load) drawArt(ctx, load, x, y, sz, c.a);
  if (work && tool === 'laser' && fr(R.time * 1.3 + b.id * 0.3) < 3) { // (its beam plays over the cluster, with a pause now and then)
    const w = dsin(R.time * 2.6 + b.id) * 0.22, cx = dcos(c.a), cy = dsin(c.a), x0 = x + cx * s * 0.3, y0 = y + cy * s * 0.3, x1 = x + (cx * 0.62 - cy * w) * s, y1 = y + (cy * 0.62 + cx * w) * s, k = 0.85 + 0.15 * dsin(R.time * 53);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const [q, col, al] of [[0.07, '150,80,255', 0.3], [0.03, '190,140,255', 0.65], [0.01, '255,255,255', 0.95]]) { ctx.strokeStyle = `rgba(${col},${al * k})`; ctx.lineWidth = Math.max(1, s * q); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    harvGlow(ctx, x1, y1, s * 0.14, [190, 140, 255], 0.85 * k); ctx.restore();
  }
  if (top) drawArt(ctx, top, x, y, sz, c.a);
  ctx.restore();
}

function partsDrawOver(ctx, ox, oy, z, inView) {
  if (z < 9) return;
  for (const b of S.buildings) {
    if (!b.mpDig || b.dead || !b.mpDig.path) continue;
    const c = partsCartAt(b);
    if (!c || !(c.out > 0) || !inView(c.x, c.y, 1) || (typeof fogDark === 'function' && fogDark(Math.floor(c.y) * S.W + Math.floor(c.x)))) continue;
    if (typeof skyAt === 'function') skyAt(c.x, c.y); // (Moving night: in the light there)
    partsCart(ctx, ox + c.x * z, oy + c.y * z, z, c, b);
  }
  if (typeof skyBack === 'function') skyBack();
}

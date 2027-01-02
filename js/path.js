'use strict';
/*
 * Terrafall — A* pathfinding on the tile grid (8 directions, no corner cutting).
 * Buildings block movement except for the start and goal tiles, so bots can walk out of
 * and into buildings. Paths make travel cheaper (unless taken the wrong way up a one-way path);
 * resource tiles are slower to cross.
 */

const _pf = { n: 0, g: null, from: null, stamp: null, closed: null, pkS: null, pkD: null, tc: null, tcS: null, cls: null, work: 0, sum: 0, gen: 0, heap: new MinHeap() };

function _pfEnsure(N) {
  if (_pf.n === N) return;
  _pf.n = N;
  _pf.g = new Float32Array(N);
  _pf.from = new Int32Array(N);
  _pf.stamp = new Uint32Array(N);
  _pf.closed = new Uint32Array(N);
  _pf.pkS = new Uint32Array(N); // (opts.safe: the tiles of the gun cover a route starts in that it may cross to get out)
  _pf.pkD = new Uint8Array(N);
  _pf.tc = new Float64Array(N); // (tileCost as asked this search, for the tiles it's the same for either way: see findPath)
  _pf.tcS = new Uint32Array(N);
  _pf.cls = new Uint32Array(N); // (this search's number * 4 + what tile t is to it: 1 shut or done with, 2 open, 3 to be looked into each time)
  _pf.gen = 0;
}

/**
 * Cost of crossing tile t while moving in direction (dx, dy); off-road tiles cost `offMul` times more. `lane` is the
 * bot's speed factor on an Express lane (laneSpeed; 0 for one barred from the lane: it takes the service path, either
 * way, at Asphalt speed).
 */
function tileCost(t, dx, dy, offMul, lane) {
  if (S.tidal && S.tidal[t] && flatsClosing()) return 40; // the tide is about to cover the flats: keep off them
  if (S.bt && S.bt.ps.length && tideAt(t)) return offMul / BLOOM_TIDE.slow; // the Bloom tide: no road there, and half speed on foot (BLOOM_TIDE)
  if (S.fs && S.fs.on && fsAt(t)) return offMul / FLOOD.slow; // Flood season's flood: no road there, wading at half speed (FLOOD)
  if (S.ice) { const c = iceCost(t); if (c) return offMul * c; } // (Under the Ice: broken ice at half speed, and not where more is about to fall)
  if (S.forest) { const c = woodCost(t); if (c) return offMul * c; } // (The Giant Forest: not under a tree on fire, if there is another way)
  if (S.geode) { const c = gemCost(t); if (c) return offMul * c; } // (The Geode: not through burning light, if there is another way)
  if (S.cald) { const c = caldCost(t); if (c) return offMul * c; } // (Emerald Caldera: not into a tube about to flood, if there is another way)
  if (S.salt) { const c = saltCost(t); if (c) return offMul * c; } // (The Salt Mirror: around cracked salt)
  const r = S.road[t];
  if (r) {
    // (An Express lane's service path, for a bot barred from the lane: either way, at Asphalt speed: onShoulder.)
    if (!lane && S.pave[t] === 3 && r >= 2) return ROAD_PREFERENCE / PAVE[2].speed;
    // The wrong way up a one-way road: slow, plus a penalty so bots only do it when there's no other way.
    if (r >= 2 && dx * ROAD_DIRS[r][0] + dy * ROAD_DIRS[r][1] < 0) return 1 / ONEWAY_WRONG + 2;
    if (S.pave[t] === 3) return ROAD_PREFERENCE / (lane || PAVE[2].speed);
    return ROAD_PREFERENCE / PAVE[S.pave[t] || 1].speed;
  }
  if (S.bAt[t]) return passTile(t) ? ROAD_PREFERENCE / PAVE[throughPave(t)].speed : 1; // an Outpost a road runs through (as fast as the road into it), or the building a trip starts or ends at
  if (S.ramp[t]) return offMul / SLOPE_SPEED;
  if (S.ford && S.ford[t] && S.terrain[t] === T_WATER) return FORD_COST * offMul; // wading a ford: slow
  if (S.rail && S.rail[t]) return offMul + RAIL_SIG.walk; // track (off a level crossing): robots cross it, but don't walk along it (trains hit what's on it)
  return (S.res[t] ? 1.5 : 1) * offMul;
}

/** What stepping into tile t's grove costs player p's robot on top of the going: GROVE.path by its stage if a foe planted it, else 0. */
function groveCost(t, p) {
  const o = S.grvO ? S.grvO[t] - 1 : -1;
  if (o < 0 || o === p || !foes(o, p)) return 0;
  const g = S.grove[t];
  return GROVE.path[g < GROVE.young ? 0 : g < GROVE.mature ? 1 : 2];
}

const _DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
const _DX = Int32Array.from(_DIRS, (d) => d[0]), _DY = Int32Array.from(_DIRS, (d) => d[1]); // (the same steps, for findPath's inner loop)

/**
 * Returns an array of tile indices from the tile after (sx, sy) up to and including (gx, gy),
 * an empty array if already there, or null if the goal cannot be reached. With `avoidFor` set to
 * a player id, tiles in that player's enemies' territory cost much more.
 * opts.roadOnly: only road tiles (plus the start and goal), straight moves only (haulers).
 * opts.offMul: how many times more an off-road tile costs (bots that are slow off roads).
 * opts.who: the player whose bot this is (only its own Gates let it through).
 * opts.breach: an armed warbot: enemy Walls and Gates count as passable but dear (BREACH_COST plus
 *   their armor), so it goes round a short way and plans to shoot through a long one.
 * opts.cover: a player id (the army on the march): tiles its enemies' guns reach cost COVER_COST more (dangerMap).
 * opts.coverMap: the same from a map of its own (1 where a gun reaches): the Murmur's on Active (murmurGunMap).
 * opts.rad: tiles in a radiation zone cost RAD.path more (a rival's army on the march); with `avoidFor` set they always do.
 * opts.grove: a player id (a rival's robot): tiles of a foe's grove cost GROVE.path more by its stage (groveCost), so it
 *   goes round where the way round is short and through where there is none. Unset (and nothing) with no groves.
 * opts.ew: stage 4's earthworks (S.ewK): 1 a light robot (an Earth Bank, a Fire Trench or Dragon's Teeth cost EW.path more
 *   to cross), 2 a heavy one (banks and teeth are closed to it), 3 a heavy army's (a foe's are open but dear, BREACH_COST
 *   and their strength: it plans to shoot through, ewBreachHit). Unset with no earthworks. Water standing from a Sluice
 *   (S.fld 3) is closed to everyone, the goal aside.
 * opts.safe: a danger map (dangerMap): a goods carrier's way round enemy guns, or none. Tiles a gun covers (bit 1) are
 *   closed, but for the first SAFE_POCKET tiles out of the cover it starts in (see safeRoute).
 * opts.level: the route stays on the level it starts on (the surface, or the caves under it: UG).
 * opts.climb: what a cliff one level high costs an Ironback (jugCliff); unset, a cliff is shut. opts.noTun: no tunnels (it is too wide).
 * opts.maxExpanded: bound a speculative route search. Actual movement uses the full search.
 * opts.lane: the bot's speed factor along an Express lane (laneSpeed), 0 or unset for a bot barred from the lane: it
 *   goes along the lane's service path instead (onShoulder), either way, at Asphalt speed.
 *
 * An overpass (S.over) carries two roads that cross without meeting: nobody turns on one. A route only goes onto
 * an overpass straight on and out the far side: one move from the tile before it to the tile after it (across any
 * overpasses in a row), costing every step, with the overpass tiles kept in the path so bots drive over them. A
 * route may still start on one (any way off it) or end on one (from any side).
 */
function findPath(sx, sy, gx, gy, avoidFor, opts) {
  const roadOnly = !!(opts && opts.roadOnly), offMul = (opts && opts.offMul) || 1, lane = (opts && opts.lane) || 0;
  const who = opts ? opts.who : undefined, breach = !!(opts && opts.breach), crush = (opts && opts.crush) || 1; // (crush: the Earthshaker's, what a Wall counts for: SHAKER.breach)
  const ferryOk = who !== undefined && !(opts && opts.noFerry) && navalOk();
  const airOk = who !== undefined && !(opts && opts.noAir) && airLines().size > 0; // (Workers, Haulers and Warbots ride Airship lines)
  const lineTile = (t) => (ferryOk && ferryLink(t) >= 0) || (airOk && airLink(t) >= 0); // a Port or Mast where a ride starts
  const guns = avoidFor !== undefined && avoidFor >= 0 && typeof dangerMap === 'function' && S.players[avoidFor] ? dangerMap(avoidFor) : null;
  const rad = (opts && opts.rad) || (avoidFor !== undefined && avoidFor >= 0) ? (S.rads && S.rads.length && typeof radMap === 'function' ? radMap() : null) : null; // (radiation: robots that don't fight, and a rival's army, go round)
  const safe = (opts && opts.safe) || null, level = !!(opts && opts.level);
  const cover = opts && opts.coverMap ? opts.coverMap : opts && opts.cover !== undefined && S.players[opts.cover] ? dangerMap(opts.cover) : null;
  const grv = opts && opts.grove !== undefined && S.grove ? opts.grove : -1;
  const sea = !!S.ocean && who !== undefined; // (The Gray Sound: a foe's whole dome is shut, js/ocean.js)
  const ewo = opts && opts.ew && S.ewK ? opts.ew : 0, fld = S.fld || null; // (stage 4: earthworks and floods)
  const W = S.W, H = mapRows(), N = W * H, ov = anyOverpass();
  _pf.work = 0;
  if (!inMap(gx, gy)) return null;
  const start = sy * W + sx, goal = gy * W + gx;
  if (start === goal) return [];
  if (!walkable(goal)) return null;
  const climb = (opts && opts.climb) || 0; // (an Ironback: over a cliff one level high, at this cost)
  _pfEnsure(N);
  if (_pf.gen >= 0x3ffffffe) { _pf.n = 0; _pfEnsure(N); } // (cls holds the search's number in 30 bits)
  const gen = ++_pf.gen;
  const g = _pf.g, from = _pf.from, stamp = _pf.stamp, closed = _pf.closed, heap = _pf.heap, pkS = _pf.pkS, pkD = _pf.pkD; // (after _pfEnsure: a session's first search made them)
  // What a search asks of each tile is asked once and kept for its run (nothing in the game changes meanwhile): tileCost,
  // where it's the same whichever way the tile is crossed (not a one-way road or a lane), and whether the tile is open to
  // it. A march across a Planetary map asked for each from every side, and its searches held the game up for a third of
  // a second at a time (Dec 22 2026).
  const terrain = S.terrain, road = S.road, bAt = S.bAt, elev = S.elev, ramp = S.ramp, ownerAt = S.owner, over = S.over, ewK = S.ewK, ewH = S.ewH;
  const tc = _pf.tc, tcS = _pf.tcS, cls = _pf.cls, gen4 = gen * 4, avoid = avoidFor !== undefined;
  const wade = S.ford !== null && S.ford !== undefined ? S.ford : null; // (as groundLike)
  const costOf = (t, dx, dy) => {
    if (tcS[t] === gen) return tc[t];
    const c = tileCost(t, dx, dy, offMul, lane);
    if (road[t] < 2) { tcS[t] = gen; tc[t] = c; }
    return c;
  };
  const clsOf = (t) => {
    let k = 3;
    if (!walkable(t)) k = 1;
    else if (!bAt[t] && t !== goal && !(fld && fld[t] === 3) && !(ewo && ewK[t] && ewH[t]) && !(sea && seaGlass(t))) k = roadOnly && !roadLike(t) ? 1 : 2;
    cls[t] = gen4 + k;
    return k;
  };
  heap.clear();
  const top = topPave(), minStep = ROAD_PREFERENCE / Math.max(PAVE[top].speed, top === 3 ? lane : 0);
  const ugk = S.ug ? S.ug.k : 0, sh = ugk ? ugTop() : S.H, gyp = ugPlanY(gy); // (caves: how far it is on the plan, a cave lying right under its surface; never more than the way there)
  // (To the great cavern under them, or out of it: by whichever of its ways down is the shortest. ends: how far round to the end on this side, dl: the rest.)
  const low = ugk && S.uc ? ucTop() : Infinity, gd = gy >= low, ends = low < Infinity ? ucWays().map((T) => { const a = T.p[gd ? 0 : 1], b = T.p[gd ? 1 : 0], x = Math.abs((b % W) - gx), y = Math.abs(ugPlanY((b / W) | 0) - gyp); return { x: a % W, y: ugPlanY((a / W) | 0), dl: tunLen(T) + Math.max(x, y) + 0.4142 * Math.min(x, y) }; }) : null;
  const h = (i, j) => {
    if (ends && j >= low !== gd) {
      const y = ugk && j >= sh ? j - ugk : j; let m = Infinity;
      for (const e of ends) { const a = Math.abs(i - e.x), b = Math.abs(y - e.y); m = Math.min(m, Math.max(a, b) + 0.4142 * Math.min(a, b) + e.dl); }
      return m * minStep;
    }
    const dx = Math.abs(i - gx), dy = Math.abs((ugk && j >= sh ? j - ugk : j) - gyp);
    return (Math.max(dx, dy) + 0.4142 * Math.min(dx, dy)) * minStep;
  };
  g[start] = 0; stamp[start] = gen; from[start] = -1;
  if (safe && (safe[start] & 1)) { pkS[start] = gen; pkD[start] = 0; }
  // (opts.safe: may the route step from cur onto tile t? Not into a gun's cover, unless still getting out of the one it started in.)
  const shut = (cur, t) => (safe[t] & 1) !== 0 && (pkS[cur] !== gen || pkD[cur] >= SAFE_POCKET);
  const pocket = (cur, t) => { if (safe[t] & 1) { pkS[t] = gen; pkD[t] = pkD[cur] + 1; } };
  heap.push(start, h(sx, sy));
  // Straight on from cur onto overpass tile a (direction dir) and out the far side: the tile after it (and after any
  // more overpasses in a row), or the goal if it lies on one of them. The way there is kept as from = -2 - cur.
  const overpass = (cur, a, dir, wall) => {
    const dx = dir[0], dy = dir[1];
    if (safe && (safe[a] & 1)) return;
    let ng = g[cur] + (tileCost(cur, dx, dy, offMul, lane) + tileCost(a, dx, dy, offMul, lane)) * 0.5 + wall + extra(a);
    let ai = a % W, aj = (a / W) | 0, b = a;
    while (b !== goal && S.over[b]) {
      const bi = ai + dx, bj = aj + dy;
      if (bi < 0 || bj < 0 || bi >= W || bj >= H) return;
      const nb = bj * W + bi;
      if (!walkable(nb) || !canStep(b, nb) || (safe && (safe[nb] & 1))) return;
      let w = 0;
      if (S.bAt[nb] && nb !== goal && !passTile(nb, who) && !(lineTile(nb) && getE(S.bAt[nb]).owner === who)) {
        if (!breach || !breachable(nb, who)) return;
        w = (BREACH_COST + Math.max(0, getE(S.bAt[nb]).armor) * BREACH_PER_ARMOR) * crush;
      }
      if (roadOnly && !roadLike(nb) && nb !== goal && !(ferryOk && ferryLink(nb) >= 0)) return;
      ng += (tileCost(b, dx, dy, offMul, lane) + tileCost(nb, dx, dy, offMul, lane)) * 0.5 + w + extra(nb);
      b = nb; ai = bi; aj = bj;
    }
    if (closed[b] === gen) return;
    if (stamp[b] !== gen || ng < g[b]) {
      stamp[b] = gen; g[b] = ng; from[b] = -2 - cur;
      heap.push(b, ng + h(ai, aj));
    }
  };
  // What entering tile t costs on top of the going (as below): enemy land and guns, and the army's cover.
  const extra = (t) => {
    let e = 0;
    if (avoidFor !== undefined) { const o = S.owner[t]; if (o >= 0 && o !== avoidFor) e += 6; if (guns && guns[t]) e += DANGER_COST; }
    if (cover && (cover[t] & 1)) e += COVER_COST;
    if (rad && rad[t]) e += RAD.path;
    if (grv >= 0 && S.grove[t]) e += groveCost(t, grv);
    return e;
  };
  let expanded = 0;
  const big = !!(S.ug && opts && opts.noTun);
  const most = opts?.maxExpanded || N;
  while (heap.size) {
    const cur = heap.pop();
    if (closed[cur] === gen) continue;
    closed[cur] = gen; cls[cur] = gen4 + 1;
    if (cur === goal) break;
    if (++expanded > most) break;
    const ci = cur % W, cj = (cur / W) | 0;
    const gc = g[cur], ec = elev[cur], curRoad = road[cur], oneWay = curRoad >= 2, groundC = terrain[cur] === T_GROUND, likeC = groundC || (wade !== null && wade[cur] === 1);
    const cc = oneWay ? 0 : costOf(cur, 0, 0);
    // (Bots follow roads round their corners: no cutting diagonally on or off a road. Diagonals: only on open ground.)
    const dirs = roadOnly || curRoad || !groundC ? 4 : 8;
    for (let d = 0; d < dirs; d++) {
      const dx = _DX[d], dy = _DY[d], ni = ci + dx, nj = cj + dy;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nt = cur + dy * W + dx;
      let k = cls[nt] - gen4;
      if (k <= 0) k = clsOf(nt);
      if (k === 1) continue; // (looked round already, or not open ground, a bridge or a tunnel; with roadOnly, not road)
      let wall = 0;
      if (k === 3) {
        if (fld && fld[nt] === 3 && nt !== goal) continue; // (under a Sluice's flood: nobody walks there)
        if (ewo && ewK[nt] && ewH[nt]) { // (an earthwork: EW)
          const ek = ewK[nt];
          if (ewo >= 2 && ek !== 2) { if (ewo < 3 || d >= 4 || !foes(S.ewO[nt] - 1, who)) continue; wall = BREACH_COST + (ewH[nt] / EW.breach) * BREACH_PER_ARMOR; }
          else wall = EW.path[EW_KINDS[ek]];
        }
        if (bAt[nt] && nt !== goal && !passTile(nt, who) && !(lineTile(nt) && getE(bAt[nt]).owner === who)) {
          if (!breach || d >= 4 || !breachable(nt, who)) continue;
          wall = (BREACH_COST + Math.max(0, getE(bAt[nt]).armor) * BREACH_PER_ARMOR) * crush;
        }
        if (sea) { // (in through a foe's whole glass: only by breaking it, from straight in front)
          const g = seaShut(who, cur, nt);
          if (g) { if (!breach || d >= 4) continue; wall += BREACH_COST + g.gl.hp * BREACH_PER_ARMOR; }
        }
        if (roadOnly && !roadLike(nt) && nt !== goal && !(ferryOk && ferryLink(nt) >= 0) && !(airOk && airLink(nt) >= 0)) continue;
      }
      if (d >= 4) {
        if (road[nt] || terrain[nt] !== T_GROUND) continue;
        // Diagonal: only across flat ground, and no cutting corners past blocked tiles.
        const a = cur + dx, b = nt - dx;
        if (elev[nt] !== ec || elev[a] !== ec || elev[b] !== ec || terrain[a] !== T_GROUND || terrain[b] !== T_GROUND) continue;
        if ((bAt[a] && a !== goal) || (bAt[b] && b !== goal)) continue;
        if (sea && (seaShut(who, cur, a) || seaShut(who, cur, b))) continue; // (nor past the edge of a foe's glass)
        if (ewo >= 2 && (t4Shut(a, true) || t4Shut(b, true))) continue; // (no slipping a heavy robot diagonally through a line of earthworks)
      } else {
        // (canStep: cliffs block; ramps connect levels)
        if (likeC && (terrain[nt] === T_GROUND || (wade !== null && wade[nt] === 1))) {
          const de = ec - elev[nt];
          if (de !== 0 && !((de === 1 || de === -1) && (ramp[cur] === 1 || ramp[nt] === 1))) { if (!climb || !jugCliff(cur, nt)) continue; wall += climb; }
        } else if (!canStep(cur, nt)) continue;
        if (ov && road[nt] && over[nt] && nt !== goal) { overpass(cur, nt, _DIRS[d], wall); continue; }
      }
      if (big && S.cave[nt] === 3 && !wkRoomy(nt)) continue; // (too big for a tunnel one tile wide)
      if (safe && shut(cur, nt)) continue;
      const far = d < 4 ? 1 : 1.4142;
      let ng = gc + far * ((oneWay ? costOf(cur, dx, dy) : cc) + (tcS[nt] === gen ? tc[nt] : costOf(nt, dx, dy))) * 0.5 + wall;
      // Workers steer clear of enemy territory unless there is no other way, and well clear of enemy guns.
      if (avoid) { const o = ownerAt[nt]; if (o >= 0 && o !== avoidFor) ng += 6; if (guns && guns[nt]) ng += DANGER_COST; }
      // The army keeps out of the enemy's guns where the way round is short.
      if (cover && (cover[nt] & 1)) ng += COVER_COST * far;
      // Radiation: robots that don't fight (and a rival's army) go round a zone where the way round is short, in if sent there.
      if (rad && rad[nt]) ng += RAD.path * far;
      // A foe's grove: a rival's robots go round it where the way round is short (GROVE.path), through it where not.
      if (grv >= 0 && S.grove[nt]) ng += groveCost(nt, grv) * far;
      if (stamp[nt] !== gen || ng < g[nt]) {
        stamp[nt] = gen; g[nt] = ng; from[nt] = cur;
        if (safe) pocket(cur, nt);
        heap.push(nt, ng + h(ni, nj));
      }
    }
    // A Viaduct: drive straight across to the far abutment (anyone), at plain road cost.
    if (!bAt[cur]) {
      // (A natural opening down to a cave: anyone goes through, a road-bound robot where road runs up to it on both sides.)
      const nt = ugk && !level ? ugOpening(cur) : -1;
      if (nt >= 0 && closed[nt] !== gen && !(safe && (safe[nt] & 1)) && (!roadOnly || (tunRoad(ugNatAt(cur)) || nt === goal)) && !(opts && opts.noTun && ugNatAt(cur).sh && !ugNatAt(cur).wide)) {
        const ng = gc + tunLen(ugNatAt(cur)) * (tunRoad(ugNatAt(cur)) ? ROAD_PREFERENCE / PAVE[1].speed : offMul);
        if (stamp[nt] !== gen || ng < g[nt]) { stamp[nt] = gen; g[nt] = ng; from[nt] = cur; heap.push(nt, ng + h(nt % W, (nt / W) | 0)); }
      }
      continue; // (the rest: ways across from a building the bot goes through)
    }
    if (S.bAt[cur]) {
      const nt = viaLink(cur);
      if (nt >= 0 && closed[nt] !== gen && !(safe && (safe[nt] & 1))) {
        const ni = nt % W, nj = (nt / W) | 0;
        const ng = g[cur] + (Math.abs(ni - ci) + Math.abs(nj - cj)) * ROAD_PREFERENCE / PAVE[1].speed;
        if (stamp[nt] !== gen || ng < g[nt]) {
          stamp[nt] = gen; g[nt] = ng; from[nt] = cur;
          heap.push(nt, ng + h(ni, nj));
        }
      }
    }
    // A Sap Head's sap (stage 4): down at one end, up at the other (its owner's ground robots), as long as its route.
    if (S.bAt[cur] && who !== undefined) {
      const nt = sapLink(cur, who);
      if (nt >= 0 && closed[nt] !== gen && !(safe && (safe[nt] & 1))) {
        const ni = nt % W, nj = (nt / W) | 0;
        const ng = g[cur] + sapLen(cur) * SAP.cost * minStep;
        if (stamp[nt] !== gen || ng < g[nt]) {
          stamp[nt] = gen; g[nt] = ng; from[nt] = cur;
          heap.push(nt, ng + h(ni, nj));
        }
      }
    }
    // A tunnel (TUNNEL): down at one portal, up at the other (its owner's robots and vehicles), as long as the tunnel,
    // at road cost with road laid through it, else as off-road ground (closed to road-bound ones).
    if (S.tunnels && S.bAt[cur] && who !== undefined) {
      const T = tunAt(cur, who);
      if (T && !(opts && opts.noTun && !T.wide) && (!roadOnly || tunRoad(T)) && !(level && tunCave(T))) {
        const nt = tunOther(T, cur);
        if (closed[nt] !== gen && !(safe && (safe[nt] & 1))) {
          const ni = nt % W, nj = (nt / W) | 0;
          const ng = g[cur] + tunLen(T) * (tunRoad(T) ? ROAD_PREFERENCE / PAVE[1].speed : offMul);
          if (stamp[nt] !== gen || ng < g[nt]) {
            stamp[nt] = gen; g[nt] = ng; from[nt] = cur;
            heap.push(nt, ng + h(ni, nj));
          }
        }
      }
    }
    // A Port with a ferry line: take the ferry to the far Port (its owner's bots, Crawlers and creatures excepted).
    if (S.bAt[cur] && ferryOk) {
      const nt = ferryLink(cur);
      if (nt >= 0 && closed[nt] !== gen && getE(S.bAt[cur]).owner === who && !(safe && (safe[nt] & 1))) {
        const ni = nt % W, nj = (nt / W) | 0;
        const ng = g[cur] + (Math.sqrt((ni - ci) * (ni - ci) + (nj - cj) * (nj - cj)) * FERRY_COST + FERRY_BOARD) * minStep;
        if (stamp[nt] !== gen || ng < g[nt]) {
          stamp[nt] = gen; g[nt] = ng; from[nt] = cur;
          heap.push(nt, ng + h(ni, nj));
        }
      }
    }
    // A Mooring Mast on an Airship line: fly to the far Mast (its owner's Workers and Warbots).
    if (S.bAt[cur] && airOk) {
      const nt = airLink(cur);
      if (nt >= 0 && closed[nt] !== gen && getE(S.bAt[cur]).owner === who && !(safe && (safe[nt] & 1))) {
        const ni = nt % W, nj = (nt / W) | 0;
        const ng = g[cur] + (Math.sqrt((ni - ci) * (ni - ci) + (nj - cj) * (nj - cj)) * AIRSHIP.routeCost + AIRSHIP.routeBoard) * minStep;
        if (stamp[nt] !== gen || ng < g[nt]) {
          stamp[nt] = gen; g[nt] = ng; from[nt] = cur;
          heap.push(nt, ng + h(ni, nj));
        }
      }
    }
    // A Ropeway station: ride the cable to the far station (light bots of its owner only).
    if (S.bAt[cur] && !(opts && opts.noRope)) {
      const nt = ropeLink(cur);
      if (nt >= 0 && closed[nt] !== gen && passTile(nt, who) && !(safe && (safe[nt] & 1))) {
        const ni = nt % W, nj = (nt / W) | 0;
        const ng = g[cur] + Math.sqrt((ni - ci) * (ni - ci) + (nj - cj) * (nj - cj)) * minStep * ROPE_COST;
        if (stamp[nt] !== gen || ng < g[nt]) {
          stamp[nt] = gen; g[nt] = ng; from[nt] = cur;
          heap.push(nt, ng + h(ni, nj));
        }
      }
    }
  }
  _pf.work = expanded; // (tiles this search looked round: what it cost, the same on every machine)
  _pf.sum += expanded; // (and all searches so far: only ever what was added since a moment ago is asked, see routeSpent)
  if (closed[goal] !== gen) return null;
  const path = [];
  for (let t = goal; t !== start;) {
    path.push(t);
    let f = from[t];
    if (f <= -2) {
      // Straight over an overpass (or a few) from f: they go in the path too.
      f = -2 - f;
      const d = Math.abs(t - f) < W ? Math.sign(t - f) : Math.sign(t - f) * W;
      for (let k = t - d; k !== f; k -= d) path.push(k);
    }
    t = f;
  }
  path.reverse();
  return path;
}

/**
 * At least how many tiles a way from tile `start` to each of `goals` has in it, by whatever costs it is looked for
 * (findPath's list, for player who's robots): Map goal -> tiles; one it can't get to, or over `most` tiles off, is left out. One quick look round,
 * step by step as findPath steps, but through every building and past every danger, so never more than the way there is.
 * With it a search among several goals knows which can't do better than the one it has, and leaves those ways alone.
 */
function leastSteps(start, goals, who, most = 60000) {
  const W = S.W, H = mapRows(), N = W * H, terrain = S.terrain, elev = S.elev, road = S.road, out = new Map(), want = new Set(goals), far = new Uint16Array(N), q = [start], jump = new Map();
  for (const b of S.buildings) { // (the ways across from a building: a Viaduct, a tunnel, a Sap Head's sap, a Ropeway)
    if (b.dead || !b.built || (b.type !== 'viaduct' && b.type !== 'portal' && b.type !== 'ropeway' && !BDEFS[b.type].saphead && !BDEFS[b.type].sapexit)) continue;
    const t = b.y * W + b.x, l = [viaLink(t), ropeLink(t), who !== undefined ? sapLink(t, who) : -1], T = S.tunnels && who !== undefined ? tunAt(t, who) : null;
    if (T) l.push(tunOther(T, t));
    jump.set(t, l.filter((u) => u >= 0));
  }
  far[start] = 1; // (tiles and one)
  for (let n = 0; n < q.length && want.size; n++) {
    const c = q[n], i = c % W, j = (c / W) | 0, d = far[c] + 1;
    if (want.delete(c)) { out.set(c, d - 2); if (!want.size) break; }
    if (d - 2 >= most) continue;
    const go = (t) => { if (!far[t]) { far[t] = d; q.push(t); } };
    const flat = !road[c] && terrain[c] === T_GROUND, e = elev[c], l = i > 0, r = i < W - 1, a = j > 0, z = j < H - 1;
    if (l && !far[c - 1] && walkable(c - 1) && canStep(c, c - 1)) go(c - 1);
    if (r && !far[c + 1] && walkable(c + 1) && canStep(c, c + 1)) go(c + 1);
    if (a && !far[c - W] && walkable(c - W) && canStep(c, c - W)) go(c - W);
    if (z && !far[c + W] && walkable(c + W) && canStep(c, c + W)) go(c + W);
    if (flat) for (let k = 0; k < 4; k++) {
      const dx = k & 1 ? 1 : -1, dy = k & 2 ? W : -W;
      if (!(k & 1 ? r : l) || !(k & 2 ? z : a)) continue;
      const t = c + dx + dy;
      if (!far[t] && !road[t] && terrain[t] === T_GROUND && elev[t] === e && terrain[c + dx] === T_GROUND && terrain[c + dy] === T_GROUND && elev[c + dx] === e && elev[c + dy] === e) go(t);
    }
    const o = S.ug ? ugOpening(c) : -1; if (o >= 0) go(o);
    const m = jump.get(c); if (m) for (const t of m) go(t);
  }
  return out;
}

/*
 * Walking time, for choosing who takes a job (dispatch: a site to build, a building to run). A Worker used to be
 * picked by the straight line, so the nearest one across a mountain walked the long way round and ran flat. Now
 * dispatch asks walkTimes how long each candidate's walk really is, and the walk on from the job to the nearest place
 * it can charge, and sends the nearest by walk that has the charge for both (see walkPick in sim.js).
 *
 * walkTimes searches outward from tile `goal` (Dijkstra, the cheapest first): `visit(t, s)` is called once for each
 * tile reached, in order, with s the seconds a Worker (at WORKER_SPEED, no research) takes to walk from t to the
 * goal: road at its surface's speed, off road at OFFROAD_SLOW, slower over resources, ramps and fords; round cliffs
 * and water as robots walk (canStep), along an Express lane's service path (onShoulder), and through no building but the goal and those a
 * road runs through (an Outpost, a Gate, a Viaduct, a Ropeway: their links too). Another building is the end of a
 * walk: visited (a Worker inside it, a Fuel Station), never walked through. The search stops when visit says true,
 * past `cap` seconds or after `maxTiles` tiles; it returns how many tiles it looked at. Nothing is kept between calls,
 * so it is the same on every machine in a multiplayer game.
 */
const _wj = { n: 0, g: null, stamp: null, closed: null, inv: null, invS: null, gen: 0, heap: new MinHeap() };
function walkPace(t) {
  const r = S.road[t];
  if (r) return PAVE[S.pave[t] === 3 ? 2 : S.pave[t] || 1].speed;
  if (S.bAt[t]) return passTile(t) ? PAVE[throughPave(t)].speed : 1;
  if (S.ramp[t]) return OFFROAD_SLOW * SLOPE_SPEED;
  if (S.ford && S.ford[t] && S.terrain[t] === T_WATER) return OFFROAD_SLOW * FORD_SLOW;
  return OFFROAD_SLOW * (S.res[t] ? 0.75 : 1);
}
function walkTimes(goal, who, cap, maxTiles, visit) {
  const W = S.W, H = mapRows(), N = W * H;
  if (_wj.n !== N) { _wj.n = N; _wj.g = new Float32Array(N); _wj.stamp = new Uint32Array(N); _wj.closed = new Uint32Array(N); _wj.inv = new Float64Array(N); _wj.invS = new Uint32Array(N); _wj.gen = 0; }
  const gen = ++_wj.gen, g = _wj.g, stamp = _wj.stamp, closed = _wj.closed, heap = _wj.heap, fld = S.fld || null;
  // (Each tile's pace is worked out once a search and kept for it: with a dozen repairs waiting, a big colony's dispatch
  // searched 160,000 tiles every quarter of a second, and asked it of each from every side: Dec 22 2026.)
  const slow = _wj.inv, slowS = _wj.invS, terrain = S.terrain, road = S.road, bAt = S.bAt, elev = S.elev, ramp = S.ramp, wade = S.ford !== null && S.ford !== undefined ? S.ford : null;
  const slowAt = (t) => { slowS[t] = gen; return slow[t] = 1 / walkPace(t); };
  heap.clear();
  g[goal] = 0; stamp[goal] = gen; heap.push(goal, 0);
  const inv = 1 / WORKER_SPEED;
  const reach = (cur, nt, s) => {
    if (closed[nt] === gen || s > cap) return;
    if (stamp[nt] !== gen || s < g[nt]) { stamp[nt] = gen; g[nt] = s; heap.push(nt, s); }
  };
  let seen = 0;
  while (heap.size) {
    const cur = heap.pop();
    if (closed[cur] === gen) continue;
    closed[cur] = gen;
    if (visit(cur, g[cur]) || ++seen >= maxTiles) break;
    if (cur !== goal && S.bAt[cur] && !passTile(cur, who)) continue; // (the end of a walk: not walked through)
    const ci = cur % W, cj = (cur / W) | 0, pc = slowS[cur] === gen ? slow[cur] : slowAt(cur), gc = g[cur], ec = elev[cur];
    const groundC = terrain[cur] === T_GROUND, likeC = groundC || (wade !== null && wade[cur] === 1), dirs = road[cur] || !groundC ? 4 : 8;
    for (let d = 0; d < dirs; d++) {
      const dx = _DX[d], dy = _DY[d], ni = ci + dx, nj = cj + dy;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nt = cur + dy * W + dx;
      if (closed[nt] === gen) continue;
      if (d >= 4) {
        if (road[nt] || terrain[nt] !== T_GROUND) continue;
        const a = cur + dx, b = nt - dx;
        if (terrain[a] !== T_GROUND || terrain[b] !== T_GROUND) continue;
        if (bAt[a] || bAt[b] || elev[nt] !== ec || elev[a] !== ec || elev[b] !== ec) continue;
      } else if (likeC && (terrain[nt] === T_GROUND || (wade !== null && wade[nt] === 1))) { // (canStep: cliffs block; ramps connect levels)
        const de = ec - elev[nt];
        if (de !== 0 && !((de === 1 || de === -1) && (ramp[cur] === 1 || ramp[nt] === 1))) continue;
      } else if (!canStep(cur, nt)) continue;
      if (!walkable(nt) || (fld && fld[nt] === 3)) continue;
      reach(cur, nt, gc + (d < 4 ? 1 : 1.4142) * 0.5 * (pc + (slowS[nt] === gen ? slow[nt] : slowAt(nt))) * inv);
    }
    if (S.bAt[cur]) {
      const v = viaLink(cur), r = ropeLink(cur);
      for (const nt of [v, r]) if (nt >= 0 && passTile(nt, who)) {
        const ni = nt % W, nj = (nt / W) | 0, L = nt === v ? Math.abs(ni - ci) + Math.abs(nj - cj) : Math.sqrt((ni - ci) ** 2 + (nj - cj) ** 2);
        reach(cur, nt, gc + (L * inv) / PAVE[1].speed);
      }
      // (a tunnel of its own: as long as the tunnel, at road pace with road laid through it, else off-road: TUNNEL)
      const T = S.tunnels && who !== undefined ? tunAt(cur, who) : null;
      if (T) reach(cur, tunOther(T, cur), gc + (tunLen(T) * inv) / (tunRoad(T) ? PAVE[1].speed : OFFROAD_SLOW));
    } else if (S.ug) { const nt = ugOpening(cur); if (nt >= 0) reach(cur, nt, gc + (tunLen(ugNatAt(cur)) * inv) / (tunRoad(ugNatAt(cur)) ? PAVE[1].speed : OFFROAD_SLOW)); } // (a natural opening down to a cave)
  }
  return seen;
}

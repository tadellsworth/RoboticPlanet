/*
 * Cave hubs: caves (UG, js/caves.js) linked by rail, planned and built in one order. The rules only, part of the simulation: what the
 * player sees of it is not here. Everything a link is made of is there without it (a Bore, Rail Stations, track, lining, a Freight Train);
 * this works out the lot between two places and then has it all done, step by step.
 *
 * Two functions for a screen to use:
 *   hubPlan(p, from, to)  the whole plan for colony p between two tiles, its price and its time, or why not. It changes nothing.
 *   hubsOf(p)             the links p has under way: how far each is, and what it waits for.
 * and two orders (js/orders.js): hubLink(from, to) starts one, hubOff(id) calls one off.
 *
 * hubPlan returns {
 *   why    '' if it can be done, or the plain reason it can't (the rest is then filled in as far as it got)
 *   fix    null, or the button that helps with `why`: { label, to: 'bld' | 'bot' | 'build', id (a building's or a robot's), type (what to build) }
 *   miss   [{ k: 'goods' | 'busy' | 'workers' | 'rival', text, fix }]: what it will have to wait for on the way. None of it stops the order
 *   from, to   { t: the tile asked for, cave: the cave's id (0: the surface), st: the Rail Station's tile (-1: not known yet, only a rough patch is),
 *              id: the station standing there (0: a new one), rough: 1 when only a Survey's patch is known of that cave }
 *   via    'bore' (a new tunnel), 'tunnel' (one of p's own, put right if need be), 'opening' (down a natural opening) or 'none' (joined already: only a train, or road to new mines, is missing)
 *   tun    the tunnel's id for 'tunnel' and 'opening', else 0
 *   bore   [tiles] to cut, from the `from` end to the `to` end, both portals included ('bore' only, else [])
 *   ends   [tile, tile]: where the tunnel comes out at the `from` end and at the `to` end (a portal, or the opening's tile)
 *   mend   [tiles] where a lost portal is put up again
 *   ways   [[tiles], [tiles]]: the line from each station to its end of the tunnel, new and old track alike, in order
 *   track, ramps, road, stations   [tiles] of each that are new
 *   inside how many tiles of track are laid inside the tunnel
 *   train  1 if a Freight Train is built for it
 *   parts  [{ what, n, cost }]: the price item by item; cost the whole of it by good; short what storage lacks of it now
 *   secs   about how long it takes, all goods at hand; about: 1 when that and the price are a guess (a cave only surveyed)
 * }
 *
 * S.hubs: null, or the links under way: { id, o: owner, k: 0 a new Bore / 1 a tunnel of its own / 2 a natural opening / 3 joined by rail already (only a train or road is missing), e: its two ends, r: the Bore's
 * tiles (from end s's side; null: none), s: which end the Tunneler starts from, tn: the tunnel (0: not begun), u: the Tunneler sent, tr: 0 no train
 * yet, 1 ordered (at station ts), ts, w: what it waits for (HUB_WAIT, 0 nothing), wt: the tick since when, sd: the wait its owner was last told of,
 * nx: the tick of its next look for another way, t0: when it was ordered }
 * and an end: { c: cave id (0 the surface), t: the station's tile (-1 not known), b: the station (0 none), mk: 1 if the link built it, nx: the tick of
 * the next look at its track, no: 1 when no track could get through, q: [track it planned], rq: [road it planned], rd: 1 once its road is planned }.
 * S.hubN numbers them. Both are in saves and hashes, and only there once a link was ordered.
 */
const HUB = {
  near: 12,     // a Rail Station of yours within this many tiles of the spot is used; none, and one is built
  leash: 12,    // on the surface the tunnel comes up within this many tiles of the station (hubFar when there's no room)
  far: 24,
  open: 2,      // a tile of track on the surface weighs this much against one down in a cave (it can be bombed)
  dig: 0.25,    // a second of digging, against a tile of track in a cave
  land: 30,     // coming up in a territory its side doesn't hold, where no supply line runs through (Territories): as six tiles more to dig
  most: 6,      // links under way at once
  again: 300,   // ticks between two looks for a way when there was none
  tries: 4,     // tunnels tried before giving up on getting track to one
  road: 25,     // a new surface station gets a road to yours if that takes at most this many tiles
};
/** What a link waits for (its `w`), in words after 'It waits: '. */
const HUB_WAIT = {
  1: 'you have no Tunneler. Build one at a Bot Foundry',
  2: 'your Tunneler is busy. It goes when it is done there',
  3: 'your Tunneler can\'t drive to where the tunnel starts',
  4: 'it is short of goods',
  5: `you have ${MAX_SITES} building sites going, the most at once`,
  6: 'there is no room left for its Rail Station',
  7: 'no track gets through between its Rail Station and the tunnel',
  8: 'you have no Worker to lay the track inside',
  9: 'something stands where its portal goes',
  10: 'you have as many robots as you may, so no Freight Train is built',
  11: 'another colony holds the ground in that cave. Drive it out, or call the link off',
};

/* ------------------------------------------------------------------ the two places */

/** Does another colony hold ground in cave c, so far as p knows: it has been in there, or someone of its has? */
function hubTaken(p, c) { return !!c && ugKnows(p, c) >= 3 && ugTiles(c).some((t) => S.owner[t] >= 0 && S.owner[t] !== p); }
/** The level tile t is on: 0 the surface, a cave's id, or -1 in the rock between. */
function hubLevel(t) { if (!ugRow((t / S.W) | 0)) return 0; const c = ugCaveAt(t); return c ? c.id : -1; }
/** Is building b a Rail Station of p's trains run between (built or a site)? */
function hubStationOf(p, b) { return !!b && !b.dead && b.owner === p && !!BDEFS[b.type].station && !BDEFS[b.type].terminal; }
/** Can p's robots that build get to ground of area z: joined to its base, or one of its Workers stands in it? */
function hubReach(p, z) { return z >= 0 && (z === homeZone(p) || S.bots.some((u) => !u.dead && !u.tnI && u.owner === p && BOTS[u.type].build && botZone(u) === z)); }
/** The button for 'no Tunneler' and the like: a Tunneler of p's if it has one, its Bot Foundry, or the Bot Foundry to build. */
function hubFix(p, own) {
  const u = own && S.bots.find((v) => !v.dead && v.owner === p && BOTS[v.type].tunneler);
  if (u) return { label: 'Tunneler', to: 'bot', id: u.id };
  const f = S.buildings.find((b) => !b.dead && b.built && b.owner === p && b.type === 'foundry');
  return f ? { label: 'Bot Foundry', to: 'bld', id: f.id } : { label: 'Build a Bot Foundry', to: 'build', type: 'foundry' };
}
/** Bare ground for a Rail Station or a portal of p's: open and level, nothing on it or planned, no rival's, no hole; three of its sides open at least. */
function hubBare(p, t) {
  if (tunEndWhy(t) || (S.owner[t] >= 0 && S.owner[t] !== p) || S.plan[t] || (S.railPlan && S.railPlan[t]) || ugNatAt(t) || (S.uc && ucDigAt(t))) return false;
  let n = 0;
  for (const u of [t - 1, t + 1, t - S.W, t + S.W]) if (S.terrain[u] === T_GROUND && !S.bAt[u] && !S.res[u] && canStep(t, u)) n++;
  return n >= 3;
}
/** What p makes in cave c that a train can carry away: its mines and works there. */
function hubMakers(p, c) {
  return S.buildings.filter((b) => !b.dead && b.owner === p && b.y >= S.H && BDEFS[b.type].out && !BDEFS[b.type].store && !BDEFS[b.type].portal && Object.keys(BDEFS[b.type].out).some((g) => !isLiquid(g)) && ugCaveAt(tIdx(b.x, b.y)) === c);
}
/**
 * Where a new Rail Station of p's goes for tile t in cave c (null: on the surface), or -1. As near the spot as it fits; in a cave a mine of
 * p's draws it, best right beside one (its goods go over by conveyor, no Hauler needed), and with none there, the deposits do.
 */
function hubSpot(p, t, c, not) {
  const W = S.W, x = t % W, y = (t / W) | 0, list = [];
  if (!c) {
    for (let j = y - 8; j <= y + 8; j++) for (let i = x - 8; i <= x + 8; i++) if (inMap(i, j) && !ugRow(j)) { const u = tIdx(i, j); if (hubBare(p, u) && S.zone[u] === S.zone[t]) list.push([dist2(i, j, x, y), u]); }
  } else {
    const M = hubMakers(p, c), known = ugKnows(p, c) >= 3, R = !M.length && known ? ugTiles(c).filter((u) => S.res[u] && (!c.deep || !S.uc.seen || ucSaw(p, u))) : [];
    for (const u of ugTiles(c)) {
      if (!hubBare(p, u)) continue;
      const i = u % W, j = (u / W) | 0;
      let s = dist(i, j, x, y);
      if (M.length) s = s * 0.5 + Math.min(...M.map((b) => { const d = Math.max(Math.abs(b.x - i), Math.abs(b.y - j)); return d <= 1 ? -4 : dist(b.x, b.y, i, j); }));
      else if (R.length) s -= 0.12 * R.filter((r) => dist2(r % W, (r / W) | 0, i, j) <= 16).length;
      list.push([s, u]);
    }
  }
  list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, u] of list.slice(0, 40)) {
    if (not && not.has(u)) continue;
    const r = canPlace(p, 'station', u % W, (u / W) | 0);
    // (a cave nobody has been in yet, or whose tunnel isn't there: only the ground can be judged)
    if (r.ok || (c && (!hubReach(p, S.zone[u]) || /^Too far out/.test(r.reason)))) return u;
  }
  return -1;
}
/** One end of a link of p's at tile t (`first`: where it starts): { t, c: the cave or null, b: the station or null, st: its tile, rough }, or { why, fix }. */
function hubEnd(p, t, first) {
  const W = S.W;
  if (!Number.isInteger(t) || t < 0 || t >= W * mapRows()) return { why: 'Outside the map.' };
  let c = null, rough = 0;
  if (ugRow((t / W) | 0)) {
    const i = t % W, j = ugPlanY((t / W) | 0);
    c = ugCaveAt(t);
    if (c && !ugKnows(p, c)) c = null;
    if (!c) for (const q of S.ug.c) { // (a rough patch; or the rock right beside a cave it knows)
      const k = ugKnows(p, q), P = k === 1 ? ugPatch(q) : null;
      if (c || !k || (P ? dist2(i + 0.5, j + 0.5, P.x, P.y) > sq(P.r) : dist2(i, j, q.x, q.y) > sq(q.r + 3))) continue;
      if (P) { c = q; continue; }
      const near = ugTiles(q).filter((u) => dist2(u % W, ugPlanY((u / W) | 0), i, j) <= 9).sort((a, b) => dist2(a % W, (a / W) | 0, i, j + S.ug.k) - dist2(b % W, (b / W) | 0, i, j + S.ug.k) || a - b)[0];
      if (near !== undefined) { c = q; t = near; }
    }
    if (!c) return { why: 'That is solid rock, as far as you know. Survey with a Tunneler to find the caves first.', fix: hubFix(p, true) };
    rough = ugKnows(p, c) === 1 ? 1 : 0;
  }
  if (rough) return first ? { why: 'You hold nothing in that cave yet: start from a Rail Station or land of yours.' } : { t, c, b: null, st: -1, rough };
  if (S.owner[t] >= 0 && S.owner[t] !== p) return { why: 'Another colony holds that ground.' };
  if (S.owner[t] !== p && !(c && (!first || ugHolds(p, c)))) return { why: first ? 'Start from a Rail Station or land of yours.' : 'Pick land you hold on the surface, a Rail Station of yours or a cave you know.' };
  const at = S.bAt[t] ? getE(S.bAt[t]) : null;
  let b = hubStationOf(p, at) ? at : null;
  if (!b) {
    let bd = HUB.near * HUB.near + 0.01;
    for (const q of S.buildings) {
      if (!hubStationOf(p, q) || hubLevel(tIdx(q.x, q.y)) !== (c ? c.id : 0)) continue;
      const d = dist2(q.x, q.y, t % W, (t / W) | 0);
      if (d < bd) { bd = d; b = q; }
    }
  }
  const st = b ? tIdx(b.x, b.y) : hubSpot(p, t, c);
  if (st < 0) return { why: hubTaken(p, c) ? 'Another colony holds that cave: no ground is left there for a Rail Station of yours.' : `There is no room for a Rail Station ${c ? 'in that cave' : 'near there'}.` };
  return { t, c, b, st, rough };
}

/* ------------------------------------------------------------------ the way between them */

/** How far from station tile st to tile t, for weighing one tunnel against another: track on the surface weighs more (HUB.open). */
function hubFar(st, t) { return st < 0 ? 6 : (Math.abs((st % S.W) - (t % S.W)) + Math.abs(((st / S.W) | 0) - ((t / S.W) | 0))) * (ugRow((t / S.W) | 0) ? 1 : HUB.open); }
/**
 * The enemy guns p's robots keep clear of: [[id, owner, type, x, y, reach], ...], as the game last wrote them down (S.dng): the
 * same for the game as for a screen that asks for a plan (dangerMap in js/sim.js).
 */
function hubGuns(p) { return ((S.dng && S.dng.g) || []).filter((g) => foes(p, g[1])); }
/** Tiles by end E where a new tunnel of p's could come out: open ground clear of its station, near it on the surface, anywhere in a cave. */
function hubMouths(p, E, ban) {
  const W = S.W, out = [];
  if (E.rough) { const P = ugPatch(E.c); return [(clamp(Math.floor(P.y), 1, S.H - 2) + S.ug.k) * W + clamp(Math.floor(P.x), 1, W - 2)]; }
  const x = E.st % W, y = (E.st / W) | 0, no = (t) => ban.some((b) => Math.abs((b % W) - (t % W)) <= 1 && Math.abs(((b / W) | 0) - ((t / W) | 0)) <= 1);
  const clear = (t) => ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => { const b = S.bAt[t + j * W + i]; return b > 0; });
  if (E.c) { for (const t of ugTiles(E.c)) if (Math.abs((t % W) - x) + Math.abs(((t / W) | 0) - y) > 1 && hubBare(p, t) && clear(t) && !no(t)) out.push(t); return out; }
  const G = hubGuns(p), shot = (i, j) => G.some((g) => dist2(i, j, g[3], g[4]) <= g[5] * g[5]);
  for (const R of [HUB.leash, HUB.far]) {
    for (let j = y - R; j <= y + R; j++) for (let i = x - R; i <= x + R; i++) {
      if (!inMap(i, j) || ugRow(j) || i < 1 || j < 1 || i > W - 2 || j > S.H - 2) continue;
      const t = tIdx(i, j);
      if (dist2(i, j, x, y) <= R * R && Math.abs(i - x) + Math.abs(j - y) > 1 && S.zone[t] === S.zone[E.st] && hubBare(p, t) && clear(t) && !no(t) && !shot(i, j)) out.push(t);
    }
    if (out.length) break;
  }
  return out;
}
/** A straight run underground from tile a to tile b: { list (a first), secs of digging }, or null where it would pass under a chasm or lava, or is no run at all. */
function hubRun(a, b) {
  const W = S.W, f = ugFold(a), g = ugFold(b), gx = g % W, gy = (g / W) | 0, list = [a];
  let x = f % W, y = (f / W) | 0, secs = 0;
  if (Math.max(Math.abs(gx - x), Math.abs(gy - y)) < 2) return null;
  while (x !== gx || y !== gy) {
    x += Math.sign(gx - x); y += Math.sign(gy - y);
    const t = y * W + x;
    if (x !== gx || y !== gy) { if (!tunUnder(t)) return null; list.push(t); } else list.push(b);
    secs += tunDigTime(t);
  }
  return { list, secs };
}
/** The quickest dig from any tile of A to any of B round what a tunnel can't run under (chasms, lava): { list, secs }, or null. */
function hubBend(A, B) {
  const W = S.W, N = W * S.H, cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), heap = new MinHeap(), end = new Map(B.map((t) => [ugFold(t), t])), st = new Map(A.map((t) => [ugFold(t), t]));
  for (const t of st.keys()) { cost[t] = 0; heap.push(t, 0); }
  while (heap.size) {
    const c = heap.pri[0], t = heap.pop(), x = t % W, y = (t / W) | 0;
    if (c > cost[t]) continue;
    if (end.has(t) && !st.has(t)) {
      const list = [end.get(t)];
      let secs = 0;
      for (let k = t; from[k] >= 0; k = from[k]) { secs += tunDigTime(k); list.unshift(from[from[k]] < 0 ? st.get(from[k]) : from[k]); }
      if (list.length >= 3) return { list, secs };
      continue;
    }
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const u = (y + j) * W + x + i;
      if ((!i && !j) || x + i < 1 || y + j < 1 || x + i > W - 2 || y + j > S.H - 2 || !tunUnder(u)) continue;
      const n = c + tunDigTime(u) + (i && j ? 0.01 : 0);
      if (n < cost[u]) { cost[u] = n; from[u] = t; heap.push(u, n); }
    }
  }
  return null;
}
/**
 * The best way for p's trains between ends A and B, on different levels (`ban`: tunnel ends no track got to): a tunnel of its own there
 * already, a natural opening, or a new Bore (with supply lines on, one that comes up on a territory of its side's if it can), whichever is soonest done: { k: 'tunnel' | 'opening' | 'bore', T, x: [end at A, end at B], list, secs }, or null.
 */
function hubCross(p, A, B, ban = []) {
  const la = A.c ? A.c.id : 0, lb = B.c ? B.c.id : 0;
  let best = null;
  const take = (sc, o) => { if (!best || sc < best.sc) best = Object.assign(o, { sc }); };
  for (const T of S.tunnels || []) {
    if ((!tunCave(T) && !T.cave) || T.sh) continue;
    const a = T.p[0], b = T.p[T.p.length - 1], ka = hubLevel(a), kb = !T.op && T.cave ? T.cave : hubLevel(b);
    const x = ka === la && kb === lb ? [a, b] : ka === lb && kb === la ? [b, a] : null;
    if (!x || x.some((t) => ban.includes(t))) continue;
    if (T.nat) {
      if (T.plug) continue;
      if (x.some((t) => (S.owner[t] >= 0 && S.owner[t] !== p) || (S.rail[t] && wayOwner(t) !== p))) continue;
      take(hubFar(A.st, x[0]) + hubFar(B.st, x[1]), { k: 'opening', T, x, list: [], secs: 0 });
      continue;
    }
    if (T.o !== p) continue;
    const left = (T.op ? 0 : T.p.length - T.d) + (T.cv ? T.cv.reduce((n, c) => n + c[1] - c[0] + 1, 0) : 0), lost = tunLost(T).length, secs = left * (S.brock ? BROCK.dig : TUNNEL.soil) + lost * 20;
    take(hubFar(A.st, x[0]) + hubFar(B.st, x[1]) + secs * HUB.dig, { k: 'tunnel', T, x, list: [], secs });
  }
  if ((A.c && A.c.deep) || (B.c && B.c.deep)) return best; // (the great cavern, js/deep.js: too deep for a Bore, so only a way down that is there)
  const P = hubMouths(p, A, ban), Q = hubMouths(p, B, ban), W = S.W;
  // (Supply lines join the territories a tunnel's portals stand in: a way up on the station's own comes first, if its side holds that, else on any it
  // holds, where there is one in reach.)
  const mine = (m) => !!m && m.o >= 0 && teamOf(m.o) === teamOf(p), up = A.c ? B : A, own = S.terr && S.terr.sup && !up.c && up.st >= 0 ? ttyOf(up.st) : null;
  const good = (t) => (mine(own) ? ttyOf(t) === own : mine(ttyOf(t))), pick = !!own && (A.c ? Q : P).some(good), off = (t) => (pick && t < W * S.H && !good(t) ? HUB.land : 0);
  const q = Q.map((t) => { const f = ugFold(t); return [f % W, (f / W) | 0, hubFar(B.st, t) + off(t), t]; });
  let dug = false;
  for (const s of P) {
    const f = ugFold(s), x = f % W, y = (f / W) | 0, ds = hubFar(A.st, s) + off(s);
    for (const [gx, gy, dt, t] of q) {
      const L = Math.max(Math.abs(gx - x), Math.abs(gy - y));
      if (L < 2 || (best && ds + dt + L * (S.brock ? BROCK.dig : TUNNEL.soil) * HUB.dig >= best.sc)) continue;
      const r = hubRun(s, t);
      if (!r || r.list.length > TUNNEL.most) continue;
      dug = true;
      take(ds + dt + r.secs * HUB.dig, { k: 'bore', T: null, x: [s, t], list: r.list, secs: r.secs });
    }
  }
  if (!best && !dug && P.length && Q.length) { const r = hubBend(P, Q); if (r && r.list.length <= TUNNEL.most) best = { k: 'bore', T: null, x: [r.list[0], r.list[r.list.length - 1]], list: r.list, secs: r.secs, sc: 0 }; }
  return best;
}
/**
 * The way over a cave's floor from tile a to tile b (either may have a building on it or to come: a itself and b itself are left out), as track
 * (rail) or as road: [tiles], or null. For a cave no robot of p's can get into yet, and for road that keeps off the track.
 */
function hubFloor(p, a, b, rail, have) {
  const W = S.W, cost = new Map([[a, 0]]), from = new Map(), heap = new MinHeap(), done = new Set();
  heap.push(a, 0);
  while (heap.size) {
    const t = heap.pop();
    if (done.has(t)) continue;
    done.add(t);
    if (t === b) { const o = []; for (let k = from.get(t); k !== a && k !== undefined; k = from.get(k)) o.unshift(k); return o; }
    for (const d of [1, -1, W, -W]) {
      const u = t + d;
      if (done.has(u) || hubLevel(u) < 0) continue;
      if (u !== b && (S.terrain[u] !== T_GROUND || S.bAt[u] || (S.owner[u] >= 0 && S.owner[u] !== p) || ugNatAt(u))) continue;
      const mine = rail ? S.rail[u] : S.road[u] || (have && have.has(u));
      const c = cost.get(t) + (mine ? 0.15 : S.res[u] ? 8 : (rail ? S.road[u] : S.rail[u] || (S.railPlan && S.railPlan[u])) ? 6 : 1) + (from.has(t) && t - from.get(t) !== d ? 0.3 : 0);
      if (c < (cost.get(u) ?? Infinity)) { cost.set(u, c); from.set(u, t); heap.push(u, c); }
    }
  }
  return null;
}
/** Track for p from the station (or its site to be) on tile st to tunnel end x (`nat`: a natural opening, whose own tile takes track): { way: [tiles], add, ramps }, or null. */
function hubTrack(p, st, x, nat) {
  let way = null;
  if (!ugRow((x / S.W) | 0) || (hubReach(p, S.zone[st]) && buildZones(p).has(S.zone[st]))) {
    const r = pathRoute(p, 'rail', [st], x);
    if (r.why) return null;
    way = r.tiles.filter((t) => t !== st && (nat || t !== x));
  } else way = hubFloor(p, st, x, true);
  if (!way) return null;
  if (nat && way[way.length - 1] !== x) way.push(x);
  if (!way.length) return null;
  const ramps = [];
  for (let k = 1; k < way.length; k++) {
    const a = way[k - 1], b = way[k];
    if (Math.abs((a % S.W) - (b % S.W)) + Math.abs(((a / S.W) | 0) - ((b / S.W) | 0)) !== 1) continue;
    const at = cliffRamp(p, a, b, (u) => ramps.includes(u) || !!(S.bAt[u] && getE(S.bAt[u]) && getE(S.bAt[u]).type === 'ramp'));
    if (typeof at === 'number') ramps.push(at); else if (at === 'steep' || at === 'nope') return null;
  }
  return { way, add: way.filter((t) => !S.rail[t] && !railThru(t)), ramps };
}
/** Is the station on tile st joined by track to tunnel end x? */
function hubJoined(st, x, nat) {
  if (!S.rail || st < 0) return false;
  const c = railNet().comp, mine = railPlatforms(st % S.W, (st / S.W) | 0).map((t) => c[t]);
  if (!mine.length) return false;
  if (nat) return S.rail[x] > 0 && mine.includes(c[x]);
  return railPlatforms(x % S.W, (x / S.W) | 0).some((t) => mine.includes(c[t]) && railLevel(x, t));
}
/**
 * The road a station on tile st wants: in cave c, to each of p's mines there within STATION_REACH that isn't right beside it (its Haulers bring
 * the goods over); on the surface, to p's roads when they are near (HUB.road). [tiles still to lay]. `way`: track still to come, kept off.
 */
function hubRoads(p, c, st, b, way) {
  const W = S.W, x = st % W, y = (st / W) | 0, out = [];
  if (!c) {
    const s = b || { x, y, type: 'station', owner: p, id: 0 }, g = roadGoals(p, s);
    if (!g.stores.length || onHomeNet(s)) return out;
    // (from a side with no track on it: a train standing at the platform would shut the road)
    const net = roadNet(p), all = roadSides(p, x, y), free = all.filter((t) => !S.rail[t] && !(way && way.includes(t)));
    const q = roadSearch(p, free.length ? free : all, (t) => (net.comp[t] >= 0 && g.nets.has(net.comp[t])) || g.next[t], false);
    for (let k = q.end; k >= 0; k = q.prev[k]) if (!roadLike(k) && !planBy(k, p) && !(S.ug && tunRoadWay(k, p) >= 0 && S.bAt[k])) out.push(k);
    return out.length <= HUB.road ? out : [];
  }
  const have = new Set();
  for (const m of hubMakers(p, c)) {
    if (Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= 1 || dist(m.x, m.y, x, y) > STATION_REACH || (b && b.built && m.built && roadLinked(m, b))) continue;
    for (const t of hubFloor(p, st, tIdx(m.x, m.y), false, have) || []) { have.add(t); if (!S.road[t] && !planBy(t, p) && !out.includes(t) && !(way && way.includes(t))) out.push(t); }
  }
  return out;
}
/** The stretches of track train u is on. Down a tunnel, on a station's own tile or between two tiles of a curve: those it came from and goes on to. */
function hubTrainOn(u) {
  const deep = !!u.tnR && !u.inside, on = deep ? [] : trainComps(u); // (down there, the tile over it may be another line's)
  if (on.length || u.inside) return on;
  const c = railNet().comp, W = S.W, out = [];
  for (const t of [deep ? -1 : Math.floor(u.y) * W + Math.floor(u.x), ...(u.path ? [u.path[u.pi - 1], u.path[u.pi]] : [])]) {
    if (!(t >= 0 && t < W * mapRows())) continue;
    const b = S.bAt[t] ? getE(S.bAt[t]) : null;
    for (const k of railOn(t) ? [c[t]] : b && BDEFS[b.type].station ? railComps(b) : []) if (!out.includes(k)) out.push(k);
  }
  return out;
}
/** The Freight Trains the line of p's Rail Stations `sts` has: 2 when one runs on it, 1 when one is on order at a station of it, else 0. */
function hubTrains(p, sts) {
  const on = sts.filter((s) => s && !s.dead && s.built), line = [];
  for (const s of on) for (const k of railComps(s)) if (!line.includes(k)) line.push(k);
  if (S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].rail && hubTrainOn(u).some((k) => line.includes(k)))) return 2;
  return S.buildings.some((b) => hubStationOf(p, b) && b.yard && b.yard.freight > 0 && (on.includes(b) || railComps(b).some((k) => line.includes(k)))) ? 1 : 0;
}
/** Does a link of p's between stations a and b need no Freight Train of its own: one runs there or is on order, or comes with a link under way to the same station? */
function hubTrain(p, a, b) {
  const sts = [a, b].filter((s) => s && !s.dead);
  return hubTrains(p, sts) > 0 || (S.hubs || []).some((H) => H.o === p && H.e.some((E) => sts.some((s) => E.b === s.id)));
}
/** The Tunneler of p's to send for a dig from any of `starts` (tiles): { u, at: which of them, busy }, a free one before a busy one, then the nearest; { none: 1 } with no Tunneler, { no: 1 } when none can drive there. */
function hubTunneler(p, starts) {
  let best = null, any = false;
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || !BOTS[u.type].tunneler) continue;
    any = true;
    const busy = u.tnF || u.tnI || (u.task && u.task.type !== 'park') ? 1 : 0;
    starts.forEach((t, at) => {
      if (!busy && S.zone[t] !== botZone(u)) return;
      const d = busy * 1e6 + ugD(u.x, u.y, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5) + (busy && !hubReach(p, S.zone[t]) ? 1e5 : 0);
      if (!best || d < best.d) best = { u, at, busy, d };
    });
  }
  return best || (any ? { no: 1 } : { none: 1 });
}
/** A Freight Train's goods, from its rounds of parts. */
function hubTrainCost() { const r = BOTS.freight.round || { alloy: 1, chip: 1 }, out = {}; for (const g in r) out[g] = r[g] * (BOTS.freight.parts || 1); return out; }

/* ------------------------------------------------------------------ the plan */

/** The whole plan for colony p to link tile `from` and tile `to` by rail (the shape: at the top of this file). It only reads the game. */
function hubPlan(p, from, to) {
  const R = { why: '', fix: null, miss: [], from: null, to: null, via: '', tun: 0, bore: [], ends: [], mend: [], ways: [[], []], track: [], ramps: [], road: [], stations: [], inside: 0, train: 0, parts: [], cost: {}, short: {}, secs: 0, about: 0 };
  const no = (why, fix) => { R.why = why; R.fix = fix || null; return R; };
  if (!S.ug) return no('There are no caves under this map.');
  const A = hubEnd(p, from, true);
  if (A.why) return no(A.why, A.fix);
  const B = hubEnd(p, to, false), side = (E) => ({ t: E.t, cave: E.c ? E.c.id : 0, st: E.st, id: E.b ? E.b.id : 0, rough: E.rough });
  R.from = side(A);
  if (B.why) return no(B.why, B.fix);
  R.to = side(B);
  if (!A.c && !B.c) return no('Both ends are on the surface. Lay track between them in Paths.', null);
  if (A.c === B.c) return no('Both ends are in the same cave. Lay track between them in Paths.', null);
  if ((S.hubs || []).some((H) => H.o === p && H.e.some((E) => E.c === R.from.cave && E.t === A.st) && H.e.some((E) => E.c === R.to.cave && (E.t === B.st || E.t < 0)))) return no('That link is being built already.');
  const add = (what, n, cost) => { if (!n) return; const c = {}; for (const g in cost) { c[g] = Math.round(cost[g] * 100) / 100; R.cost[g] = (R.cost[g] || 0) + cost[g]; } R.parts.push({ what, n, cost: c }); };
  const sum = (list, f) => { const o = {}; for (const t of list) { const c = f(t); for (const g in c) o[g] = (o[g] || 0) + c[g]; } return o; };
  const linked = A.b && B.b && A.b.built && B.b.built && railLinked(A.b, B.b);
  R.train = hubTrain(p, A.b, B.b) ? 0 : 1;
  const roads = () => { for (const E of [A, B]) if (!E.rough) for (const t of hubRoads(p, E.c, E.st, E.b, R.track)) if (!R.road.includes(t)) R.road.push(t); add('Road', R.road.length, sum(R.road, (t) => roadTileCost(t, p))); };
  if (linked) {
    roads();
    if (!R.train && !R.road.length) return no('Those two are linked by rail already.');
    R.via = 'none';
  } else {
    // The tunnel, and track to both its ends: the best that track gets to.
    let X = null;
    const ban = [];
    for (let n = 0; n < HUB.tries && !X; n++) {
      const C = hubCross(p, A, B, ban);
      if (!C) break;
      let ok = true;
      R.ways = [[], []]; R.track = []; R.ramps = [];
      for (const k of [0, 1]) {
        const E = k ? B : A;
        if (E.rough) continue;
        const r = hubTrack(p, E.st, C.x[k], C.k === 'opening' || ugRow((C.x[k] / S.W) | 0));
        if (!r) { ok = false; ban.push(C.x[k]); break; }
        R.ways[k] = r.way; R.track.push(...r.add.filter((t) => !R.track.includes(t))); R.ramps.push(...r.ramps);
      }
      if (ok) X = C;
    }
    if (!X) { R.ways = [[], []]; R.track = []; R.ramps = []; const D = [A, B].find((E) => E.c && E.c.deep); return no(D && !ban.length ? `Too deep for a Bore. Link ${ucThe()} with the cave its way down starts in.` : ban.length ? 'No track gets through between the Rail Stations and a tunnel there. Pick another spot.' : 'There is no room for a tunnel between those two. Pick another spot.'); }
    R.via = X.k; R.tun = X.T ? X.T.id : 0; R.bore = X.list; R.ends = X.x;
    R.stations = [A, B].filter((E) => !E.b && E.st >= 0).map((E) => E.st);
    const T = X.T;
    let dig = X.k === 'bore' ? X.list.length - 1 : 0, mend = 0;
    R.inside = X.k === 'bore' || (T && T.wk) ? wkLine(T || { p: X.list }).filter((t) => !S.rail[t] && !R.track.includes(t)).length : T && !T.nat ? tunIn(T) - T.rl : 0;
    if (X.k === 'tunnel') {
      if (!T.op) dig = T.p.length - T.d;
      if (T.cv) for (const c of T.cv) dig += c[1] - c[0] + 1;
      for (const k of tunLost(T)) R.mend.push(T.p[k ? T.p.length - 1 : 0]);
      mend = R.mend.length;
    }
    add('Bore', dig, { fuel: dig * TUNNEL.fuel });
    add('Tunnel Portal', mend, sum(R.mend, () => BDEFS.portal.cost));
    const lay = T && !T.nat && T.lay === 'rail' ? 0 : R.inside; // (paid for already)
    add('Track in the tunnel', lay, sum(new Array(lay).fill(0), () => RAIL_COST));
    const n = R.stations.length + (A.rough || B.rough ? 1 : 0);
    add('Rail Station', n, sum(new Array(n).fill(0), () => BDEFS.station.cost));
    add('Track', R.track.length, sum(R.track, railCost));
    add('Ramp', R.ramps.length, sum(R.ramps, () => BDEFS.ramp.cost));
    roads();
    R.about = A.rough || B.rough ? 1 : 0;
    // Who digs, and from which end.
    if (dig || (mend && !R.mend.every((t) => hubReach(p, S.zone[t])))) {
      const ends = X.k === 'bore' ? [X.list[0], X.list[X.list.length - 1]].map((t, k) => ((k ? B : A).rough ? -1 : t)) : [T.p[0], T.p[T.p.length - 1]], F = hubTunneler(p, ends.filter((t) => t >= 0));
      if (F.none) no('You have no Tunneler to dig it. Build one at a Bot Foundry.', hubFix(p));
      else if (F.no) no('Your Tunneler can\'t drive to either end of it.', hubFix(p, true));
      else {
        if (F.busy) R.miss.push({ k: 'busy', text: 'Your Tunneler is busy: it goes when it is done there.', fix: { label: 'Tunneler', to: 'bot', id: F.u.id } });
        const s = ends.filter((t) => t >= 0)[F.at];
        R.secs += ugD(F.u.x, F.u.y, s % S.W, (s / S.W) | 0) / BOTS.tunneler.speed / 0.7;
      }
      R.secs += TUNNEL.entry + X.secs;
    }
    R.secs += R.inside * TUNNEL.lay + 40;
  }
  if (R.train) { add('Freight Train', 1, hubTrainCost()); R.secs += YARD.work * (BOTS.freight.parts || 1); }
  R.secs = Math.round(R.secs);
  for (const g in R.cost) R.cost[g] = Math.ceil(R.cost[g] - 1e-6);
  const have = spendable(p);
  for (const g in R.cost) { const n = R.cost[g] - (have[g] || 0); if (n > 0) R.short[g] = Math.ceil(n); }
  if (Object.keys(R.short).length) R.miss.push({ k: 'goods', text: `Short of ${costText(R.short)}. It starts with what there is and goes on as more comes in.`, fix: null });
  for (const E of [A, B]) { // (what it knows of another colony in a cave it goes to)
    if (!E.c || ugKnows(p, E.c) < 3) continue;
    const l = S.buildings.filter((b) => !b.dead && b.owner >= 0 && foes(p, b.owner) && !BDEFS[b.type].portal && ugCaveAt(tIdx(b.x, b.y)) === E.c), gun = l.some((b) => hubGuns(p).some((g) => g[0] === b.id));
    if (l.length) R.miss.push({ k: 'rival', text: isWild(l[0].owner) ? `The Murmur nests in Cave ${E.c.id}: clear it out before your Workers go in.` : gun ? `${playerName(l[0].owner)} has guns in Cave ${E.c.id}: your Workers and trains there will be shot at. Clear them out first.` : `${playerName(l[0].owner)} has buildings in Cave ${E.c.id} too: expect a fight there.`, fix: null });
  }
  if (!S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].build)) R.miss.push({ k: 'workers', text: 'You have no Workers to build it.', fix: hubFix(p) });
  return R;
}

/* ------------------------------------------------------------------ carrying it out */

/** Colony p starts the link hubPlan plans between two tiles (ORDERS.hubLink): { why, fix, id }. */
function hubLink(p, from, to) {
  const R = hubPlan(p, from, to);
  if (R.why) return { why: R.why, fix: R.fix, id: 0 };
  if ((S.hubs || []).filter((H) => H.o === p).length >= HUB.most) return { why: `You have ${HUB.most} links under way, the most at once.`, fix: null, id: 0 };
  const end = (E) => ({ c: E.cave, t: E.st, b: E.id, mk: 0, nx: 0, no: 0, q: [], rq: [], rd: 0 });
  S.hubN = (S.hubN || 0) + 1;
  const H = { id: S.hubN, o: p, k: R.via === 'bore' ? 0 : R.via === 'opening' ? 2 : R.via === 'none' ? 3 : 1, e: [end(R.from), end(R.to)], r: null, s: 0, tn: R.tun, u: 0, tr: 0, ts: 0, w: 0, wt: S.tick, sd: 0, nx: 0, t0: S.tick };
  if (R.via === 'bore') { H.r = R.bore; hubStart(H); }
  (S.hubs = S.hubs || []).push(H);
  hubStep(H);
  return { why: '', fix: null, id: H.id };
}
/** Which end of its new Bore link H's Tunneler starts from (H.s), the route turned that way: the one the Tunneler to send is nearest to of those it can drive to. */
function hubStart(H) {
  const r = H.s ? H.r.slice().reverse() : H.r, E = H.e, ends = [0, 1].filter((k) => E[k].t >= 0 || !E[k].c), F = hubTunneler(H.o, ends.map((k) => (k ? r[r.length - 1] : r[0])));
  H.s = F.u ? ends[F.at] : ends[0];
  H.r = H.s ? r.slice().reverse() : r;
}
/** The links' clock (tunTick, twice a second). */
function hubTick() {
  const done = S.hubs.filter((H) => hubStep(H));
  if (!done.length) return;
  S.hubs = S.hubs.filter((H) => !done.includes(H));
  if (!S.hubs.length) S.hubs = null;
}
/** One look at link H: whatever is missing of it now is ordered. Nothing here minds what was there before, so what is lost on the way is done again. True when it is finished. */
function hubStep(H) {
  const p = H.o, P = S.players[p];
  if (!P || P.out || P.absent) return true;
  if (H.pz) return false; // (paused: hubPause)
  let w = 0;
  const wait = (c) => { if (!w) w = c; };
  if (H.k !== 2 && H.tn && !tunById(H.tn)) H.tn = 0;
  const b0 = getE(H.e[0].b), b1 = getE(H.e[1].b), on = H.k === 3 && hubStationOf(p, b0) && hubStationOf(p, b1) && b0.built && b1.built && railLinked(b0, b1);
  if (H.k === 3 && !on && !hubAgain(H)) wait(3); // (joined when it was ordered, and cut since: a way like any other)
  const T = on ? null : hubWay(H, wait), st = [0, 1].map((k) => hubPut(H, k, T, wait));
  for (const k of [0, 1]) {
    const E = H.e[k], x = T ? hubMouth(H, T, k) : -1;
    if (on) hubRoad(H, E, st[k]); else if (x >= 0 && E.t >= 0) hubLay(H, E, x, T.nat === 1 || (!!T.wk && ugRow((x / S.W) | 0)), st[k], wait);
  }
  const fin = (on || (T && tunOpen(T))) && st[0] && st[1] && st[0].built && st[1].built && railLinked(st[0], st[1]) && hubGoing(H, st, wait);
  if (w !== H.w) { H.w = w; H.wt = S.tick; }
  if (fin) {
    const E = H.e[H.e[1].c ? 0 : 1], both = H.e[0].c && H.e[1].c;
    postMsg(p, both ? 'Your caves are linked by rail. Trains run between them underground, safe from bombs.' : 'Your cave is linked to the surface by rail: trains bring its goods up.', E.t % S.W, (E.t / S.W) | 0, 'good');
    if (isMe(p)) sfx('complete');
    if (P.stats) P.stats.hubs = (P.stats.hubs || 0) + 1;
    return true;
  }
  // (What it waits for is said once, when it has waited 5 s; again only after it got going in between.)
  if (w && H.sd !== w && S.tick - H.wt >= 150) { H.sd = w; const at = hubAt(H); postMsg(p, `Your rail link waits: ${hubWaitText(H)}.`, at % S.W, (at / S.W) | 0, 'warn'); }
  else if (!w && H.sd && S.tick - H.wt >= 900) H.sd = 0;
  return false;
}
/** The tile of end k of link H's tunnel T once track can go up to it: its portal standing, or the natural opening; -1 before. */
function hubMouth(H, T, k) {
  const c = H.e[k].c, a = T.p[0], b = T.p[T.p.length - 1], n = hubLevel(a) === c ? 0 : T.op && hubLevel(b) === c ? 1 : -1;
  return n < 0 || !(T.nat || (T.wk ? wkEnd(T, n) : tunEnd(T, n))) ? -1 : n ? b : a;
}
/** Link H's Tunneler is sent on route `list` (or back to the one portal in it). */
function hubSend(H, list, wait) {
  const F = hubTunneler(H.o, [list[0]]), new1 = list.length > 1;
  if (F.none) return wait(1);
  if (F.no) return wait(3);
  if (F.busy) return wait(2);
  if (!orderBore(H.o, F.u, list)) { H.u = F.u.id; return undefined; }
  if (!new1) return wait(3);
  return hubAgain(H) ? undefined : wait(3); // (something is in the way of the Bore since it was planned)
}
/** Another way for link H between its two stations, in place of the one it had: false when there is none (it looks again HUB.again ticks later). */
function hubAgain(H) {
  if (S.tick < H.nx) return false;
  H.nx = S.tick + HUB.again;
  const E = H.e.map((e) => { const c = e.c ? S.ug.c[e.c - 1] : null; return { c, st: e.t, b: getE(e.b), rough: c && (e.t < 0 || ugKnows(H.o, c) < 2) ? 1 : 0 }; }), C = hubCross(H.o, E[0], E[1]);
  if (!C) return false;
  H.k = C.k === 'bore' ? 0 : C.k === 'opening' ? 2 : 1; H.tn = C.T ? C.T.id : 0; H.r = C.k === 'bore' ? C.list : null; H.s = 0;
  if (H.r) hubStart(H);
  return true;
}
/** Link H's tunnel, as far as it is there (null: not begun), with whatever it lacks ordered: the dig, a lost portal, a cave-in cleared, the track inside. */
function hubWay(H, wait) {
  const p = H.o;
  let T = H.tn ? tunById(H.tn) : null;
  if (T && T.nat) return T;
  if (!T) {
    if (!H.r) { if (!hubAgain(H)) wait(3); return null; } // (the tunnel it was to use is gone: another way)
    const u = getE(H.u), t = u && !u.dead && u.task && u.task.type === 'bore' ? u.task : null;
    T = (S.tunnels || []).find((q) => q.o === p && !q.nat && q.p[0] === H.r[0]) || null; // (nobody else's tunnel starts on that tile)
    if (T) H.tn = T.id;
    else { if (!t || !t.r || t.r[0] !== H.r[0]) hubSend(H, H.r, wait); return null; }
  }
  const at = T.u ? getE(T.u) : null, u = getE(H.u);
  if (at && !at.dead && at.tnF === T.id) { if (!T.fu && T.d < T.p.length && !T.op && goodTotal(p, 'fuel') < 1) wait(4); return T; } // (at the face)
  if (u && !u.dead && u.task && u.task.type === 'bore' && u.task.tn === T.id) return T; // (on its way there, or putting up the entrance)
  const last = T.p.length - 1, tile = (k) => T.p[k ? last : 0];
  if (tunOpen(T)) {
    if (!tunRail(T)) {
      if (T.wk) { if (tunLayOrder(p, T, 'rail')) wait(H.e.some((E) => E.c && hubTaken(p, S.ug.c[E.c - 1])) ? 11 : 7); else if (!canPay(p, RAIL_COST)) wait(4); } else if (!T.lay) { if (tunLayOrder(p, T, 'rail')) wait(4); }
      if ((T.lay || T.wk) && !S.bots.some((v) => !v.dead && v.owner === p && BOTS[v.type].build)) wait(8);
    }
    return T;
  }
  const ends = T.op ? [0, 1] : [0], lost = tunLost(T);
  for (const k of lost) if (hubReach(p, S.zone[tile(k)])) hubPortal(H, tile(k), wait);
  const dig = !T.op || (T.cv && T.cv.length), shut = lost.some((k) => !hubReach(p, S.zone[tile(k)]));
  if (!dig && !shut) return T; // (the sites are being built)
  // From a standing end the Tunneler can drive to; or from where a lost portal stood, if it is in there with it.
  const from = ends.filter((k) => ((T.wk ? wkEnd(T, k) : tunEnd(T, k)) || (T.op && lost.includes(k) && !hubReach(p, S.zone[tile(k)]))) && S.zone[tile(k)] >= 0), F = from.length ? hubTunneler(p, from.map(tile)) : null;
  if (!F) return T; // (a portal first)
  if (F.u && !F.busy) { if (orderBore(p, F.u, [tile(from[F.at])])) wait(3); else H.u = F.u.id; } else wait(F.none ? 1 : F.no ? 3 : 2);
  return T;
}
/** A site for a lost portal on tile t, paid from storage. */
function hubPortal(H, t, wait) {
  const b = S.bAt[t] ? getE(S.bAt[t]) : null;
  if (b && b.type === 'portal' && b.owner === H.o) return;
  const r = placeSite(H.o, 'portal', t % S.W, (t / S.W) | 0, undefined, true);
  if (!r.ok) wait(/^Maximum/.test(r.reason) ? 5 : 9);
}
/** Link H's Rail Station at end k: the one standing (or its site), or a new site for it once that end can be reached; null while there's none. */
function hubPut(H, k, T, wait) {
  const p = H.o, E = H.e[k], W = S.W, old = E.b ? getE(E.b) : null;
  if (hubStationOf(p, old)) return old;
  E.b = 0;
  const c = E.c ? S.ug.c[E.c - 1] : null, at = E.t >= 0 && hubStationOf(p, getE(S.bAt[E.t])) ? getE(S.bAt[E.t]) : null, full = () => wait(hubTaken(p, c) ? 11 : 6);
  if (at) { E.b = at.id; return at; } // (built there by hand meanwhile)
  const x = T ? hubMouth(H, T, k) : -1;
  if (c && !(E.t >= 0 && hubReach(p, S.zone[E.t])) && !(x >= 0 && hubReach(p, S.zone[x]))) return null;
  if (E.t < 0) { E.t = x >= 0 ? hubSpot(p, x, c, hubRound(x)) : -1; if (E.t < 0) { if (x >= 0) full(); return null; } }
  let r = placeSite(p, 'station', E.t % W, (E.t / W) | 0, undefined, true);
  if (!r.ok && !/^(Maximum|Too far out)/.test(r.reason)) { // (something stands there now: the next best spot)
    const t = hubSpot(p, E.t, c, hubRound(x));
    if (t < 0) { full(); return null; }
    if (t !== E.t) { E.t = t; E.nx = 0; r = placeSite(p, 'station', t % W, (t / W) | 0, undefined, true); }
  }
  if (r.ok) { E.b = r.building.id; E.mk = 1; E.rd = 0; return r.building; }
  if (/^Maximum/.test(r.reason)) wait(5); else if (!/^Too far out/.test(r.reason)) full(); // (too far out: once its track is there, it is in reach)
  return null;
}
/** The tiles right round tunnel end x, where no station goes (the track has to get between). */
function hubRound(x) { const s = new Set(); if (x >= 0) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s.add(x + j * S.W + i); return s; }
/** Track (then road) of link H at end E: from its station's tile to tunnel end x. */
function hubLay(H, E, x, nat, b, wait) {
  const p = H.o;
  if (hubJoined(E.t, x, nat)) { hubRoad(H, E, b); return; }
  if (S.tick >= E.nx) {
    E.nx = S.tick + HUB.again;
    const r = hubTrack(p, E.t, x, nat);
    E.no = r ? 0 : 1;
    if (r) {
      for (const t of r.ramps) placeSite(p, 'ramp', t % S.W, (t / S.W) | 0, null, true);
      for (const t of r.add) if (!queueRail(p, t, true) && !E.q.includes(t)) E.q.push(t);
      settlePlans();
      return;
    }
  }
  if (E.no) wait(E.c && hubTaken(p, S.ug.c[E.c - 1]) ? 11 : 7);
  else if (S.tick > E.nx - HUB.again + 60 && E.q.some((t) => !S.rail[t] && wayPlanBy('railPlan', t, p) && !S.bAt[t] && !S.res[t])) wait(4);
}
/** The road the station b at end E of link H wants (hubRoads), planned once it stands. */
function hubRoad(H, E, b) {
  if (E.rd || !b || !b.built) return;
  E.rd = 1;
  E.rq = hubRoads(H.o, E.c ? S.ug.c[E.c - 1] : null, E.t, b).filter((t) => !buildRoad(H.o, t % S.W, (t / S.W) | 0, true));
  if (E.rq.length) settlePlans();
}
/** Link H is joined up: is there a Freight Train on it? One is ordered if not, its parts brought from storage. True once one runs. */
function hubGoing(H, st, wait) {
  const p = H.o, has = hubTrains(p, st);
  if (has === 2) return true;
  const y = H.tr ? getE(H.ts) : null;
  if (H.tr && y && !y.dead) {
    if (!(y.yard && y.yard.freight > 0)) return true; // (called off at the station by hand)
    if (botCount(p) >= botCap(p)) wait(10);
    return false;
  }
  if (has) { if (botCount(p) >= botCap(p)) wait(10); return false; } // (one is on order already)
  const c = hubTrainCost(), rank = (s) => (onHomeNet(s) ? 0 : 2) + (ugRow(s.y) ? 1 : 0), s = rank(st[1]) < rank(st[0]) ? st[1] : st[0];
  if (!canPay(p, c)) { wait(4); return false; }
  for (const g in c) { takeGood(p, g, c[g]); bump(s.stock, g, c[g]); }
  orderAtYard(s, 'freight', 1);
  H.tr = 1; H.ts = s.id;
  return false;
}
/** Is Tunneler u at work on link H: on its way to its tunnel, or in it? */
function hubJob(H, u) { const t = u.task && u.task.type === 'bore' ? u.task : null; return H.u === u.id && !!t && (H.tn ? t.tn === H.tn : !!t.r && !!H.r && t.r[0] === H.r[0]); }
/** The link Tunneler u is at work on, or null. */
function hubOfBot(u) { return (S.hubs || []).find((H) => H.o === u.owner && hubJob(H, u)) || null; }
/**
 * Colony p calls link `id` off (ORDERS.hubOff): '' or why not. Its Tunneler stops and comes up, and what isn't built or laid yet is dropped, its
 * goods back in storage. What it dug of a tunnel stays open (a shaft robots can't walk yet collapses); the rest of what stands stays.
 */
function hubOff(p, id) {
  const H = (S.hubs || []).find((q) => q.id === id && q.o === p);
  if (!H) return 'That link is no longer being built.';
  const u = getE(H.u);
  if (u && !u.dead && hubJob(H, u)) boreStop(u);
  for (const E of H.e) {
    const b = E.mk ? getE(E.b) : null;
    if (b && !b.dead && !b.built && b.owner === p) undoSite(b);
    for (const q of E.q) if (!S.rail[q] && wayPlanBy('railPlan', q, p)) takeUpRail(p, q);
    for (const q of E.rq) if (!S.road[q] && planBy(q, p)) removeRoad(p, q % S.W, (q / S.W) | 0);
  }
  const at = hubAt(H), T = H.k === 0 && H.tn ? tunById(H.tn) : null, half = !!T && !T.nat && !T.op && T.o === p;
  S.hubs = S.hubs.filter((q) => q !== H);
  if (!S.hubs.length) S.hubs = null;
  const open = half && T.wk && T.d > 1;
  if (open) wkStop(T); else if (half) tunCollapse(T); // (its own dig, not through yet)
  postMsg(p, half && !open ? 'Rail link called off. Its unfinished tunnel collapsed. The rest of what was built stays.' : 'Rail link called off. What was built of it stays.', at % S.W, (at / S.W) | 0, 'info');
  return '';
}

/** Colony p pauses link `id` (ORDERS.hubPause; on false: it goes on): '' or why not. Its Tunneler comes up; what is ordered already is still built. */
function hubPause(p, id, on) {
  const H = (S.hubs || []).find((q) => q.id === id && q.o === p);
  if (!H) return 'That link is no longer being built.';
  if (!on) { delete H.pz; H.wt = S.tick; return ''; }
  const u = getE(H.u);
  if (u && !u.dead && hubJob(H, u)) boreStop(u);
  H.pz = 1; H.w = 0;
  return '';
}

/* ------------------------------------------------------------------ how they are getting on */

/** The tile a message about link H points at: its tunnel's nearest end, or a station. */
function hubAt(H) { const T = H.tn ? tunById(H.tn) : null; return T ? T.p[0] : H.r ? H.r[0] : H.e[0].t >= 0 ? H.e[0].t : H.e[1].t; }
/** What link H waits for, in words. */
function hubWaitText(H) {
  if (H.w !== 4) return HUB_WAIT[H.w] || '';
  const T = H.tn ? tunById(H.tn) : null, have = spendable(H.o), need = {}, want = (c) => { for (const g in c) need[g] = (need[g] || 0) + c[g]; };
  if (T && !T.nat && !T.op) want({ fuel: 1 });
  if (T && T.op && T.wk) { if (!tunRail(T)) for (const t of wkToLay(T, 'rail', true)) want(railCost(t)); } else if (T && T.op && !T.lay && !tunRail(T)) want(tunLayCost(T, 'rail'));
  for (const E of H.e) { for (const t of E.q) if (!S.rail[t] && wayPlanBy('railPlan', t, H.o)) want(railCost(t)); const b = E.b ? getE(E.b) : null; if (b && !b.dead && !b.built) want(stillOwed(b)); }
  if (!Object.keys(need).length) want(hubTrainCost());
  const l = Object.keys(need).filter((g) => (have[g] || 0) < need[g] - 1e-6).map((g) => GOOD[g].name);
  return l.length ? `it is short of ${l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0]}` : HUB_WAIT[4];
}
/**
 * Colony p's links under way, for the screen: [{ id, ends: [{ cave, st, id }, ...], tun, text (what is being done now), frac (0 to 1 of the
 * dig and the track inside), wait ('' or what it waits for), fix (the button for that, as hubPlan's), at (a tile to look at) }].
 */
function hubsOf(p) {
  return (S.hubs || []).filter((H) => H.o === p).map((H) => {
    const T = H.tn ? tunById(H.tn) : null, n = T && !T.nat ? T.p.length - 1 : 0, fallen = T && T.cv ? T.cv.reduce((s, c) => s + c[1] - c[0] + 1, 0) : 0, st = H.e.map((E) => (E.b ? getE(E.b) : null)), up = st.some((b) => !b || b.dead || !b.built), last = up ? 'Building its Rail Stations' : railLinked(st[0], st[1]) ? 'Building its Freight Train' : 'Laying its track';
    const text = H.pz ? 'Paused' : H.k === 3 || (H.k === 2 && T) ? last
      : !T || (T.d < 2 && tunLost(T).includes(0)) ? (H.w >= 1 && H.w <= 3 ? 'Not begun yet' : 'The Tunneler is on its way') : tunLost(T).includes(0) ? 'Putting a lost portal up again' : !T.op ? `Boring ${T.d - 1} of ${n} tiles` : T.cv && T.cv.length ? `Boring out a cave-in, ${fallen} tile${fallen === 1 ? '' : 's'} to go` : !tunOpen(T) ? 'Putting a lost portal up again'
      : !tunRail(T) ? (T.wk ? `Laying track in the tunnel, ${wkToLay(T, 'rail', true).length} tiles to go` : `Laying track in the tunnel, ${T.rl} of ${tunIn(T)} tiles`) : last;
    const frac = fallen ? 0.7 * (1 - fallen / Math.max(1, n)) : H.k >= 2 ? (H.tr ? 0.9 : 0.4) : !T ? 0 : !T.op ? 0.7 * (T.d - 1) / Math.max(1, n) : 0.7 + 0.25 * Math.min(1, T.wk ? 1 - wkToLay(T, 'rail', true).length / Math.max(1, wkLine(T).length) : T.rl / Math.max(1, tunIn(T)));
    return { id: H.id, ends: H.e.map((E) => ({ cave: E.c, st: E.t, id: E.b })), tun: H.tn, text, frac, wait: H.w ? hubWaitText(H) : '', pz: H.pz ? 1 : 0, fix: H.w === 1 ? hubFix(p) : H.w === 2 || H.w === 3 ? hubFix(p, true) : null, at: hubAt(H) };
  });
}

/* ------------------------------------------------------------------ saves and hashes */

/** The links' part of hashState. */
function hubHash(int) {
  int(-7301); int(S.hubN);
  for (const H of S.hubs) {
    for (const k of ['id', 'o', 'k', 's', 'tn', 'u', 'tr', 'ts', 'w', 'wt', 'sd', 'nx', 't0']) int(H[k]);
    if (H.pz) int(-7302);
    for (const t of H.r || []) int(t);
    for (const E of H.e) { for (const k of ['c', 't', 'b', 'mk', 'nx', 'no', 'rd']) int(E[k]); int(E.q.length); for (const t of E.q) int(t); int(E.rq.length); for (const t of E.rq) int(t); }
  }
}
/** Are a save's links (S.hubs) ones this game can go on with (checkSave)? */
function hubCheckSave(o) {
  if (o.hubs == null) return o.hubN == null || (Number.isInteger(o.hubN) && o.hubN >= 0);
  const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, big = 1e9, G = o.ug;
  if (!G || !Array.isArray(G.c) || !int(o.hubN, 1, big) || !Array.isArray(o.hubs) || !o.hubs.length || o.hubs.length > 400) return false;
  const N = o.W * G.rows, tiles = (l, n) => Array.isArray(l) && l.length <= n && l.every((t) => int(t, 0, N - 1));
  return o.hubs.every((H) => H && typeof H === 'object' && int(H.id, 1, o.hubN) && int(H.o, 0, o.players.length - 1) && int(H.k, 0, 3) && int(H.s, 0, 1) && int(H.tn, 0, big) && int(H.u, 0, big) && int(H.tr, 0, 1) && int(H.ts, 0, big) &&
    int(H.w, 0, 11) && int(H.wt, 0, big) && int(H.sd, 0, 11) && int(H.nx, 0, big) && int(H.t0, 0, big) && (H.pz === undefined || H.pz === 1) && (H.r === null || (tiles(H.r, TUNNEL.most) && H.r.length >= 3)) && Array.isArray(H.e) && H.e.length === 2 &&
    H.e.every((E) => E && typeof E === 'object' && int(E.c, 0, G.c.length) && int(E.t, -1, N - 1) && int(E.b, 0, big) && int(E.mk, 0, 1) && int(E.nx, 0, big) && int(E.no, 0, 1) && int(E.rd, 0, 1) && tiles(E.q, 4000) && tiles(E.rq, 4000)));
}

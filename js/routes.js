'use strict';
/*
 * Terrafall — the Terrain routes view (Shift+R, or the ROUTES tag on the minimap).
 *
 *  - Ground robots (the default): the ground a ground robot can walk, shaded; cliff edges (orange one level, red two
 *    or more); Ramps, fords, bridges and tunnels marked. Click the map (left button, no drag) to point at a tile: the
 *    view draws a way on foot from your Command Base to it, over the terrain exactly as it stands (a plain
 *    breadth-first search over rtStep: walkable ground and canStep, so existing Ramps, fords, bridges and tunnels
 *    count and nothing is added or assumed; buildings ignored; any way, not the best one). Your open tunnels count too
 *    (TUNNEL: portal to portal, their tiles drawn in the way). No way: the target is
 *    marked and the card says so. Clicking again moves the target; right-click or Esc clears it. (Owner, Dec 12
 *    2026: a plain "can bots walk from my base to there" check, no approach routes, gates or back doors.)
 *  - Aircraft (Spacecraft on a space map): everything open; straight lines from rival Airfields and bases; covered
 *    where a Flak Gun of yours reaches. Ships: open water only; from rival Ports to your shore; covered by a defence
 *    that reaches the landing. Where one comes into your land with nothing covering it: a back door.
 *
 * Display only: worked out from S and never written to it (hashState is untouched). The ground route is worked out
 * again only when the target or the terrain (rtTerrainKey) changes; Aircraft and Ships at most every RT_EVERY s. The
 * shading and edges are drawn once into a canvas layer (RT.layer) and made again only when the terrain changes.
 * rtWalk and rtAnalyse are plain data, so the headless test (tools/routes-test.js) runs them without a page.
 */

const RT_DEPTH = 6; // how many tiles into your land a route must meet something of yours, or it is a back door
const RT_GARRISON_R = 5; // a manned garrison covers a route this near it
const RT_EVERY = 3; // seconds between workings-out while the view is open
const RT_MOVERS = ['ground', 'air', 'sea'];

const RT = { on: false, mover: 'ground', data: null, at: -99, calc: -99, sig: '', layer: null, layerKey: '', ms: 0, pick: -1, goal: -1 };

/* ------------------------------------------------------------------ the analysis (plain data, no page) */

/** Is this a space map (The Ring, Orbital platforms, The Graveyard), where the air movers are spacecraft? */
function rtSpace() {
  const sh = S && S.settings && typeof SHAPE_PRESETS !== 'undefined' ? SHAPE_PRESETS[S.settings.shape || 0] : null;
  return !!(sh && (sh.asteroids || sh.orbital || sh.graveyard || sh.vfleet || sh.space));
}

/** Can a ground robot step from tile a to its orthogonal neighbour b (terrain only: buildings aside)? */
function rtStep(a, b) { return b >= 0 && b < S.W * S.H && walkable(b) && canStep(a, b); }

/** How far a defence of yours reaches ground robots (and ships), ammo or not; 0 if it doesn't. dry: it has no ammo now. */
function rtGroundReach(b) {
  if (b.dead || !b.built || b.paused || b.cut) return 0;
  const def = BDEFS[b.type], aura = typeof auraRange === 'function' ? auraRange(b) : 0;
  if (b.type === 'turret' || def.keep) return typeof turretRange === 'function' ? turretRange(b) : def.range;
  if (def.mortar || def.minigun || b.type === 'disruptor') return (def.range || 0) + aura;
  if (def.bunker) return b.garrison && b.garrison.length ? (def.range || 0) + aura : 0;
  return 0;
}
/** How far a defence of yours reaches aircraft: a Flak Gun's range, else 0. */
function rtAirReach(b) { return !b.dead && b.built && !b.paused && !b.cut && b.type === 'flak' ? BDEFS.flak.range : 0; }

/**
 * What covers the ground for player `me`: per tile, 2 a defence with ammo reaches it, 1 only a defence with none,
 * plus 4 where a manned garrison stands near. `air`: Flak Guns only.
 */
function rtCoverMap(me, air) {
  const W = S.W, H = S.H, m = new Uint8Array(W * H);
  const disc = (cx, cy, R, v) => {
    const R2 = R * R;
    for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(H - 1, Math.floor(cy + R)); j++)
      for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(W - 1, Math.floor(cx + R)); i++)
        if (dist2(i + 0.5, j + 0.5, cx, cy) <= R2) { const t = j * W + i; if ((m[t] & 3) < v) m[t] = (m[t] & 4) | v; }
  };
  for (const b of S.buildings) {
    if (b.dead || b.owner !== me) continue;
    const r = air ? rtAirReach(b) : rtGroundReach(b);
    if (r > 0) {
      const live = air ? (b.shells || 0) + ((b.stock && b.stock.ammo) || 0) > 0 : typeof gunReach === 'function' ? gunReach(b) > 0 : true;
      disc(b.x + 0.5, b.y + 0.5, r, live ? 2 : 1);
    }
    // (a manned garrison out at the edge: not the Command Base's own, the last line rather than the door)
    if (!air && b.built && b.type !== 'lander' && BDEFS[b.type].mil && !BDEFS[b.type].bunker && b.garrison && b.garrison.length) {
      const R2 = RT_GARRISON_R * RT_GARRISON_R;
      for (let j = Math.max(0, b.y - RT_GARRISON_R); j <= Math.min(H - 1, b.y + RT_GARRISON_R); j++)
        for (let i = Math.max(0, b.x - RT_GARRISON_R); i <= Math.min(W - 1, b.x + RT_GARRISON_R); i++)
          if (dist2(i, j, b.x, b.y) <= R2) m[j * W + i] |= 4;
    }
  }
  return m;
}

/** The players whose robots come for player me's base: its rivals still in, or the Murmur when there are none. */
function rtFoes(me) {
  const out = [];
  for (const P of S.players) if (P.id !== me && foes(P.id, me) && !P.out && !P.absent && !isWild(P.id)) out.push(P.id);
  return out;
}

/** Where the routes start, for the mover: [{ x, y, p, kind, label }]. Air: rival Airfields and bases. Sea: rival Ports. */
function rtOrigins(me, mover) {
  const out = [], fs = rtFoes(me);
  const add = (x, y, p, kind, label) => { if (!out.some((o) => dist2(o.x, o.y, x, y) < 64)) out.push({ x, y, p, kind, label }); };
  for (const p of fs) {
    const L = getE(S.players[p].lander);
    if (mover === 'sea') { for (const b of S.buildings) if (!b.dead && b.built && b.owner === p && BDEFS[b.type].port) add(b.x, b.y, p, 'port', 'Port'); continue; }
    if (mover === 'air') { for (const b of S.buildings) if (!b.dead && b.built && b.owner === p && BDEFS[b.type].airfield) add(b.x, b.y, p, 'airfield', 'Airfield'); }
    if (L && !L.dead && L.owner === p) add(L.x, L.y, p, 'base', 'Command Base');
  }
  return out;
}

/** Your Command Base and key buildings (a Bot Foundry, a Keep, megastructures): the routes' ends, at most 3. */
function rtTargets(me) {
  const L = getE(S.players[me] && S.players[me].lander), out = [];
  if (L && !L.dead && L.owner === me) out.push({ x: L.x, y: L.y, b: L, label: 'Command Base' });
  const rank = (b) => (BDEFS[b.type].mega ? 3 : b.type === 'keep' ? 2 : b.type === 'foundry' ? 1 : 0);
  const keys = S.buildings.filter((b) => !b.dead && b.built && b.owner === me && rank(b) > 0 && (!L || dist2(b.x, b.y, L.x, L.y) > 16))
    .sort((a, b) => rank(b) - rank(a) || a.id - b.id);
  for (const b of keys) { if (out.length >= 3) break; if (!out.some((o) => dist2(o.x, o.y, b.x, b.y) < 36)) out.push({ x: b.x, y: b.y, b, label: BDEFS[b.type].name }); }
  return out;
}

/** A water route for ships from Port tile (x, y) to the nearest water beside player me's land, or null. */
function rtSeaRoute(x, y, me) {
  const W = S.W, H = S.H, N = W * H, net = seaNet();
  const starts = portDocks(x, y).filter((t) => net.size[net.comp[t]] >= SEA_MIN);
  if (!starts.length) return null;
  const comp = net.comp[starts[0]];
  const goal = new Uint8Array(N);
  let any = false;
  for (let t = 0; t < N; t++) {
    if (net.comp[t] !== comp) continue;
    const i = t % W;
    for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= 0 && u < N && S.terrain[u] !== T_WATER && S.owner[u] === me) { goal[t] = 1; any = true; break; }
  }
  if (!any) return null;
  const cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap = new MinHeap();
  for (const s of starts) { cost[s] = 0; heap.push(s, 0); }
  let hit = -1;
  while (heap.size) {
    const a = heap.pop();
    if (done[a]) continue;
    done[a] = 1;
    if (goal[a]) { hit = a; break; }
    const ai = a % W, aj = (a / W) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const i = ai + di, j = aj + dj;
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const b = j * W + i;
      if (S.terrain[b] !== T_WATER || done[b]) continue;
      if (di && dj && (S.terrain[aj * W + i] !== T_WATER || S.terrain[j * W + ai] !== T_WATER)) continue;
      const c = cost[a] + (di && dj ? 1.414 : 1);
      if (c < cost[b]) { cost[b] = c; from[b] = a; heap.push(b, c); }
    }
  }
  if (hit < 0) return null;
  const path = [];
  for (let t = hit; t >= 0; t = from[t]) path.push(t);
  return path.reverse();
}

/** The tiles a straight flight from (x0, y0) to (x1, y1) passes over, in order. */
function rtLine(x0, y0, x1, y1) {
  const out = [], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let k = 0; k <= n; k++) {
    const t = tIdx(Math.floor(x0 + 0.5 + ((x1 - x0) * k) / n), Math.floor(y0 + 0.5 + ((y1 - y0) * k) / n));
    if (out[out.length - 1] !== t) out.push(t);
  }
  return out;
}

/**
 * Where route `path` comes into player me's land, and what holds it there: { entry (a tile, or -1 if it never
 * does), state: 'open' (a back door), 'dry' (only guns with no ammo), 'held', why }.
 */
function rtEntry(path, me, cover, mover) {
  let k0 = -1;
  for (let k = 0; k < path.length; k++) if (S.owner[path[k]] === me) { k0 = k; break; }
  if (k0 < 0) return { entry: -1, state: 'held', why: 'never comes into your land' };
  let dry = false;
  for (let k = Math.max(0, k0 - 2); k < Math.min(path.length, k0 + RT_DEPTH); k++) {
    const t = path[k], c = cover[t];
    if ((c & 3) === 2) return { entry: path[k0], state: 'held', why: mover === 'air' ? 'a Flak Gun covers it' : 'a defence covers it' };
    if (c & 4) return { entry: path[k0], state: 'held', why: 'a manned garrison covers it' };
    if ((c & 3) === 1) dry = true;
  }
  return dry ? { entry: path[k0], state: 'dry', why: 'only guns with no ammo cover it' } : { entry: path[k0], state: 'open', why: 'nothing of yours covers it' };
}

/**
 * Ground: a way on foot from player me's Command Base to tile goal, over the terrain exactly as it stands. A plain
 * breadth-first search over rtStep (walkable ground and canStep: existing Ramps, fords, bridges and tunnels, nothing
 * added); buildings ignored; any way will do. { of, me, mover: 'ground', base, goal, path (tiles, base first; null
 * if there is no way), note }.
 */
function rtWalk(me, goal) {
  const L = getE(S.players[me] && S.players[me].lander), N = S.W * S.H, W = S.W;
  const base = L && !L.dead && L.owner === me ? tIdx(L.x, L.y) : -1;
  const out = { of: S, me, mover: 'ground', base, goal, path: null, note: '' };
  if (base < 0) { out.note = 'You have no Command Base to walk from.'; return out; }
  if (goal < 0 || goal >= N) return out;
  const prev = new Int32Array(N).fill(-1), q = new Int32Array(N);
  // (your open tunnels: from one portal's tile to the other's, TUNNEL)
  const tun = new Map();
  if (S.tunnels && typeof tunOpen === 'function') for (const T of S.tunnels) if (T.o === me && tunOpen(T)) { tun.set(T.p[0], T); tun.set(T.p[T.p.length - 1], T); }
  prev[base] = base;
  let h = 0, n = 0;
  q[n++] = base;
  while (h < n && prev[goal] < 0) {
    const a = q[h++], i = a % W;
    for (const b of [i > 0 ? a - 1 : -1, i < W - 1 ? a + 1 : -1, a - W, a + W]) if (b >= 0 && prev[b] < 0 && rtStep(a, b)) { prev[b] = a; q[n++] = b; }
    const T = tun.size ? tun.get(a) : null;
    if (T) { const b = T.p[0] === a ? T.p[T.p.length - 1] : T.p[0]; if (prev[b] < 0) { prev[b] = a; q[n++] = b; } }
  }
  if (prev[goal] < 0) return out;
  const path = [];
  for (let t = goal; t !== base; t = prev[t]) {
    path.push(t);
    const f = prev[t], T = tun.size ? tun.get(f) : null;
    if (T && tun.get(t) === T && Math.abs((t % W) - (f % W)) + Math.abs(((t / W) | 0) - ((f / W) | 0)) > 1) { // (through a tunnel: its tiles, from t back to f)
      const inner = T.p.slice(1, -1);
      for (const x of T.p[0] === f ? inner.reverse() : inner) path.push(x);
    }
  }
  path.push(base);
  out.path = path.reverse();
  return out;
}

/**
 * Aircraft and Ships for player me (mover 'air' or 'sea'): { me, mover, routes, note }. Each route: { from (an
 * origin), to (a target), path (tiles), entry, state, why }. (Ground is rtWalk.)
 */
function rtAnalyse(me, mover) {
  const origins = rtOrigins(me, mover), targets = rtTargets(me), routes = [];
  const cover = rtCoverMap(me, mover === 'air');
  const pairs = [];
  // Every origin to your Command Base; each other key building from the origin nearest it.
  for (const o of origins) if (targets[0]) pairs.push([o, targets[0]]);
  for (const tg of targets.slice(1)) {
    let best = null;
    for (const o of origins) if (!best || dist2(o.x, o.y, tg.x, tg.y) < dist2(best.x, best.y, tg.x, tg.y)) best = o;
    if (best) pairs.push([best, tg]);
  }
  for (const [o, tg] of pairs) {
    let path = null;
    if (mover === 'air') path = rtLine(o.x, o.y, tg.x, tg.y);
    else { if (tg !== targets[0]) continue; path = rtSeaRoute(o.x, o.y, me); }
    if (!path || path.length < 2) continue;
    const e = rtEntry(path, me, cover, mover);
    routes.push({ from: o, to: tg, path, entry: e.entry, state: e.state, why: e.why });
  }
  let note = '';
  if (!origins.length) note = mover === 'sea' ? 'No rival Port: nothing reaches you by sea yet.' : 'No rival Airfield or base to fly from.';
  else if (!routes.length) note = mover === 'sea' ? 'No sea route reaches your shore.' : 'No route reaches your base.';
  return { of: S, me, mover, routes, note };
}

/** The back doors: routes with nothing of yours where they come in (one each entry tile), 'open' then 'dry'. */
function rtBackDoors(data) {
  const seen = new Set(), out = [];
  for (const st of ['open', 'dry']) for (const r of data.routes) if (r.state === st && r.entry >= 0 && !seen.has(r.entry)) { seen.add(r.entry); out.push(r); }
  return out;
}

/* ------------------------------------------------------------------ keeping it up to date (the page) */

/** What the terrain looks like to the shading: changes when the ground, a road, a Ramp or a ford does. */
function rtTerrainKey() {
  const N = S.W * S.H;
  let h = 2166136261 >>> 0;
  for (let t = 0; t < N; t++) {
    const v = S.terrain[t] | (S.elev[t] << 2) | ((S.ramp[t] ? 1 : 0) << 6) | ((S.road[t] ? 1 : 0) << 7) | ((S.ford && S.ford[t] ? 1 : 0) << 8);
    h = Math.imul(h ^ v, 16777619) >>> 0;
  }
  if (S.tunnels) for (const T of S.tunnels) h = Math.imul(h ^ (T.id * 8 + T.op * 4 + (typeof tunOpen === 'function' && tunOpen(T) ? 2 : 0) + (T.cv ? 1 : 0)), 16777619) >>> 0; // (tunnels opening and shutting)
  return `${S.W}x${S.H}:${h}`;
}

/** What the Aircraft and Ships routes are worked out from, cheaply: the terrain, the roads, the land, the buildings. */
function rtSig() {
  let b = 0, n = 0;
  for (const e of S.buildings) if (!e.dead) { n++; b = (Math.imul(b, 31) + e.id * (e.built ? 3 : 1) + (e.garrison ? e.garrison.length : 0)) | 0; }
  return [rtTerrainKey(), S.roadVer || 0, S.territoryVer || 0, n, b, RT.mover, ME].join(':');
}

/**
 * Work the view out again if it's due. Ground: the way to the target, again only when the target, your base or the
 * terrain has changed (looked at once a second). Aircraft and Ships: at once when new (another game, another mover);
 * else, at most every RT_EVERY s, when what they're worked out from has changed (rtSig), and every 5 × RT_EVERY s
 * regardless (your guns' ammo).
 */
function rtRefresh(force) {
  if (!S || !S.players || !S.players[ME]) return;
  const d = RT.data, now = R.time;
  const fresh = d && d.of === S && d.mover === RT.mover && d.me === ME;
  const t0 = performance.now();
  if (RT.mover === 'ground') {
    if (!force && fresh && d.goal === RT.goal && now - RT.at < 1) return;
    RT.at = now;
    const L = getE(S.players[ME].lander), tk = rtTerrainKey(), sig = [tk, RT.goal, L && !L.dead ? tIdx(L.x, L.y) : -1, ME].join(':');
    if (!force && fresh && sig === RT.sig) return;
    RT.sig = sig;
    RT.data = rtWalk(ME, RT.goal);
    if (tk + ':ground' !== RT.layerKey || !RT.layer) { rtBakeLayer(); RT.layerKey = tk + ':ground'; }
  } else {
    if (!force && fresh && now - RT.at < RT_EVERY) return;
    const sig = rtSig();
    RT.at = now;
    if (!force && fresh && sig === RT.sig && now - RT.calc < RT_EVERY * 5) return;
    RT.data = rtAnalyse(ME, RT.mover);
    RT.calc = now; RT.sig = sig;
    const key = rtTerrainKey() + ':' + RT.mover;
    if (key !== RT.layerKey || !RT.layer) { rtBakeLayer(); RT.layerKey = key; }
  }
  RT.ms = performance.now() - t0;
  rtCard();
}

/** Pointing at the map: the view is open on Ground, in the normal view (not placing, painting or aiming). */
function rtPointing() { return RT.on && RT.mover === 'ground' && typeof UI !== 'undefined' && UI.inGame && R.mode === 'normal'; }

/** A click on the map while pointing: the target there (js/input.js). */
function rtPoint(i, j) {
  if (!inMap(i, j)) return;
  RT.goal = tIdx(i, j);
  rtRefresh(true);
  if (typeof sfx === 'function') sfx('click');
}

/** Right-click or Esc while pointing: the target cleared. True if there was one. */
function rtClearTarget() {
  if (!RT.on || RT.mover !== 'ground' || RT.goal < 0) return false;
  RT.goal = -1;
  rtRefresh(true);
  return true;
}

/** Turn the view on or off (Shift+R, the ROUTES tag); `mover` picks ground, air or sea while it's on. */
function rtToggle(on, mover) {
  RT.on = on === undefined ? !RT.on : !!on;
  if (mover && RT_MOVERS.includes(mover)) RT.mover = mover;
  RT.pick = -1;
  if (!RT.on) RT.goal = -1;
  if (RT.on) rtRefresh(true);
  rtCard();
  rtTag();
  if (typeof sfx === 'function') sfx('click');
}

/* ------------------------------------------------------------------ drawing */

/** The shading, cliff edges, Ramps, fords and crossings, drawn once into a canvas a few pixels a tile. */
function rtBakeLayer() {
  const W = S.W, H = S.H, N = W * H, px = Math.max(4, Math.min(12, Math.floor(2048 / Math.max(W, H))));
  let c = RT.layer;
  if (!c) c = RT.layer = document.createElement('canvas');
  c.width = W * px; c.height = H * px;
  const g = c.getContext('2d'), mv = RT.mover, net = mv === 'sea' ? seaNet() : null;
  g.clearRect(0, 0, c.width, c.height);
  for (let t = 0; t < N; t++) {
    const i = t % W, j = (t / W) | 0;
    let col;
    if (mv === 'air') col = S.terrain[t] === T_CHASM ? 'rgba(150,200,255,0.10)' : 'rgba(150,200,255,0.16)';
    else if (mv === 'sea') col = S.terrain[t] === T_WATER && net.size[net.comp[t]] >= SEA_MIN ? 'rgba(80,180,255,0.42)' : 'rgba(8,10,16,0.55)';
    else if (walkable(t) && S.terrain[t] !== T_CHASM) col = 'rgba(110,240,150,0.26)';
    else col = 'rgba(8,10,16,0.55)';
    g.fillStyle = col;
    g.fillRect(i * px, j * px, px, px);
  }
  if (mv !== 'ground') return;
  // Cliff edges: orange one level (a Ramp could join it), red two or more; along the side of the tile.
  const seg = [[], []];
  for (let t = 0; t < N; t++) {
    if (!walkable(t)) continue;
    const i = t % W, j = (t / W) | 0;
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      if (i + di >= W || j + dj >= H) continue;
      const u = t + di + dj * W;
      if (!walkable(u) || canStep(t, u)) continue;
      const k = Math.abs(S.elev[t] - S.elev[u]) >= 2 ? 1 : 0;
      if (di) seg[k].push(i + 1, j, i + 1, j + 1); else seg[k].push(i, j + 1, i + 1, j + 1);
    }
  }
  g.lineCap = 'round';
  for (const [k, col, lw] of [[0, '#ffa04a', 0.16], [1, '#ff4040', 0.26]]) {
    if (!seg[k].length) continue;
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = px * lw + 2;
    g.beginPath();
    for (let n = 0; n < seg[k].length; n += 4) { g.moveTo(seg[k][n] * px, seg[k][n + 1] * px); g.lineTo(seg[k][n + 2] * px, seg[k][n + 3] * px); }
    g.stroke();
    g.strokeStyle = col; g.lineWidth = px * lw;
    g.stroke();
  }
  // Ramps (stripes), fords (wavy blue), bridges and tunnels (a pale outline).
  for (let t = 0; t < N; t++) {
    const x = (t % W) * px, y = ((t / W) | 0) * px;
    if (S.ramp[t] === 1) {
      g.strokeStyle = 'rgba(120,235,255,0.95)'; g.lineWidth = Math.max(1, px * 0.12);
      g.beginPath();
      for (let s = 1; s <= 3; s++) { g.moveTo(x + px * 0.2, y + (px * s) / 4); g.lineTo(x + px * 0.8, y + (px * s) / 4); }
      g.stroke();
    } else if (S.ford && S.ford[t] === 1 && S.terrain[t] === T_WATER) {
      g.strokeStyle = 'rgba(120,200,255,0.95)'; g.lineWidth = Math.max(1, px * 0.1);
      g.setLineDash([px * 0.15, px * 0.12]);
      g.strokeRect(x + px * 0.18, y + px * 0.18, px * 0.64, px * 0.64);
      g.setLineDash([]);
    } else if (S.road[t] && S.terrain[t] !== T_GROUND) {
      g.strokeStyle = 'rgba(235,240,255,0.85)'; g.lineWidth = Math.max(1, px * 0.1);
      g.strokeRect(x + px * 0.12, y + px * 0.12, px * 0.76, px * 0.76);
    }
  }
}

/** Under the buildings: the shaded ground and its edges. */
function routesGround(ctx, ox, oy, z) {
  if (!RT.on || typeof UI === 'undefined' || !UI.inGame) return;
  rtRefresh(false);
  const d = RT.data;
  if (!d || d.of !== S || !RT.layer) return;
  const sm = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(RT.layer, ox, oy, S.W * z, S.H * z);
  ctx.imageSmoothingEnabled = sm;
}

/** A small dark label with coloured text. */
function rtTag2(ctx, x, y, text, col) {
  ctx.font = '600 11px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = 'rgba(10,12,18,0.82)';
  ctx.fillRect(x - w / 2, y - 8, w, 16);
  ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
}

/** Over the buildings: Ground, the way on foot to the target; Aircraft and Ships, their routes and back doors. */
function routesOver(ctx, ox, oy, z) {
  if (!RT.on || typeof UI === 'undefined' || !UI.inGame) return;
  const d = RT.data;
  if (!d || d.of !== S) return;
  const W = S.W, flow = LESS_MOTION && LESS_MOTION.matches ? 0 : R.time;
  const pt = (t) => [ox + ((t % W) + 0.5) * z, oy + (((t / W) | 0) + 0.5) * z];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (d.mover === 'ground') { rtDrawWalk(ctx, d, pt, z, flow); return; }
  for (const r of d.routes) {
    const col = PLAYER_COLORS[r.from.p] || '#c69cff', lw = Math.max(2, z * 0.09);
    ctx.beginPath();
    r.path.forEach((t, k) => { const [x, y] = pt(t); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = lw + 3; ctx.setLineDash(NO_DASH); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash([z * 0.35, z * 0.2]); ctx.lineDashOffset = -flow * z * 1.2; ctx.stroke();
    ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0;
    // its start: a ring in the foe's colour
    const [sx, sy] = pt(r.path[0]);
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(5, z * 0.4), 0, Math.PI * 2); ctx.stroke();
    if (z >= 16) rtTag2(ctx, sx, sy - z * 0.75, r.from.label, col);
  }
  // The entries: red (a back door), amber (guns with no ammo), a small green check (held).
  const done = new Set(), pulse = LESS_MOTION && LESS_MOTION.matches ? 1 : 0.5 + 0.5 * Math.sin(R.time * 5);
  const order = { open: 0, dry: 1, held: 2 };
  for (const r of [...d.routes].sort((a, b) => order[a.state] - order[b.state])) {
    if (r.entry < 0 || done.has(r.entry)) continue;
    done.add(r.entry);
    const [x, y] = pt(r.entry), s = Math.max(9, z * 0.55);
    if (r.state === 'held') {
      ctx.fillStyle = 'rgba(10,30,18,0.85)'; ctx.strokeStyle = '#7ee08a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, s * 0.55, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - s * 0.25, y); ctx.lineTo(x - s * 0.05, y + s * 0.2); ctx.lineTo(x + s * 0.28, y - s * 0.22); ctx.stroke();
      continue;
    }
    const col = r.state === 'open' ? '#ff4b4b' : '#ffb13d';
    ctx.strokeStyle = col; ctx.globalAlpha = 0.35 + 0.4 * pulse; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, s * (1.1 + 0.25 * pulse), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = col; ctx.strokeStyle = '#1a0b0b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.9, y + s * 0.65); ctx.lineTo(x - s * 0.9, y + s * 0.65); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1a0b0b'; ctx.font = `800 ${Math.round(s * 1.05)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', x, y + s * 0.12);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    if (z >= 12) rtTag2(ctx, x, y + s * 1.35, r.state === 'open' ? 'Back door: unguarded' : 'Guns out of ammo', col);
  }
}

/** The way on foot: a line from your Command Base to the target, a ring on the target (a red cross if there's no way). */
function rtDrawWalk(ctx, d, pt, z, flow) {
  if (d.goal < 0) return;
  const lw = Math.max(2.5, z * 0.12), [gx, gy] = pt(d.goal), s = Math.max(7, z * 0.42);
  if (d.path) {
    ctx.beginPath();
    d.path.forEach((t, k) => { const [x, y] = pt(t); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = lw + 3; ctx.setLineDash(NO_DASH); ctx.stroke();
    ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = lw; ctx.setLineDash([z * 0.35, z * 0.2]); ctx.lineDashOffset = flow * z * 1.2; ctx.stroke();
    ctx.setLineDash(NO_DASH); ctx.lineDashOffset = 0;
    const [bx, by] = pt(d.path[0]);
    ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bx, by, s, 0, Math.PI * 2); ctx.stroke();
  }
  const col = d.path ? '#ffe14d' : '#ff4b4b';
  ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(gx, gy, s, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(gx, gy, s, 0, Math.PI * 2); ctx.stroke();
  if (!d.path) {
    const k = s * 0.55;
    ctx.beginPath(); ctx.moveTo(gx - k, gy - k); ctx.lineTo(gx + k, gy + k); ctx.moveTo(gx + k, gy - k); ctx.lineTo(gx - k, gy + k); ctx.stroke();
  }
  if (z >= 12) rtTag2(ctx, gx, gy - s - 11, d.path ? `${d.path.length - 1} tiles on foot` : 'No way on foot', col);
}

/* ------------------------------------------------------------------ the card and the minimap tag (the page) */

/** The ROUTES tag at the minimap's foot: lit while the view is on; a tap toggles it. */
function rtTag() {
  const el = typeof document !== 'undefined' && document.getElementById('mm-routes');
  if (!el) return;
  el.classList.toggle('on', RT.on);
  el.setAttribute('aria-pressed', RT.on ? 'true' : 'false');
  if (!el.onclick) el.onclick = (e) => { e.stopPropagation(); rtToggle(); };
}

/**
 * The card while the view is on: the mover switch (Ground, Aircraft or Spacecraft, Ships) and the key. Ground: how to
 * point, and whether there is a way on foot to the target. Aircraft and Ships: how many routes come in and how many by
 * a back door, with Show (the next back door, again for the one after).
 */
function rtCard() {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('rt-card');
  const show = RT.on && typeof UI !== 'undefined' && UI.inGame;
  if (!el) {
    if (!show) return;
    el = document.createElement('div');
    el.id = 'rt-card'; el.className = 'rt-card'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Terrain routes');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.mv) { RT.mover = b.dataset.mv; RT.pick = -1; RT.goal = -1; rtRefresh(true); if (typeof sfx === 'function') sfx('click'); }
      else if (b.dataset.act === 'close') rtToggle(false);
      else if (b.dataset.act === 'show') rtShowNext();
    });
  }
  el.hidden = !show;
  if (!show) return;
  const d = RT.data, air = rtSpace() ? 'Spacecraft' : 'Aircraft';
  const seg = RT_MOVERS.map((m) => `<button type="button" data-mv="${m}" class="${RT.mover === m ? 'on' : ''}" aria-pressed="${RT.mover === m}">${{ ground: 'Ground', air, sea: 'Ships' }[m]}</button>`).join('');
  const key = RT.mover === 'ground'
    ? '<i class="rk walk"></i>walkable <i class="rk cliff"></i>cliff <i class="rk drop"></i>drop <i class="rk ramp"></i>ramp <i class="rk walkway"></i>way on foot'
    : RT.mover === 'air' ? `<i class="rk air"></i>all open: ${air.toLowerCase()} fly over everything; only a Flak Gun covers the way in`
      : '<i class="rk sea"></i>open water: ships sail it, and land where it meets your shore';
  let line = '';
  if (RT.mover === 'ground') {
    const ok = d && d.of === S && d.mover === 'ground';
    line = ok && d.note ? esc(d.note)
      : !ok || d.goal < 0 ? 'Click the map: the way on foot from your Command Base to there, over the terrain as it stands (buildings aside).'
        : (d.path ? `<b class="rt-ok">A way on foot from your base: ${d.path.length - 1} tiles.</b>` : '<b class="rt-bad">No way on foot from your base.</b>') +
          ' Click again to move the target; right-click or Esc clears it.';
  } else if (d && d.of === S && d.mover === RT.mover) {
    const doors = rtBackDoors(d), open = doors.filter((r) => r.state === 'open').length, dry = doors.length - open;
    line = d.note ? esc(d.note) : `${d.routes.length} approach route${d.routes.length === 1 ? '' : 's'}: ` +
      (doors.length ? `<b class="rt-bad">${open ? `${open} back door${open === 1 ? '' : 's'} unguarded` : ''}${open && dry ? ', ' : ''}${dry ? `${dry} covered by guns with no ammo` : ''}</b>` : '<b class="rt-ok">every way in is covered</b>') + '.';
    if (doors.length) line += ' <button type="button" class="btn small" data-act="show">Show</button>';
  }
  const html = `<div class="rt-head"><b>Terrain routes</b><span class="seg rt-seg">${seg}</span><button type="button" class="rt-x" data-act="close" aria-label="Close Terrain routes" title="Close (Shift+R)">×</button></div>` +
    `<div class="rt-key">${key}${RT.mover === 'ground' ? '' : '; <i class="rk route"></i>approach route <i class="rk door"></i>back door'}</div><div class="rt-line">${line}</div>`;
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  rtDodge();
}

/** Show: the camera to the next back door (and says why it is one). */
function rtShowNext() {
  const d = RT.data;
  if (!d) return;
  const doors = rtBackDoors(d);
  if (!doors.length) return;
  RT.pick = (RT.pick + 1) % doors.length;
  const r = doors[RT.pick];
  centerOn((r.entry % S.W) + 0.5, ((r.entry / S.W) | 0) + 0.5);
  if (typeof sfx === 'function') sfx('click');
  if (typeof toast === 'function') toast(`Back door ${RT.pick + 1} of ${doors.length}: the way in from the ${r.from.label.toLowerCase()} to your ${r.to.label}. ${r.why[0].toUpperCase() + r.why.slice(1)}: a Pulse Turret, a Wall across it or a manned Outpost here closes it.`, 'warn');
}

/** Once a second: the tag and the card follow the game (hidden off the map, in Observer mode, at the end). */
/**
 * The card sits in the bottom left corner, where the selection bar and the group bar sit too: while either shows, it
 * moves up above the higher of them (from refreshGroupBar, after the bars are laid out, and when the card is made).
 */
function rtDodge() {
  const el = document.getElementById('rt-card');
  if (!el) return;
  let top = Infinity;
  for (const id of ['selbar', 'groupbar']) {
    const b = document.getElementById(id), r = b && !b.hidden ? b.getBoundingClientRect() : null;
    if (r && r.height) top = Math.min(top, r.top);
  }
  el.style.bottom = top < Infinity ? `${Math.round(window.innerHeight - top + 8)}px` : '';
}

function rtWatch() {
  const el = document.getElementById('mm-routes');
  const can = typeof UI !== 'undefined' && UI.inGame && !UI.watch && S && S.players && !!S.players[ME];
  if (el) el.hidden = !can;
  if (!can && RT.on) { RT.on = false; RT.data = null; RT.goal = -1; }
  rtTag();
  rtCard();
}

if (typeof document !== 'undefined' && typeof setInterval === 'function') setInterval(rtWatch, 1000);

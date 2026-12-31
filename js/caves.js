/*
 * Caves under the map (UG, js/defs.js): the rules and how they are made. What the player sees of them is not here.
 *
 * The grid grows by rows below the surface's own (mapRows, js/world.js): UG.gap rows of solid rock, then the caves' plan, as tall as the surface,
 * where a cave tile lies S.ug.k rows below the surface tile it is right under (ugFold gives that tile back). So a cave is
 * ordinary ground to everything that walks, mines, builds, paves or fights; nothing but a tunnel joins the two levels, and
 * at least UG.gap + UG.edge tiles (48) lie between any tile of the one and any of the other: further than any gun, sense, blast
 * or claim reaches. What picks the nearest of several measures by ugD; what reaches over the whole map asks ugSame or caveAt.
 *
 * S.ug, null in a game without caves:
 *   rows, k   the grid's rows, and how far below its surface tile a cave tile lies
 *   c         the caves: { id (1..), x, y: a tile of its floor, on the plan, r: how far its floor reaches from there, n: tiles
 *             of floor, g: its group (caves close enough to dig between), op: 1 once a way in is open, nat: 1 with a natural
 *             opening, kn: what each colony knows of it }
 *   kn        0 nothing, 1 a rough patch (a Survey), 2 its outline (drilled near, or its natural opening seen), 3 all of it (been
 *             inside, broke in, or saw or heard a foe's way in). What is in a cave is hidden from a colony until then (ugHides),
 *             a person's and a computer's alike
 *   al        when each colony was last warned about it
 *   deep      1 on the great cavern far under the others (js/deep.js), once someone has dug down to it: the last of the list. Its rows
 *             come under the caves' own then (rows grows), so its plan lies south of the map's: ugFold gives the map's last row for it
 * S.cave holds 1 on a cave's floor and pillars and 2 in the rock round them (as on Hollowgate, whose S.caves this isn't).
 * Tunnels do the rest (S.tunnels, js/sim.js): one with an end down here lets anyone through (tunCave), and a natural opening is one
 * of its own, no one's, with no portals: { nat: 1, o: -1, p: [surface tile, cave tile] }.
 */

/** Why map type `shape` has no caves under it ('' if it can): the maps out in space, and the two that are caves already. */
function ugWhyNot(shape) {
  const P = SHAPE_PRESETS[shape || 0] || {};
  if (P.hollow || P.caves) return `${P.name} already has caves.`;
  if (P.asteroids || P.orbital || P.graveyard || P.vfleet) return `No caves on ${P.name}: the map is in space.`;
  if (P.ocean) return `No caves on ${P.name}: robots can't dig under the sea bed.`;
  if (P.forest) return `No caves on ${P.name}: tree roots fill the ground.`;
  if (P.geode) return `No caves on ${P.name}: the ground is solid crystal.`;
  if (P.stilts) return `No caves on ${P.name}: there is no land.`;
  if (P.salt) return `No caves on ${P.name}: there is only brine under the crust.`;
  return '';
}

/** Do the menus offer them on map type `shape` (-1: Random, any map type)? */
function ugOffered(shape) { return shape < 0 || !ugWhyNot(shape); }

/* ------------------------------------------------------------------ making them */

/** Every per-tile layer of the game `N` long (and tdel, four a tile), grown to `M` tiles: the new ones hold `fill` (`more`: that of other layers). */
function ugGrow(N, M, more) {
  const fill = { terrain: T_ROCK, owner: -1, wown: -1, grow: 1, ...more };
  for (const k in S) {
    const a = S[k];
    if (!ArrayBuffer.isView(a) || (a.length !== N && a.length !== N * 4)) continue;
    const b = new a.constructor((a.length / N) * M);
    b.set(a);
    if (fill[k] !== undefined) b.fill(fill[k], N);
    S[k] = b;
  }
}

/**
 * The floor of one cave round (cx, cy) on the plan, radius r: a list of [x, y], of tiles that are ok(x, y). A stretched round shape
 * with a wandering edge, in one piece, with no thread a single tile wide sticking out of it.
 */
function ugBlob(cx, cy, r, rng, ok) {
  const a = rng() * Math.PI, st = 1 + rng() * 0.35, c = dcos(a), s = dsin(a), sd = Math.floor(rng() * 1e6), R = Math.ceil(r * 1.6);
  const w = 2 * R + 1, on = new Uint8Array(w * w), at = (i, j) => (i >= 0 && j >= 0 && i < w && j < w ? on[j * w + i] : 0);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const dx = i - R, dy = j - R, u = (dx * c + dy * s) / st, v = (dy * c - dx * s) * st;
    if (Math.sqrt(u * u + v * v) / r < 0.95 + (fbm((cx + dx) * 0.24, (cy + dy) * 0.24, sd, 2) - 0.5) * 1.1 && ok(cx + dx, cy + dy)) on[j * w + i] = 1;
  }
  for (let k = 0; k < 2; k++) for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const n = at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1), q = j * w + i;
    if (on[q] && n < 2) on[q] = 0; else if (!on[q] && n > 2 && ok(cx + i - R, cy + j - R)) on[q] = 1;
  }
  on[R * w + R] = 1;
  const out = [[cx, cy]], q = [R * w + R], seen = new Uint8Array(w * w);
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h] % w, j = (q[h] / w) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (j + dj) * w + i + di;
      if (!at(i + di, j + dj) || seen[n]) continue;
      seen[n] = 1; q.push(n); out.push([cx + i + di - R, cy + j + dj - R]);
    }
  }
  return out;
}

/**
 * The caves of a new game (newGame, once everything on the surface is in place, so the surface is the same with them or without):
 * placed on player 0's share of the map in groups of two or three, the first within UG.near tiles of its Command Base, and copied onto the
 * other colonies' (fairShare), deposits and openings with them.
 */
function ugMake(seed) {
  const W = S.W, H = S.H, N = W * H, k = H + UG.gap, rows = k + H, rng = makeRng((seed ^ 0x5cafe1) >>> 0);
  const F = fairShare(), np = S.mode === 'colony' ? 1 : Math.max(1, F.copies(1, UG.edge + 1).length);
  const bases = S.players.filter((P) => !P.absent).map((P) => getE(P.lander)).filter(Boolean), home = fairHome();
  const inPlan = (x, y) => x >= 2 && x < W - 2 && y >= UG.edge && y < H - UG.edge;
  const want = Math.max(1, Math.min(UG.share[S.settings.size] ?? 2, Math.floor(UG.most / np))) * (np === 1 ? 2 : 1);
  const sets = []; // each: { group, blobs: [tiles of the copy on each share], x, y, r }
  const cens = []; // every cave's middle and radius, copies too
  const fits = (x, y, r, tight) => {
    if (!F.mine(x, y)) return null;
    const at = F.copies(x, y);
    if (at.length < np) return null;
    for (const [a, b] of at) {
      if (a < r + 2 || a > W - 3 - r || b < UG.edge + r || b > H - UG.edge - 1 - r) return null;
      if (bases.some((L) => dist2(L.x, L.y, a, b) < sq(tight ? UG.base : UG.base + r))) return null;
      if (cens.some((c) => dist2(c.x, c.y, a, b) < sq(c.r + r + UG.apart[0]))) return null;
    }
    for (let m = 1; m < at.length; m++) for (let n = 0; n < m; n++) if (dist2(at[m][0], at[m][1], at[n][0], at[n][1]) < sq(2 * r + UG.apart[0])) return null;
    // (dry ground over it: on a map of seas and islands not out under the open water, while there's a choice)
    return at;
  };
  const dry = (at) => at.every(([a, b]) => { const t = S.terrain[tIdx(a, b)]; return t === T_GROUND || t === T_ROCK; });
  let grp = 0, left = 0, anchor = null;
  while (sets.length < want) {
    let best = null;
    for (let n = 0; n < 1200 && !best; n++) {
      // (the room for them on a small map is tight: smaller ones after a while, and closer to home)
      const r = n > 900 ? UG.r[0] * 0.8 : (UG.r[0] + rng() * (UG.r[1] - UG.r[0])) * (n > 600 ? 0.8 : 1) * (S.settings.size === 0 ? 0.85 : 1);
      let x, y;
      if (left > 0) { // (the next of a group: beside its first)
        const a = rng() * 2 * Math.PI, d = anchor.r + r + UG.apart[0] + rng() * (UG.apart[1] - UG.apart[0]);
        x = Math.round(anchor.x + dcos(a) * d); y = Math.round(anchor.y + dsin(a) * d);
      } else if (!sets.length && home) { // (the first: a dig from home)
        const a = rng() * 2 * Math.PI, d = UG.base + r + rng() * (UG.near - UG.base);
        x = Math.round(home.x + dcos(a) * d); y = Math.round(home.y + dsin(a) * d);
      } else { x = Math.floor(rng() * W); y = Math.floor(rng() * H); }
      const at = fits(x, y, r, n > 900);
      if (at && (n > 450 || dry(at))) best = { x, y, r, at };
    }
    if (!best) { if (left > 0) { left = 0; continue; } break; }
    if (left > 0) left--; else { grp++; anchor = best; left = want - sets.length > 2 && rng() < 0.4 ? 2 : 1; }
    for (const [a, b] of best.at) cens.push({ x: a, y: b, r: best.r });
    sets.push({ g: grp, ...best });
  }
  if (!sets.length) return;

  ugGrow(N, W * rows);
  S.cave = new Uint8Array(W * rows).fill(2, N);
  S.ug = { rows, k, c: [] };
  const deep = (x, y) => (y + k) * W + x;
  const amount = (g) => { // (the same at every Resources setting: as on Abundant)
    return clamp(Math.round(RES[g].amount * (g === R_URANIUM ? 1 : RESOURCE_PRESETS[RESOURCE_PRESETS.length - 1].amount) * UG.rich * (g === R_CRYSTAL && modOn('crystal') ? MODS.crystal.keep : 1)), 1, 255);
  };
  let nid = 0;
  for (const s of sets) {
    // Its floor, on each share: the same shape, turned as the share is.
    // (and at least three tiles of rock from every other cave, on every share)
    const clear = (x, y) => {
      if (!inPlan(x, y)) return false;
      const at = F.copies(x, y);
      for (let m = 0; m < at.length; m++) {
        const [a, b] = at[m];
        if (!inPlan(a, b) || at.some(([c, d], n) => n !== m && Math.abs(c - a) < 4 && Math.abs(d - b) < 4)) return false;
        for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) if (a + di >= 0 && a + di < W && S.cave[deep(a + di, b + dj)] === 1) return false;
      }
      return true;
    };
    let blob = null;
    for (let n = 0; n < 12 && (!blob || blob.length < UG.least); n++) { const b = ugBlob(s.x, s.y, s.r, rng, clear); if (!blob || b.length > blob.length) blob = b; }
    const floors = s.at.map(() => new Set());
    for (const [x, y] of blob) F.copies(x, y).forEach(([a, b], m) => { if (inPlan(a, b) && m < floors.length) floors[m].add(tIdx(a, b)); });
    // Pillars: a tile of rock left standing out on the floor here and there. Deposits: seams along its walls.
    const own = [...floors[0]], isF = (t) => floors[0].has(t), around = (t) => { let n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && isF(t + dj * W + di)) n++; return n; };
    const pil = [], res = new Map(), open = own.filter((t) => around(t) === 8 && t !== tIdx(s.x, s.y));
    for (let n = 0; n < Math.floor(own.length / 45) && open.length; n++) {
      const t = open[Math.floor(rng() * open.length)];
      if (pil.every((u) => dist2(t % W, (t / W) | 0, u % W, (u / W) | 0) > 9)) pil.push(t);
    }
    const seam = (g, n) => {
      const wall = own.filter((t) => !res.has(t) && !pil.includes(t) && around(t) < 7 && around(t) > 2);
      if (!wall.length || n < 1) return;
      const q = [wall[Math.floor(rng() * wall.length)]], a = q[0], ax = a % W, ay = (a / W) | 0;
      const near = own.filter((t) => !res.has(t) && !pil.includes(t) && t !== tIdx(s.x, s.y)).map((t) => [dist2(t % W, (t / W) | 0, ax, ay) + (around(t) === 8 ? 5 : 0) + rng() * 2, t]).sort((p, r) => p[0] - r[0] || p[1] - r[1]);
      for (const [, t] of near.slice(0, n)) res.set(t, g);
    };
    const n = own.length;
    seam(R_ORE, Math.round(n * UG.ore)); seam(R_CRYSTAL, Math.round(n * UG.crystal));
    if (S.settings.nuke) seam(R_URANIUM, Math.max(1, Math.round(n * UG.uranium)));
    seam(R_BOULDER, Math.round(n * UG.stone));
    s.caves = [];
    s.at.forEach(([x, y], m) => {
      const c = { id: ++nid, x, y, r: 0, n: 0, g: s.g * np - np + m + 1, op: 0, nat: 0, kn: S.players.map(() => 0) };
      for (const t of floors[m]) {
        const i = t % W, j = (t / W) | 0, u = deep(i, j);
        S.terrain[u] = T_GROUND; S.cave[u] = 1;
        c.n++; c.r = Math.max(c.r, Math.ceil(Math.sqrt(dist2(i, j, x, y))));
      }
      S.ug.c.push(c); s.caves.push(c);
    });
    const put = (t, f) => F.copies(t % W, (t / W) | 0).forEach(([a, b], m) => { if (m < floors.length && floors[m].has(tIdx(a, b))) f(deep(a, b)); });
    for (const t of pil) put(t, (u) => { S.terrain[u] = T_ROCK; });
    for (const [t, g] of res) put(t, (u) => { if (S.terrain[u] === T_GROUND) { S.res[u] = g; S.amt[u] = amount(g); } });
  }
  S.ug.c.forEach((c) => { c.n = ugTiles(c).length; });

  const twin = (l, t) => (l.includes(t) ? t : l.map((u) => [dist2(u % W, (u / W) | 0, t % W, (t / W) | 0), u]).sort((p, q) => p[0] - q[0] || p[1] - q[1])[0][1]); // (of list l: tile t, or the nearest to it)
  // A natural opening on each share: rare, and none near a Command Base.
  if (S.settings.size >= 3 || rng() < 1 / UG.open) {
    const order = sets.map((s) => [rng(), s]).sort((a, b) => a[0] - b[0]);
    for (const [, s] of order) {
      const spots = s.caves.map((c) => ugTiles(c).filter((u) => ugOpenSpot(u, bases)));
      if (spots.some((l) => !l.length)) continue;
      const pick = spots[0][Math.floor(rng() * spots[0].length)], f = ugFold(pick), twins = F.copies(f % W, (f / W) | 0).map(([a, b]) => deep(a, b));
      s.caves.forEach((c, m) => ugOpen(c, twin(spots[m], twins[m])));
      break;
    }
  }
  // Something lives in one of them, now and then (with the Murmur on): a nest, the same one on each share, not in the cave nearest home.
  if (S.wildlife && S.mur && sets.length > 1 && rng() < UG.nest) {
    const s = sets[1 + Math.floor(rng() * (sets.length - 1))], roomy = (u) => S.terrain[u] === T_GROUND && !S.res[u] && !ugNatAt(u) && [u - 1, u + 1, u - W, u + W].every((v) => S.terrain[v] === T_GROUND && !S.res[v]);
    const spots = s.caves.map((c) => ugTiles(c).filter(roomy));
    if (spots.every((l) => l.length)) {
      const f = ugFold(spots[0][Math.floor(rng() * spots[0].length)]), twins = F.copies(f % W, (f / W) | 0).map(([a, b]) => deep(a, b));
      s.caves.forEach((c, m) => {
        const u = twin(spots[m], twins[m]), b = addBuilding(wildOwner(), 'nest', u % W, (u / W) | 0, true);
        b.level = 1;
        for (const g in WILD.loot) b.stock[g] = WILD.loot[g];
        for (let q = 0; q < WILD.guards + 1; q++) spawnCritter(b, 'scuttler');
        murmurAdopt(b);
      });
    }
  }
  computeZones();
}

/** Can a natural opening come down on cave tile u: open floor below, open level ground above, well off the Command Bases and off anything special? */
function ugOpenSpot(u, bases) {
  const W = S.W, t = ugFold(u), x = t % W, y = (t / W) | 0;
  if (S.terrain[u] !== T_GROUND || S.res[u] || tunEndWhy(t)) return false;
  if (bases.some((L) => dist2(L.x, L.y, x, y) < sq(UG.openBase))) return false;
  if (chokeKeepOff(t, 1) || nearValeGate(x, y, 2) || (S.lava && S.lava[t]) || (S.ford && S.ford[t]) || (S.fert && S.fert[t]) || worldKeepOff(t)) return false;
  let n = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (x + di < 1 || y + dj < 1 || x + di >= W - 1 || y + dj >= S.H - 1) return false;
    const a = tIdx(x + di, y + dj);
    if (S.terrain[a] !== T_GROUND || S.elev[a] !== S.elev[t] || S.ramp[a] || S.bAt[a] || S.res[a]) return false;
    if (S.terrain[u + dj * W + di] === T_GROUND) n++;
  }
  return n >= 7;
}
/** Is surface tile t part of something of the map's own (an Uplink, a mast, the town, the dam, a landmark...) that a natural opening keeps off? */
function worldKeepOff(t) {
  const x = t % S.W, y = (t / S.W) | 0;
  if (uplinkAt(t) || postAt(t) || (S.terr && ttyClear(x, y)) || (S.town && townIn(x, y)) || (S.walker && walkerYard(x, y))) return true;
  if ((S.dam && typeof damAt === 'function' && damAt(t)) || (S.landmarks && typeof lmWhy === 'function' && lmWhy(t))) return true;
  return S.owner[t] >= 0;
}

/** Cave c has a natural opening at its tile u, from the surface right above: everyone can see down it. */
function ugOpen(c, u) {
  const t = ugFold(u);
  S.tunnels = S.tunnels || [];
  S.tunN = (S.tunN || 0) + 1;
  S.tunnels.push({ id: S.tunN, o: -1, nat: 1, p: [t, u], d: 2, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} });
  c.op = 1; c.nat = 1;
  for (const P of S.players) c.kn[P.id] = Math.max(c.kn[P.id], 2);
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) clearDecor(t + b * S.W + a); // (it is that wide)
}

/* ------------------------------------------------------------------ looking them up */

/** Which cave each tile of the grid belongs to (its id, 0 none), and the natural openings' tiles: worked out once a game. Not saved. */
let _ugMap = { of: null, at: null, nat: null };
function ugMap() {
  if (_ugMap.of === S.ug && _ugMap.n === S.ug.c.length) return _ugMap;
  const W = S.W, at = new Uint8Array(W * S.ug.rows), nat = new Map();
  for (const c of S.ug.c) {
    const q = [(c.y + S.ug.k) * W + c.x];
    at[q[0]] = c.id;
    for (let h = 0; h < q.length; h++) for (const u of [q[h] - 1, q[h] + 1, q[h] - W, q[h] + W]) if (S.cave[u] === 1 && !at[u]) { at[u] = c.id; q.push(u); }
  }
  _ugMap = { of: S.ug, n: S.ug.c.length, at, nat };
  return _ugMap;
}
/** The cave tile t (or the point x, y) is in, or null. */
function ugCaveAt(t) { return S.ug && t >= S.W * S.H ? S.ug.c[ugMap().at[t] - 1] || null : null; }
/** Every tile of cave c, its pillars too, in order. */
function ugTiles(c) {
  const W = S.W, out = [], at = ugMap().at, y0 = c.y + S.ug.k;
  for (let y = Math.max(S.H, y0 - c.r - 2); y <= Math.min(S.ug.rows - 1, y0 + c.r + 2); y++) for (let x = Math.max(0, c.x - c.r - 2); x <= Math.min(W - 1, c.x + c.r + 2); x++) if (at[y * W + x] === c.id) out.push(y * W + x);
  return out;
}
/** The natural opening with an end on tile t (its tunnel), or null. */
function ugNatAt(t) {
  if (!S.tunnels) return null;
  const M = ugMap();
  if (M.natOf !== S.tunnels) { // (they are there from the start and nothing closes them)
    M.natOf = S.tunnels; M.nat = new Map();
    for (const T of S.tunnels) if (T.nat) for (const u of T.p) M.nat.set(u, T);
  }
  return M.nat.size ? M.nat.get(t) || null : null;
}
/** The other end of the natural opening on tile t, or -1 (a filled one, T.plug, leads nowhere until a Grader digs it out: caveWayJob). */
function ugOpening(t) { const T = ugNatAt(t); return T && !T.plug ? (T.p[0] === t ? T.p[1] : T.p[0]) : -1; }
/** The cave tunnel T has an end in (its exit's first), or null. */
function ugOfTunnel(T) { return ugCaveAt(T.p[T.p.length - 1]) || ugCaveAt(T.p[0]); }
/** What colony p knows of cave c (kn: 0 to 3). */
function ugKnows(p, c) { return c.kn[p] || 0; }
/** Is what stands on tile t hidden from colony p: in a cave it hasn't been in, nor seen or heard anyone's way into? */
function ugHides(p, t) { const c = ugCaveAt(t); return !!c && ugKnows(p, c) < 3; }
/** Where building b is, for a warning: ' in the cave', or a cave's portal with what its fall means ('' anywhere else). */
function ugWhere(b) {
  if (S.uc && ucRow(b.y)) return ` in ${ucThe()}`;
  if (BDEFS[b.type].portal && tunCave(tunById(b.tun))) return `${ugRow(b.y) ? ' in the cave' : ', the way into your cave'} (if it falls, that end is sealed)`;
  return ugRow(b.y) ? ' in the cave' : '';
}
/** Is there open floor for a portal on cave tile u? */
function ugFloor(u) { return ugCaveAt(u) !== null && !tunEndWhy(u); }

/* ------------------------------------------------------------------ finding them */

/** The rough patch a Survey shows of cave c: a circle on the plan, near enough, never exact. The same for everyone. */
function ugPatch(c) {
  const f = (n) => Math.round((hash2(c.id, n, S.seed ^ 0x51ab) - 0.5) * 2 * UG.fuzz);
  return { x: c.x + f(1) + 0.5, y: c.y + f(2) + 0.5, r: c.r + UG.fuzz + 0.5 };
}
/** Colony p sends Tunneler u to Survey the ground where it stands (ORDERS.survey). '' or why not. */
function ugSurveyOrder(p, u) {
  if (!u || u.dead || u.owner !== p || !BOTS[u.type].tunneler) return 'That isn\'t your Tunneler.';
  if (!S.ug) return 'No hollow ground lies under this map.';
  if (u.tnF || u.tnI) return 'It is underground: it surveys from the surface.';
  if (S.uc && ucRow(u.y)) return `There is nothing under ${ucThe()}.`;
  cancelTask(u);
  u.task = { type: 'survey', w: 0 }; u.path = null; u.post = null; u.vel = 0;
  return '';
}
/** A Tunneler at its Survey: it stands and listens, then hollow ground within UG.reach tiles shows. (Down in a cave: the other caves as near as that, and what lies far under it, js/deep.js.) */
function ugSurveyStep(u, t, dt) {
  u.vel = 0; u.drive = 0; u.working = 1;
  if (Math.floor(t.w / 2.5) !== Math.floor((t.w + dt) / 2.5) || !t.w) sfx('survey', u.x, u.y);
  t.w += dt;
  if (t.w < UG.survey) { u.bStat = `Surveying: ${Math.ceil(UG.survey - t.w)} s`; return; }
  u.task = null; u.bStat = undefined;
  const X = Math.floor(u.x), Y = Math.floor(u.y), dn = ugRow(u.y), f = ugFold(tIdx(X, Y)), sx = u.x - X + (f % S.W), sy = u.y - Y + ((f / S.W) | 0), here = dn ? ugCaveAt(tIdx(X, Y)) : null;
  const near = !S.ug ? [] : S.ug.c.filter((c) => !c.deep && c !== here && Math.sqrt(dist2(sx, sy, c.x + 0.5, c.y + 0.5)) - c.r <= UG.reach), fresh = near.filter((c) => !ugKnows(u.owner, c));
  for (const c of fresh) c.kn[u.owner] = 1;
  if (S.players[u.owner].stats) S.players[u.owner].stats.surveys = (S.players[u.owner].stats.surveys || 0) + 1;
  if (dn) {
    if (fresh.length) postMsg(u.owner, `Survey: ${fresh.length === 1 ? 'another cave lies' : `${fresh.length} more caves lie`} near here, in the rough patch${fresh.length === 1 ? '' : 'es'}. Bore into it from this cave's floor.`, X, Y, 'good');
    else postMsg(u.owner, near.length ? 'Survey: no more caves near here than you know of.' : `Survey: no other cave within ${UG.reach} tiles.`, X, Y, 'info');
    ucHeard(u);
    return;
  }
  const x = X, y = Y;
  if (fresh.length) postMsg(u.owner, `Survey: hollow ground below. ${fresh.length === 1 ? 'A cave lies' : `${fresh.length} caves lie`} near here, in the rough patch${fresh.length === 1 ? '' : 'es'} on the Underground view (U). Bore into it to open it.`, x, y, 'good');
  else postMsg(u.owner, near.length ? 'Survey: no more hollow ground here than you know of.' : `Survey: solid rock within ${UG.reach} tiles. Survey somewhere else.`, x, y, 'info');
}

/** Why colony p can't bore into the cave at tile x: a reason, '' for one it only has a rough patch of (it finds the floor as it digs), or null: judge the tile itself. */
function ugBoreWhy(p, x) {
  const c = ugCaveAt(x), f = ugFold(x), W = S.W;
  if (S.uc && ucRow((x / W) | 0)) return 'Too deep for a Bore: dig down from a cave.';
  if (c && ugKnows(p, c) >= 2) return null;
  for (const q of S.ug.c) if (ugKnows(p, q) === 1) { const P = ugPatch(q); if (dist2((f % W) + 0.5, ((f / W) | 0) + 0.5, P.x, P.y) <= sq(P.r)) return ''; }
  return 'Its exit: solid rock, as far as you know. Survey first, then bore into the patch it finds.';
}
/** A new Bore, tunnel T, whose exit is down in the caves' rows: the cave it is bound for (T.cave). */
function ugBoreAim(T) {
  const x = T.p[T.p.length - 1];
  if (!ugRow((x / S.W) | 0)) return;
  let c = ugCaveAt(x);
  if (!c || ugKnows(T.o, c) < 2) {
    const f = ugFold(x), W = S.W; let bd = Infinity;
    for (const q of S.ug.c) if (ugKnows(T.o, q) === 1) { const P = ugPatch(q), d = dist2((f % W) + 0.5, ((f / W) | 0) + 0.5, P.x, P.y) - sq(P.r); if (d <= 0 && d < bd) { bd = d; c = q; } }
  }
  if (c) T.cave = c.id;
}
/**
 * Tunneler u at tile k of its bore T (before it is cut). Near a cave its outline shows (UG.hear). Bound for a cave it goes in at the first
 * open floor its route runs over, or, short of it at the route's end, on to the nearest there is.
 */
function ugBoreFace(u, T, k) {
  const W = S.W, f = ugFold(T.p[k]), x = f % W, y = (f / W) | 0;
  if (!T.acc && !T.fu) for (const c of S.ug.c) {
    if (c.deep || ugKnows(T.o, c) >= 2 || Math.sqrt(dist2(x, y, c.x, c.y)) > c.r + UG.hear) continue;
    if (!ugTiles(c).some((t) => { const g = ugFold(t); return dist2(g % W, (g / W) | 0, x, y) <= sq(UG.hear); })) continue;
    c.kn[T.o] = 2;
    postMsg(T.o, 'Your Tunneler is close to hollow ground: the cave\'s outline shows on the Underground view (U).', x, y, 'good');
  }
  if (!T.cave || k < 2) return;
  const down = f + S.ug.k * W, last = T.p.length - 1, C = S.ug.c[T.cave - 1];
  const shut = (t) => !!tunEndWhy(t) || (!!S.uc && ucHole(t)); // (nor on a way down to what lies under the caves, or a dig for one: js/deep.js)
  if (T.p[k] !== down && ugCaveAt(down) === C && !shut(down) && !(k < last && ugKnows(T.o, C) >= 3)) { T.p.length = k + 1; T.p[k] = down; return; } // (one it has been in: to the spot it was given)
  if (k !== last || (T.p[k] >= S.H * W && ugCaveAt(T.p[k]) === C && !shut(T.p[k]))) return;
  // At its end with no floor under it: on to the nearest.
  let to = -1, bd = Infinity;
  for (const t of ugTiles(C)) { if (shut(t)) continue; const g = ugFold(t), d = dist2(g % W, (g / W) | 0, x, y); if (d < bd) { bd = d; to = t; } }
  if (to < 0) return;
  T.p[k] = f;
  let a = x, b = y;
  const gx = ugFold(to) % W, gy = (ugFold(to) / W) | 0;
  while (a !== gx || b !== gy) { a += Math.sign(gx - a); b += Math.sign(gy - b); T.p.push(b * W + a); }
  T.p[T.p.length - 1] = to;
}
/** Tunnel T broke into a cave (its exit portal e is up): its owner knows it all from here. */
function ugBrokeIn(T, e) {
  const c = ugCaveAt(T.p[T.p.length - 1]);
  if (!c) return;
  const first = !c.op, hum = typeof ucHumLine === 'function' ? ucHumLine(T.o, c) : '';
  c.op = 1;
  c.kn[T.o] = 3;
  const has = {};
  for (const t of ugTiles(c)) if (S.res[t]) has[S.res[t]] = 1;
  const what = [[R_ORE, 'Ore'], [R_CRYSTAL, 'Crystal'], [R_URANIUM, 'Uranium']].filter(([g]) => has[g]).map(([, n]) => n);
  // (whoever holds something in there hears of the new way in; so does anyone with a robot inside: ugTick)
  for (const P of S.players) if (P.id !== T.o && !P.absent && foes(P.id, T.o) && ugHolds(P.id, c)) {
    ugLearn(P.id, c);
    postMsg(P.id, `${playerName(T.o)} has bored a tunnel into your cave! Collapse it: click its portal, then Collapse with a Grader. Or shoot the portal down.`, e.x, e.y, 'bad');
    if (isMe(P.id)) sfx('alert');
  }
  if (isMe(T.o)) sfx('breakin'); else sfx('breakin', e.x, e.y);
  const nest = ugNest(c);
  postMsg(T.o, `Your tunnel broke into a cave: ${c.n} tiles of floor${what.length ? `, with rich ${what.length > 1 ? what.slice(0, -1).join(', ') + ' and ' + what[what.length - 1] : what[0]}` : ''}. ${first ? 'Mine and build down there as on the surface. ' : ''}Anyone can enter through its portals, so guard them.${nest ? ' There is a Murmur nest in it.' : ''}${hum}`, e.x, e.y, nest ? 'warn' : 'good');
}

/* ------------------------------------------------------------------ who knows what */

/** Colony p finds out all about cave c: its own robots are inside, or it saw the traffic, or heard the drilling. */
function ugLearn(p, c) { if (c.kn[p] < 3) c.kn[p] = 3; }
/** The Murmur's nest in cave c, or null. */
function ugNest(c) { return (S.wildlife && S.buildings.find((b) => b.type === 'nest' && b.y >= S.H && !b.dead && ugCaveAt(tIdx(b.x, b.y)) === c)) || null; }
/** Has colony p a building in cave c? */
function ugHolds(p, c) { for (const b of S.buildings) if (b.owner === p && b.y >= S.H && !b.dead && ugCaveAt(tIdx(b.x, b.y)) === c) return true; return false; }
/**
 * The caves' clock (tunTick, twice a second). A colony learns of a cave only from what it could notice itself: its robots
 * are in it; it has a robot or building near a foe's way in while there is traffic (ugSees); it heard the drilling, and the
 * bore broke in. Then the warnings (ugWarn).
 */
function ugTick() {
  if (!S.ug) return;
  const W = S.W, busy = new Map(), inside = new Map();
  for (const u of S.bots) {
    if (u.dead || isWild(u.owner)) continue;
    if (u.y >= S.H) {
      const c = ugCaveAt((u.y | 0) * W + (u.x | 0));
      if (c) { if (c.kn[u.owner] < 3 && typeof ucHumLine === 'function') { const hum = ucHumLine(u.owner, c); if (hum) postMsg(u.owner, `Your robots are down in a cave.${hum}`, u.x | 0, u.y | 0, 'info'); } ugLearn(u.owner, c); if (!u.inside && isArmy(u)) { const l = inside.get(c.id); if (l) l.push(u); else inside.set(c.id, [u]); } }
    }
    if (u.tnI && !busy.has(u.tnI)) busy.set(u.tnI, u.owner);
  }
  if (!S.tunnels) return;
  if (S.mode !== 'colony' && S.tick % 30 < 15) ugWarn(inside);
  for (const T of S.tunnels) {
    if (!tunCave(T) || !T.op) continue;
    for (const c of [ugCaveAt(T.p[0]), ugCaveAt(T.p[T.p.length - 1])]) {
      if (!c || c.kn.every((v, p) => v >= 3 || S.players[p].absent)) continue;
      for (const q in T.h) ugLearn(+q, c);
      const by = busy.get(T.id);
      if (by === undefined) continue;
      for (const P of S.players) if (!P.absent && c.kn[P.id] < 3 && P.id !== by && ugSees(P.id, T)) ugLearn(P.id, c);
    }
  }
}
/**
 * The warnings, once a second, each cave's at most every UG.warn seconds to each colony with a building in it: armed foes in
 * the cave (`inside`: the army robots in each); or, before that, armed foes near its way in with nothing armed of the colony's there.
 */
function ugWarn(inside) {
  const hold = new Map();
  for (const b of S.buildings) if (b.y >= S.H && !b.dead && b.owner >= 0 && !isWild(b.owner)) { const c = ugCaveAt(tIdx(b.x, b.y)); if (c) { const s = hold.get(c.id); if (s) s.add(b.owner); else hold.set(c.id, new Set([b.owner])); } }
  if (!hold.size) return;
  const tell = (p, c, text, x, y) => { (c.al = c.al || {})[p] = S.time; postMsg(p, text, Math.floor(x), Math.floor(y), 'bad'); if (isMe(p)) sfx('alert'); };
  const who = (l) => `${l.length} warbot${l.length === 1 ? '' : 's'} from ${playerName(l[0].owner)}`;
  for (const [id, owners] of hold) for (const p of owners) {
    const c = S.ug.c[id - 1];
    if (S.players[p].absent || S.players[p].out || S.time - ((c.al && c.al[p]) ?? -1e9) < UG.warn) continue;
    const l = (inside.get(id) || []).filter((u) => foes(u.owner, p));
    if (l.length) { tell(p, c, `${who(l)} ${l.length === 1 ? 'is' : 'are'} ${c.deep ? `in ${ucThe()} with you` : 'inside your cave'}! Send warbots down (U shows ${c.deep ? 'it' : 'the cave'}) to defend your buildings there.`, l[0].x, l[0].y); continue; }
    for (const T of S.tunnels) {
      const t = T.p[0], w = T.p[T.p.length - 1], up = t < S.W * S.H ? t : w; // (its end on the surface)
      if (up >= S.W * S.H || !T.op || (ugCaveAt(t) !== c && ugCaveAt(w) !== c)) continue;
      const x = (up % S.W) + 0.5, y = ((up / S.W) | 0) + 0.5, near = S.bots.filter((u) => !u.dead && !u.inside && !u.under && isArmy(u) && !isWild(u.owner) && dist2(u.x, u.y, x, y) <= sq(UG.gate)), bad = near.filter((u) => foes(u.owner, p) && botArmed(u));
      if (!bad.length || near.some((u) => u.owner === p)) continue;
      if (S.buildings.some((b) => !b.dead && b.built && b.owner === p && gunReach(b) > 0 && dist2(b.x + 0.5, b.y + 0.5, x, y) <= sq(gunReach(b)))) continue; // (a gun of its own covers it)
      tell(p, c, `${who(bad)} ${bad.length === 1 ? 'is' : 'are'} by the way into your cave, and nothing of yours guards it. Anyone can go in there.`, x, y);
      break;
    }
  }
}
/** Has colony p a robot or a building within UG.see tiles of an end of tunnel T (on that end's level)? */
function ugSees(p, T) {
  const r2 = sq(UG.see), W = S.W;
  for (const t of [T.p[0], T.p[T.p.length - 1]]) {
    const x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5;
    for (const b of S.buildings) if (!b.dead && b.owner === p && dist2(b.x + 0.5, b.y + 0.5, x, y) <= r2) return true;
    for (const u of S.bots) if (!u.dead && !u.under && u.owner === p && dist2(u.x, u.y, x, y) <= r2) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ saves and hashes */

/** The caves' part of hashState: how each stands with each colony (their ground is in the map's layers). */
function ugHash(int, num) {
  int(S.ug.rows); int(S.ug.k);
  for (const c of S.ug.c) { int(c.id); int(c.op); int(c.nat); int(c.n); for (const v of c.kn) int(v); }
  for (const T of S.tunnels || []) if (tunCave(T)) { int(T.cave || 0); int(T.p[T.p.length - 1]); if (T.plug) int(-97); }
  for (const u of S.bots) if (!u.dead && u.task && u.task.type === 'survey') { int(u.id); num(u.task.w); }
  if (S.hubs) hubHash(int); // (links by rail under way: js/hubs.js)
  if (S.uc) ucHash(int, num); // (what lies far under them: js/deep.js)
}
/**
 * A save's layer k (serializeGame) in a game with caves: the surface's tiles one by one, as ever, and the rows below, nearly all of them
 * one and the same (solid rock), as runs in o.ugl: [how many, of what, ...]. (Tile by tile they more than doubled a save: the Global
 * War's from 1.1 to 2.6 MB, with some 5 MB for all of a browser's saves.)
 */
function ugPack(o, k, a) {
  const N = S.W * S.H, runs = [];
  for (let t = N; t < a.length;) { let u = t + 1; while (u < a.length && a[u] === a[t]) u++; runs.push(u - t, a[t]); t = u; }
  (o.ugl = o.ugl || {})[k] = runs;
  return Array.from(a.subarray(0, N));
}
/** The other way, in a save as read (checkSave): its layers whole again. False when they don't fit. */
function ugUnpack(o) {
  const L = o.ugl, N = o.W * o.H, more = o.W * o.ug.rows - N;
  if (!L || typeof L !== 'object' || Array.isArray(L) || !(N > 0 && more > 0 && N + more <= 1e6)) return false;
  for (const k in L) {
    const r = L[k], a = o[k];
    if (!ownKey(TYPED_FIELDS, k) || !Array.isArray(a) || a.length !== N || !Array.isArray(r) || r.length % 2) return false;
    let n = 0;
    for (let q = 0; q < r.length; q += 2) { if (!Number.isInteger(r[q]) || r[q] < 1 || !Number.isFinite(r[q + 1])) return false; n += r[q]; }
    if (n !== more) return false;
    for (let q = 0; q < r.length; q += 2) for (let c = r[q]; c > 0; c--) a.push(r[q + 1]);
  }
  delete o.ugl;
  return true;
}
/** Is a save's S.ug what this game can run (checkSave)? Its rows, and the caves with their tiles in them. */
function ugCheckSave(o) {
  const G = o.ug, int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if (!G || typeof G !== 'object' || Array.isArray(G) || !Array.isArray(o.players) || !Array.isArray(o.cave)) return false;
  if (!int(o.H, 1, 1000) || !int(o.W, 1, 1000) || !int(G.rows, o.H + 1, 3 * o.H + (o.uc && o.uc.open ? 70 : 0)) || !int(G.k, o.H, G.rows - 1) || !Array.isArray(G.c) || G.c.length > 250) return false;
  if (!G.c.every((c, i) => c && typeof c === 'object' && c.id === i + 1 && int(c.x, 1, o.W - 2) && int(c.y, 1, c.deep ? G.rows : o.H - 2) && int(c.y + G.k, o.H + 1, G.rows - 2) && int(c.r, 0, 1500) && int(c.n, 0, 1e5) && int(c.g, 0, 1e4) && int(c.op, 0, 1) && int(c.nat, 0, 1) &&
    Array.isArray(c.kn) && c.kn.length === o.players.length && c.kn.every((v) => int(v, 0, 3)) && (c.al == null || (typeof c.al === 'object' && Object.values(c.al).every(Number.isFinite))) && o.cave[(c.y + G.k) * o.W + c.x] === 1)) return false;
  if (o.tunnels != null && Array.isArray(o.tunnels) && !o.tunnels.every((T) => T && (T.cave == null || int(T.cave, 1, G.c.length)))) return false;
  if (Array.isArray(o.bots) && !o.bots.every((u) => !(u && u.task && u.task.type === 'survey') || Number.isFinite(u.task.w))) return false;
  if ((o.hubs != null || o.hubN != null) && !(typeof hubCheckSave === 'function' && hubCheckSave(o))) return false; // (links by rail under way: js/hubs.js)
  if (typeof ucCheckSave === 'function' ? !ucCheckSave(o) : o.uc != null) return false; // (what lies far under them: js/deep.js)
  // (rock all round the caves' rows, so nothing looks past the grid's edge)
  const N = o.W * o.H, M = o.W * G.rows;
  if (o.cave.length !== M) return false;
  for (let t = N; t < M; t++) if (o.cave[t] === 1 && (t % o.W === 0 || t % o.W === o.W - 1 || t >= M - o.W)) return false;
  return true;
}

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
 * S.cave holds 1 on a cave's floor and pillars, 2 in the rock round them and 3 or 4 on a dug tunnel's floor (T.wk, below) (as on Hollowgate, whose S.caves this isn't).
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
  if (P.rock) return `${P.name} is already all caves.`;
  if (P.stilts) return `No caves on ${P.name}: there is no land.`;
  if (P.caldera) return `No caves on ${P.name}: there is hot rock under the island.`;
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
function ugCaveAt(t) { return S.ug && t >= S.W * ugTop() ? S.ug.c[ugMap().at[t] - 1] || null : null; }
/** Every tile of cave c, its pillars too, in order. */
function ugTiles(c) {
  const W = S.W, out = [], at = ugMap().at, y0 = c.y + S.ug.k;
  for (let y = Math.max(ugTop(), y0 - c.r - 2); y <= Math.min(S.ug.rows - 1, y0 + c.r + 2); y++) for (let x = Math.max(0, c.x - c.r - 2); x <= Math.min(W - 1, c.x + c.r + 2); x++) if (at[y * W + x] === c.id) out.push(y * W + x);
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
function ugOfTunnel(T) { if (T.sh && tunById(T.sh)) T = tunById(T.sh); return ugCaveAt(T.p[T.p.length - 1]) || ugCaveAt(T.p[0]); }
/** What colony p knows of cave c (kn: 0 to 3). */
function ugKnows(p, c) { return c.kn[p] || 0; }
/** Is what stands on tile t hidden from colony p: in a cave it hasn't been in, nor seen or heard anyone's way into? */
function ugHides(p, t) { if (wkOn(t)) return !wkAt(t).some((T) => wkKnows(p, T)); const c = ugCaveAt(t); return !!c && ugKnows(p, c) < 3; }
/**
 * Is there rock between (ax, ay) and (bx, by), two spots down in the caves? No gun, shell or blade reaches through it (the owner,
 * Jan 1 2027: a Mortar Pit hit them from a cave no tunnel joined to theirs). Clipping a corner by less than half a tile doesn't count.
 */
function ugRock(ax, ay, bx, by) {
  if (!S.ug || !ugRow(ay) || !ugRow(by)) return false;
  const W = S.W, n = Math.ceil(dist(ax, ay, bx, by) * 4), dx = (bx - ax) / n, dy = (by - ay) / n, a = tIdx(Math.floor(ax), Math.floor(ay)), b = tIdx(Math.floor(bx), Math.floor(by));
  for (let k = 1, r = 0; k < n; k++) {
    const t = Math.floor(ay + dy * k) * W + Math.floor(ax + dx * k);
    if (t !== a && t !== b && (S.cave[t] === 2 || S.terrain[t] === T_ROCK)) { if (++r > 1) return true; } else r = 0;
  }
  return false;
}
/** What a gun at (cx, cy) reaching r tiles can aim at, for nearestEnemyBot: not through rock, nor too far in the dark (Moving night). */
function gunSees(cx, cy, r) {
  const dark = S.mn ? darkSees(cx, cy, r) : null;
  return S.ug ? (u) => (!dark || dark(u)) && !ugRock(cx, cy, u.x, u.y) : dark;
}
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
/** Does cave c hold oil? (Blackrock: a Survey hears that too.) */
function ugOil(c) { return ugTiles(c).some((t) => S.res[t] === R_OIL); }
/** How far a Survey reaches (tiles). */
function ugReach() { return S.brock ? BROCK.reach : UG.reach; }
/** A Tunneler at its Survey: it stands and listens, then hollow ground within UG.reach tiles shows. (Down in a cave: the other caves as near as that, and what lies far under it, js/deep.js.) */
function ugSurveyStep(u, t, dt) {
  u.vel = 0; u.drive = 0; u.working = 1;
  if (Math.floor(t.w / 2.5) !== Math.floor((t.w + dt) / 2.5) || !t.w) sfx('survey', u.x, u.y);
  t.w += dt;
  if (t.w < UG.survey) { u.bStat = `Surveying: ${Math.ceil(UG.survey - t.w)} s`; return; }
  u.task = null; u.bStat = undefined;
  const X = Math.floor(u.x), Y = Math.floor(u.y), dn = ugRow(u.y), f = ugFold(tIdx(X, Y)), sx = u.x - X + (f % S.W), sy = u.y - Y + ((f / S.W) | 0), here = dn ? ugCaveAt(tIdx(X, Y)) : null;
  const near = !S.ug ? [] : S.ug.c.filter((c) => !c.deep && c !== here && Math.sqrt(dist2(sx, sy, c.x + 0.5, c.y + 0.5)) - c.r <= ugReach()), fresh = near.filter((c) => !ugKnows(u.owner, c));
  for (const c of fresh) c.kn[u.owner] = 1;
  if (S.players[u.owner].stats) S.players[u.owner].stats.surveys = (S.players[u.owner].stats.surveys || 0) + 1;
  if (dn) {
    if (fresh.length) postMsg(u.owner, `Survey: ${fresh.length === 1 ? 'another cave lies' : `${fresh.length} more caves lie`} near here, in the rough patch${fresh.length === 1 ? '' : 'es'}. Bore into it from this cave's floor.${S.brock && fresh.some(ugNest) ? ' Something is moving in there.' : ''}${S.brock && fresh.some(ugOil) ? ` There is oil in ${fresh.length === 1 ? 'it' : 'one of them'}.` : ''}`, X, Y, 'good');
    else postMsg(u.owner, near.length ? 'Survey: no more caves near here than you know of.' : `Survey: no other cave within ${ugReach()} tiles.`, X, Y, 'info');
    ucHeard(u);
    return;
  }
  const x = X, y = Y;
  if (fresh.length) postMsg(u.owner, `Survey: hollow ground below. ${fresh.length === 1 ? 'A cave lies' : `${fresh.length} caves lie`} near here, in the rough patch${fresh.length === 1 ? '' : 'es'} on the Underground view (U). Bore into it to open it.`, x, y, 'good');
  else postMsg(u.owner, near.length ? 'Survey: no more hollow ground here than you know of.' : `Survey: solid rock within ${ugReach()} tiles. Survey somewhere else.`, x, y, 'info');
}

/** Why colony p can't bore into the cave at tile x: a reason, '' for one it only has a rough patch of (it finds the floor as it digs), or null: judge the tile itself. */
function ugBoreWhy(p, x) {
  const c = ugCaveAt(x), f = ugFold(x), W = S.W;
  if (wkOn(x) && wkAt(x).some((T) => wkKnows(p, T))) return null; // (into a dug tunnel it knows of)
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
  if (k !== last || (T.p[k] >= ugTop() * W && ugCaveAt(T.p[k]) === C && !shut(T.p[k]))) return;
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
function ugBrokeIn(T, e, c = ugCaveAt(T.p[T.p.length - 1])) { // (a dug tunnel, T.wk: into cave c, at the point e where it opened into it)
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
    if (T.wk) T.kn = (T.kn || 0) | (1 << P.id);
    postMsg(P.id, `${playerName(T.o)} has dug a tunnel into your cave! ${T.wk ? 'Collapse it with a Grader: Build, 6, Cave in, on the tunnel.' : 'Collapse it: click its portal, then Collapse with a Grader. Or shoot the portal down.'}`, e.x, e.y, 'bad');
    if (isMe(P.id)) sfx('alert');
  }
  if (isMe(T.o)) sfx('breakin'); else sfx('breakin', e.x, e.y);
  const nest = ugNest(c);
  postMsg(T.o, `Your tunnel broke into a cave: ${c.n} tiles of floor${what.length ? `, with rich ${what.length > 1 ? what.slice(0, -1).join(', ') + ' and ' + what[what.length - 1] : what[0]}` : ''}. ${first ? 'Mine and build down there as on the surface. ' : ''}${T.wk ? 'Anyone can come in through the tunnel, so guard it.' : 'Anyone can enter through its portals, so guard them.'}${nest ? ' There is a Murmur nest in it.' : ''}${hum}`, e.x, e.y, nest ? 'warn' : 'good');
}

/* ------------------------------------------------------------------ who knows what */

/** Colony p finds out all about cave c: its own robots are inside, or it saw the traffic, or heard the drilling. */
function ugLearn(p, c) { if (c.kn[p] < 3) c.kn[p] = 3; }
/** The Murmur's nest in cave c, or null. */
function ugNest(c) { return (S.wildlife && S.buildings.find((b) => b.type === 'nest' && b.y >= ugTop() && !b.dead && ugCaveAt(tIdx(b.x, b.y)) === c)) || null; }
/** Has colony p a building in cave c? */
function ugHolds(p, c) { for (const b of S.buildings) if (b.owner === p && b.y >= ugTop() && !b.dead && ugCaveAt(tIdx(b.x, b.y)) === c) return true; return false; }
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
    if (u.y >= ugTop()) {
      const c = ugCaveAt((u.y | 0) * W + (u.x | 0));
      if (c) { if (c.kn[u.owner] < 3 && typeof ucHumLine === 'function') { const hum = ucHumLine(u.owner, c); if (hum) postMsg(u.owner, `Your robots are down in a cave.${hum}`, u.x | 0, u.y | 0, 'info'); } ugLearn(u.owner, c); if (!u.inside && isArmy(u)) { const l = inside.get(c.id); if (l) l.push(u); else inside.set(c.id, [u]); } }
    }
    if (u.tnI && !busy.has(u.tnI)) busy.set(u.tnI, u.owner);
  }
  if (!S.tunnels) return;
  if (inside.size || S.bots.some((u) => u.y >= ugTop())) wkSee();
  if (S.tick % 30 === 27 || S.tick % 30 === 12) wkWays();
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
  for (const b of S.buildings) if (b.y >= ugTop() && !b.dead && b.owner >= 0 && !isWild(b.owner)) { const c = ugCaveAt(tIdx(b.x, b.y)); if (c) { const s = hold.get(c.id); if (s) s.add(b.owner); else hold.set(c.id, new Set([b.owner])); } }
  if (!hold.size) return;
  const tell = (p, c, text, x, y) => { (c.al = c.al || {})[p] = S.time; postMsg(p, text, Math.floor(x), Math.floor(y), 'bad'); if (isMe(p)) sfx('alert'); };
  const who = (l) => `${l.length} warbot${l.length === 1 ? '' : 's'} from ${playerName(l[0].owner)}`;
  for (const [id, owners] of hold) for (const p of owners) {
    const c = S.ug.c[id - 1];
    if (S.players[p].absent || S.players[p].out || S.time - ((c.al && c.al[p]) ?? -1e9) < UG.warn) continue;
    const l = (inside.get(id) || []).filter((u) => foes(u.owner, p));
    if (l.length) { tell(p, c, `${who(l)} ${l.length === 1 ? 'is' : 'are'} ${c.deep ? `in ${ucThe()} with you` : 'inside your cave'}! Send warbots down (U shows ${c.deep ? 'it' : 'the cave'}) to defend your buildings there.`, l[0].x, l[0].y); continue; }
    for (const T of S.tunnels) {
      const t = T.p[0], w = T.p[T.p.length - 1], up = t < S.W * ugTop() ? t : w; // (its end on the surface)
      if (up >= S.W * ugTop() || !T.op || (ugCaveAt(t) !== c && ugCaveAt(w) !== c)) continue;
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

/* ------------------------------------------------------------------ dug tunnels as floor */
/*
 * On a map with caves a tunnel is dug as floor down in the caves' rows (T.wk; the owner, Dec 31 2026): it shows like a cave, robots walk
 * and drive through it, and road, track and Walls go in it by hand. T.p is its route as ever: step k lies on tile wkFloor(T, k), under
 * the route's tile. S.cave holds 3 on its floor (4 where it is wide), and wkSync makes the ground fit the tunnels after each change:
 * what is dug is floor, and the rest is rock again.
 *   T.wide     1: two tiles wide (big units and a Harrow fit), with two portals side by side at each end on the surface (T.a2, T.b2)
 *   T.kn       the colonies that know of it, a bit each (its owner's side always does)
 *   T.hit      what it has opened into: caves by id, other tunnels by -id
 *   T.rough    1: bound for a patch only surveyed: it ends on the first of that cave's floor it meets
 *   T.rd, T.rl 1 with road (track) all the way through, looked at again once a second (wkWays)
 * An end up on the surface has a portal, and from it a way down to the tunnel's floor right below: the portal's shaft, an entry of its
 * own in S.tunnels, as a natural opening is ({ nat: 1, sh: T.id, p: [the portal's tile, the floor's] }). What follows ways (routes,
 * areas, roads) uses the shafts; what asks about the tunnel (supply, links, panels) skips them. An end in a cave has no portal.
 * Tunnels in older saves have no T.wk and work as they did.
 */
let _wk = { of: null, v: -1, at: null }, _wkV = 0;
/** The tile of floor under step k of tunnel T's route. */
function wkFloor(T, k) { const t = T.p[k]; return t >= ugTop() * S.W ? t : t + S.ug.k * S.W; }
/** Is end k (0, 1) of tunnel T up on the surface? */
function wkUp(T, k) { return T.p[k ? T.p.length - 1 : 0] < ugTop() * S.W; }
/** The tile the second portal of a wide tunnel goes on, beside the one at end k of route p. */
function wkPair(p, k) {
  const W = S.W, a = ugFold(p[k ? p.length - 1 : 0]), b = ugFold(p[k ? p.length - 2 : 1]), t = p[k ? p.length - 1 : 0];
  return Math.abs(((a / W) | 0) - ((b / W) | 0)) >= Math.abs((a % W) - (b % W)) ? t + 1 : t + W;
}
/** The floor of step k of tunnel T, with the corner a diagonal step from the one before cuts (`from`: that one is open too), put in `out`. */
function wkCells(T, k, from, out) {
  const W = S.W, b = wkFloor(T, k), put = (t) => { out.add(t); if (T.wide) { out.add(t + 1); out.add(t + W); out.add(t + W + 1); } };
  put(b);
  if (!from) return out;
  const a = wkFloor(T, k - 1), c = ((a / W) | 0) * W + (b % W), d = ((b / W) | 0) * W + (a % W);
  if (c !== a && c !== b) { put(c); if (T.wide) put(d); } // (wide: both corners, so there is room for two lanes round it)
  return out;
}
/** Is step k of tunnel T caved in? */
function wkCaved(T, k) { return !!T.cv && T.cv.some((c) => k >= c[0] && k <= c[1]); }
/** Every tile tunnel T has open (`all`: its caved-in stretches too). */
function wkTiles(T, all) {
  const out = new Set(), n = Math.min(T.d, T.p.length), none = wkUp(T, 0) && T.d <= 1 && !tunPortal(T.a) && !tunPortal(T.a2);
  let was = false;
  for (let k = 0; k < n && !none; k++) { const on = all || !wkCaved(T, k); if (on) wkCells(T, k, was, out); was = on; }
  return out;
}
/** The dug tunnels over tile t of the caves' rows (one of another's can cross it), or an empty list. */
function wkAt(t) {
  if (!S.ug || !S.tunnels || t < ugTop() * S.W) return [];
  if (_wk.of !== S.ug || _wk.v !== _wkV || _wk.n !== S.tunnels) {
    _wk = { of: S.ug, v: _wkV, n: S.tunnels, at: new Map() };
    for (const T of S.tunnels) if (T.wk) for (const u of wkTiles(T)) { const l = _wk.at.get(u); if (l) l.push(T); else _wk.at.set(u, [T]); }
  }
  return _wk.at.get(t) || [];
}
/** Is tile t the floor of a dug tunnel (not of a cave)? */
function wkOn(t) { return !!S.ug && t >= ugTop() * S.W && S.cave[t] > 2; }
/**
 * Has tile t of a normal tunnel room for a big robot (an Ironback, an Earthshaker, a Warhead Hauler)? It is part of 2 by 2 open tiles (tunnels dug
 * side by side, or along a cave, are as good as an extra large one), or a gap one tile long between two such places.
 */
function wkRoomy(t) {
  const W = S.W, x = t % W;
  return wkSquare(t) || (x > 0 && x < W - 1 && wkSquare(t - 1) && wkSquare(t + 1)) || (wkSquare(t - W) && wkSquare(t + W));
}
/** Is tile t of the caves part of 2 by 2 open tiles? */
function wkSquare(t) {
  const W = S.W, x = t % W, open = (v) => S.terrain[v] === T_GROUND && S.cave[v] > 0 && S.cave[v] !== 2;
  if (!open(t)) return false;
  for (const dx of [-1, 1]) { if (x + dx < 0 || x + dx >= W || !open(t + dx)) continue; for (const dy of [-W, W]) if (open(t + dy) && open(t + dy + dx)) return true; }
  return false;
}
/** The first tile on big robot u's way to (i, j) that is too narrow for it, if that is all that keeps it from there; or -1. */
function wkTight(u, i, j) {
  if (!S.ug) return -1;
  const o = routeOpts(u); if (!o.noTun) return -1;
  o.noTun = false;
  const p = findPath(Math.floor(u.x), Math.floor(u.y), i, j, undefined, o);
  for (const t of p || []) if (S.cave[t] === 3 && !wkRoomy(t)) return t;
  return -1;
}
/** Does colony p know of dug tunnel T? */
function wkKnows(p, T) { return p >= 0 && (teamOf(p) === teamOf(T.o) || !!((T.kn || 0) & (1 << p))); }
/** The last step of tunnel T that a cave-in can close: short of the cave or portal at its end, or its dead end (T.st). */
function wkTop(T) { return T.op ? T.p.length - (T.st ? 1 : 2) : Math.min(T.d, T.p.length) - 1; }
/** Has tunnel T all it needs at end k: a portal standing if it is up on the surface? */
function wkEnd(T, k) { return !wkUp(T, k) || !!tunEnd(T, k) || wkNat(T, k); }
/** Is there a natural opening where end k's portal was (wkShaft)? */
function wkNat(T, k) { const q = ugNatAt(T.p[k ? T.p.length - 1 : 0]); return !!q && !q.sh; }
/** The ends of tunnel T (0, 1) that have lost their portal (of those that want one, and are dug). */
function tunLost(T) { return [0, 1].filter((k) => (k === 0 || T.op) && !(T.wk && (!wkUp(T, k) || wkNat(T, k))) && !tunPortal(k ? T.b : T.a) && !(T.wide && tunPortal(k ? T.b2 : T.a2))); }

/** Tile t of the caves' rows is rock again: what lay on it goes with it. */
function wkFill(t) {
  const W = S.W, x = t % W, y = (t / W) | 0, b = S.bAt[t] ? getE(S.bAt[t]) : null;
  if (b && !b.dead) { if (b.built) destroyBuilding(b, true); else undoSite(b); }
  for (const k of ['plan', 'railPlan', 'pipePlan']) dropWayPlans(k, t);
  if (S.road[t]) setRoad(x, y, false);
  if (S.rail && S.rail[t]) setRail(t, false);
  if (S.pipe && S.pipe[t]) setPipe(t, 0);
  if (S.clr && S.clr[t]) setClr(t, -1);
  S.res[t] = R_NONE; S.amt[t] = 0; S.ramp[t] = 0; S.elev[t] = 0;
  S.terrain[t] = T_ROCK; S.cave[t] = 2;
  if (S.loot) S.loot = S.loot.filter((l) => tIdx(Math.floor(l.x), Math.floor(l.y)) !== t);
}
/**
 * The ground made to fit the tunnels: what they have dug is floor, dug floor none of them has any more is rock again, and each portal
 * standing has its shaft. Returns { dug: [tiles], shut: [tiles] }.
 */
function wkSync() {
  const dug = [], shut = [];
  if (!S.ug) return { dug, shut };
  const W = S.W, N = ugTop() * W, M = W * S.ug.rows, want = new Map(), need = [];
  let ch = 0;
  for (const T of S.tunnels || []) {
    if (T.nat && !T.sh && !want.has(T.p[1])) want.set(T.p[1], 3);
    if (!T.wk) continue;
    for (const t of wkTiles(T)) if (T.wide || !want.has(t)) want.set(t, T.wide ? 4 : 3);
    for (const id of [T.a, T.b, T.a2, T.b2]) { const e = tunPortal(id); if (e && e.built && e.y < ugTop()) need.push({ T, t: tIdx(e.x, e.y) }); }
  }
  for (let t = N; t < M; t++) {
    const c = S.cave[t], w = c === 1 && S.terrain[t] !== T_ROCK ? 0 : want.get(t) || 0;
    if (c > 2 && !w) shut.push(t);
    else if (c > 2 && w !== c) { S.cave[t] = w; ch = 1; }
    else if (w && c < 3) {
      if (c === 2) { S.cave[t] = w; S.elev[t] = 0; } // (a cave's own pillar is floor of the cave from then on)
      S.terrain[t] = T_GROUND; S.ramp[t] = 0;
      dug.push(t);
    }
  }
  for (const t of shut) wkFill(t);
  const sh = (S.tunnels || []).filter((T) => T.sh), keep = new Set(), more = [];
  for (const q of need) {
    const old = sh.find((T) => T.p[0] === q.t && T.sh === q.T.id);
    if (old) { keep.add(old); continue; }
    S.tunN = (S.tunN || 0) + 1;
    const T = { id: S.tunN, o: -1, nat: 1, sh: q.T.id, p: [q.t, q.t + S.ug.k * W], d: 2, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} };
    if (q.T.wide) T.wide = 1;
    more.push(T);
  }
  if (more.length || keep.size !== sh.length) S.tunnels = S.tunnels.filter((T) => !T.sh || keep.has(T)).concat(more); // (a new list: ugNatAt looks at it anew)
  _wkV++;
  for (const t of dug.concat(shut)) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) markDirty(t % W + a, ((t / W) | 0) + b);
  if (dug.length || shut.length) terrainChanged(); else if (ch || more.length || keep.size !== sh.length) { tunChanged(); computeTerritory(); }
  return { dug, shut };
}
/**
 * The ground closed in on tiles `shut` (a Set): robots there are lost if kills(u), else they get out onto the nearest open floor of the
 * area they were in (`zone`: S.zone as it was), or to tile `out`. Returns how many were lost.
 */
function wkCrush(shut, zone, kills, out = -1) {
  let lost = 0;
  for (const u of S.bots) {
    if (u.dead || u.inside || u.under || BOTS[u.type].air) continue;
    const at = botTile(u);
    if (!shut.has(at)) { if (u.path && u.path.slice(u.pi).some((t) => shut.has(t))) dropPath(u); continue; }
    if (kills(u)) { lost++; killBot(u); continue; }
    const to = out >= 0 ? out : nearestTile(at, (t) => t >= ugTop() * S.W && S.terrain[t] === T_GROUND && !S.bAt[t] && zone[t] === zone[at]);
    if (to >= 0) moveOff(u, to, 0); else { lost++; killBot(u); }
  }
  return lost;
}
/** Tunnel T was just dug out over tiles `dug`: what it has opened into on the way (a cave, another's tunnel) is found out, and told. */
function wkBroke(T, dug) {
  const W = S.W, hit = T.hit || (T.hit = []);
  for (const t of dug) for (const v of [t, t - 1, t + 1, t - W, t + W]) {
    const at = { x: t % W, y: (t / W) | 0 };
    if (S.cave[v] === 1) { const c = ugCaveAt(v); if (c && !hit.includes(c.id)) { hit.push(c.id); ugBrokeIn(T, at, c); } continue; }
    if (S.cave[v] < 3) continue;
    for (const Q of wkAt(v)) {
      if (Q === T || hit.includes(-Q.id)) continue;
      hit.push(-Q.id);
      T.kn = (T.kn || 0) | (1 << Q.o); Q.kn = (Q.kn || 0) | (1 << T.o);
      if (!foes(Q.o, T.o)) continue;
      postMsg(Q.o, `${playerName(T.o)} has dug into your tunnel! A Grader can collapse theirs: Build, 6, Cave in, on it.`, at.x, at.y, 'bad');
      if (isMe(Q.o)) sfx('alert');
      postMsg(T.o, 'Your tunnel broke into an enemy tunnel. Robots can walk from one into the other.', at.x, at.y, 'warn');
    }
  }
}

/** The step of tunnel T that a Tunneler working from end e (0, 1) digs next (T.p.length: none is left). */
function wkFace(T, e) {
  if (T.cv && T.cv.length) return e ? T.cv.reduce((m, c) => Math.max(m, c[1]), -1) : T.cv.reduce((m, c) => Math.min(m, c[0]), Infinity);
  return T.op ? T.p.length : T.d;
}
/** Where it stands to dig step k from end e: the open floor behind it (or right by that, with something built there). */
function wkStand(T, k, e) {
  const s = wkFloor(T, clamp(e ? k + 1 : k - 1, 0, T.p.length - 1));
  if (!S.bAt[s]) return s;
  const f = wkFloor(T, clamp(k, 0, T.p.length - 1)), W = S.W;
  for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (S.terrain[f + d] === T_GROUND && !S.bAt[f + d]) return f + d;
  return s;
}
/** Is tile t on tunnel T, for a click or an order to go on with it: its portals, its floor, its caved-in stretches? */
function wkIs(T, t) {
  if (T.p[0] === t || (T.op && T.p[T.p.length - 1] === t)) return true;
  const e = S.bAt[t] ? getE(S.bAt[t]) : null;
  if (e && e.tun === T.id) return true;
  return t >= ugTop() * S.W && wkTiles(T, true).has(t) && (S.cave[t] !== 1 || t === wkFloor(T, 0) || t === wkFloor(T, T.p.length - 1));
}
/** boreResumable for a dug tunnel: colony p's that the dig can go on with, from tile t of it: { T, e, up } (up: its portal at end e is lost), or null. */
function wkResumable(T, t) {
  if (T.u && getE(T.u) && !getE(T.u).dead && getE(T.u).task && getE(T.u).task.type === 'bore') return null; // (a Tunneler is at it)
  if (!wkIs(T, t)) return null;
  const lost = tunLost(T), at = T.p[0] === t ? 0 : T.p[T.p.length - 1] === t ? 1 : -1, dig = !T.op || (T.cv && T.cv.length);
  if (dig && !(at >= 0 && lost.includes(at))) return { T, e: T.op && at === 1 ? 1 : 0 };
  return lost.length ? { T, e: lost.includes(at) ? at : lost[0], up: 1 } : null;
}
/** Tunneler u is sent on with tunnel R.T (wkResumable): its order's task, or why not. */
function wkSend(u, R) {
  const T = R.T, z = botZone(u);
  if (R.up) {
    const s = T.p[R.e ? T.p.length - 1 : 0], f = wkFloor(T, R.e ? T.p.length - 1 : 0), at = S.zone[s] === z ? s : S.zone[f] === z ? f : -1;
    return at < 0 ? 'Your Tunneler can\'t drive there.' : { type: 'bore', tn: T.id, e: R.e, ph: 0, up: 1 };
  }
  for (const e of T.op ? [R.e, 1 - R.e] : [0]) if (S.zone[wkStand(T, wkFace(T, e), e)] === z) return { type: 'bore', tn: T.id, e, ph: 0 };
  return 'Your Tunneler can\'t drive to where it stopped.';
}
/** Why a dug tunnel can't take route `list` ('' if it can), besides what holds for any (boreWhy). */
function wkWhy(p, list, wide) {
  const W = S.W, n = list.length;
  for (const t of list) { const f = ugFold(t), x = f % W, y = (f / W) | 0; if (x < 1 || y < 1 || x > W - (wide ? 3 : 2) || y > ugTop() - (wide ? 3 : 2)) return 'Keep the tunnel off the map\'s edge.'; }
  for (const k of [0, 1]) {
    const t = list[k ? n - 1 : 0], who = k ? 'Its exit: ' : 'Its entrance: ';
    if (t >= ugTop() * W) continue;
    for (const s of wide ? [t, wkPair(list, k)] : [t]) {
      const why = tunEndWhy(s);
      if (why) return who + (s === t ? why : `an extra large tunnel needs two tiles side by side. ${why}`);
      if (S.owner[s] >= 0 && S.owner[s] !== p && !k) return 'Its entrance goes on your land or unclaimed land.';
      if (s !== t && S.elev[s] !== S.elev[t]) return `${who}an extra large tunnel needs two tiles side by side, on one level.`;
      const f = s + S.ug.k * W;
      if (S.bAt[f] || ugNatAt(f)) return `${who}something is in the way right below. Pick another tile.`;
    }
  }
  return '';
}
/** Tunneler u drives to tile s for its Bore: true once it stands there; false on the way, or when it can't get there (its order is dropped, and said). */
function wkGo(u, t, s, dt, text) {
  const W = S.W;
  if (botTile(u) === s && Math.abs(u.x - (s % W) - 0.5) + Math.abs(u.y - ((s / W) | 0) - 0.5) <= 0.2) { u.vel = 0; u.path = null; delete t.went; return true; }
  if (!u.path && botTile(u) === s) { // (on the tile but off its middle, pushed by another robot: no route to drive, so it edges over)
    const x = (s % W) + 0.5, y = ((s / W) | 0) + 0.5, d = Math.sqrt(dist2(u.x, u.y, x, y)), v = Math.min(d, 0.6 * dt);
    u.x += ((x - u.x) / d) * v; u.y += ((y - u.y) / d) * v; u.vel = 0; return false;
  }
  if (!u.path) {
    if (!t.went) { t.went = 1; if (goTo(u, s % W, (s / W) | 0)) return false; }
    u.task = null; u.vel = 0; u.bStat = undefined;
    const T = t.tn ? tunById(t.tn) : null; if (T && T.u === u.id) T.u = 0;
    postMsg(u.owner, text || 'Your Tunneler found no way to the tunnel.', s % W, (s / W) | 0, 'bad');
    return false;
  }
  if (moveAlong(u, dt)) { delete t.went; u.path = null; }
  return false;
}
/** A Tunneler's Bore on a map with caves (boreStep): to the entrance or back to the face (ph 0), putting up a portal (1), digging (2). */
function wkStep(u, t, dt) {
  const P = S.players[u.owner], W = S.W, N = ugTop() * W, e = t.e || 0;
  let T = t.tn ? tunById(t.tn) : null;
  if (t.tn && !T) { u.task = null; u.tnF = 0; u.bStat = undefined; u.path = null; u.vel = 0; return; }
  if (t.ph === 0 && !T) {
    const s = t.r[0];
    if (!wkGo(u, t, s, dt, 'Your Tunneler found no way to the tunnel\'s entrance.')) return;
    const why = boreWhy(u.owner, u, t.r, t.wide);
    if (why) { u.task = null; postMsg(u.owner, `Your Tunneler can't start the tunnel: ${why}`, s % W, (s / W) | 0, 'bad'); return; }
    S.tunnels = S.tunnels || [];
    S.tunN = (S.tunN || 0) + 1;
    T = { id: S.tunN, o: u.owner, p: t.r.slice(), d: 1, acc: 0, fu: 0, a: 0, b: 0, op: 0, rd: 0, rl: 0, cv: null, u: u.id, sp: 0, h: {}, wk: 1, kn: 0, hit: [] };
    if (t.wide) T.wide = 1;
    if (S.cave[s] === 1) T.hit.push(ugCaveAt(s).id);
    ugBoreAim(T); // (into a patch only surveyed: it breaks in where it first finds the cave)
    if (T.cave && ugKnows(T.o, S.ug.c[T.cave - 1]) < 2) T.rough = 1;
    S.tunnels.push(T);
    t.tn = T.id; delete t.r; delete t.wide; t.w = 0; t.ph = s < N ? 1 : 0;
    if (s >= N) { if (P && P.stats) P.stats.bores = (P.stats.bores || 0) + 1; wkBroke(T, wkSync().dug); }
    if (P.ai && typeof aiTunnelNote === 'function') aiTunnelNote(u.owner); // (what the rival bores it for: js/ai.js)
    return;
  }
  if (t.up) { wkReopen(u, t, T, e, dt); return; }
  if (t.ph === 1) {
    t.w = (t.w || 0) + dt; u.working = 1; u.bStat = 'Putting up the entrance portal';
    if (t.w < TUNNEL.entry) return;
    const s = T.p[0], two = T.wide ? wkPair(T.p, 0) : s;
    if (S.bAt[s] || S.bAt[two]) { u.task = null; T.u = 0; u.bStat = undefined; postMsg(u.owner, 'Something was built on the tunnel\'s entrance.', s % W, (s / W) | 0, 'bad'); return; }
    wkPortals(T, 0);
    if (P && P.stats) P.stats.bores = (P.stats.bores || 0) + 1;
    wkBroke(T, wkSync().dug);
    t.ph = 0; t.w = 0;
    return;
  }
  const k = wkFace(T, e);
  if (k < 0 || k >= T.p.length) { wkDone(u, T); return; }
  const s = wkStand(T, k, e);
  if (t.ph === 0) {
    u.tnF = 0; u.bStat = 'Driving to where it digs';
    if (!wkGo(u, t, s, dt, 'Your Tunneler can\'t drive to where the tunnel stops: the way is shut.')) return;
    t.ph = 2; T.u = u.id; u.tnF = T.id;
  }
  if (t.br !== undefined) { brockBlow(u, T, dt); return; } // (Blackrock: its breaching charge is set)
  // At the face: up to the floor just dug, then on with the next.
  const sx = (s % W) + 0.5, sy = ((s / W) | 0) + 0.5, d = Math.sqrt(dist2(u.x, u.y, sx, sy));
  if (d > 1.6) { t.ph = 0; u.tnF = 0; return; }
  if (T.cave && !T.op && !(T.cv && T.cv.length)) {
    const f = wkFloor(T, k);
    if (T.rough && k > 1 && ugKnows(T.o, S.ug.c[T.cave - 1]) >= 3 && ugCaveAt(f) === S.ug.c[T.cave - 1] && !tunEndWhy(f)) { T.p.length = k + 1; T.p[k] = f; }
  }
  if (!T.op && !(T.cv && T.cv.length)) ugBoreFace(u, T, k); // (near a cave, its outline shows; bound for one only surveyed, it turns in where the floor lies)
  const last = T.p.length - 1, f = wkFloor(T, k), fp = ugFold(T.p[k]), cut = !!(T.cv && T.cv.length), fx = (f % W) + 0.5, fy = ((f / W) | 0) + 0.5;
  u.face = datan2(fy - sy, fx - sx);
  if (d > 1e-3) { const v = Math.min(d, 0.6 * dt); u.x += ((sx - u.x) / d) * v; u.y += ((sy - u.y) / d) * v; }
  if (k === last && !T.op && T.p[k] < N) {
    const at = T.wide ? wkPair(T.p, 1) : T.p[k], why = tunEndWhy(T.p[k]) || tunEndWhy(at) || (ugNatAt(f) || (T.wide && ugNatAt(wkPair(T.p, 1) + S.ug.k * W)) || S.bAt[f] ? 'Something stands right below it.' : '');
    if (why) { u.bStat = 'Waiting to break through: ' + why; boreWaits(u, t, `Your Tunneler can't break through. ${why} Clear the exit.`); return; }
  }
  const cells = [...wkCells(T, k, k > 0, new Set())], rock = cells.some((c) => S.terrain[c] !== T_GROUND);
  if (rock) {
    const fuel = TUNNEL.fuel * (T.wide ? TUNNEL.wideFuel : 1);
    if (!T.fu) {
      if (P && P.ai && typeof AI_TUNNEL !== 'undefined' && goodTotal(u.owner, 'fuel') <= AI_TUNNEL.keepFuel) { u.bStat = 'Waiting: its Fuel is kept for the chargers'; return; } // (the rival's choice: js/ai.js)
      if (goodTotal(u.owner, 'fuel') < fuel || !takeGood(u.owner, 'fuel', fuel)) { u.bStat = `Out of Fuel: it burns ${fuel} Fuel a tile`; boreWaits(u, t, `Your Tunneler is out of Fuel, so the dig waits. It burns ${fuel} Fuel a tile.`); return; }
      T.fu = 1;
    }
    T.acc += dt; u.working = 1;
    const need = tunDigTime(fp) * (T.wide ? TUNNEL.wideTime : 1);
    u.bStat = `Digging: tile ${k} of ${last}, ${Math.max(0, Math.ceil(need - T.acc))} s to the next`;
    if (T.acc < need) return;
    // The spoil comes out at a portal behind it, or goes to storage where there is none.
    const a = tunEnd(T, e) || tunEnd(T, 1 - e), st = a ? a : nearestStoreTo(T.o, u.x, u.y);
    T.sp = (T.sp || 0) + 1;
    if (a) a.stock.stone = Math.min(TUNNEL.spoilCap, (a.stock.stone || 0) + TUNNEL.stone); else if (st) bump(st.stock, 'stone', TUNNEL.stone);
  }
  T.acc = 0; T.fu = 0;
  if (cut) {
    const c = T.cv.find((r) => (e ? r[1] : r[0]) === k);
    if (c) { if (e) c[1]--; else c[0]++; if (c[0] > c[1]) T.cv.splice(T.cv.indexOf(c), 1); }
    if (!T.cv.length) T.cv = null;
  } else T.d++;
  wkBroke(T, wkSync().dug);
  if (rock) tunHear(T, fp);
  if (!T.op && !T.cv) wkThrough(T);
  if (cut && !T.cv && T.op) { postMsg(T.o, 'The cave-in is cleared: your tunnel is open again.', u.x, u.y, 'good'); wkFree(u, T); return; }
  if (!T.op && !T.cv && T.d >= T.p.length) wkDone(u, T);
}
/**
 * Tunnel T, just cut a step further, is open to where it goes, with only a corner of rock left on its route: it ends right there (T.d is T.p.length
 * then). That is so once the face lies by open floor of the cave (or the tunnel) it was sent to, for a dig into a cave nobody had seen, and for any
 * other with 2 tiles of rock left at most. Not for an extra large one, which has to be wide enough to its end, nor for one that began in that cave, nor for a rail
 * link's (js/hubs.js), whose track waits at the end it was planned to.
 */
function wkThrough(T) {
  const W = S.W, last = T.p.length - 1, C0 = T.cave ? S.ug.c[T.cave - 1] : null;
  if (T.wide || T.d < 2 || T.d > last || (S.hubs && S.hubs.some((q) => q.tn === T.id)) || (wkUp(T, 1) && !T.rough)) return;
  const C = T.rough ? C0 : ugCaveAt(wkFloor(T, last)), a = wkFloor(T, 0), to = C ? [] : wkAt(wkFloor(T, last)).filter((Q) => Q !== T);
  if (C ? ugCaveAt(a) === C : !to.length || wkAt(a).some((Q) => to.includes(Q))) return;
  if (!T.rough) { let n = 0; for (let k = T.d; k <= last; k++) if (S.terrain[wkFloor(T, k)] !== T_GROUND) n++; if (n > 2) return; }
  const there = (t) => (C ? S.cave[t] === 1 && ugCaveAt(t) === C : wkAt(t).some((Q) => to.includes(Q))) && !tunEndWhy(t) && !(S.uc && ucHole(t));
  const s = wkFloor(T, T.d - 1), from = new Map([[s, -1]]);
  for (let q = [s], n = 0; q.length && n < 5; n++) {
    const next = [];
    for (const t of q) for (const d of [1, -1, W, -W]) {
      const v = t + d;
      if (from.has(v) || S.terrain[v] !== T_GROUND) continue;
      from.set(v, t);
      if (there(v)) { const way = []; for (let x = v; x !== s; x = from.get(x)) way.unshift(x); T.p = T.p.slice(0, T.d).concat(way); T.d = T.p.length; return; }
      next.push(v);
    }
    q = next;
  }
}
/** The dig of tunnel T is canceled: its Tunneler stops where it is, and what it dug is a tunnel with a dead end (T.st), open until a Grader fills it. */
function wkStop(T) {
  for (const u of S.bots) if (!u.dead && u.task && u.task.type === 'bore' && u.task.tn === T.id) boreStop(u);
  T.p = T.p.slice(0, T.d); T.p[T.d - 1] = wkFloor(T, T.d - 1);
  T.op = 1; T.st = 1; T.acc = 0; T.fu = 0; T.u = 0; delete T.rough; delete T.cave;
  wkSync(); tunChanged(); computeTerritory();
}
/** Tunneler u is done with tunnel T: it stays where it is, free. */
function wkFree(u, T) { if (T && T.u === u.id) T.u = 0; u.tnF = 0; u.under = 0; u.bStat = undefined; u.task = null; u.path = null; u.vel = 0; }
/** Portals go up at end k of tunnel T, on the surface: one, or the two of a wide one (those that don't stand yet). */
function wkPortals(T, k) {
  const W = S.W, t = T.p[k ? T.p.length - 1 : 0];
  for (const [f, s] of T.wide ? [[k ? 'b' : 'a', t], [k ? 'b2' : 'a2', wkPair(T.p, k)]] : [[k ? 'b' : 'a', t]]) {
    if (tunPortal(T[f]) || S.bAt[s]) continue;
    const e = addBuilding(T.o, 'portal', s % W, (s / W) | 0, true);
    e.tun = T.id; e.end = k; T[f] = e.id;
    addFx('dustcloud', e.x + 0.5, e.y + 0.5, { r: 1.2 });
  }
}
/** Tunneler u has dug all of tunnel T: it is open from end to end. */
function wkDone(u, T) {
  if (T.op) { wkFree(u, T); return; }
  const W = S.W, P = S.players[T.o], t = T.p[T.p.length - 1], up = wkUp(T, 1), x = t % W, y = (t / W) | 0;
  T.op = 1; delete T.rough;
  if (P && P.stats) P.stats.tunnels = (P.stats.tunnels || 0) + 1;
  if (up) wkPortals(T, 1);
  wkBroke(T, wkSync().dug);
  tunChanged(); computeTerritory();
  addFx('dustcloud', x + 0.5, y + 0.5, { r: 1.3 });
  postMsg(T.o, `Your tunnel is dug: ${T.p.length - 1} tiles. Robots can go through it now. Lay road or track in it as anywhere. Enemies can come through too, so guard it.`, x, y, 'good');
  if (up) for (const Q of S.players) {
    if (Q.absent || !foes(Q.id, T.o) || isWild(Q.id) || !S.buildings.some((o) => !o.dead && o.owner === Q.id && dist2(o.x, o.y, x, y) < 144)) continue;
    T.kn |= 1 << Q.id;
    postMsg(Q.id, 'An enemy tunnel broke out near your base! Collapse it: click its portal, then Collapse with a Grader. Or shoot the portal down.', x, y, 'bad');
  }
  wkFree(u, T);  const s = up ? -1 : wkAside(u, t);
  if (s >= 0) u.task = { type: 'park', i: s % W, j: (s / W) | 0 }; // (out of the way of the road and track to come)
}
/** Where Tunneler u waits after breaking into a cave at tile t: the nearest clear floor of the cave, two tiles or more from the tunnel's end. -1: none. */
function wkAside(u, t) {
  const W = S.W, x = t % W, y = (t / W) | 0; let best = -1, bd = 37;
  for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) {
    const d = a * a + b * b, q = t + b * W + a; if (d < 4 || d >= bd || x + a < 1 || x + a >= W - 1 || y + b < ugTop() || y + b >= S.ug.rows) continue;
    if (S.cave[q] === 1 && walkable(q) && !S.res[q] && !S.bAt[q] && !S.road[q] && !S.rail[q] && S.zone[q] === botZone(u)) { bd = d; best = q; }
  }
  return best;
}
/** Tunneler u puts a lost portal of tunnel T up again at end e, from above or from the floor below: a Tunnel Portal's goods and TUNNEL.entry s. */
function wkReopen(u, t, T, e, dt) {
  const s = T.p[e ? T.p.length - 1 : 0], f = wkFloor(T, e ? T.p.length - 1 : 0), W = S.W, cost = BDEFS.portal.cost, n = botTile(u);
  if (!tunLost(T).includes(e)) { wkFree(u, T); return; }
  if (n !== s && n !== f) { if (!t.to) t.to = S.zone[s] === botZone(u) ? s : f; wkGo(u, t, t.to, dt); return; }
  u.path = null; u.vel = 0;
  for (const q of T.wide ? [s, wkPair(T.p, e)] : [s]) { const at = S.bAt[q] ? getE(S.bAt[q]) : null; if (at && !at.dead && !at.built && at.owner === T.o && BDEFS[at.type].portal) undoSite(at); } // (a site for it nobody got to)
  const why = tunEndWhy(s) || (T.wide ? tunEndWhy(wkPair(T.p, e)) : '');
  if (why) { u.bStat = 'Waiting to put the portal up again: ' + why; return; }
  if (!t.pd) {
    if (!canPay(u.owner, cost)) { u.bStat = `Waiting to put the portal up again: it takes ${costText(cost)}`; return; }
    for (const g in cost) takeGood(u.owner, g, cost[g]);
    t.pd = 1; t.w = 0;
  }
  t.w = (t.w || 0) + dt; u.working = 1; u.bStat = 'Putting the portal up again';
  if (t.w < TUNNEL.entry) return;
  wkPortals(T, e);
  wkSync();
  wkFree(u, T);
  if (tunOpen(T)) postMsg(T.o, 'Your Tunneler put the portal up again: your tunnel is open.', s % W, (s / W) | 0, 'good');
}

/** Why colony p can't give up dug tunnel T yet: robots (its own Tunneler aside) or buildings are in it. */
function wkBusy(T) {
  const L = new Set([...wkTiles(T)].filter((t) => S.cave[t] > 2 && wkAt(t).every((q) => q === T))), sh = (S.tunnels || []).filter((q) => q.sh === T.id).map((q) => q.id);
  if (S.bots.some((u) => !u.dead && (sh.includes(u.tnI) || sh.includes(u.tnR) || (!u.inside && !BOTS[u.type].air && L.has(botTile(u)) && !(u.owner === T.o && BOTS[u.type].tunneler))))) return 'Robots are inside. Try again when they are out.';
  if (S.buildings.some((b) => !b.dead && b.y >= ugTop() && L.has(tIdx(b.x, b.y)))) return 'Buildings stand in it. Demolish them first.';
  return '';
}
/** The ground after a dug tunnel is gone, or a portal of one (S.tunnels as it is now): robots where it closes get out, onto tile `out` or the nearest floor. */
function wkGone(out) {
  const zone = S.zone, r = wkSync();
  if (r.shut.length) wkCrush(new Set(r.shut), zone, () => false, out);
}
/** Where tile t leads by an extra large tunnel's portal: the floor below from the portal, the portal from the floor below, or -1. */
function wkDown(t) { const T = ugNatAt(t); return T && T.sh && T.wide ? tunOther(T, t) : -1; }
/** Why colony p can't start or end a Bore on tile t down in the caves' rows ('' if it can): floor with no building on it (road and track may lie there). */
function wkEndWhy(p, t) {
  if (S.terrain[t] !== T_GROUND || S.ramp[t]) return 'Pick open floor.';
  if (S.bAt[t]) return 'A building stands there.';
  if (S.res[t]) return 'Resources lie there. Pick open floor.';
  return '';
}
/** Why colony p can't plan a Cave in on tile t of a dug tunnel's floor ('' if it can; road or track on it goes too). */
function wkCaveWhy(p, t) {
  const o = S.owner[t], b = S.bAt[t] ? getE(S.bAt[t]) : null;
  if (o >= 0 && o !== p) return 'A rival holds this ground.';
  if (b) return 'A building stands here.';
  if (S.buildings.some((q) => !q.dead && !q.built && q.owner === p && q.tf && q.y * S.W + q.x === t)) return 'Already planned here.';
  const zones = buildZones(p);
  return zones.has(S.zone[t]) || S.bots.some((u) => !u.dead && u.owner === p && BOTS[u.type].grader && botZone(u) === S.zone[t]) ? '' : 'Your robots can\'t get there yet.';
}
/** Dug tunnel T was the last way in to colony p's Command Base: a shaft of it stays open, a natural opening from now on, and what caved in is dug out. */
function wkShaft(p, T) {
  T.cv = null;
  const k = [0, 1].find((e) => wkUp(T, e) && !tunEnd(T, e));
  if (k !== undefined) {
    const f = wkFloor(T, k ? T.p.length - 1 : 0);
    S.tunN++;
    S.tunnels = S.tunnels.concat([{ id: S.tunN, o: -1, nat: 1, p: [ugFold(f), f], d: 2, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} }]);
  }
  wkSync(); tunChanged();
  const t = ugFold(wkFloor(T, k ? T.p.length - 1 : 0));
  postMsg(p, 'The last way in to your Command Base collapsed. Its shaft stays open: anyone can come down it.', t % S.W, (t / S.W) | 0, 'bad');
}
/** Tunnel T caves in round step k (tunCaveIn): CAVE.len steps each way are rock again. Foes of colony `by` there are lost; its own side's robots get out. */
function wkCaveIn(T, k, by, what) {
  const W = S.W, top = wkTop(T), lo = Math.max(1, k - CAVE.len), hi = Math.min(Math.max(top, 1), k + CAVE.len), zone = S.zone;
  const end = T.st === 1 && hi >= top;
  if (end) { // (a dead end is rock again from there on, and a caved-in stretch right before it goes too; with nothing left of it, it is gone)
    let n = lo; T.cv = (T.cv || []).filter((c) => c[0] < n);
    for (let c = T.cv[T.cv.length - 1]; c && c[1] >= n - 1; c = T.cv[T.cv.length - 1]) { n = c[0]; T.cv.pop(); }
    if (n > 1) { T.p = T.p.slice(0, n); T.p[n - 1] = wkFloor(T, n - 1); } else { T.op = 0; delete T.st; }
    T.d = n; T.acc = 0; T.fu = 0;
  } else if (!T.op && hi >= top) { T.d = Math.min(T.d, lo); T.acc = 0; T.fu = 0; if (T.cv) T.cv = T.cv.filter((c) => c[0] < T.d); }
  else if (lo <= Math.min(hi, top)) {
    const cv = (T.cv || []).concat([[lo, Math.min(hi, top)]]).sort((a, b) => a[0] - b[0]), m = [];
    for (const c of cv) { const l = m[m.length - 1]; if (l && c[0] <= l[1] + 1) l[1] = Math.max(l[1], c[1]); else m.push([c[0], c[1]]); }
    T.cv = m; T.acc = 0; T.fu = 0;
  }
  if (T.cv && !T.cv.length) T.cv = null;
  const r = wkSync(), shut = new Set(r.shut), lost = wkCrush(shut, zone, (u) => !BOTS[u.type].behemoth && !BOTS[u.type].jugg && (by < 0 || foes(by, u.owner)));
  if (!r.shut.length) computeTerritory(); // (another tunnel holds the floor open: its end may claim nothing now all the same)
  for (const t of r.shut) addFx('dust', (t % W) + 0.5, ((t / W) | 0) + 0.5, { r: 0.6 });
  const f = wkFloor(T, clamp(k, 0, T.p.length - 1)), x = f % W, y = (f / W) | 0;
  addFx('dustcloud', x + 0.5, y + 0.5, { r: 1.4 }); sfx('cavefall', x + 0.5, y + 0.5);
  const tn = T.u ? getE(T.u) : null;
  if (tn && !tn.dead && tn.task && tn.task.type === 'bore' && tn.task.ph === 2) { tn.task.ph = 0; tn.tnF = 0; } else if (!tn || tn.dead) T.u = 0;
  if (by !== T.o || what !== 'a Cave in') T.kn |= by >= 0 ? 1 << by : 0;
  postMsg(T.o, end ? `Your canceled dig was filled in${what ? ` (${what})` : ''}${lost ? `. Robots lost: ${lost}` : ''}.` : `A stretch of your tunnel caved in${what ? ` (${what})` : ''}${lost ? `: ${lost} robot${lost === 1 ? '' : 's'} lost` : ''}. To clear it, send a Tunneler (Bore, then click the tunnel) or use a Grader's Cave in beside the rubble.`, x, y, 'bad');
  if (by >= 0 && by !== T.o && S.players[by]) { postMsg(by, `You caved in ${foes(by, T.o) ? 'an enemy' : 'a'} tunnel${lost ? `. Robots lost inside: ${lost}` : ''}.`, x, y, 'good'); S.players[by].stats.tunCaved = (S.players[by].stats.tunCaved || 0) + 1; }
  if (end && !T.op) tunCollapse(T); // (its entrance portal comes down with the last of it)
}
/*
 * A Quake below ground (the Sundering Ray: SUNDER, sunderLand in js/sim.js; the owner, Dec 31 2026: "able to collapse tunnels and parts of
 * caves"). Its circle counts on both levels. Every dug tunnel in it caves in (anyone's, on any map), a natural opening in it is filled, and
 * within SUNDER.fall tiles of its middle a cave's roof comes down: the open floor there is rock until a Grader's Cave in beside it digs it
 * all out again, or a Tunneler bores through. What stands there stays, cracked like what stands above. The Underway lies too deep.
 *   S.falls   [{ id, c: [[tile, deposit, how much, level], ...] }]: each fall's tiles, and what lay on them (it is there again once dug out)
 */
/** A Quake of colony `by` landed at (x, y) on the surface, r tiles wide: what it does below. { caved, fell, lost }. */
function quakeBelow(x, y, r, by, hurt, stunned) {
  const out = { caved: tunnelsFall(x, y, r, by, 'a Quake'), fell: 0, lost: 0 };
  if (!S.ug) return out;
  const y2 = y + S.ug.k;
  if (y2 >= S.ug.rows) return out;
  for (const e of S.buildings) {
    if (e.dead || !e.built || e.y < ugTop() || e.y >= S.ug.rows || BDEFS[e.type].wild || e.owner < 0 || footDist(e, x, y2) > r) continue;
    const def = BDEFS[e.type], take = def.armor * (e.type === 'lander' || def.keep ? SUNDER.baseDmg : SUNDER.dmg);
    e.armor = Math.min(e.armor, Math.max(def.armor * SUNDER.floor, e.armor - take)); e.crack = 1; e.lastHit = S.time;
    if (foes(e.owner, by)) hitByNow(e.owner, by);
    if (hurt[e.owner] !== undefined) hurt[e.owner]++;
  }
  for (const u of S.bots) {
    if (u.dead || u.inside || aloft(u) || BOTS[u.type].wild || !ugRow(u.y) || dist2(u.x, u.y, x, y2) > r * r) continue;
    u.stunT = Math.round((S.time + SUNDER.stun) * 1000) / 1000; u.cd = Math.max(u.cd || 0, SUNDER.stun);
    if (stunned[u.owner] !== undefined) stunned[u.owner]++;
  }
  Object.assign(out, roofFall(x, y2, SUNDER.fall, by, 'A Quake'));
  addFx('sunderhit', x, y2, { life: 4, r, deep: 0 });
  return out;
}
/** Every dug tunnel within r tiles of (x, y), told by the surface's rows, caves in, and a natural opening is filled. How many places. */
function tunnelsFall(x, y, r, by, what) {
  const W = S.W, near = (t, d) => { const f = ugFold(t); return dist2((f % W) + 0.5, ((f / W) | 0) + 0.5, x, y) <= d * d; };
  let n = 0;
  for (const T of (S.tunnels || []).slice()) {
    if (T.nat) { if (!T.sh && !T.deep && !T.plug && T.op && T.p.some((t) => near(t, r))) { T.plug = 1; n++; tunChanged(); } continue; }
    for (let k = 1; k <= wkTop(T); k++) if (near(T.p[k], r) && !(T.cv && T.cv.some((c) => k >= c[0] && k <= c[1]))) { tunCaveIn(T, Math.min(k + CAVE.len, wkTop(T)), by, what); n++; if (!T.op) break; }
  }
  return n;
}
/** The caves' roof comes down within R tiles of (x, y2), a spot in the caves' rows. { fell: tiles, lost: robots }. */
function roofFall(x, y2, R, by, what) {
  const W = S.W, zone = S.zone, c = [], way = new Set(), out = { fell: 0, lost: 0 };
  for (const T of S.tunnels || []) if (T.nat) way.add(T.p[0]).add(T.p[1]); // (the foot of a way up stays clear)
  for (let j = Math.floor(y2 - R); j <= Math.floor(y2 + R); j++) for (let i = Math.floor(x - R); i <= Math.floor(x + R); i++) {
    if (i < 0 || i >= W || j < ugTop() || j >= S.ug.rows || dist2(i + 0.5, j + 0.5, x, y2) > R * R) continue;
    const t = j * W + i, b = S.bAt[t] ? getE(S.bAt[t]) : null;
    if (S.cave[t] !== 1 || S.terrain[t] !== T_GROUND || way.has(t) || (b && !b.dead && b.built)) continue;
    c.push([t, S.res[t] | 0, S.amt[t] | 0, S.elev[t] | 0]);
  }
  if (c.length) {
    for (const [t] of c) { wkFill(t); S.cave[t] = 1; } // (a cave's own rock: a pillar of it)
    S.fallN = (S.fallN || 0) + 1; S.falls = (S.falls || []).concat([{ id: S.fallN, c }]);
    out.fell = c.length;
    fallGround(c);
    out.lost = wkCrush(new Set(c.map((v) => v[0])), zone, (u) => !BOTS[u.type].behemoth && !BOTS[u.type].jugg && !BOTS[u.type].mcb);
    addFx('dustcloud', x, y2, { r: R, life: 3 }); sfx('cavefall', x, y2);
    const C = ugCaveAt(c[0][0]);
    for (const Q of S.players) if (!Q.absent && !Q.out && !isWild(Q.id) && Q.id !== by && C && ugKnows(Q.id, C) >= 3) postMsg(Q.id, `${what} brought down part of a cave's roof. To clear the rock, use a Grader's Cave in beside it.`, Math.floor(x), Math.floor(y2), 'bad');
  }
  return out;
}
/** The ground of a fall's tiles changed: drawn and worked out again. */
function fallGround(c) {
  const W = S.W;
  _wkV++;
  for (const [t] of c) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) markDirty((t % W) + a, ((t / W) | 0) + b);
  S.fallV = (S.fallV || 0) + 1;
  terrainChanged();
}
/** The fall with rock still lying on or right beside tile t of the caves' rows, or null. */
function fallNear(t) {
  if (!S.falls || !S.falls.length || t < ugTop() * S.W) return null;
  const W = S.W, i = t % W, j = (t / W) | 0;
  return S.falls.find((F) => F.c.some(([q]) => S.terrain[q] === T_ROCK && Math.abs((q % W) - i) <= 1 && Math.abs(((q / W) | 0) - j) <= 1)) || null;
}
/** A Grader (site b) has dug fall F out: the floor is open again, with what lay on it. */
function fallClear(F, b) {
  const c = F.c.filter(([t]) => S.terrain[t] === T_ROCK && S.cave[t] === 1), P = S.players[b.owner];
  for (const [t, res, amt, elev] of c) { S.terrain[t] = T_GROUND; S.res[t] = res; S.amt[t] = amt; S.elev[t] = elev; }
  S.falls = S.falls.filter((q) => q !== F);
  if (P) P.stats.fallDug = (P.stats.fallDug || 0) + 1;
  fallGround(c);
  addFx('dustcloud', b.x + 0.5, b.y + 0.5, { r: 1.6 });
  postMsg(b.owner, 'The fallen rock is cleared: that part of the cave is open again.', b.x, b.y, 'good');
}
/** The step of dug tunnel T within r tiles of tile t (above it or down in it), of those open (`shut`: of those caved in): the nearest, or -1. */
function wkNear(T, t, r, shut) {
  const W = S.W, f = ugFold(t), x = f % W, y = (f / W) | 0, w = T.wide ? 1 : 0, top = wkTop(T);
  let best = -1, bd = Infinity;
  for (let k = 1; k <= top; k++) {
    if (wkCaved(T, k) !== !!shut) continue;
    const g = ugFold(T.p[k]), a = g % W, b = (g / W) | 0, d = Math.max(a - x, x - a - w, b - y, y - b - w, 0);
    if (d <= r && d < bd) { bd = d; best = k; }
  }
  if (best < 0 && !shut && T.op && top >= 1) for (const [e, k] of [[0, 1], [T.p.length - 1, top]]) { // (right by one of its ends)
    const g = ugFold(T.p[e]);
    if (!wkCaved(T, k) && Math.max(Math.abs((g % W) - x), Math.abs(((g / W) | 0) - y)) <= r) best = k;
  }
  return best;
}

/** The tiles road (or track) goes on through tunnel T, end to end: along its route and round its corners. */
function wkLine(T) {
  const W = S.W, out = [];
  for (let k = 0; k < T.p.length; k++) {
    const b = wkFloor(T, k);
    if (k) { const a = wkFloor(T, k - 1), c = ((a / W) | 0) * W + (b % W); if (c !== a && c !== b) out.push(c); }
    out.push(b);
  }
  return out;
}
/** Where a second lane runs through wide tunnel T, beside wkLine and off it wherever it can: from its other portal at one end to that at the other. */
function wkLane(T) {
  const W = S.W, L = new Set(wkLine(T)), all = wkTiles(T, true), end = (k) => { const s = wkPair(T.p, k); return s >= ugTop() * W ? s : s + S.ug.k * W; }, a = end(0), b = end(1);
  const cost = new Map([[a, 0]]), from = new Map(), heap = new MinHeap(), done = new Set();
  all.add(a); all.add(b); heap.push(a, 0);
  while (heap.size) {
    const t = heap.pop();
    if (done.has(t)) continue;
    done.add(t);
    if (t === b) { const o = [b]; for (let q = from.get(b); q !== undefined; q = from.get(q)) o.unshift(q); return o; }
    for (const d of [1, -1, W, -W]) {
      const u = t + d;
      if (!all.has(u) || done.has(u) || S.terrain[u] !== T_GROUND) continue;
      const c = cost.get(t) + 1 + (L.has(u) ? 20 : 0) + (from.has(t) && t - from.get(t) !== d ? 0.2 : 0);
      if (c < (cost.get(u) ?? Infinity)) { cost.set(u, c); from.set(u, t); heap.push(u, c); }
    }
  }
  return [...L];
}
/** The tiles still to be given road (track) for it to run all through tunnel T: neither laid nor planned (`all`: those planned too). */
function wkToLay(T, kind, all) {
  const l = kind === 'road' && T.wide ? wkLane(T) : wkLine(T);
  return l.filter((t) => (kind === 'road' ? !S.road[t] && (all || !planBy(t, T.o)) : !(S.rail && S.rail[t]) && (all || !wayPlanBy('railPlan', t, T.o))) && !S.bAt[t]);
}
/** Road (track) all through dug tunnel T, planned as from Paths (tunLayOrder): Workers lay it. '' or why not. */
function wkLay(p, T, kind) {
  let why = '';
  for (const t of wkToLay(T, kind)) { const w = kind === 'road' ? buildRoad(p, t % S.W, (t / S.W) | 0, true) : queueRail(p, t, true); if (w && !why) why = w; }
  settlePlans();
  return why;
}
/** Once a second: which dug tunnels have road, and track, from end to end. The first time road joins, their owner is told (and the Ground War's goal counts it). */
function wkWays() {
  const W = S.W;
  for (const T of S.tunnels) {
    if (!T.wk) continue;
    const all = T.op && !T.cv ? wkTiles(T) : null, last = T.p.length - 1;
    const runs = (L) => {
      if (!all || !L) return 0;
      const ends = [0, 1].map((k) => { const s = wkFloor(T, k ? last : 0), q = T.wide ? wkPair(T.p, k) : -1; return [s, q < 0 ? -1 : q >= ugTop() * W ? q : q + S.ug.k * W].filter((t) => t >= 0 && L[t]); });
      const seen = new Set(ends[0]), q = [...ends[0]];
      for (let h = 0; h < q.length; h++) { if (ends[1].includes(q[h])) return 1; for (const u of [q[h] - 1, q[h] + 1, q[h] - W, q[h] + W]) if (L[u] && all.has(u) && !seen.has(u)) { seen.add(u); q.push(u); } }
      return 0;
    };
    const rd = runs(S.road), rl = runs(S.rail), P = S.players[T.o], f = wkFloor(T, last);
    if (rd && !T.rd && !T.said) { T.said = 1; if (P && P.stats) P.stats.tunRoads = (P.stats.tunRoads || 0) + 1; postMsg(T.o, 'Road runs all through your tunnel now.', f % W, (f / W) | 0, 'good'); }
    T.rd = rd; T.rl = rl;
  }
}
/** Twice a second (ugTick): a colony with a robot down there finds out about the dug tunnels right by it. */
function wkSee() {
  const W = S.W, M = W * S.ug.rows;
  for (const u of S.bots) {
    if (u.dead || u.y < ugTop() || isWild(u.owner)) continue;
    const t = botTile(u);
    for (const d of [0, 2, -2, 2 * W, -2 * W, 4, -4, 4 * W, -4 * W, 3 * W + 3, 3 * W - 3, -3 * W + 3, -3 * W - 3]) if (t + d < M) for (const T of wkAt(t + d)) if (!wkKnows(u.owner, T)) T.kn = (T.kn || 0) | (1 << u.owner);
  }
}
/** A dug tunnel's part of a save (ugCheckSave). */
function wkCheckSave(T, o) {
  const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, id = (v) => v == null || (Number.isSafeInteger(v) && v >= 0), one = (v) => v == null || v === 1;
  if (T.sh != null && !(T.nat === 1 && T.p.length === 2 && int(T.sh, 1, 1e9) && T.p[1] === T.p[0] + o.ug.k * o.W && T.p[0] < o.W * o.H)) return false;
  if (!one(T.wk) || !one(T.wide) || !one(T.rough) || !one(T.said) || !one(T.st) || (T.st && !(T.wk && T.op)) || !id(T.a2) || !id(T.b2) || (T.wk && T.nat)) return false;
  if (T.wk && !T.p.every((t) => { const f = t >= o.W * o.H ? t - o.ug.k * o.W : t, x = f % o.W, y = Math.floor(f / o.W); return f >= 0 && x >= 1 && y >= 1 && x < o.W - (T.wide ? 2 : 1) && y < o.H - (T.wide ? 2 : 1); })) return false;
  return (T.kn == null || int(T.kn, 0, 2 ** 31 - 1)) && (T.hit == null || (Array.isArray(T.hit) && T.hit.length <= 5000 && T.hit.every((v) => Number.isSafeInteger(v))));
}

/* ------------------------------------------------------------------ saves and hashes */

/** The caves' part of hashState: how each stands with each colony (their ground is in the map's layers). */
function ugHash(int, num) {
  int(S.ug.rows); int(S.ug.k);
  for (const c of S.ug.c) { int(c.id); int(c.op); int(c.nat); int(c.n); for (const v of c.kn) int(v); }
  for (const T of S.tunnels || []) if (tunCave(T)) { int(T.cave || 0); int(T.p[T.p.length - 1]); if (T.plug) int(-97); if (T.wk || T.sh) { int(T.wk ? 1 : 2); int(T.sh || 0); int(T.wide || 0); int(T.a2 || 0); int(T.b2 || 0); int(T.kn || 0); int(T.said || 0); int(T.rough || 0); if (T.st) int(-95); for (const v of T.hit || []) int(v); } }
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
  const N = S.W * ugTop(), runs = [];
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
  if (o.tunnels != null && Array.isArray(o.tunnels) && !o.tunnels.every((T) => T && (T.cave == null || int(T.cave, 1, G.c.length)) && Array.isArray(T.p) && wkCheckSave(T, o))) return false;
  if (Array.isArray(o.bots) && !o.bots.every((u) => !(u && u.task && u.task.type === 'survey') || Number.isFinite(u.task.w))) return false;
  if ((o.hubs != null || o.hubN != null) && !(typeof hubCheckSave === 'function' && hubCheckSave(o))) return false; // (links by rail under way: js/hubs.js)
  if (typeof ucCheckSave === 'function' ? !ucCheckSave(o) : o.uc != null) return false; // (what lies far under them: js/deep.js)
  // (rock all round the caves' rows, so nothing looks past the grid's edge)
  const N = o.W * o.H, M = o.W * G.rows;
  if (o.cave.length !== M) return false;
  for (let t = N; t < M; t++) if (o.cave[t] !== 2 && (t % o.W === 0 || t % o.W === o.W - 1 || t >= M - o.W)) return false;
  return true;
}

/*
 * Fronts (the owner's "theatre of war", Dec 2026): your army split, on its own, into the fronts it is fighting on, so a
 * big army over a big map is several armies, not one ball. Drawn automatically from where your units are:
 *
 *  - Each rival still in the game (an enemy: allies never count, nor the Murmur's slot) gives an axis, the line from
 *    your Command Base to its base. An army unit out in the field near an axis (FRONT.axis tiles, or FRONT.axisFrac of
 *    the axis's length) is on that rival's front: one front on Long haul, up to three on a four-colony map.
 *  - Units in or near your base (FRONT.home tiles of your Command Base) are Home.
 *  - Units far from every axis (a raid deep in a corner, a fight with the Murmur) that keep together (FRONT.clusterMin
 *    of them, within FRONT.clusterR of each other) make a front of their own. At most FRONT.max fronts, and Home.
 *  - Named by the compass from your Command Base and the rival faced: "East front (RUBICON)".
 *  - Robots down in a cave (maps with caves: js/caves.js) are in a place of their own, "Cave 2", and on no front of the
 *    surface over them; those in the great cavern under them (js/deep.js) in "The Underway". One riding a Troop Carrier or a train counts where that is (agWhere), one in a building at its door.
 *  - Stable: worked out again every FRONT.every seconds of game time, and a unit changes front only when it is clearly
 *    on another (FRONT.hyst tiles of slack). A front keeps its number and name while it lasts; two fronts whose armies
 *    meet (FRONT.mergeD) become one, and part of a merged front that breaks off far enough (FRONT.splitD) is its own again.
 *  - By hand (frontMenu: a click on its name, on an army's card or in the command view): rename, pin (it stops moving and
 *    merging: the units in its circle are its own), merge two (they stay one till you split them).
 *
 * A front is a place, not an army: on screen it is only a name (on the armies' cards, js/armies.js, and in the command view).
 *
 * Fronts are an interface aid only, worked out on this device from the game (S) and kept out of it (FR): nothing here
 * changes the game, its saves or its hash, so multiplayer lockstep is untouched. The orders given through them (select,
 * then right-click; reinforcements, FRONT_REINF) are the usual ones, through act() and js/orders.js.
 *
 * Keys (js/ui.js): ; selects the robots on the front in view (the one with most on screen, else the nearest), twice quickly
 * every warbot. (F did that till the armies took it; with no armies it still does.)
 */
const FRONT = {
  every: 2.5, home: 12, homeFrac: 0.09, axis: 10, axisFrac: 0.3, hyst: 5, clusterR: 9, clusterMin: 3,
  mergeD: 9, splitD: 24, max: 4, enemyR: 14, twice: 0.45,
  homeColor: '#9dbccb',
  dirs: ['East', 'South-east', 'South', 'South-west', 'West', 'North-west', 'North', 'North-east'],
};
/** Fronts, this device's: list (FR.list, each { id, n, rivals, kind, cx, cy, r, ids, dir, custom, pin, held, adopt }), unit → front id (of), home ids. */
const FR = { list: [], of: new Map(), home: [], t: -1e9, nextId: 1, game: null, me: -1, keyAt: 0, reinf: { seen: null, on: true } };

/** Reset when the game (or the player) changes. */
function frontsReset() {
  FR.list = []; FR.of = new Map(); FR.home = []; FR.t = -1e9; FR.nextId = 1; FR.game = S; FR.me = ME; FR.keyAt = 0;
  FR.reinf = { seen: null, on: true };
}

/** The game was replaced by the same game (a multiplayer resync or rollback: lockstep.js): the fronts, their names, pins and reinforcement choices stay. */
function frontsKeep(prev) { if (prev && FR.game === prev) FR.game = S; }

/** Where colony p's base is: its Command Base, else the middle of its buildings (null: it has none). */
function frontBase(p) {
  const P = S.players[p];
  const L = P && P.lander ? getE(P.lander) : null;
  if (L && !L.dead) return { x: L.x + 0.5, y: L.y + 0.5 };
  let x = 0, y = 0, k = 0;
  for (const b of S.buildings) if (!b.dead && b.owner === p && b.built) { x += b.x + 0.5; y += b.y + 0.5; k++; }
  return k ? { x: x / k, y: y / k } : null;
}

/** The rivals a front can face: enemies of `me` still in the game, colonies (not the Murmur's slot), with a base. */
function frontRivals(me) {
  const out = [];
  for (let p = 0; p < S.players.length; p++) {
    const P = S.players[p];
    if (p === me || !P || P.out || P.absent || isWild(p) || !foes(me, p)) continue;
    const at = frontBase(p);
    if (at) out.push({ p, x: at.x, y: at.y });
  }
  return out;
}

/** Distance from (x, y) to the segment a–b, and how far along it (0..1). */
function frontSegDist(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1) : 0;
  return { d: Math.hypot(x - (ax + t * dx), y - (ay + t * dy)), t };
}

/** The compass word for the way from (x0, y0) to (x1, y1) (north is up). */
function frontDir(x0, y0, x1, y1) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  return FRONT.dirs[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/** A front's compass word: "North front", and "North front 2" for the second on that side; a cave's name for the robots down there: "Cave 2", "The Underway". */
function frontWord(f) { return f.kind === 'cave' ? (frontDeep(f) ? UC.name : `Cave ${f.cave}`) : `${f.dir} front${f.no > 1 ? ' ' + f.no : ''}`; }
/** Front f in a sentence: "the North front (RUBICON)", "Cave 2"; and being there: "on the North front (RUBICON)", "in Cave 2". */
function frontThe(f) { return f.kind === 'cave' && !f.custom ? (frontDeep(f) ? ucThe() : frontName(f)) : `the ${frontName(f)}`; }
function frontOn(f) { return `${f.kind === 'cave' ? 'in' : 'on'} ${frontThe(f)}`; }
/** Is it the great cavern under the caves (js/deep.js)? */
function frontDeep(f) { const c = f.kind === 'cave' && S.uc && S.uc.open ? ucCave() : null; return !!c && c.id === f.cave; }
/** A front's name: yours if you gave one, else its compass word and the rivals it faces. */
function frontName(f) {
  if (f.custom) return f.custom;
  const who = f.rivals.length ? ` (${f.rivals.map((p) => playerName(p)).join(', ')})` : f.murmur ? ' (Murmur)' : '';
  return `${frontWord(f)}${who}`;
}

/** The lowest front number not taken (1..FRONT.max; past that, the next one up). */
function frontFreeN(list) { for (let n = 1; ; n++) if (!list.some((f) => f.n === n)) return n; }

/**
 * Work the fronts out again, for player `me`, from the game as it is (FR is changed; S never is). Returns FR.list.
 */
function frontsCompute(me) {
  if (FR.game !== S || FR.me !== me) frontsReset();
  FR.t = S.time;
  const base = frontBase(me);
  const rivals = frontRivals(me);
  const prevOf = FR.of, prev = new Map(FR.list.map((f) => [f.id, f]));
  const homeR = Math.max(FRONT.home, Math.min(S.W, S.H) * FRONT.homeFrac);
  const units = []; // ({ id, x, y }: where each really is)
  for (const u of S.bots) if (!u.dead && u.owner === me && isArmy(u)) { const p = agWhere(u); units.push({ id: u.id, x: p[0], y: p[1] }); }
  const home = [], axisOf = new Map(), loose = [], pinned = new Map(), caves = new Map();
  const pins = FR.list.filter((f) => f.pin);
  // 1. Pinned fronts, then Home, then each rival's axis, else loose.
  for (const u of units) {
    const was = prevOf.get(u.id);
    const pin = pins.find((f) => dist2(u.x, u.y, f.pin.x, f.pin.y) <= f.pin.r * f.pin.r);
    if (pin) { if (!pinned.has(pin.id)) pinned.set(pin.id, []); pinned.get(pin.id).push(u); continue; }
    if (S.ug && ugRow(u.y)) { const c = frontCave(u.x, u.y); if (!caves.has(c)) caves.set(c, []); caves.get(c).push(u); continue; } // (down in a cave: no part of a front over it)
    const dh = base ? Math.hypot(u.x - base.x, u.y - base.y) : Infinity;
    if (dh <= homeR + (was === 0 ? FRONT.hyst : 0)) { home.push(u); continue; }
    let best = null;
    if (base) for (const rv of rivals) {
      const len = Math.hypot(rv.x - base.x, rv.y - base.y), lim = Math.max(FRONT.axis, len * FRONT.axisFrac);
      const { d } = frontSegDist(u.x, u.y, base.x, base.y, rv.x, rv.y);
      const c = { p: rv.p, d, lim };
      if (!best || d < best.d) best = c;
      rv.c = c;
    }
    // (hysteresis: kept on the rival it was on while still near enough that axis and not clearly nearer another)
    const wf = was ? prev.get(was) : null;
    if (wf && best) {
      const keep = rivals.find((rv) => wf.rivals.includes(rv.p) && rv.c.d <= rv.c.lim + FRONT.hyst && rv.c.d <= best.d + FRONT.hyst);
      if (keep) best = keep.c;
      else if (wf.kind === 'loose' && best.d > best.lim - FRONT.hyst) best = null; // (off on its own: stays off-axis a little longer)
    }
    if (best && best.d <= best.lim) { if (!axisOf.has(best.p)) axisOf.set(best.p, []); axisOf.get(best.p).push(u); } else loose.push(u);
  }
  // 2. The axis fronts: each rival's units to the front that had that rival (a merge keeps several on one). A new
  // front takes a number no front had a moment ago (renumbered at the end).
  const live = [];
  const centre = (us) => { let x = 0, y = 0; for (const u of us) { x += u.x; y += u.y; } return us.length ? { x: x / us.length, y: y / us.length } : null; };
  const keepFront = (f) => { const g = { ...f, units: [] }; live.push(g); return g; };
  const fresh = (props) => keepFront({ id: FR.nextId++, n: frontFreeN(live.concat(FR.list)), rivals: [], kind: 'loose', custom: '', pin: null, held: false, adopt: false, ...props });
  for (const f of FR.list) if (f.pin) { const g = keepFront(f); g.units = pinned.get(f.id) || []; }
  const frontOfRival = new Map();
  for (const f of FR.list) if (!f.pin && f.kind === 'axis') for (const p of f.rivals) frontOfRival.set(p, f);
  for (const rv of rivals) {
    const us = axisOf.get(rv.p); if (!us) continue;
    const f = frontOfRival.get(rv.p);
    let g = f ? live.find((q) => q.id === f.id) : null;
    if (!g && f) { g = keepFront(f); g.rivals = f.held ? f.rivals.slice() : []; }
    if (!g) g = fresh({ kind: 'axis', dir: frontDir(base.x, base.y, rv.x, rv.y) });
    if (!g.rivals.includes(rv.p)) g.rivals.push(rv.p);
    for (const u of us) { u.__fr = rv.p; g.units.push(u); }
  }
  // 3. Split: a merged front (not merged by hand) whose part facing one rival has broken off far enough.
  for (const g of live.slice()) {
    if (g.kind !== 'axis' || g.held || g.pin || g.rivals.length < 2) continue;
    for (const p of g.rivals.slice(1)) {
      const part = g.units.filter((u) => u.__fr === p), rest = g.units.filter((u) => u.__fr !== p);
      const a = centre(part), b = centre(rest);
      if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) <= FRONT.splitD) continue;
      g.rivals = g.rivals.filter((q) => q !== p); g.units = rest;
      const rv = rivals.find((q) => q.p === p);
      fresh({ kind: 'axis', rivals: [p], dir: frontDir(base.x, base.y, rv.x, rv.y) }).units = part;
    }
  }
  for (const g of live) { const c = centre(g.units); if (c) { g.cx = c.x; g.cy = c.y; } else if (g.pin) { g.cx = g.pin.x; g.cy = g.pin.y; } }
  // 4. Loose units: clusters (FRONT.clusterR apart at most, in id order: the same on every look).
  loose.sort((a, b) => a.id - b.id);
  const clusters = [], done = new Set();
  for (const u of loose) {
    if (done.has(u)) continue;
    const c = [u]; done.add(u);
    for (let k = 0; k < c.length; k++) for (const v of loose) if (!done.has(v) && dist2(c[k].x, c[k].y, v.x, v.y) <= FRONT.clusterR * FRONT.clusterR) { done.add(v); c.push(v); }
    clusters.push(c);
  }
  clusters.sort((a, b) => b.length - a.length || a[0].id - b[0].id);
  const nearest = (x, y, within) => { let best = null, bd = within * within; for (const g of live) { if (g.cx === undefined) continue; const d = dist2(x, y, g.cx, g.cy); if (d <= bd) { bd = d; best = g; } } return best; };
  for (const c of clusters) {
    const at = centre(c);
    // (the front most of them were on: kept, if it still stands and they're not far off, or it took them by hand)
    const tally = new Map();
    for (const u of c) { const w = prevOf.get(u.id); if (w) tally.set(w, (tally.get(w) || 0) + 1); }
    let maj = 0, mk = 0; for (const [id, k] of tally) if (k > mk || (k === mk && id < maj)) { maj = id; mk = k; }
    const pf = maj ? prev.get(maj) : null;
    let g = null;
    if (pf && mk * 2 > c.length) {
      const was = live.find((q) => q.id === pf.id);
      if (was) { if (was.adopt || was.cx === undefined || Math.hypot(at.x - was.cx, at.y - was.cy) <= FRONT.splitD) g = was; }
      else if (pf.kind === 'loose' && !pf.pin) g = keepFront(pf);
    }
    if (!g) g = nearest(at.x, at.y, FRONT.mergeD);
    if (!g && c.length < FRONT.clusterMin && live.length) g = nearest(at.x, at.y, Infinity);
    if (!g) g = fresh({ dir: base ? frontDir(base.x, base.y, at.x, at.y) : 'Far' });
    for (const u of c) g.units.push(u);
    const cc = centre(g.units); g.cx = cc.x; g.cy = cc.y;
  }
  // 5. Merge fronts whose armies meet (not pinned; a hand-merged one stays as it is).
  const mergeInto = (a, b) => { // (b into a)
    for (const u of b.units) a.units.push(u);
    for (const p of b.rivals) if (!a.rivals.includes(p)) a.rivals.push(p);
    if (b.kind === 'axis') a.kind = 'axis';
    a.held = a.held || b.held; a.adopt = a.adopt || b.adopt;
    live.splice(live.indexOf(b), 1);
    const c = centre(a.units); if (c) { a.cx = c.x; a.cy = c.y; }
  };
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < live.length && !again; i++) for (let j = i + 1; j < live.length && !again; j++) {
      const a = live[i], b = live[j];
      if (a.pin || b.pin || a.cx === undefined || b.cx === undefined || !a.units.length || !b.units.length) continue;
      if (Math.hypot(a.cx - b.cx, a.cy - b.cy) > FRONT.mergeD) continue;
      if (a.n <= b.n) mergeInto(a, b); else mergeInto(b, a);
      again = true;
    }
  }
  // 6. At most FRONT.max: the smallest (not pinned) goes into the front nearest it.
  while (live.length > FRONT.max) {
    const free = live.filter((g) => !g.pin).sort((a, b) => a.units.length - b.units.length || b.n - a.n);
    const b = free[0]; if (!b) break;
    let a = null, bd = Infinity;
    for (const g of live) if (g !== b && g.cx !== undefined) { const d = dist2(g.cx, g.cy, b.cx, b.cy); if (d < bd) { bd = d; a = g; } }
    if (!a) break;
    mergeInto(a, b);
  }
  // 7. The new state: empty fronts go (pinned ones stay), names, membership; then the caves with robots of yours in them, a place each.
  FR.list = live.filter((g) => g.units.length || g.pin);
  for (const g of FR.list.slice().sort((a, b) => a.n - b.n)) if (g.n > FRONT.max) g.n = frontFreeN(FR.list.filter((q) => q.n <= FRONT.max));
  FR.list.sort((a, b) => a.n - b.n);
  FR.list.forEach((g, k) => { g.no = 1 + FR.list.slice(0, k).filter((q) => !q.custom && q.dir === g.dir).length; }); // (two on the same side are told apart: frontWord)
  for (const [c, us] of [...caves].sort((a, b) => a[0] - b[0])) {
    const at = centre(us), was = [...prev.values()].find((f) => f.kind === 'cave' && f.cave === c);
    FR.list.push({ rivals: [], kind: 'cave', cave: c, custom: '', pin: null, held: false, adopt: false, ...was, id: was ? was.id : FR.nextId++, n: 100 + c, no: 1, dir: '', cx: at.x, cy: at.y, units: us });
  }
  FR.of = new Map();
  for (const u of home) FR.of.set(u.id, 0);
  FR.home = home.map((u) => u.id);
  for (const g of FR.list) {
    g.ids = g.units.map((u) => u.id);
    for (const id of g.ids) FR.of.set(id, g.id);
    let r = 0; for (const u of g.units) r = Math.max(r, Math.hypot(u.x - g.cx, u.y - g.cy));
    g.r = Math.min(r, 30);
    if (g.kind === 'loose') g.murmur = frontFoes(me, g).wild > 0;
    delete g.units;
  }
  return FR.list;
}
/** The number of the cave (x, y) is in; between caves, in a tunnel, of the one nearest (the great cavern is no cave's neighbour). */
function frontCave(x, y) {
  if (ugTier(y) === 2) return ucCave().id;
  const c = ugCaveAt(tIdx(Math.floor(x), Math.floor(y))); if (c) return c.id;
  let best = 0, bd = Infinity; for (const q of S.ug.c) { if (q.deep) continue; const d = dist2(q.x, q.y + S.ug.k, x, y); if (d < bd) { bd = d; best = q.id; } }
  return best;
}

/** Enemies seen near front f (within FRONT.enemyR of its spread): { n (army units and creatures), wild (of them the Murmur's), hp }. */
function frontFoes(me, f) {
  const out = { n: 0, wild: 0, hp: 0 };
  if (f.cx === undefined) return out;
  const r = (f.r || 0) + FRONT.enemyR, r2 = r * r;
  for (const u of S.bots) {
    if (u.dead || u.inside || !foes(me, u.owner) || u.kh === 1 || !fogKnows(me, u)) continue;
    const bt = BOTS[u.type];
    if (!bt || !(bt.army || bt.wild)) continue;
    if (dist2(u.x, u.y, f.cx, f.cy) > r2 || !ugSame(u.y, f.cy)) continue;
    out.n++; out.hp += u.hp; if (bt.wild) out.wild++;
  }
  return out;
}

/** A front's units at a glance: { n, hp (%), empty, low } (as an Army Group's card: agStats). */
function frontStats(ids) {
  let n = 0, hp = 0, max = 0, empty = 0, low = 0;
  for (const id of ids) {
    const u = getE(id); if (!u || u.dead) continue;
    n++; hp += u.hp; max += u.maxHp;
    if (!botArmed(u)) empty++;
    else if (!botTank(u.type, u.owner) && u.ammo !== undefined && u.ammo / botMag(u.type, u.owner) < 0.34) low++;
  }
  return { n, hp: max ? Math.round((100 * hp) / max) : 0, empty, low };
}

/** Front `fid`'s units that can be sent (as F's warbots: armyIds, so each garrison keeps one); 0: Home's. */
function frontArmy(me, fid) {
  const ids = fid ? (FR.list.find((f) => f.id === fid) || { ids: [] }).ids : FR.home;
  const set = new Set(ids);
  return armyIds(me).filter((id) => set.has(id));
}

/** Army Groups on front f: those with most of their units on it (a group belongs to one front). */
function frontGroups(me, fid) {
  const out = [];
  for (const g of agList(me)) {
    const tally = new Map();
    for (const u of S.bots) if (!u.dead && u.grp === g.id && u.owner === me) { const w = FR.of.get(u.id); if (w !== undefined) tally.set(w, (tally.get(w) || 0) + 1); }
    let best = -1, bk = 0; for (const [w, k] of tally) if (k > bk) { bk = k; best = w; }
    if (best === fid) out.push(g);
  }
  return out;
}

/** The front for F: the one with most units in the view (x0, y0)–(x1, y1), else the nearest to its middle; 0 Home; null none. */
function frontInView(x0, y0, x1, y1) {
  if (!FR.list.length) return null;
  const count = new Map();
  for (const [id, fid] of FR.of) {
    const u = getE(id); if (!u || u.dead) continue;
    const [x, y] = agWhere(u);
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) count.set(fid, (count.get(fid) || 0) + 1);
  }
  let best = null, bk = 0;
  for (const [fid, k] of count) if (k > bk) { bk = k; best = fid; }
  if (best !== null) return best;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let bd = Infinity;
  const far = (x, y) => dist2(cx, cy, x, y) + (ugSame(cy, y) ? 0 : 1e9); // (what is on the level in view comes first)
  for (const f of FR.list) if (f.cx !== undefined) { const d = far(f.cx, f.cy); if (d < bd) { bd = d; best = f.id; } }
  const hb = frontBase(FR.me);
  if (FR.home.length && hb && far(hb.x, hb.y) < bd) best = 0;
  return best;
}

/* ------------------------------------------------------------------ by hand: rename, pin, merge, split */

function frontById(id) { return FR.list.find((f) => f.id === id) || null; }
function frontByN(n) { return FR.list.find((f) => f.n === n) || null; }
/** Rename front `id` ('' gives its own name back). */
function frontRename(id, name) { const f = frontById(id); if (!f) return false; f.custom = typeof agCleanName === 'function' ? agCleanName(name) : String(name || '').slice(0, 16); return true; }
/** Pin front `id` where it is (on), or let it move again. */
function frontPin(id, on) {
  const f = frontById(id); if (!f || f.cx === undefined || f.kind === 'cave') return false;
  f.pin = on ? { x: f.cx, y: f.cy, r: Math.max(6, (f.r || 0) + 4) } : null;
  return true;
}
/** Merge front `b` into front `a` by hand: one front till it's split (frontSplit). */
function frontMerge(aId, bId) {
  const a = frontById(aId), b = frontById(bId); if (!a || !b || a === b || a.kind === 'cave' || b.kind === 'cave') return false;
  for (const p of b.rivals) if (!a.rivals.includes(p)) a.rivals.push(p);
  if (b.kind === 'axis') a.kind = 'axis';
  a.held = true; a.adopt = true;
  for (const id of b.ids) FR.of.set(id, a.id);
  a.ids = a.ids.concat(b.ids);
  FR.list.splice(FR.list.indexOf(b), 1);
  return true;
}
/** A hand-merged front may come apart again on its own. */
function frontSplit(id) { const f = frontById(id); if (!f) return false; f.held = false; f.adopt = false; return true; }

/* ------------------------------------------------------------------ reinforcements by front (step 2) */
/*
 * New army units from your Bot Foundry that go to no Army Group (the Reserve) are sent on to a front: by default (Auto)
 * the one weakest against the enemy seen near it, or the one you marked "Send reinforcements here" on its card. Fronts
 * set to "None" get none; with no front Auto or marked, they stay in the Reserve as before. The order is a plain
 * right-click on that front's middle (ORDERS.command, through act(): the same on every device).
 */
const FRONT_REINF = { look: 5, near: 10 };
/** Where new units go: the front marked for them, else the weakest Auto one (lowest own health against enemy seen). */
function frontReinfTarget(me) {
  const live = FR.list.filter((f) => f.cx !== undefined);
  const marked = live.find((f) => f.reinf === 'here');
  if (marked) return marked;
  let best = null, bs = Infinity;
  for (const f of live) {
    if (f.reinf === 'none' || f.kind === 'cave' || frontCmdGroup(me, f.id)) continue; // (a commander's front has its own share: cmdTurn; down into a cave they go only when told to)
    const own = frontStats(f.ids), foe = frontFoes(me, f);
    const ownHp = own.n * (own.hp / 100);
    const s = (ownHp + 1) / (foe.n + 1);
    if (s < bs || (s === bs && best && f.n < best.n)) { bs = s; best = f; }
  }
  return best;
}
/** Newly made army units in the Reserve, still by the base: the ones to send on (ids), each only once. */
function frontNewRecruits(me) {
  const out = [];
  const seen = FR.reinf.seen || (FR.reinf.seen = new Set());
  const first = !FR.reinf.primed;
  FR.reinf.primed = true;
  for (const u of S.bots) {
    if (u.dead || u.owner !== me || !isArmy(u) || seen.has(u.id)) continue;
    seen.add(u.id);
    if (first) continue; // (those there when the game was opened are not new)
    if (u.grp || u.grpNew || (typeof postOf === 'function' && postOf(u)) || u.oq) continue;
    if (FR.of.get(u.id) !== 0 && FR.of.get(u.id) !== undefined) continue;
    out.push(u.id);
  }
  return out;
}

/* ------------------------------------------------------------------ the interface: cards, keys, the map */

/** Are fronts shown: a war game of yours (not watched), with a front out in the field. */
function frontsOn() { return typeof UI !== 'undefined' && !!UI.inGame && !!S && warOn() && !UI.watch && FR.game === S && FR.list.length > 0; }

/** Every few seconds of game time (the HUD's tick: refreshAgCards): the fronts again, then reinforcements. */
function frontsTick() {
  if (typeof UI === 'undefined' || !UI.inGame || !S || UI.watch || !warOn()) { if (FR.game !== S) frontsReset(); return; }
  if (FR.game !== S || FR.me !== ME || S.time - FR.t >= FRONT.every || S.time < FR.t) {
    frontsCompute(ME);
    frontReinfTick();
  }
}

/** Send newly made Reserve units on to the front that needs them (FRONT_REINF): a plain order, through act(). */
function frontReinfTick() {
  const ids = frontNewRecruits(ME);
  if (!ids.length || !FR.reinf.on || !FR.list.length || typeof act !== 'function') return;
  // (shared co-op: one device sends them, the lowest seat of those running the colony, or both would order them about)
  if (typeof MP !== 'undefined' && MP.on && typeof mpCrewOf === 'function') { const crew = mpCrewOf(ME).filter((q) => !mpAINow(q)); if (crew.length > 1 && Math.min(...crew) !== MP.me) return; }
  const f = frontReinfTarget(ME);
  // (Auto is for your own games: not in a Mission, whose lessons count units at home, nor for a colony the computer plays)
  if (!f || (f.reinf !== 'here' && (S.mission || (S.players[ME] && S.players[ME].ai)))) return;
  const cg = frontCmdGroup(ME, f.id);
  if (cg) { act('agAdd', [cg.id, ids], () => {}); for (const id of ids) FR.of.set(id, f.id); return; } // (Send here, on a commander's front: they join its commander)
  let i = Math.floor(f.cx), j = Math.floor(f.cy);
  if (!inMap(i, j) || !walkable(tIdx(i, j))) { const u = getE(f.ids.find((id) => getE(id) && !getE(id).inside) || 0); if (!u) return; i = Math.floor(u.x); j = Math.floor(u.y); }
  act('command', [ids, { i, j }], () => {});
  for (const id of ids) FR.of.set(id, f.id);
}

/** The view's corners on the map. */
function frontView() {
  const a = screenToWorld(0, 0), b = screenToWorld(R.w, R.h);
  return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)];
}

/** ; (and F with no armies): the robots on the front in view (frontInView); pressed again quickly, every warbot. */
function frontKeyF(now) {
  if (now === undefined) now = performance.now() / 1000;
  const twice = now - FR.keyAt < FRONT.twice;
  FR.keyAt = twice ? 0 : now;
  if (FR.game !== S) frontsTick();
  const all = () => {
    selectBots(armyIds(ME), false);
    if (UI.sel.length) toast(`${UI.sel.length} warbots selected, all you have on the map: right-click to give orders.`, 'info');
  };
  if (twice || !FR.list.length) { all(); return; }
  const fid = frontInView(...frontView());
  if (fid === null) { all(); return; }
  const ids = frontArmy(ME, fid), f = fid ? frontById(fid) : null;
  if (!ids.length) { all(); return; }
  selectBots(ids, false);
  frontMark();
  toast(`${f ? frontName(f) : 'Home'}: ${UI.sel.length} warbots selected. Press the same key again to select every warbot.`, 'info');
}

/** Remember that the selection is an army or a place's robots (UI.selFront), till it changes: its next order is counted (frontPicked). */
function frontMark() { UI.selFront = { n: UI.sel.length, a: UI.sel[0], z: UI.sel[UI.sel.length - 1] }; }
/** Is the selection still the army or the place's robots picked by a key or a card? */
function frontPicked() { const m = UI.selFront; return !!m && m.n > 0 && UI.sel.length === m.n && UI.sel[0] === m.a && UI.sel[UI.sel.length - 1] === m.z; }

/** A front's menu, by its name (on a card, in the command view): rename, pin, merge, split, where new robots go. */
function frontMenu(fid, x, y) {
  const f = frontById(fid);
  frontMenuClose();
  if (!f) return;
  const m = document.createElement('div');
  m.id = 'frmenu'; m.className = 'cmdmenu frmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Front');
  const cave = f.kind === 'cave', others = cave ? [] : FR.list.filter((q) => q !== f && q.kind !== 'cave'), rf = f.reinf && !(cave && f.reinf === 'auto') ? f.reinf : cave ? 'none' : 'auto';
  m.innerHTML = `<div class="cm-h"><span class="cm-t"><b></b><span>A place on the map, not an army</span></span><button class="cm-x" data-a="x" aria-label="Close">✕</button></div>` +
    `<div class="fr-row"><input id="fr-name" maxlength="16" placeholder="A name of your own" aria-label="A name of your own"><button class="fr-b" data-a="name">Rename</button></div>` +
    `<div class="fr-ml">New robots in no army</div><div class="fr-row"><span class="cm-st">${[['auto', 'If needed', 'New robots that no army takes go to the front that needs them most'], ['here', 'Send here', 'They all come here'], ['none', 'None here', 'They never come here']].filter((q) => !cave || q[0] !== 'auto').map(([k, t, tip]) => `<button class="${rf === k ? 'on' : ''}" data-a="reinf" data-k="${k}" title="${tip}">${t}</button>`).join('')}</span></div>` +
    (others.length ? `<div class="fr-ml">Merge into</div><div class="fr-row">${others.map((q) => `<button class="fr-b" data-a="merge" data-to="${q.id}">${esc(q.custom || frontWord(q))}</button>`).join('')}</div>` : '') +
    `<div class="cm-foot">${cave ? '' : `<button class="cm-q" data-a="pin" title="${f.pin ? 'It moves with the robots there again' : 'It stays where it is now and does not merge'}">${f.pin ? 'Unpin' : 'Pin here'}</button>`}${f.held ? '<button class="cm-q" data-a="split" title="It can split again when its robots separate">Let it split</button>' : ''}</div>`;
  m.querySelector('b').textContent = frontName(f);
  m.querySelector('#fr-name').value = f.custom || '';
  document.body.appendChild(m);
  const w = m.offsetWidth || 220, h = m.offsetHeight || 200, col = $('agcards') && $('agcards').getBoundingClientRect();
  if (col && col.width && x > col.left) x = col.left + 4; // (beside the armies' column, not over it)
  m.style.left = Math.round(clamp(x - w - 12, 8, window.innerWidth - w - 8)) + 'px';
  m.style.top = Math.round(clamp(y - 20, 8, window.innerHeight - h - 8)) + 'px';
  m.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'x') { sfx('click'); frontMenuClose(); return; }
    if (a === 'name') { frontRename(f.id, $('fr-name').value); toast(`That place is ${frontThe(f)} now.`, 'info'); }
    else if (a === 'pin') { frontPin(f.id, !f.pin); toast(f.pin ? `${frontName(f)} is pinned: it stays here, and the units in its circle belong to it.` : `${frontName(f)} moves with its army again.`, 'info'); }
    else if (a === 'split') { frontSplit(f.id); toast(`${frontName(f)} can split again when its armies separate.`, 'info'); }
    else if (a === 'merge') { const to = frontById(+b.dataset.to); if (to && frontMerge(to.id, f.id)) toast(`Merged into the ${frontName(to)}: one front until you let it split.`, 'info'); }
    else if (a === 'reinf') {
      const k = b.dataset.k;
      if (k === 'here') for (const q of FR.list) if (q.reinf === 'here') q.reinf = 'auto';
      f.reinf = k;
      toast(k === 'here' ? `New robots that no army takes go to ${frontThe(f)}.` : k === 'none' ? `${cap1(frontThe(f))} gets no new robots.` : `${cap1(frontThe(f))} gets new robots when it needs them most.`, 'info');
    }
    sfx('click');
    frontMenuClose();
    refreshAgCards();
  });
  m.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'fr-name') { e.preventDefault(); m.querySelector('[data-a="name"]').click(); } if (e.key === 'Escape') { e.preventDefault(); frontMenuClose(); } });
  setTimeout(() => document.addEventListener('pointerdown', frontMenuOutside, true), 0);
  $('fr-name').focus();
}
function frontMenuOutside(e) { const m = $('frmenu'); if (m && !m.contains(e.target)) frontMenuClose(); }
function frontMenuClose() { const m = $('frmenu'); if (m) m.remove(); document.removeEventListener('pointerdown', frontMenuOutside, true); }

/** The minimap, with the command view on: each front's area, a pale ring. (A front is a place, not an army: no number, no colour of its own.) */
function drawFrontsMinimap(ctx, sx, sy) {
  if (!frontsOn() || !UI.cmdView) return;
  ctx.save(); ctx.globalAlpha = 0.6; ctx.strokeStyle = FRONT.homeColor; ctx.lineWidth = 1;
  for (const f of FR.list) {
    if (f.cx === undefined || ugRow(f.cy)) continue; // (the minimap below ground is its own: js/caves-ui.js)
    ctx.setLineDash(f.pin ? [] : [3, 2]);
    ctx.beginPath(); ctx.arc(f.cx * sx, f.cy * sy, Math.max(4, ((f.pin ? f.pin.r : f.r) + 3) * sx), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.setLineDash([]); ctx.restore();
}

/** The middle of front f's name, bw wide: over its ring, or beside or under it where orders drawn, a panel or another name are in the way there (js/warmap.js); it stays where it is while it can. */
const FRONT_NAME = [[0, -1], [0, 1], [-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8], [-1, 0], [1, 0]];
function frontNameAt(f, x, y, r, bw) {
  const at = (k) => { const [a, b] = FRONT_NAME[k]; return [clamp(x + a * (r + bw * 0.5), bw / 2 + 4, R.w - bw / 2 - 4), clamp(y + b * (r + 14), 14, R.h - 14)]; };
  if (typeof wmUi !== 'function' || !WM.tab) return at(0);
  if (!FR.nameAt || FR.nameOf !== S) { FR.nameAt = new Map(); FR.nameOf = S; }
  let N = FR.nameAt.get(f.id); if (!N) FR.nameAt.set(f.id, (N = { k: 0, t: -1 }));
  const m = R.mouse, [cx, cy] = at(N.k), held = m && Math.abs(m.x - cx) < bw / 2 + 3 && Math.abs(m.y - cy) < 14; // (not from under the mouse)
  if (N.t !== WM.labAt && !held) { // (a new look at what lies where: a few times a second)
    N.t = WM.labAt;
    const ui = wmUi().concat(FR.tags.map((q) => [q.x, q.y, q.x + q.w, q.y + q.h])), cost = (k) => { const [a, b] = at(k), q = [a - bw / 2 - 4, b - 15, a + bw / 2 + 4, b + 15]; return (WM.on ? wmUnder(...q) / 90 : 0) + (ui.some((u) => u[0] < q[2] && u[2] > q[0] && u[1] < q[3] && u[3] > q[1]) ? 20 : 0); };
    const c = cost(N.k); if (c >= 1) { let b = N.k, bc = c - 1; for (let k = 0; k < FRONT_NAME.length; k++) { const v = cost(k) + k * 0.1; if (v < bc) { bc = v; b = k; } } N.k = b; }
  }
  return at(N.k);
}
/** The command view (Tab): each front's area outlined, with its name on a small tag (a click there: its menu, frontTagAt), under the armies' banners. */
function drawFrontsCmd(ctx, ox, oy, z) {
  FR.tags = []; // (where the names are: a click on one opens its menu, and the armies' banners keep clear of them, js/render.js)
  if (!frontsOn()) return;
  const c = FRONT.homeColor, deep = S.ug && dlOn();
  ctx.save();
  for (const f of FR.list) {
    if (f.cx === undefined || ugRow(f.cy) !== ugOn()) continue; // (only those on the level in view)
    const x = ox + f.cx * z, y = oy + f.cy * z, r = Math.max(18, ((f.pin ? f.pin.r : f.r) + 2.5) * z);
    if (deep) { ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z); dlClip(ctx); ctx.scale(1 / z, 1 / z); ctx.translate(-ox, -oy); } // (on the great cavern's floor, never on the black round it)
    ctx.globalAlpha = 0.07; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.6; ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.setLineDash(f.pin ? [] : [10, 7]); ctx.stroke(); ctx.setLineDash([]);
    if (deep) ctx.restore();
    ctx.globalAlpha = 1;
    const label = frontName(f);
    ctx.font = "600 13px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const bw = ctx.measureText(label).width + 16, [lx, ly] = frontNameAt(f, x, y, r, bw);
    ctx.fillStyle = 'rgba(12,17,30,0.8)'; ctx.fillRect(lx - bw / 2, ly - 11, bw, 22);
    ctx.fillStyle = '#d5e2ea'; ctx.fillText(label, lx, ly + 0.5);
    FR.tags.push({ id: f.id, x: lx - bw / 2, y: ly - 11, w: bw, h: 22 });
  }
  ctx.restore();
}
/** The front whose tag is at (x, y) on the screen in the command view, or 0. */
function frontTagAt(x, y) { const t = (FR.tags || []).find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); return t ? t.id : 0; }

/* ------------------------------------------------------------------ Commanders: whom one takes, its panel, its requests */
/*
 * A commander runs an army toward a goal you set (the rules: js/sim.js "Commanders"; giving one its goal: js/armies.js).
 * Here: the robots of a place it would take, its part of the army's panel (goal, style, share of new robots, Dismiss), its
 * requests, and its line or way in on the map, the minimap and the command view. All of it goes through act().
 */
const CMD_STYLE_HOW = [
  'Careful: it attacks only when it is clearly stronger, and pulls back early.',
  'Balanced: it attacks when it is about as strong as the enemy, and pulls back when it is down to half their strength.',
  'Bold: it attacks even when it is weaker, and pulls back late. When defending, it never leaves the line.',
];
/** The commander leading front fid's army (the group with most robots there), if any. */
function frontCmdGroup(me, fid) { return frontGroups(me, fid).find((g) => cmdOn(g)) || null; }
/**
 * The building army robot u is on guard at: the one it is in, or stationed in and out of for a moment. None for one standing
 * at a flag or on a spot it was sent to: it is out in the open till told otherwise. (It only reads, unlike postOf: looking
 * must change nothing in the game.)
 */
function cmdGuardOf(u) {
  if (!u.inside && u.task && (u.task.type === 'hold' || u.task.type === 'stand')) return null;
  const b = typeof u.post === 'number' && u.post ? getE(u.post) : null;
  return b && !b.dead && b.owner === u.owner && BDEFS[b.type].mil ? b : null;
}
/**
 * The robots in no army on front fid (0: home) that a new army or a commander there would take: { ids (all but those
 * on guard in a building: a Barracks, an Outpost, a Keep), posts (the stationed ones it could take too, by the kind of
 * building: { type: { n, at (how many buildings) } }; one stays in each: armyIds), also (the kinds it does take) }.
 * `also` unset: none of them, or all of them when the place has nobody else.
 */
function cmdFrontTakes(me, fid, also) {
  const last = new Set(); // (a building with nobody inside at the moment, its robots out on patrol: one of those stays its own)
  const all = frontArmy(me, fid).map(getE).filter((u) => { if (!u || u.grp) return false; const b = cmdGuardOf(u); if (!b || (b.garrison || []).some((id) => id !== u.id) || last.has(b.id)) return true; last.add(b.id); return false; }), posts = {}, at = {};
  for (const u of all) { const b = cmdGuardOf(u); if (b) { (posts[b.type] = posts[b.type] || { n: 0, at: 0 }).n++; (at[b.type] = at[b.type] || new Set()).add(b.id); } }
  for (const t in posts) posts[t].at = at[t].size;
  also = also || (all.some((u) => !cmdGuardOf(u)) ? [] : Object.keys(posts));
  return { ids: all.filter((u) => { const b = cmdGuardOf(u); return !b || also.includes(b.type); }).map((u) => u.id), posts, also };
}
/** Where stationed robots are, in words: "the Barracks", "2 Outposts". */
function cmdPostWord(t, k) { const n = BDEFS[t].name; return k > 1 ? `${k} ${n.endsWith('s') ? n : n + 's'}` : `the ${n}`; }

/** The commander's part of group g's panel (refreshAgSheet): its goal, style, share and Dismiss, or the button to assign one. */
function cmdPanelHtml(g) {
  if (!cmdOn(g)) return '<div class="section-label">Commander <span class="label-note">a helper that runs this army for you</span></div><div class="ag-row"><button class="btn primary" id="cmd-assign">Assign a commander</button></div>';
  const o = g.ord, b = o.tb ? getE(o.tb) : null, left = 100 - cmdShares(ME);
  const goal = o.goal === 'terr' ? cmdTerrGoal(o) : o.goal === 'harass' ? `Harass ${o.co >= 0 ? `${playerName(o.co)}'s colony` : `the area within ${CMD.harass.rad} tiles of the spot`}` : o.goal === 'escort' ? `${cmdGoalShort(o)}${o.rt ? `, about ${Math.max(1, (o.rt.length - 1) * CMD.escort.step)} tiles` : ''}` : o.goal === 'area' ? `${cmdGoalShort(o)}, ${cmdAreaWords(o.pts)}` : o.goal === 'line' || o.goal === 'front' || o.goal === 'adv' ? `${cmdGoalShort(o)}${o.fit ? `: ${cmdFitWords(o.goal === 'adv' && o.to ? o.to : o.fit)}` : ''}` : b && !b.dead ? `Push: take the ${BDEFS[b.type].name}${o.dr ? ', along your path' : ''}` : `Push: take the spot${o.dr ? ', along your path' : ''}`;
  return `<div class="section-label">Commander</div><div class="kv"><span>Goal</span><span>${goal}</span></div>` + (o.goal === 'harass' ? `<div class="kv"><span>So far</span><span>${cmdTally(o) || 'nothing yet'}</span></div>` : '') + (o.rq ? cmdAskHtml(g) : '') +
    `<div class="ag-row"><button class="btn small primary" id="cmd-new">New goal</button><button class="btn small danger" id="cmd-dismiss">Dismiss commander</button></div>` +
    `<div class="ag-row" id="cmd-gst"><span class="label-note">Style:</span>${CMD_STYLES.map((t, k) => `<button class="btn small${k === o.st ? ' on' : ''}" id="cmd-gst-${k}" data-v="${k}">${t}</button>`).join('')}</div><p class="hint">${CMD_STYLE_HOW[o.st]}</p>` +
    `<div class="ag-row"><span class="label-note">Share of new robots:</span><button class="btn small" id="cmd-sh-down" aria-label="Smaller share"${o.sh <= 0 ? ' disabled' : ''}>−</button><b class="ag-n" id="cmd-sh">${o.sh}%</b><button class="btn small" id="cmd-sh-up" aria-label="Bigger share"${left <= 0 ? ' disabled' : ''}>+</button></div>` +
    `<p class="hint">Of every 10 new army robots (once your garrisons are full), ${o.sh / 10} come here${cmdShares(ME, g) ? `, ${cmdShares(ME, g) / 10} go to your other commanders` : ''} and ${left / 10} go ${agMine().some((q) => !cmdOn(q)) ? 'to your other armies, or to no army' : 'to no army'} as usual.</p>`;
}
function cmdPanelWire(g) {
  const on = (id, f) => { const el = $(id); if (el) el.onclick = () => { const q = agById(g.id); if (q && (id === 'cmd-assign' || cmdOn(q))) f(q, el); }; };
  for (const id of ['cmd-assign', 'cmd-new']) on(id, (q, el) => { sfx('click'); openCmdMenu({ gid: q.id }, el); }); // (js/armies.js)
  const ask = $('ag-cmd').querySelector('.cmd-ask'); if (ask) ask.onclick = cmdAskTap;
  for (let k = 0; k < 3; k++) on('cmd-gst-' + k, (q) => { sfx('click'); act('cmdStyle', [q.id, k], () => refreshAgSheet()); });
  on('cmd-sh-down', (q) => { sfx('click'); act('cmdShare', [q.id, q.ord.sh - 10], () => refreshAgSheet()); });
  on('cmd-sh-up', (q) => { sfx('click'); act('cmdShare', [q.id, q.ord.sh + 10], () => refreshAgSheet()); });
  on('cmd-dismiss', (q) => act('cmdDismiss', [q.id], () => { sfx('order'); toast(`The ${q.name}'s commander is dismissed: the army stays, on Hold at its home.`, 'info'); refreshAgSheet(); refreshAgCards(); }));
}

/* A commander's request (sim.js cmdAsk): the same two buttons on its message, under its card and on its panel. */
function cmdAskButtons(gid, rq, n) { return (n ? `<button class="btn small primary" data-ask="send" data-g="${gid}" data-rq="${rq}">Send</button>` : '') + `<button class="btn small" data-ask="ignore" data-g="${gid}" data-rq="${rq}">Ignore</button>`; }
/** Group g's commander's open request, as a box with its buttons (its card's and its panel's). */
function cmdAskHtml(g) {
  const w = cmdAskWords(g), q = g.ord.rq, L = w && !w.send && q.k !== 'ammo' && q.k !== 'mend' ? armyLoose().rows.find((r) => r.fid && r.fid === armyFront(g) && armyBeside(r.x, r.y) === g) : null;
  if (L) w.ask = `It wants ${g.ord.rq.n} more. None can be spared, but ${robotsWord(L.ids.length)} in no army ${L.ids.length === 1 ? 'is' : 'are'} near: the button To ${g.n} gives it ${L.ids.length === 1 ? 'that one' : 'those'}.`; // (those holding a flag of yours: Send leaves them there)
  return w ? `<div class="cmd-ask" style="--agc:${agColor(g)}"><span>${w.say[0].toUpperCase() + w.say.slice(1)} ${w.ask}</span><span class="cmd-ask-b">${cmdAskButtons(g.id, g.ord.rq.id, w.send)}</span></div>` : '';
}
/** What goes under a commander's card: what a Harass has had so far, and its request. */
function cmdCardExtra(g) { const t = g.ord.goal === 'harass' ? cmdTally(g.ord) : ''; return (t ? `<div class="cmd-tally">${t} so far</div>` : '') + (g.ord.rq ? cmdAskHtml(g) : ''); }
/** Send or Ignore tapped, wherever it was. */
function cmdAskTap(e) {
  const b = e.target.closest && e.target.closest('[data-ask]'); if (!b) return;
  const g = agById(+b.dataset.g), rq = +b.dataset.rq, done = () => { cmdAskTick(); refreshAgCards(); if (UI.sheetKind === 'agroup') refreshAgSheet(); };
  if (!g) return;
  if (b.dataset.ask === 'ignore') { sfx('click'); act('cmdIgnore', [g.id, rq], done); return; }
  act('cmdSend', [g.id, rq], (n) => {
    if (n > 0) { sfx('order'); toast(`${n} robot${n > 1 ? 's' : ''} on the way to the ${g.name}.`, 'good'); } else { sfx('error'); toast(n === 0 ? 'None can be spared anymore.' : 'That request is over.', 'info'); }
    done();
  });
}
/** Messages with a request that no longer stands (answered, or the need is over) go. */
function cmdAskTick() {
  for (const el of document.querySelectorAll('#toasts [data-ask]:not(button)')) { const [gid, rq] = el.dataset.ask.split(':').map(Number), g = S ? agById(gid) : null; if (!g || !cmdOn(g) || !g.ord.rq || g.ord.rq.id !== rq) { if (!pressIn($('toasts'))) el.remove(); continue; } // (gone under a press, the next one's buttons would move from under the mouse)
    // (who can be spared has changed since it came up: the words and the buttons follow)
    const w = cmdAskWords(g), text = `The ${g.name}'s commander: ${w.say} ${w.ask}`, row = el.querySelector('.toast-ask');
    if (el.dataset.text !== text) { el.dataset.text = text; el.firstChild.textContent = text; }
    if (row && !!row.querySelector('[data-ask="send"]') !== w.send > 0 && !pressIn(row)) row.innerHTML = cmdAskButtons(gid, rq, w.send);
  }
}

/** The minimap: each commander's order (js/warmap.js). */
function drawCmdMinimap(ctx, sx) { if (typeof warmapMini === 'function') warmapMini(ctx, sx); }

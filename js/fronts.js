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
 *  - Named by the compass from your Command Base and the rival faced: "East front (VERMILION)".
 *  - Stable: worked out again every FRONT.every seconds of game time, and a unit changes front only when it is clearly
 *    on another (FRONT.hyst tiles of slack). A front keeps its number and name while it lasts; two fronts whose armies
 *    meet (FRONT.mergeD) become one, and part of a merged front that breaks off far enough (FRONT.splitD) is its own again.
 *  - By hand (a front card's right-click): rename, pin (it stops moving and merging: the units in its circle are its
 *    own), merge two (they stay one till you split them).
 *
 * Fronts are an interface aid only, worked out on this device from the game (S) and kept out of it (FR): nothing here
 * changes the game, its saves or its hash, so multiplayer lockstep is untouched. The orders given through them (select,
 * then right-click; reinforcements, FRONT_REINF) are the usual ones, through act() and js/orders.js.
 *
 * Keys (js/ui.js): F selects the army on the front in view (the one with most units on screen, else the nearest);
 * F twice quickly every warbot (as before). F then 1–4 (within FRONT.chord s) jumps to front 1–4 and selects its army;
 * F then Shift+1–4 adds it to the selection. (F1–F4 stay the camera spots: js/qol.js.)
 */
const FRONT = {
  every: 2.5, home: 12, homeFrac: 0.09, axis: 10, axisFrac: 0.3, hyst: 5, clusterR: 9, clusterMin: 3,
  mergeD: 9, splitD: 24, max: 4, enemyR: 14, chord: 1.2, twice: 0.45,
  colors: ['#ff8f5a', '#5ac8ff', '#c7f25a', '#e58cff'], homeColor: '#9dbccb',
  dirs: ['East', 'South-east', 'South', 'South-west', 'West', 'North-west', 'North', 'North-east'],
};
/** Fronts, this device's: list (FR.list, each { id, n, rivals, kind, cx, cy, r, ids, dir, custom, pin, held, adopt }), unit → front id (of), home ids. */
const FR = { list: [], of: new Map(), home: [], t: -1e9, nextId: 1, game: null, me: -1, keyAt: 0, chordAt: 0, reinf: { seen: null, on: true } };

/** Reset when the game (or the player) changes. */
function frontsReset() {
  FR.list = []; FR.of = new Map(); FR.home = []; FR.t = -1e9; FR.nextId = 1; FR.game = S; FR.me = ME; FR.chordAt = 0; FR.keyAt = 0;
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

/** A front's name: yours if you gave one, else its compass word and the rivals it faces. */
function frontName(f) {
  if (f.custom) return f.custom;
  const who = f.rivals.length ? ` (${f.rivals.map((p) => playerName(p)).join(', ')})` : f.murmur ? ' (Murmur)' : '';
  return `${f.dir} front${who}`;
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
  const units = [];
  for (const u of S.bots) if (!u.dead && u.owner === me && isArmy(u)) units.push(u);
  const home = [], axisOf = new Map(), loose = [], pinned = new Map();
  const pins = FR.list.filter((f) => f.pin);
  // 1. Pinned fronts, then Home, then each rival's axis, else loose.
  for (const u of units) {
    const was = prevOf.get(u.id);
    const pin = pins.find((f) => dist2(u.x, u.y, f.pin.x, f.pin.y) <= f.pin.r * f.pin.r);
    if (pin) { if (!pinned.has(pin.id)) pinned.set(pin.id, []); pinned.get(pin.id).push(u); continue; }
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
  // 7. The new state: empty fronts go (pinned ones stay), names, membership.
  FR.list = live.filter((g) => g.units.length || g.pin);
  for (const g of FR.list.slice().sort((a, b) => a.n - b.n)) if (g.n > FRONT.max) g.n = frontFreeN(FR.list.filter((q) => q.n <= FRONT.max));
  FR.list.sort((a, b) => a.n - b.n);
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
  for (const u of units) delete u.__fr;
  return FR.list;
}

/** Enemies seen near front f (within FRONT.enemyR of its spread): { n (army units and creatures), wild (of them the Murmur's), hp }. */
function frontFoes(me, f) {
  const out = { n: 0, wild: 0, hp: 0 };
  if (f.cx === undefined) return out;
  const r = (f.r || 0) + FRONT.enemyR, r2 = r * r;
  for (const u of S.bots) {
    if (u.dead || u.inside || !foes(me, u.owner)) continue;
    const bt = BOTS[u.type];
    if (!bt || !(bt.army || bt.wild)) continue;
    if (dist2(u.x, u.y, f.cx, f.cy) > r2) continue;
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
    if (u.x >= x0 && u.x <= x1 && u.y >= y0 && u.y <= y1) count.set(fid, (count.get(fid) || 0) + 1);
  }
  let best = null, bk = 0;
  for (const [fid, k] of count) if (k > bk) { bk = k; best = fid; }
  if (best !== null) return best;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let bd = Infinity;
  for (const f of FR.list) if (f.cx !== undefined) { const d = dist2(cx, cy, f.cx, f.cy); if (d < bd) { bd = d; best = f.id; } }
  const hb = frontBase(FR.me);
  if (FR.home.length && hb && dist2(cx, cy, hb.x, hb.y) < bd) best = 0;
  return best;
}

/* ------------------------------------------------------------------ by hand: rename, pin, merge, split */

function frontById(id) { return FR.list.find((f) => f.id === id) || null; }
function frontByN(n) { return FR.list.find((f) => f.n === n) || null; }
/** Rename front `id` ('' gives its own name back). */
function frontRename(id, name) { const f = frontById(id); if (!f) return false; f.custom = typeof agCleanName === 'function' ? agCleanName(name) : String(name || '').slice(0, 16); return true; }
/** Pin front `id` where it is (on), or let it move again. */
function frontPin(id, on) {
  const f = frontById(id); if (!f || f.cx === undefined) return false;
  f.pin = on ? { x: f.cx, y: f.cy, r: Math.max(6, (f.r || 0) + 4) } : null;
  return true;
}
/** Merge front `b` into front `a` by hand: one front till it's split (frontSplit). */
function frontMerge(aId, bId) {
  const a = frontById(aId), b = frontById(bId); if (!a || !b || a === b) return false;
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
    if (f.reinf === 'none') continue;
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
function frontColor(f) { return f ? FRONT.colors[(f.n - 1) % FRONT.colors.length] : FRONT.homeColor; }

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

/** F: the army on the front in view (frontInView); pressed again quickly, every warbot. Then 1–4 picks a front (frontChord). */
function frontKeyF(now) {
  if (now === undefined) now = performance.now() / 1000;
  const twice = now - FR.keyAt < FRONT.twice;
  FR.keyAt = twice ? 0 : now;
  FR.chordAt = now;
  if (FR.game !== S) frontsTick();
  const all = () => {
    selectBots(armyIds(ME), false);
    if (UI.sel.length) toast(`${UI.sel.length} warbots selected, every one on the map: right-click to give orders.`, 'info');
  };
  if (twice || !FR.list.length) { all(); return; }
  const fid = frontInView(...frontView());
  if (fid === null) { all(); return; }
  const ids = frontArmy(ME, fid), f = fid ? frontById(fid) : null;
  if (!ids.length) { all(); return; }
  selectBots(ids, false);
  frontMark();
  toast(`${f ? `${f.n} ${frontName(f)}` : 'Home'}: ${UI.sel.length} warbots selected. F again for every warbot, F then 1–${Math.min(FRONT.max, Math.max(1, FR.list.length))} for a front.`, 'info');
}

/** Is the F-then-number chord open (a number now picks a front, not a control group)? */
function frontChordOpen(now) { if (now === undefined) now = performance.now() / 1000; return FR.chordAt > 0 && now - FR.chordAt < FRONT.chord && FR.list.length > 0; }

/** F then 1–4 (add: with Shift): the camera to front n, its army selected (or added to the selection). */
function frontGo(n, add) {
  FR.chordAt = 0; FR.keyAt = 0; // (F after this is a fresh F, not the second of two)
  const f = frontByN(n);
  if (!f) { sfx('error'); toast(FR.list.length ? `No front ${n}: your fronts are ${FR.list.map((q) => q.n).join(', ')}.` : 'No fronts yet: your army is all at home.', 'info'); return false; }
  const ids = frontArmy(ME, f.id);
  if (f.cx !== undefined) centerOn(f.cx, f.cy);
  sfx('click');
  if (ids.length) { selectBots(ids, !!add); frontMark(); }
  toast(`${f.n} ${frontName(f)}: ${ids.length} warbots ${add ? 'added' : 'selected'}.`, 'info');
  return true;
}

/** Remember that the selection is a front's army (UI.selFront), till it changes: its next order is counted (frontPicked). */
function frontMark() { UI.selFront = { n: UI.sel.length, a: UI.sel[0], z: UI.sel[UI.sel.length - 1] }; }
/** Is the selection still the front's army picked by F, F then a number, or a card? */
function frontPicked() { const m = UI.selFront; return !!m && m.n > 0 && UI.sel.length === m.n && UI.sel[0] === m.a && UI.sel[UI.sel.length - 1] === m.z; }

/** A front card tapped: its army selected and the camera to it (0: Home's, at the base). */
function frontCardTap(fid) {
  const f = fid ? frontById(fid) : null;
  if (fid && !f) return;
  if (f) { frontGo(f.n, false); return; }
  const ids = frontArmy(ME, 0), hb = frontBase(ME);
  if (hb) centerOn(hb.x, hb.y);
  sfx('click');
  if (ids.length) { selectBots(ids, false); frontMark(); }
  toast(`Home: ${ids.length} warbots selected.`, 'info');
}

/** The front cards' HTML (above the Army Groups' in #agcards: refreshAgCards), '' with no fronts. */
function frontCardsHtml() {
  if (!frontsOn()) return '';
  const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  let h = '<div class="fr-head">Fronts <span>F, then 1–4</span></div>';
  for (const f of FR.list) {
    const s = frontStats(f.ids), foe = frontFoes(ME, f), hpc = s.hp >= 66 ? 'ok' : s.hp >= 33 ? 'mid' : 'bad';
    const name = esc(frontName(f)), gs = frontGroups(ME, f.id);
    const short = esc(f.custom || `${f.dir} front`), facing = f.custom ? '' : f.rivals.length ? f.rivals.map((p) => playerName(p)).join(', ') : f.murmur ? 'Murmur' : '';
    const ammo = s.empty ? `${s.empty} out of Ammo` : s.low ? `${s.low} low on Ammo` : 'Ammo OK';
    const enemy = foe.n ? `${foe.n} enemy near` : 'no enemy seen', enemyShort = foe.n ? `${foe.n} near` : 'quiet';
    const tags = (f.pin ? '<i class="fr-tag" title="Pinned">PIN</i>' : '') + (f.reinf === 'here' ? '<i class="fr-tag" title="Reinforcements go here">+</i>' : f.reinf === 'none' ? '<i class="fr-tag" title="No reinforcements">–</i>' : '');
    h += `<button class="agcard frcard" data-f="${f.id}" style="--agc:${frontColor(f)}" title="${name}: ${s.n} warbots, health ${s.hp}%, ${ammo}; ${enemy}. Click to select its army and go there (F then ${f.n}); right-click to rename, pin or merge it.${gs.length ? ` Army Groups: ${gs.map((g) => esc(g.name)).join(', ')}.` : ''}" aria-label="${name}, ${s.n} warbots, ${enemy}">` +
      `<span class="ag-badge">${f.n}</span><span class="ag-main"><span class="ag-top"><b class="ag-name">${short}</b>${tags}<span class="ag-count">${s.n}</span></span>` +
      `<span class="ag-doing fr-foe${foe.n > s.n ? ' warn' : ''}">${facing ? `${esc(facing)} · ` : ''}${enemyShort}${gs.length ? ` · ${gs.map((g) => `<i class="fr-grp" style="--gc:${AGROUP.colors[(g.n - 1) % AGROUP.colors.length]}">${g.n}</i>`).join('')}` : ''}</span>` +
      `<span class="ag-meta"><span class="ag-hp ${hpc}"><i style="width:${s.hp}%"></i></span><span class="ag-ammo ${s.empty ? 'out' : s.low ? 'low' : 'ok'}">${ammo}</span></span></span></button>`;
  }
  h += `<button class="agcard frcard reserve" data-f="0" title="Home: your army units in or near your base (${FR.home.length}). Click to select them and go there." aria-label="Home, ${FR.home.length}">` +
    `<span class="ag-badge">H</span><span class="ag-main"><span class="ag-top"><b class="ag-name">Home</b><span class="ag-count">${FR.home.length}</span></span></span></button>`;
  return h;
}

/** A front card's right-click: a small menu by it (rename, pin, merge, split, reinforcements). */
function frontMenu(fid, x, y) {
  const f = frontById(fid);
  frontMenuClose();
  if (!f) return;
  const m = document.createElement('div');
  m.id = 'frmenu'; m.className = 'frmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Front');
  const others = FR.list.filter((q) => q !== f);
  const rf = f.reinf || 'auto';
  m.innerHTML = `<div class="fr-mh"><span class="ag-badge" style="--agc:${frontColor(f)}">${f.n}</span><b></b></div>` +
    `<div class="ag-rename"><input id="fr-name" maxlength="16" placeholder="Name"><button class="btn small" data-a="name">Rename</button></div>` +
    `<div class="ag-row"><button class="btn small" data-a="pin">${f.pin ? 'Unpin' : 'Pin here'}</button>${f.held ? '<button class="btn small" data-a="split">Let it split</button>' : ''}</div>` +
    (others.length ? `<div class="fr-ml">Merge into</div><div class="ag-row">${others.map((q) => `<button class="btn small" data-a="merge" data-to="${q.id}">${q.n}</button>`).join('')}</div>` : '') +
    `<div class="fr-ml">New units from the Foundry</div><div class="ag-row">${[['auto', 'Auto'], ['here', 'Send here'], ['none', 'None']].map(([k, t]) => `<button class="btn small${rf === k ? ' on' : ''}" data-a="reinf" data-k="${k}">${t}</button>`).join('')}</div>`;
  m.querySelector('b').textContent = frontName(f);
  m.querySelector('#fr-name').value = f.custom || '';
  document.body.appendChild(m);
  const w = m.offsetWidth || 220, h = m.offsetHeight || 200;
  m.style.left = Math.round(clamp(x - w - 12, 8, window.innerWidth - w - 8)) + 'px';
  m.style.top = Math.round(clamp(y - 20, 8, window.innerHeight - h - 8)) + 'px';
  m.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'name') { frontRename(f.id, $('fr-name').value); toast(`Front ${f.n}: ${frontName(f)}.`, 'info'); }
    else if (a === 'pin') { frontPin(f.id, !f.pin); toast(f.pin ? `${frontName(f)} is pinned: it stays here, and the units in its circle are its own.` : `${frontName(f)} moves with its army again.`, 'info'); }
    else if (a === 'split') { frontSplit(f.id); toast(`${frontName(f)} may come apart again when its armies part.`, 'info'); }
    else if (a === 'merge') { const to = frontById(+b.dataset.to); if (to && frontMerge(to.id, f.id)) toast(`Merged into ${to.n} ${frontName(to)}: one front till you let it split.`, 'info'); }
    else if (a === 'reinf') {
      const k = b.dataset.k;
      if (k === 'here') for (const q of FR.list) if (q.reinf === 'here') q.reinf = 'auto';
      f.reinf = k;
      toast(k === 'here' ? `New units from your Foundry go to ${frontName(f)}.` : k === 'none' ? `${frontName(f)} gets no new units.` : `${frontName(f)} gets new units when it needs them most.`, 'info');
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

/** The minimap: each front's area, a soft ring in its colour with its number. */
function drawFrontsMinimap(ctx, sx, sy) {
  if (!frontsOn()) return;
  ctx.save();
  for (const f of FR.list) {
    if (f.cx === undefined) continue;
    const x = f.cx * sx, y = f.cy * sy, r = Math.max(4, ((f.pin ? f.pin.r : f.r) + 3) * sx);
    ctx.globalAlpha = 0.16; ctx.fillStyle = frontColor(f);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.strokeStyle = frontColor(f); ctx.lineWidth = 1; ctx.setLineDash(f.pin ? [] : [3, 2]);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 1; ctx.font = "700 9px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(String(f.n), x, y); ctx.fillStyle = '#fff'; ctx.fillText(String(f.n), x, y);
  }
  ctx.restore();
}

/** The command view (Tab): each front's area outlined and labelled, under the Army Groups' banners. */
function drawFrontsCmd(ctx, ox, oy, z) {
  if (!frontsOn()) return;
  ctx.save();
  for (const f of FR.list) {
    if (f.cx === undefined) continue;
    const c = frontColor(f), x = ox + f.cx * z, y = oy + f.cy * z, r = Math.max(18, ((f.pin ? f.pin.r : f.r) + 2.5) * z);
    ctx.globalAlpha = 0.1; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.75; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.setLineDash(f.pin ? [] : [10, 7]); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    const s = frontStats(f.ids), label = `${frontName(f).toUpperCase()} · ${s.n}`;
    ctx.font = "700 13px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width, bw = tw + 34, ly = clamp(y - r - 14, 14, R.h - 14), lx = clamp(x, bw / 2 + 4, R.w - bw / 2 - 4);
    ctx.fillStyle = 'rgba(6,12,19,0.85)'; ctx.fillRect(lx - bw / 2, ly - 11, bw, 22);
    ctx.fillStyle = c; ctx.fillRect(lx - bw / 2, ly - 11, 20, 22);
    ctx.fillStyle = '#0a0f15'; ctx.fillText(String(f.n), lx - bw / 2 + 10, ly + 0.5);
    ctx.fillStyle = '#e6f5fb'; ctx.fillText(label, lx + 10, ly + 0.5);
  }
  ctx.restore();
}

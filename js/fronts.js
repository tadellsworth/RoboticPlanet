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
    if (f.reinf === 'none' || frontCmdGroup(me, f.id)) continue; // (a commander's front has its own share: cmdTurn)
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
    const name = esc(frontName(f)), gs = frontGroups(ME, f.id), cg = gs.find((g) => cmdOn(g));
    const short = esc(f.custom || `${f.dir} front`), facing = f.custom ? '' : f.rivals.length ? f.rivals.map((p) => playerName(p)).join(', ') : f.murmur ? 'Murmur' : '';
    const ammo = s.empty ? `${s.empty} out of Ammo` : s.low ? `${s.low} low on Ammo` : 'Ammo OK';
    const enemy = foe.n ? `${foe.n} enemy near` : 'no enemy seen', enemyShort = foe.n ? `${foe.n} near` : 'quiet';
    const tags = (f.pin ? '<i class="fr-tag" title="Pinned">PIN</i>' : '') + (f.reinf === 'here' ? '<i class="fr-tag" title="Reinforcements go here">+</i>' : f.reinf === 'none' ? '<i class="fr-tag" title="No reinforcements">–</i>' : '');
    h += `<button class="agcard frcard" data-f="${f.id}" style="--agc:${frontColor(f)}" title="${name}: ${s.n} warbots, health ${s.hp}%, ${ammo}; ${enemy}. Click to select its army and go there (F then ${f.n}); right-click to rename, pin or merge it.${gs.length ? ` Army Groups: ${gs.map((g) => esc(g.name)).join(', ')}.` : ''}" aria-label="${name}, ${s.n} warbots, ${enemy}">` +
      `<span class="ag-badge">${f.n}</span><span class="ag-main"><span class="ag-top"><b class="ag-name">${short}</b>${tags}<span class="ag-count">${s.n}</span></span>` +
      `<span class="ag-doing fr-foe${foe.n > s.n ? ' warn' : ''}">${facing ? `${esc(facing)} · ` : ''}${enemyShort}${gs.length ? `${cg ? ' · commander' : ''} · ${gs.map((g) => `<i class="fr-grp" style="--gc:${AGROUP.colors[(g.n - 1) % AGROUP.colors.length]}">${g.n}</i>`).join('')}` : ''}</span>` +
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
  const rf = f.reinf || 'auto', cg = frontCmdGroup(ME, f.id);
  m.innerHTML = `<div class="fr-mh"><span class="ag-badge" style="--agc:${frontColor(f)}">${f.n}</span><b></b></div>` +
    `<div class="ag-rename"><input id="fr-name" maxlength="16" placeholder="Name"><button class="btn small" data-a="name">Rename</button></div>` +
    `<div class="ag-row"><button class="btn small" data-a="pin">${f.pin ? 'Unpin' : 'Pin here'}</button>${f.held ? '<button class="btn small" data-a="split">Let it split</button>' : ''}</div>` +
    (others.length ? `<div class="fr-ml">Merge into</div><div class="ag-row">${others.map((q) => `<button class="btn small" data-a="merge" data-to="${q.id}">${q.n}</button>`).join('')}</div>` : '') +
    `<div class="fr-ml">Commander</div><div class="ag-row">${cg ? '<button class="btn small" data-a="cmdpanel">Its panel</button><button class="btn small" data-a="cmdoff">Dismiss commander</button>' : '<button class="btn small" id="fr-cmd" data-a="cmd">Assign a commander</button>'}</div>` +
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
    else if (a === 'cmdoff' && cg) act('cmdDismiss', [cg.id], () => { toast(`The ${cg.name}'s commander is dismissed: it is an ordinary group again, on Hold at its home.`, 'info'); refreshAgCards(); });
    sfx('click');
    frontMenuClose();
    refreshAgCards();
    if (a === 'cmd') openCmdSheet(f.id, 0);
    else if (a === 'cmdpanel' && cg) openAgSheet(cg);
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

/* ------------------------------------------------------------------ Commanders: assigning one, its panel, its plan */
/*
 * A commander runs an Army Group toward a goal you set (the rules: js/sim.js "Commanders"). Here: "Assign a commander" on
 * a front's right-click menu and in a group's panel, the picks on the map (UI.agPick with `cmd`: the same map mode as a
 * group's points), its part of the group's panel (style, share of new robots, a new goal, Dismiss), and its line or way
 * in on the map, the minimap and the command view. Everything goes through act('cmdSet' ...) and the rest (js/orders.js).
 */
const CMD_STYLE_HOW = [
  'Careful: it attacks only with clearly the bigger force, and pulls back early.',
  'Balanced: it attacks when it is about as strong as what it faces, and pulls back when it is down to half their strength.',
  'Bold: it attacks even when it is weaker, and pulls back late. On Hold it never gives up the line.',
];
/** The commander leading front fid's army (the group with most robots there), if any. */
function frontCmdGroup(me, fid) { return frontGroups(me, fid).find((g) => cmdOn(g)) || null; }
/**
 * What a commander for front fid would take: { ids (its army but for those stationed in a building: a Barracks, an Outpost,
 * a Keep), gid (the Army Group it goes on, 0 a new one), from (the groups that lose robots to it), posts (the stationed ones
 * it could take too, by the kind of building: { type: { n, at (how many buildings) } }; one stays in each: armyIds), also (the
 * kinds it does take) }. `also` unset: none of them, or all of them when the front has nobody else.
 */
function cmdFrontTakes(me, fid, also) {
  const last = new Set(); // (a building with nobody inside at the moment, its robots out on patrol: one of those stays its own)
  const all = frontArmy(me, fid).map(getE).filter((u) => { const b = u && postOf(u); if (!b || (b.garrison || []).some((id) => id !== u.id) || last.has(b.id)) return !!u; last.add(b.id); return false; }), posts = {}, at = {};
  for (const u of all) { const b = postOf(u); if (b) { (posts[b.type] = posts[b.type] || { n: 0, at: 0 }).n++; (at[b.type] = at[b.type] || new Set()).add(b.id); } }
  for (const t in posts) posts[t].at = at[t].size;
  also = also || (all.some((u) => !postOf(u)) ? [] : Object.keys(posts));
  const ids = all.filter((u) => { const b = postOf(u); return !b || also.includes(b.type); }).map((u) => u.id);
  let gid = 0; const from = [];
  for (const g of frontGroups(me, fid)) { const n = ids.filter((id) => getE(id).grp === g.id).length; if (!gid && n * 2 >= ids.length && n) gid = g.id; }
  for (const g of agList(me)) { const n = ids.filter((id) => getE(id).grp === g.id).length; if (n && g.id !== gid) from.push([g, n]); }
  return { ids, gid, from, posts, also };
}
/** Where stationed robots are, in words: "the Barracks", "2 Outposts". */
function cmdPostWord(t, k) { const n = BDEFS[t].name; return k > 1 ? `${k} ${n.endsWith('s') ? n : n + 's'}` : `the ${n}`; }

/**
 * The "Assign a commander" panel: for a front's army (fid) or a group (gid). Whom it takes (`also`: the stationed ones picked
 * too, cmdFrontTakes), its style, then its goal, picked on the map.
 */
function openCmdSheet(fid, gid, also) {
  const f = fid ? frontById(fid) : null, T = f ? cmdFrontTakes(ME, fid, also) : { ids: [], gid, from: [] }, g = T.gid ? agById(T.gid) : null;
  const kinds = f ? Object.keys(T.posts) : [];
  if (f && !T.ids.length && !kinds.length) { sfx('error'); toast('That front has no robots to spare for a commander: the last one in each building stays there. Send some more to it first.', 'info'); return; }
  if (!f && !g) return;
  setMode('normal');
  UI.cmdStyle = UI.cmdStyle ?? 1;
  const n = f ? T.ids.length : agMembers(g).length, left = kinds.filter((t) => !T.also.includes(t)), full = f && !g && agMine().length >= AGROUP.max;
  const kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`;
  const takes = f ? kv('It takes', n ? `${n} robot${n > 1 ? 's' : ''} on this front` : '<span class="err">nobody yet: pick some below</span>') + (n ? kv('Into', g ? `the ${g.name}` : 'a new Army Group') : '') + T.from.map(([q, k]) => kv(`Out of the ${q.name}`, `${k} of them`)).join('') +
    (kinds.length ? `<div class="section-label">Stationed here <span class="label-note">click to take them too, or leave them</span></div><div class="ag-row" id="cmd-posts">${kinds.map((t) => `<button class="btn${T.also.includes(t) ? ' on' : ''}" data-t="${t}" aria-pressed="${T.also.includes(t)}">${T.posts[t].n} in ${cmdPostWord(t, T.posts[t].at)}</button>`).join('')}</div><p class="hint">${left.length ? `Left alone: those in ${left.map((t) => cmdPostWord(t, T.posts[t].at)).join(' and ')}. ` : ''}One robot always stays in each building, and new ones fill it up again.</p>` : '')
    : kv('It takes over', `the ${g.name}: ${n} robot${n === 1 ? '' : 's'}`);
  openSheet('cmdnew', g ? g.id : 0, `<div class="sheet-title"><div><h3>Assign a commander</h3><p class="sub" id="cmd-for"></p></div></div>
    <p class="desc">A commander runs an army for you. Take it back at any time: <b>Dismiss commander</b> leaves an ordinary group on Hold.</p>
    ${takes}
    <div class="section-label">Style</div><div class="ag-row" id="cmd-styles">${CMD_STYLES.map((t, k) => `<button class="btn" id="cmd-st-${k}" data-v="${k}">${t}</button>`).join('')}</div><p class="hint" id="cmd-st-how"></p>
    <div class="section-label">Goal <span class="label-note">you pick it on the map</span></div>
    ${full ? `<p class="hint err">You have ${AGROUP.max} Army Groups already: disband one first.</p>` : `<div class="cmd-goals"><button class="btn primary" id="cmd-hold"><b>Hold a line</b><span>Draw 2 to 5 points. It spreads the army along it and meets what comes.</span></button><button class="btn primary" id="cmd-push"><b>Push</b><span>Pick an enemy building or a spot. It takes it, when and how it judges best.</span></button><button class="btn primary" id="cmd-harass"><b>Harass</b><span>Pick an enemy colony or an area. It raids what is weakly guarded there, and stays out of big fights.</span></button>${S.terr ? '<button class="btn primary" id="cmd-terr"><b>Take and keep territory</b><span>Pick one or more territories. It takes them one by one, leaves guards and takes back what it loses.</span></button>' : ''}</div>`}`);
  $('cmd-for').textContent = f ? frontName(f) : `The ${g.name}`;
  const paint = () => { for (const b of $('cmd-styles').children) b.classList.toggle('on', +b.dataset.v === UI.cmdStyle); $('cmd-st-how').textContent = CMD_STYLE_HOW[UI.cmdStyle]; };
  for (const b of $('cmd-styles').children) b.onclick = () => { sfx('click'); UI.cmdStyle = +b.dataset.v; paint(); };
  paint();
  if (kinds.length) for (const b of $('cmd-posts').children) b.onclick = () => { sfx('click'); const t = b.dataset.t; openCmdSheet(fid, 0, T.also.includes(t) ? T.also.filter((q) => q !== t) : [...T.also, t]); };
  if (full) return;
  if (!n) { for (const b of document.querySelectorAll('#sheet .cmd-goals .btn')) b.disabled = true; return; }
  $('cmd-hold').onclick = () => cmdStartPick(T.gid, T.ids, 'line', UI.cmdStyle);
  $('cmd-push').onclick = () => cmdStartPick(T.gid, T.ids, 'push', UI.cmdStyle);
  $('cmd-harass').onclick = () => cmdStartPick(T.gid, T.ids, 'harass', UI.cmdStyle);
  if ($('cmd-terr')) $('cmd-terr').onclick = () => cmdStartPick(T.gid, T.ids, 'terr', UI.cmdStyle);
}

/** Picking a commander's goal on the map: goal 'line', 'push' or 'harass', for group gid (0: a new one) and robots `ids`; st its style (-1: as it is). */
function cmdStartPick(gid, ids, goal, st) {
  sfx('click');
  setMode('agpick');
  UI.agPick = { cmd: goal, g: gid, ids: ids || [], st, k: 'cmd', pts: [], r: 0 };
  closeSheet();
  cmdPickBanner();
}
function cmdPickBanner(note) {
  const P = UI.agPick, n = P.pts.length, one = P.cmd !== 'line' && P.cmd !== 'terr';
  if (P.cmd === 'terr') { cmdTerrBanner(P, note); return; } // (js/territories-ui.js)
  showBanner((note ? `<span class="err">${note}</span> ` : '') + (P.cmd === 'push' ? 'Click the enemy building the commander should take, or a spot on open ground.'
    : P.cmd === 'harass' ? `Click any building of the enemy colony to harass, or open ground to raid only what is within ${CMD.harass.rad} tiles of it.`
    : `Click ${n ? 'the next point' : 'the first point'} of the line to hold (${n} of 5).${n >= 2 ? ' <b>Done</b> when it is right.' : ' Two points at least.'}`), one ? null : 'Done', 'Cancel');
  if (!one) $('banner-ok').disabled = n < 2;
}
/** A click on the map while picking a commander's goal (agPickTap). */
function cmdPickTap(i, j, wx, wy) {
  const P = UI.agPick, b = buildingAtTap(i, j, wx, wy);
  if (P.cmd === 'terr') { cmdTerrTap(P, i, j); return; }
  if (P.cmd !== 'line') {
    if (b && b.owner >= 0 && !foes(b.owner, ME)) { sfx('error'); cmdPickBanner('That one is not an enemy\'s.'); return; }
    let t = [i, j];
    if (!b && (!inMap(i, j) || !walkable(tIdx(i, j)))) { t = agSpot(i, j); if (!t) { sfx('error'); cmdPickBanner('Pick ground your robots can walk to.'); return; } }
    cmdPickSend([b ? [b.x, b.y] : t], b ? b.id : 0);
    return;
  }
  const t = inMap(i, j) && walkable(tIdx(i, j)) && !b ? [i, j] : agSpot(i, j);
  if (!t) { sfx('error'); cmdPickBanner('Pick ground your robots can walk to.'); return; }
  P.pts.push(t); sfx('click');
  if (P.pts.length >= 5) { cmdPickSend(P.pts, 0); return; }
  cmdPickBanner();
}
/** The goal picked: the order given, and the group's panel opened. */
function cmdPickSend(pts, tb) {
  const P = UI.agPick; if (!P) return;
  act('cmdSet', [P.g, P.ids, P.cmd, pts.map((p) => p.slice()), tb, P.st], (r) => {
    if (typeof r !== 'number') { sfx('error'); if (UI.agPick) { if (P.cmd === 'line') UI.agPick.pts = []; cmdPickBanner(r || 'That did not work.'); } else toast(r || 'That did not work.', 'warn'); return; }
    const g = agById(r), b = tb ? getE(tb) : null;
    sfx('order'); haptic('order');
    toast(P.cmd === 'terr' ? `The ${g.name} has a commander: it takes ${pts.length > 1 ? `those ${pts.length} territories, one by one,` : 'that territory'} and guards what it holds.` : P.cmd === 'line' ? `The ${g.name} has a commander: it holds that line.` : P.cmd === 'harass' ? `The ${g.name} has a commander: it raids ${b ? `${playerName(b.owner)}'s colony` : 'the ground there'}, picking its own targets.` : `The ${g.name} has a commander: it goes for ${b ? `the ${BDEFS[b.type].name}` : 'that spot'} when it is ready.`, 'good');
    setMode('normal');
    refreshAgCards();
    openAgSheet(g);
  });
}

/** The commander's part of group g's panel (refreshAgSheet): its goal, style, share and Dismiss, or the button to assign one. */
function cmdPanelHtml(g) {
  if (!cmdOn(g)) return '<div class="section-label">Commander <span class="label-note">an AI helper that runs this group for you</span></div><div class="ag-row"><button class="btn" id="cmd-assign">Assign a commander</button></div>';
  const o = g.ord, b = o.tb ? getE(o.tb) : null, left = 100 - cmdShares(ME);
  const goal = o.goal === 'terr' ? cmdTerrGoal(o) : o.goal === 'harass' ? `Harass ${o.co >= 0 ? `${playerName(o.co)}'s colony` : `the ground within ${CMD.harass.rad} tiles of the spot`}` : o.goal === 'line' ? `Hold the line (${o.pts.length} points)` : b && !b.dead ? `Push: take the ${BDEFS[b.type].name}` : 'Push: take the spot';
  return `<div class="section-label">Commander</div><div class="kv"><span>Goal</span><span>${goal}</span></div>` + (o.goal === 'harass' ? `<div class="kv"><span>So far</span><span>${cmdTally(o) || 'nothing yet'}</span></div>` : '') + (o.rq ? cmdAskHtml(g) : '') +
    `<div class="ag-row"><button class="btn small" id="cmd-new-line">New line to hold</button><button class="btn small" id="cmd-new-push">New push</button><button class="btn small" id="cmd-new-harass">New harass</button>${S.terr ? '<button class="btn small" id="cmd-new-terr">New territories</button>' : ''}<button class="btn small danger" id="cmd-dismiss">Dismiss commander</button></div>` +
    `<div class="ag-row" id="cmd-gst"><span class="label-note">Style:</span>${CMD_STYLES.map((t, k) => `<button class="btn small${k === o.st ? ' on' : ''}" id="cmd-gst-${k}" data-v="${k}">${t}</button>`).join('')}</div><p class="hint">${CMD_STYLE_HOW[o.st]}</p>` +
    `<div class="ag-row"><span class="label-note">Share of new robots:</span><button class="btn small" id="cmd-sh-down" aria-label="Smaller share"${o.sh <= 0 ? ' disabled' : ''}>−</button><b class="ag-n" id="cmd-sh">${o.sh}%</b><button class="btn small" id="cmd-sh-up" aria-label="Bigger share"${left <= 0 ? ' disabled' : ''}>+</button></div>` +
    `<p class="hint">Of every 10 new army robots (once your garrisons are full), ${o.sh / 10} come here${cmdShares(ME, g) ? `, ${cmdShares(ME, g) / 10} go to your other commanders` : ''} and ${left / 10} go ${agMine().some((q) => !cmdOn(q)) ? 'to your other groups, the Reserve and your fronts' : 'to the Reserve and your fronts'} as usual.</p>`;
}
function cmdPanelWire(g) {
  const on = (id, f) => { const el = $(id); if (el) el.onclick = () => { const q = agById(g.id); if (q && (id === 'cmd-assign' || cmdOn(q))) f(q, el); }; };
  on('cmd-assign', (q) => { sfx('click'); openCmdSheet(0, q.id); });
  on('cmd-new-line', (q) => cmdStartPick(q.id, [], 'line', q.ord.st));
  on('cmd-new-push', (q) => cmdStartPick(q.id, [], 'push', q.ord.st));
  on('cmd-new-harass', (q) => cmdStartPick(q.id, [], 'harass', q.ord.st));
  on('cmd-new-terr', (q) => cmdStartPick(q.id, [], 'terr', q.ord.st));
  const ask = $('ag-cmd').querySelector('.cmd-ask'); if (ask) ask.onclick = cmdAskTap;
  for (let k = 0; k < 3; k++) on('cmd-gst-' + k, (q) => { sfx('click'); act('cmdStyle', [q.id, k], () => refreshAgSheet()); });
  on('cmd-sh-down', (q) => { sfx('click'); act('cmdShare', [q.id, q.ord.sh - 10], () => refreshAgSheet()); });
  on('cmd-sh-up', (q) => { sfx('click'); act('cmdShare', [q.id, q.ord.sh + 10], () => refreshAgSheet()); });
  on('cmd-dismiss', (q) => act('cmdDismiss', [q.id], () => { sfx('order'); toast(`The ${q.name}'s commander is dismissed: it is an ordinary group again, on Hold at its home.`, 'info'); refreshAgSheet(); refreshAgCards(); }));
}

/* A commander's request (sim.js cmdAsk): the same two buttons on its message, under its card and on its panel. */
function cmdAskButtons(gid, rq, n) { return (n ? `<button class="btn small primary" data-ask="send" data-g="${gid}" data-rq="${rq}">Send</button>` : '') + `<button class="btn small" data-ask="ignore" data-g="${gid}" data-rq="${rq}">Ignore</button>`; }
/** Group g's commander's open request, as a box with its buttons (its card's and its panel's). */
function cmdAskHtml(g) { const w = cmdAskWords(g); return w ? `<div class="cmd-ask" style="--agc:${agColor(g)}"><span>${w.say[0].toUpperCase() + w.say.slice(1)} ${w.ask}</span><span class="cmd-ask-b">${cmdAskButtons(g.id, g.ord.rq.id, w.send)}</span></div>` : ''; }
/** What goes under a commander's card: what a Harass has had so far, and its request. */
function cmdCardExtra(g) { const t = g.ord.goal === 'harass' ? cmdTally(g.ord) : ''; return (t ? `<div class="cmd-tally">${t} so far</div>` : '') + (g.ord.rq ? cmdAskHtml(g) : ''); }
/** Send or Ignore tapped, wherever it was. */
function cmdAskTap(e) {
  const b = e.target.closest && e.target.closest('[data-ask]'); if (!b) return;
  const g = agById(+b.dataset.g), rq = +b.dataset.rq, done = () => { cmdAskTick(); refreshAgCards(); if (UI.sheetKind === 'agroup') refreshAgSheet(); };
  if (!g) return;
  if (b.dataset.ask === 'ignore') { sfx('click'); act('cmdIgnore', [g.id, rq], done); return; }
  act('cmdSend', [g.id, rq], (n) => {
    if (n > 0) { sfx('order'); toast(`${n} robot${n > 1 ? 's' : ''} on the way to the ${g.name}.`, 'good'); } else { sfx('error'); toast(n === 0 ? 'None can be spared any more.' : 'That request no longer stands.', 'info'); }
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

/** A line under an arrow or a hold line: dark first, then the colour. */
function cmdStroke(ctx, c, w) { ctx.strokeStyle = 'rgba(4,8,13,0.7)'; ctx.lineWidth = w + 3; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); }
/**
 * Group g's commander's plan on a map drawn at ox, oy, z a tile: the line it holds (with teeth on the enemy's side), or
 * where the army gathers, its way in, and its target. `pick`: the points being picked. Fainter unless `full`.
 */
function drawCmdPlan(ctx, g, pick, ox, oy, z, full) {
  const o = pick ? null : g.ord, goal = pick ? pick.cmd : o.goal, c = g ? agColor(g) : '#ffcf4a', P = (p) => [ox + (p[0] + 0.5) * z, oy + (p[1] + 0.5) * z], w = Math.max(2, Math.min(5, z * 0.1)), small = z < 6;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([]); ctx.shadowBlur = 0;
  ctx.globalAlpha = full ? 1 : 0.55;
  if (goal === 'line') {
    const ps = (pick ? pick.pts : o.pts).map(P);
    if (ps.length > 1) {
      ctx.beginPath(); ps.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); cmdStroke(ctx, c, w + 1);
      if (!pick && !small) {
        ctx.fillStyle = c;
        for (const [ax, ay, bx, by, l, nx, ny] of cmdLegs(g).legs) for (let s = 0.7; s < l; s += 1.4) {
          const x = ox + (ax + ((bx - ax) * s) / l) * z, y = oy + (ay + ((by - ay) * s) / l) * z, ux = (bx - ax) / l, uy = (by - ay) / l, q = Math.max(5, z * 0.3);
          ctx.beginPath(); ctx.moveTo(x + ux * q * 0.6, y + uy * q * 0.6); ctx.lineTo(x - ux * q * 0.6, y - uy * q * 0.6); ctx.lineTo(x + nx * q, y + ny * q); ctx.closePath(); ctx.fill();
        }
      }
    }
    if (!small) for (const q of ps) { ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(4, z * 0.14), 0, Math.PI * 2); ctx.fillStyle = 'rgba(14,15,20,0.9)'; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); }
  } else if (goal === 'harass') {
    // (the ground it raids, and each pack's way to its spot; home again, dashed)
    if (o) {
      if (o.co < 0) { const C = P(o.pts[0]); ctx.setLineDash([8, 7]); ctx.beginPath(); ctx.arc(C[0], C[1], CMD.harass.rad * z, 0, Math.PI * 2); cmdStroke(ctx, c, small ? 1 : 1.5); ctx.setLineDash([]); }
      if (o.m && !small) { const M = P(o.m); ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(M[0], M[1], Math.max(10, z * 1.6), 0, Math.PI * 2); cmdStroke(ctx, c, 1.5); ctx.setLineDash([]); }
      for (const p of o.pk || []) {
        const us = p.us.map(getE).filter((u) => u && !u.dead); if (!us.length) continue;
        const mid = us.reduce((a, u) => [a[0] + u.x / us.length, a[1] + u.y / us.length], [0, 0]), T = P(p.ph === 'home' && o.m ? o.m : p.a), from = [ox + mid[0] * z, oy + mid[1] * z];
        if (p.ph !== 'hit') { ctx.beginPath(); ctx.moveTo(from[0], from[1]); if (p.ph === 'go') for (const q of p.way.slice(p.wi)) { const X = P(q); ctx.lineTo(X[0], X[1]); } else ctx.lineTo(T[0], T[1]); if (p.ph === 'home') ctx.setLineDash([6, 6]); cmdStroke(ctx, c, Math.max(1.5, w * 0.7)); ctx.setLineDash([]); }
        if (p.ph !== 'home') { const q = Math.max(small ? 3 : 7, z * 0.45); ctx.beginPath(); ctx.moveTo(T[0] - q, T[1] - q); ctx.lineTo(T[0] + q, T[1] + q); ctx.moveTo(T[0] + q, T[1] - q); ctx.lineTo(T[0] - q, T[1] + q); cmdStroke(ctx, c, small ? 1.5 : Math.max(2, w * 0.7)); }
      }
    }
  } else if (goal === 'terr' && (pick || !['gather', 'go', 'strike', 'back'].includes(o.ph))) drawCmdTerr(ctx, pick ? pick.pts : o.pts, c, P, z, !!pick);
  else if (o) {
    if (goal === 'terr') drawCmdTerr(ctx, o.pts, c, P, z, false);
    const b = o.tb ? getE(o.tb) : null, at = b && !b.dead ? [b.x, b.y] : o.pts[0], T = P(at), going = o.ph === 'go' || o.ph === 'strike';
    if (o.m && !small && o.ph !== 'keep') { const M = P(o.m); ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(M[0], M[1], Math.max(10, z * 1.6), 0, Math.PI * 2); cmdStroke(ctx, c, 1.5); ctx.setLineDash([]); if (full) { ctx.font = "700 11px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.fillStyle = '#fff'; const y = M[1] + Math.max(10, z * 1.6) + 12; ctx.strokeText('GATHERS HERE', M[0], y); ctx.fillText('GATHERS HERE', M[0], y); } }
    if (o.way && o.way.length && o.ph !== 'keep' && o.ph !== 'back') {
      const r = rallyById(g.flag), from = going && r ? [ox + r.x * z, oy + r.y * z] : o.m ? P(o.m) : null, X = o.sub && getE(o.sub) && !getE(o.sub).dead ? P([getE(o.sub).x, getE(o.sub).y]) : T;
      const line = (from ? [from] : []).concat(o.ph === 'strike' ? [] : o.way.slice(going ? o.wi : 0).map(P));
      line.push(X);
      if (!going) ctx.setLineDash([10, 7]);
      ctx.beginPath(); line.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); cmdStroke(ctx, c, w); ctx.setLineDash([]);
      const e = line[line.length - 1], d = line[line.length - 2] || e, an = Math.atan2(e[1] - d[1], e[0] - d[0]), q = Math.max(7, Math.min(16, z * 0.45));
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[0] - Math.cos(an - 0.45) * q, e[1] - Math.sin(an - 0.45) * q); ctx.lineTo(e[0] - Math.cos(an + 0.45) * q, e[1] - Math.sin(an + 0.45) * q); ctx.closePath(); ctx.fill();
    }
    const q = Math.max(small ? 4 : 8, z * 0.55);
    ctx.beginPath(); ctx.arc(T[0], T[1], q, 0, Math.PI * 2);
    for (const [a, s] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(T[0] + a * q * 0.55, T[1] + s * q * 0.55); ctx.lineTo(T[0] + a * q * 1.45, T[1] + s * q * 1.45); }
    cmdStroke(ctx, c, small ? 1 : Math.max(1.5, w * 0.6));
  }
  ctx.restore();
}
/** The minimap: each commander's line or way in. */
function drawCmdMinimap(ctx, sx) { if (typeof UI !== 'undefined' && UI.inGame && S && S.agroups && !UI.watch) for (const g of agList(ME)) if (cmdOn(g) && !g.paused) drawCmdPlan(ctx, g, null, 0, 0, sx, true); }

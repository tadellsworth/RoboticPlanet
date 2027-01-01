'use strict';
/*
 * The Giant Forest (SHAPE_PRESETS forest; IDEAS.md, "Next map: The Giant Forest"): a land map in Greenreach under trees
 * far taller than any building. This file holds the map (forestMap, called by generateMap) and what is its own, part of
 * the simulation (S.forest). Every hook in the shared files asks S.forest first, so no other map runs any of it. How it
 * looks: js/forest-ui.js.
 *
 * - Trees (trees: [x, y, crown, seed], a trunk of two tiles by two, rock to every robot). The crown hides what is under
 *   it: a robot or a building there can't be seen or shot from more than FOREST.sight tiles off (leafMiss), and Mortar
 *   Pits and planes can't aim at it at all (leafRoof). One that fires shows for FOREST.show s.
 * - Mushrooms (caps) light up near a robot on the move, for everyone to see.
 * - Trees fall (st: 0 stands, 1 about to fall, 2 down): cut by Torches the way they are told, or brought down by
 *   explosions, away from the last one. A trunk on the ground (log) is rock till a Torch or a blast opens it or Workers
 *   clear it; one across the ravine is a bridge for robots till it is cut or shot apart.
 * - Trees burn (fire: when it began) and set light to the trees they touch. What is left is a bare trunk (bare).
 *
 * One half of the map is the other turned half a turn.
 */
const FOREST = {
  ver: 1, seed: 0x0f07e5,
  base: [0.30, 0.86], clear: 7.4, // a Command Base stands here (the rival's: the same, turned), with no tree over it
  crown: 4.5, gap: 6.9, // tiles: a crown's half width, and from one trunk to the next
  ravine: { slope: -0.10, bend: 2.6, w: 3.8, raggy: 1.8 },
  bridges: [[0.17, 4]], // the natural crossings: [across 0..1, tiles wide]
  rim: [0.36, 0.60, 0.93], // trees that stand right by the ravine
  glades: [[0.80, 0.83, 3.6], [0.13, 0.665, 3.0], [0.60, 0.665, 3.2]], // open ground: [u, v, half width]
  home: [['ore', -5, -4, 1.6, 0.9, 5], ['crystal', 4, -5, 1.5, 0.9, 5], ['stalk', -6, 2, 2, 0.85, 8], ['stone', 6, 1, 1.6, 0.9, 6], ['soil', 0, -6, 1.8, 0.85, 7]],
  fields: [['ore', 0.80, 0.83, 1.9, 7], ['crystal', 0.13, 0.665, 1.7, 6], ['ore', 0.60, 0.665, 1.9, 7], ['stalk', 0.90, 0.70, 2.0, 8], ['stalk', 0.40, 0.735, 2, 8], ['stone', 0.70, 0.95, 1.6, 5],
    ['oil', 0.95, 0.93, 1.3, 4], ['oil', 0.35, 0.60, 1.2, 3], ['ore', 0.64, 0.565, 1.6, 5], ['stone', 0.08, 0.78, 1.5, 5], ['soil', 0.62, 0.80, 1.9, 7]],
  rich: 1.3,
  // The rules. Hiding: see above. `lit`: seconds a mushroom shines after a robot moves within `near` tiles of it; `caps`: tiles between two.
  sight: 5, show: 3, near: 2, lit: 8, caps: 2.1,
  // A Torch cuts a tree in `cut` s (a bare one in half that) and sets one alight in `light` s. It falls `creak` s later over
  // a strip `long` tiles long and `wide` wide, for `hurt` damage, but `graze` to a building beside the trunk and not under it (robots run out from under it `run` times as fast as they walk). `hp`: what a trunk takes from explosions (`blast` for each
  // tile of an explosion's reach), `loghp` one on the ground.
  cut: 20, light: 3, creak: 3, long: 10, wide: 3, hurt: 35, graze: 4, run: 2.2, hp: 120, loghp: 60, blast: 34,
  // A trunk on the ground: a Torch opens a way through in `gapT` s; a Worker clears all of it in `clearT` s, for `stalk` Stalks.
  // It burns `fuel` times what fighting does.
  gapT: 6, fuel: 0.5, clearT: 20, stalk: 8,
  // Fire: a tree burns `burn` s, lights the trees it touches after `spread` s, and does `heat` damage a second under it.
  burn: 40, spread: 12, heat: 1,
  shade: 0.5, // how fast Stalks and crops grow under the trees, times the usual
};

/* ------------------------------------------------------------------ the map */

/** The Giant Forest: what generateMap returns. */
function forestMap(seed, W, H, cfg) {
  const O = FOREST, N = W * H, RPR = RESOURCE_PRESETS[cfg.rich ?? DEFAULT_RICH];
  const terrain = new Uint8Array(N).fill(T_GROUND), res = new Uint8Array(N), amt = new Uint8Array(N), elev = new Uint8Array(N), ramp = new Uint8Array(N), fert = new Uint8Array(N), grow = new Float32Array(N).fill(1);
  const id = (i, j) => j * W + i, mir = (t) => N - 1 - t, inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H, X = (u) => u * (W - 1), Y = (v) => v * (H - 1), rng = makeRng((seed ^ O.seed) >>> 0), sH = seed * 7 + 3;
  const both = (t, fn) => { fn(t); fn(mir(t)); }, bx = Math.round(X(O.base[0])), by = Math.round(Y(O.base[1])), cx0 = (W - 1) / 2, cy0 = (H - 1) / 2, kept = new Uint8Array(N);

  // 1) The ravine across the middle, and its natural crossings.
  const mid = (x) => cy0 + (x - cx0) * O.ravine.slope + dsin((x - cx0) / cx0 * 4.4) * O.ravine.bend;
  for (let t = 0; t < N / 2; t++) {
    const i = t % W, j = (t / W) | 0, w = O.ravine.w / 2 + (fbm(i / 4, j / 4, sH, 2) - 0.5) * O.ravine.raggy;
    if (Math.abs(j - mid(i)) <= w || Math.abs((H - 1 - j) - mid(W - 1 - i)) <= w) both(t, (q) => { terrain[q] = T_CHASM; });
  }
  for (const [u, w] of O.bridges) {
    const x0 = Math.round(X(u)) - (w >> 1), one = [];
    for (let j = 0; j < H; j++) for (let k = 0; k < w; k++) if (terrain[id(x0 + k, j)] === T_CHASM) one.push(id(x0 + k, j));
    for (const t of one) both(t, (q) => { terrain[q] = T_GROUND; kept[q] = 1; });
  }

  // 2) The trees: first the ones by the ravine, then as many as fit, further and further in.
  const trees = [], ok = (x, y, g) => x > 2 && y > 2 && x < W - 2 && y < H - 2 && trees.every((q) => dist2(q[0], q[1], x, y) >= g * g) && dist2(W - x, H - y, x, y) >= g * g;
  const fits = (x, y) => { for (let j = y - 2; j <= y + 1; j++) for (let i = x - 2; i <= x + 1; i++) if (!inside(i, j) || terrain[id(i, j)] !== T_GROUND || kept[id(i, j)]) return false; return true; };
  const plant = (x, y) => {
    const r = Math.round(O.crown * (0.88 + rng() * 0.26) * 100) / 100, a = trees.length;
    trees.push([x, y, r, a], [W - x, H - y, r, a]);
    for (let j = y - 1; j <= y; j++) for (let i = x - 1; i <= x; i++) both(id(i, j), (q) => { terrain[q] = T_ROCK; kept[q] = 1; });
  };
  const far = sq(O.clear + O.crown * 0.62), open = (x, y) => dist2(x, y, bx, by) < far || dist2(W - x, H - y, bx, by) < far || O.glades.some(([u, v, r]) => dist2(x, y, X(u), Y(v)) < sq(r + 2.6) || dist2(W - x, H - y, X(u), Y(v)) < sq(r + 2.6));
  for (const u of O.rim) { const x = Math.round(X(u)); let y = Math.ceil(mid(x) + O.ravine.w / 2) + 1; while (y < H - 4 && !fits(x, y)) y++; plant(x, y); }
  for (let g = O.gap; g > 5.4; g -= 0.3) for (let k = 0; k < 500; k++) {
    const x = 2 + Math.floor(rng() * (W - 3)), y = Math.floor(cy0) + Math.floor(rng() * (H / 2 - 1));
    if (!open(x, y) && Math.abs(y - mid(x)) > O.ravine.w / 2 + 4.6 && ok(x, y, g) && fits(x, y)) plant(x, y);
  }

  // 3) The deposits, each with its twin (nothing on the edge of the ravine).
  const TYPE = { ore: R_ORE, crystal: R_CRYSTAL, stalk: R_STALK, stone: R_BOULDER, oil: R_OIL };
  const rim = (t) => { const i = t % W; return (i > 0 && terrain[t - 1] === T_CHASM) || (i < W - 1 && terrain[t + 1] === T_CHASM) || (t >= W && terrain[t - W] === T_CHASM) || (t + W < N && terrain[t + W] === T_CHASM); };
  const free = (t) => terrain[t] === T_GROUND && !res[t] && !fert[t] && !kept[t];
  const field = (kind, x, y, r, fill, least) => {
    const R0 = Math.max(r, 4.5), near = []; let have = 0;
    for (let j = Math.floor(y - R0); j <= y + R0; j++) for (let i = Math.floor(x - R0); i <= x + R0; i++) {
      if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue;
      const t = id(i, j), d = dist2(i, j, x, y);
      if (d <= R0 * R0 && free(t) && !rim(t) && dist2(i, j, bx, by) > 20) near.push([d, t]);
    }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const put = (t) => { both(t, (u) => { if (kind === 'soil') fert[u] = 1; else res[u] = TYPE[kind]; }); have++; };
    for (const [d, t] of near) if (d <= r * r && rng() < fill * (1 - 0.45 * d / (r * r + 0.01)) && free(t)) put(t);
    for (const [, t] of near) { if (have >= least) break; if (free(t)) put(t); }
  };
  for (const [k, dx, dy, r, f, l] of O.home) field(k, bx + dx, by + dy, r, f, l);
  for (const [k, u, v, r, l] of O.fields) field(k, X(u), Y(v), r, 0.85, l);
  for (let t = 0; t < N; t++) if (res[t]) amt[t] = clamp(Math.round(RES[res[t]].amount * RPR.amount * O.rich), 1, 255);

  // 4) The mushrooms: under the trees, about `caps` tiles apart, off the deposits.
  const caps = [], g2 = O.caps * O.caps, shade = (i, j) => trees.some((q) => dist2(q[0], q[1], i + 0.5, j + 0.5) <= sq(q[2] * 0.96));
  for (let k = 0; k < N * 3; k++) {
    const t = (N >> 1) + Math.floor(rng() * (N >> 1)), i = t % W, j = (t / W) | 0;
    if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || !free(t) || rim(t) || !shade(i, j) || caps.some((c) => dist2(c % W, (c / W) | 0, i, j) < g2)) continue;
    caps.push(t, mir(t));
  }
  const ch = []; for (let t = 0; t < N; t++) if (terrain[t] === T_CHASM) ch.push(t);
  const glades = [[bx + 0.5, by + 0.5, O.clear], ...O.glades.map(([u, v, r]) => [X(u) + 0.5, Y(v) + 0.5, r])].flatMap(([x, y, r]) => [[x, y, r], [W - x, H - y, r]]);
  return { terrain, res, amt, grow, elev, ramp, fert, bases: [{ x: bx, y: by }, { x: W - 1 - bx, y: H - 1 - by }], spare: null, choke: null, lava: null, ford: null, tidal: null, fault: null, volcano: null, forest: { trees, ch, caps, glades } };
}

/** A new game on it (layGame): S.forest, from what forestMap made. */
function forestStart(m) {
  const n = m.trees.length, all = (v) => new Array(n).fill(v);
  S.forest = {
    v: FOREST.ver, trees: m.trees, ch: m.ch, caps: m.caps, glades: m.glades, n: 0, falls: 0,
    st: all(0), bare: all(0), hp: all(FOREST.hp), cut: all(0), t: all(0), a: all(0), by: all(-1), fire: all(0), lhp: all(0),
    lit: new Array(m.caps.length).fill(0),
    log: {}, lcut: {}, // the tiles trunks lie on: which tree's; and how far one is cut through there
  };
}

/* ------------------------------------------------------------------ what is worked out from it */

const _wood = { of: null, n: -1, cov: null, hot: null, due: null, trunk: null, near: null, ch: null };
/** Worked out from S.forest, again whenever a tree changes: how many crowns are over each tile (cov), how many of those burn (hot), where one is about to fall and right beside it (due), whose trunk or stump stands on it (trunk: its number + 1), the mushrooms near it (near), the ravine (ch). */
function wood() {
  const F = S.forest, D = _wood;
  if (D.of === F && D.n === F.n) return D;
  const W = S.W, N = W * S.H;
  if (D.of !== F) {
    D.of = F; D.trunk = new Uint16Array(N); D.ch = new Uint8Array(N); D.near = new Map();
    F.trees.forEach(([x, y], k) => { for (let j = y - 1; j <= y; j++) for (let i = x - 1; i <= x; i++) D.trunk[j * W + i] = k + 1; });
    for (const t of F.ch) D.ch[t] = 1;
    F.caps.forEach((c, q) => {
      const x = c % W, y = (c / W) | 0, R = Math.ceil(FOREST.near);
      for (let j = y - R; j <= y + R; j++) for (let i = x - R; i <= x + R; i++) if (inMap(i, j) && dist2(i, j, x, y) <= FOREST.near * FOREST.near + 0.01) { const t = j * W + i, l = D.near.get(t); if (l) l.push(q); else D.near.set(t, [q]); }
    });
  }
  D.n = F.n; D.cov = new Uint8Array(N); D.hot = new Uint8Array(N); D.due = new Uint8Array(N);
  F.trees.forEach(([x, y, r], k) => {
    if (F.st[k] === 1) { const R = FOREST.long + 1; for (let j = Math.max(0, y - R); j < Math.min(S.H, y + R); j++) for (let i = Math.max(0, x - R); i < Math.min(W, x + R); i++) if (woodUnder(k, F.a[k], i + 0.5, j + 0.5, 0.6)) D.due[j * W + i] = 1; }
    if (F.st[k] === 2 || F.bare[k]) return;
    const r2 = r * r * 0.92, R = Math.ceil(r);
    for (let j = Math.max(0, y - R); j < Math.min(S.H, y + R); j++) for (let i = Math.max(0, x - R); i < Math.min(W, x + R); i++) if (dist2(i + 0.5, j + 0.5, x, y) <= r2) { D.cov[j * W + i]++; if (F.fire[k]) D.hot[j * W + i]++; }
  });
  return D;
}
/** Is tile t under a tree's branches? */
function woodCov(t) { return wood().cov[t] > 0; }
/** The tree whose trunk (or stump) is on tile t, or -1. */
function woodTrunk(t) { return S.forest ? wood().trunk[t] - 1 : -1; }
/** The tree whose fallen trunk lies on tile t, or -1. */
function woodLog(t) { const k = S.forest ? S.forest.log[t] : undefined; return k === undefined ? -1 : k; }
/** Is tile t one robots walk along a fallen trunk on: over the ravine, or where they get onto it? (Nothing is built or laid there: orbTile.) */
function woodSpan(t) { return S.forest.log[t] !== undefined && S.terrain[t] === T_GROUND; }
/** Why nothing is built or laid on tile t, for the forest's sake ('' if it can be). */
function woodKeepWhy(t) {
  const F = S.forest, k = woodTrunk(t);
  if (F.log[t] !== undefined) return 'A fallen trunk lies here: clear it first.';
  if (k >= 0) return F.st[k] === 2 ? 'A stump stands here.' : 'A giant tree stands here.';
  return '';
}
/** Do trees a and b touch: fire goes from one to the other? */
function woodTouch(a, b) { const T = S.forest.trees, p = T[a], q = T[b]; return dist2(p[0], p[1], q[0], q[1]) < sq(p[2] + q[2]); }
/** How far along the way tree k falls (angle a), and how far to the side of it, (x, y) is: [along, side]. */
function woodAlong(k, a, x, y) { const T = S.forest.trees[k], dx = x - T[0], dy = y - T[1], c = dcos(a), s = dsin(a); return [dx * c + dy * s, dy * c - dx * s]; }
/** Is (x, y) where tree k comes down, falling the way a (or within m tiles of it)? */
function woodUnder(k, a, x, y, m = 0) { const p = woodAlong(k, a, x, y); return p[0] > 0.6 - m && p[0] <= FOREST.long + 0.2 + m && Math.abs(p[1]) <= FOREST.wide / 2 + m; }
/** The ids of the buildings tree k's trunk comes down on, falling the way a (never a Command Base). */
function woodOn(k, a) { const on = new Set(); for (const t of woodLine(k, a)) { const b = S.bAt[t] ? getE(S.bAt[t]) : null; if (b && !b.dead && b.owner >= 0 && b.type !== 'lander' && !BDEFS[b.type].wild && !BDEFS[b.type].burrow) on.add(b.id); } return on; }
/** The tiles tree k's trunk lies on, falling the way a, from its foot out: a line with no gap a robot could slip through. */
function woodLine(k, a) {
  const T = S.forest.trees[k], six = (v) => Math.round(v * 1e6) / 1e6, c = six(dcos(a)), s = six(dsin(a)), out = [], D = wood(); // (to six places: straight up and down must come out the same for -90 and 270 degrees)
  let li = -1, lj = -1;
  const add = (i, j) => { if (!inMap(i, j)) return; const t = tIdx(i, j); if (!out.includes(t) && !D.trunk[t]) out.push(t); };
  for (let d = 1; d <= FOREST.long; d += 0.1) {
    const i = Math.floor(T[0] + c * d), j = Math.floor(T[1] + s * d);
    if (i === li && j === lj) continue;
    if (li >= 0 && i !== li && j !== lj) { if (Math.abs(c) > Math.abs(s)) add(i, lj); else add(li, j); }
    add(i, j); li = i; lj = j;
  }
  return out;
}

/* ------------------------------------------------------------------ hiding */

/** Can robot u hide under a tree where it is? */
function woodHides(u) {
  if (u.dead || u.inside || u.dropping || u.under || u.owner < 0) return false;
  const B = BOTS[u.type], i = Math.floor(u.x), j = Math.floor(u.y);
  return !B.wild && !(B.air && (u.flight || B.airship)) && inMap(i, j) && woodCov(tIdx(i, j));
}
/** Does a foe of player p's stand, or have a building, within FOREST.sight tiles of (x, y)? */
function woodSeen(p, x, y) {
  const r2 = FOREST.sight * FOREST.sight;
  for (const v of S.bots) if (!v.dead && !v.inside && !v.dropping && !v.under && v.owner >= 0 && foes(v.owner, p) && !(BOTS[v.type].air && v.flight) && dist2(v.x, v.y, x, y) <= r2) return true;
  for (const b of S.buildings) if (!b.dead && b.built && b.owner >= 0 && foes(b.owner, p) && dist2(b.x + 0.5, b.y + 0.5, x, y) <= r2) return true;
  return false;
}
/**
 * Every tick: who is under the trees, and who of them is out of sight. A robot or building there has khT, the time until
 * which it shows (it fired), and kh, 1 while its enemies can't see it (seaHid, seaUnseen); nothing else has them here.
 */
function woodHideTick() {
  const each = (e, on, x, y, fired) => {
    if (!on) { if (e.khT !== undefined) { delete e.kh; delete e.khT; } return; }
    const first = e.khT === undefined;
    if (first) e.khT = 0;
    if (fired) e.khT = S.time + FOREST.show;
    if (first || fired || S.tick % 5 === e.id % 5) e.kh = e.khT > S.time || woodSeen(e.owner, x, y) ? 0 : 1;
  };
  for (const u of S.bots) each(u, woodHides(u), u.x, u.y, (u.fought && isArmy(u)) || u.rc);
  for (const b of S.buildings) { if (b.dead) continue; const c = bCentre(b); each(b, b.owner >= 0 && woodCov(tIdx(Math.floor(c.x), Math.floor(c.y))), c.x, c.y, S.time - (b.flash ?? -99) < 0.2); }
}
/** Is e (a robot or a building) under the trees, too far from (x, y) to be shot at from there? */
function leafMiss(e, x, y) {
  if (S.salt || S.cald) return e.kh === 1; // (The Salt Mirror: hidden by the shimmer; Emerald Caldera: in the mist)
  if (e.khT === undefined || e.khT > S.time) return false;
  const h = BDEFS[e.type] ? 0.5 : 0;
  return dist2(e.x + h, e.y + h, x, y) > FOREST.sight * FOREST.sight;
}
/** Is e under the trees, where no Mortar Pit and no plane can aim at it? */
function leafRoof(e) { return S.salt || S.cald ? e.kh === 1 : e.khT !== undefined; }
/** Why gun b can't aim at e for the trees ('' if it can): focusWhy. */
function leafWhy(b, e) {
  if (S.cald) return e.kh === 1 ? `It's hidden in the mist: a robot or building of yours has to be within ${CALD.sight} tiles of it.` : '';
  if (S.salt) return e.kh === 1 ? `It's hidden by the shimmer: a robot or building of yours has to be within ${SALT.sight} tiles of it.` : '';
  if (BDEFS[b.type].mortar && leafRoof(e)) return 'It\'s under the trees: a Mortar Pit can\'t aim there.';
  return leafMiss(e, b.x + 0.5, b.y + 0.5) ? `It's under the trees: only robots and guns within ${FOREST.sight} tiles can hit it.` : '';
}

/* ------------------------------------------------------------------ the mushrooms */

/** Does mushroom q stand: in the shade, with nothing built or laid on it? */
function woodCapOn(q) { const t = S.forest.caps[q]; return woodCov(t) && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.road[t] && !S.res[t] && !(S.rail && S.rail[t]) && S.forest.log[t] === undefined; }
/** Robots on the move light the mushrooms within FOREST.near tiles of them. */
function woodCapsTick() {
  const F = S.forest, D = wood();
  for (const u of S.bots) {
    if (u.dead || u.inside || u.under || u.dropping || S.tick % 4 !== u.id % 4 || !(u.moved || (u.vel || 0) > 0.02) || (BOTS[u.type].air && u.flight)) continue;
    const i = Math.floor(u.x), j = Math.floor(u.y), l = inMap(i, j) ? D.near.get(tIdx(i, j)) : null;
    if (l) for (const q of l) if (woodCapOn(q)) F.lit[q] = S.time + FOREST.lit;
  }
}

/* ------------------------------------------------------------------ falling */

/** An explosion of reach r at (x, y), player `by`'s (-1: no one's): it hurts the trunks beside it, standing or down. */
function woodBlast(x, y, r, by) {
  const F = S.forest, hurt = Math.max(3, (r || 0) * FOREST.blast), at = 1.2 + (r || 0);
  F.trees.forEach(([tx, ty], k) => {
    if (F.st[k] !== 0 || dist2(tx, ty, x, y) > at * at) return;
    F.hp[k] -= hurt;
    if (F.hp[k] <= 0) woodFell(k, dist2(tx, ty, x, y) > 0.01 ? datan2(ty - y, tx - x) : (k % 8) * Math.PI / 4, by ?? -1);
  });
  let best = -1, bd = sq(0.75 + (r || 0));
  for (let j = Math.floor(y) - 2; j <= y + 2; j++) for (let i = Math.floor(x) - 2; i <= x + 2; i++) {
    if (!inMap(i, j) || woodLog(tIdx(i, j)) < 0) continue;
    const d = dist2(i + 0.5, j + 0.5, x, y);
    if (d < bd) { bd = d; best = tIdx(i, j); }
  }
  if (best < 0) return;
  const k = F.log[best];
  F.lhp[k] -= hurt;
  if (F.lhp[k] <= 0) { F.lhp[k] = FOREST.loghp; woodSever(best); }
}

/** Tree k is cut through, or shot through: it falls the way a in FOREST.creak seconds. */
function woodFell(k, a, by) {
  const F = S.forest, T = F.trees[k];
  if (F.st[k] !== 0) return;
  F.st[k] = 1; F.n++; F.a[k] = wrapAngle(a); F.t[k] = S.time + FOREST.creak; F.by[k] = by;
  sfx('treecreak', T[0], T[1]);
  for (const P of S.players) { // (a word to everyone with something where it falls)
    const at = S.bots.some((u) => u.owner === P.id && !u.dead && !u.inside && woodUnder(k, F.a[k], u.x, u.y)) || S.buildings.some((b) => b.owner === P.id && !b.dead && b.type !== 'lander' && woodUnder(k, F.a[k], b.x + 0.5, b.y + 0.5));
    if (!at) continue;
    postMsg(P.id, `A tree is about to fall here: ${FOREST.creak} seconds.`, clamp(Math.floor(T[0] + dcos(F.a[k]) * 5), 0, S.W - 1), clamp(Math.floor(T[1] + dsin(F.a[k]) * 5), 0, S.H - 1), 'bad');
    if (isMe(P.id)) sfx('alert');
  }
  woodClear();
}

/** Tree k comes down. */
function woodFall(k) {
  const F = S.forest, T = F.trees[k], a = F.a[k], by = F.by[k], lost = S.players.map(() => ({ bots: 0, blds: [] })), foe = (o) => by >= 0 && o >= 0 && foes(by, o);
  F.st[k] = 2; F.fire[k] = 0; F.t[k] = S.time; F.falls++; F.n++; F.lhp[k] = FOREST.loghp;
  const mx = T[0] + dcos(a) * FOREST.long / 2, my = T[1] + dsin(a) * FOREST.long / 2;
  addFx('treefall', T[0], T[1], { life: 1.6, k });
  sfx('treefall', mx, my);
  for (const u of S.bots) {
    if (u.dead || u.inside || u.under || u.dropping || (BOTS[u.type].air && (u.flight || BOTS[u.type].airship)) || !woodUnder(k, a, u.x, u.y)) continue;
    damageBot(u, FOREST.hurt, undefined, undefined, true);
    if (u.dead && lost[u.owner]) lost[u.owner].bots++;
  }
  const on = woodOn(k, a);
  for (const b of S.buildings.slice()) {
    if (b.dead || b.owner < 0 || b.type === 'lander' || BDEFS[b.type].wild || BDEFS[b.type].burrow) continue;
    const c = bCentre(b);
    if (!on.has(b.id) && !woodUnder(k, a, c.x, c.y)) continue;
    b.armor -= on.has(b.id) ? FOREST.hurt : FOREST.graze; b.lastHit = S.time;
    if (b.armor > 0) continue;
    if (b.built && BDEFS[b.type].mil) { b.armor = 1; continue; } // (as in a fuel blast)
    lost[b.owner].blds.push(BDEFS[b.type].name);
    destroyBuilding(b, true);
  }
  woodLay(k, woodLine(k, a));
  let took = 0;
  for (let p = 0; p < lost.length; p++) {
    const o = lost[p], what = [...(o.bots ? [`${o.bots} robot${o.bots === 1 ? '' : 's'}`] : []), ...o.blds.map((n) => `your ${n}`)];
    if (what.length) postMsg(p, `A falling tree destroyed ${what.join(', ')}.`, clamp(Math.floor(mx), 0, S.W - 1), clamp(Math.floor(my), 0, S.H - 1), 'lost');
    if (foe(p)) took += o.bots + o.blds.length;
  }
  if (by >= 0 && S.players[by]) { const s = S.players[by].stats; s.treeFalls = (s.treeFalls || 0) + 1; if (took) postMsg(by, `The tree you brought down destroyed ${took} of theirs.`, clamp(Math.floor(mx), 0, S.W - 1), clamp(Math.floor(my), 0, S.H - 1), 'good'); }
}
/** Tree k's trunk lies along `line`: rock on open ground; over the ravine, if it reaches the far side, a way across. */
function woodLay(k, line) {
  const F = S.forest, over = line.filter((t) => S.terrain[t] === T_CHASM), last = line.length - 1;
  const across = over.length > 0 && S.terrain[line[last]] !== T_CHASM && line.slice(0, line.indexOf(over[0])).some((t) => S.terrain[t] === T_GROUND), wall = new Set(), step = new Set();
  if (across) for (const t of over) for (let q = 0; q < 9; q++) { const i = t % S.W + (q % 3) - 1, j = ((t / S.W) | 0) + ((q / 3) | 0) - 1; if (inMap(i, j)) step.add(tIdx(i, j)); } // (where they get onto it)
  for (const t of line) {
    if (S.bAt[t] || (S.terrain[t] !== T_GROUND && S.terrain[t] !== T_CHASM) || F.log[t] !== undefined) continue;
    if (S.terrain[t] === T_CHASM && !across) continue;
    woodStrip(t);
    if (S.terrain[t] === T_CHASM) { S.terrain[t] = T_GROUND; F.log[t] = k; continue; }
    F.log[t] = k;
    if (!step.has(t)) { S.terrain[t] = T_ROCK; wall.add(t); }
  }
  woodChanged(line, wall);
  if (across && F.by[k] >= 0 && S.players[F.by[k]]) { const s = S.players[F.by[k]].stats; s.treeBridges = (s.treeBridges || 0) + 1; postMsg(F.by[k], 'The trunk lies across the ravine: robots can cross on it.', over[over.length >> 1] % S.W, (over[over.length >> 1] / S.W) | 0, 'good'); }
}
/** The road, track, pipe and plans on tile t go. */
function woodStrip(t) {
  const i = t % S.W, j = (t / S.W) | 0;
  if (S.plan[t]) cancelPlan(t);
  if (S.road[t]) wreckRoad(t, S.wown[t], 'A fallen tree cut your road');
  if (S.rail && S.rail[t]) setRail(t, false);
  if (S.railPlan && S.railPlan[t]) dropWayPlans('railPlan', t);
  if (S.pipe && (S.pipe[t] || S.pipePlan[t])) { setPipe(t, 0); dropWayPlans('pipePlan', t); }
  if (S.clr && S.clr[t]) setClr(t, -1);
  if (S.decor) S.decor[t] = 0;
  markDirty(i, j);
}
/** Ground changed on the tiles `line` (`wall`: those that are rock now): everything worked out from it is worked out again, and no robot is left inside a trunk. */
function woodChanged(line, wall) {
  S.forest.n++;
  for (const t of line) markDirty(t % S.W, (t / S.W) | 0);
  terrainChanged();
  const on = new Set(line);
  for (const u of S.bots) {
    if (u.dead || u.inside || u.dropping || u.under || BOTS[u.type].air) continue;
    const at = tIdx(Math.floor(u.x), Math.floor(u.y));
    if (wall && wall.has(at)) {
      const to = nearestTile(at, (v) => walkable(v) && !S.bAt[v]);
      if (to >= 0) moveOff(u, to, 0); else dropPath(u);
    } else if (on.has(at) || (u.path && u.path.slice(u.pi).some((v) => on.has(v)))) dropPath(u);
  }
}

/** The fallen trunk on tile t is cut through there: open ground again, about two tiles wide; over the ravine all of the bridge goes. */
function woodSever(t) {
  const F = S.forest, k = F.log[t], W = S.W;
  if (k === undefined) return;
  const mine = Object.keys(F.log).map(Number).filter((q) => F.log[q] === k), D = wood();
  let go;
  if (S.terrain[t] === T_GROUND) go = mine.filter((q) => S.terrain[q] === T_GROUND); // (a bridge: all of it, and where they got onto it)
  else { const at = woodAlong(k, F.a[k], (t % W) + 0.5, ((t / W) | 0) + 0.5)[0]; go = mine.filter((q) => S.terrain[q] === T_ROCK && Math.abs(woodAlong(k, F.a[k], (q % W) + 0.5, ((q / W) | 0) + 0.5)[0] - at) <= 1.05); }
  let fell = 0;
  for (const q of go) {
    delete F.log[q]; delete F.lcut[q];
    S.terrain[q] = D.ch[q] ? T_CHASM : T_GROUND;
    if (D.ch[q]) for (const u of S.bots.slice()) if (!u.dead && !u.inside && !(BOTS[u.type].air) && tIdx(Math.floor(u.x), Math.floor(u.y)) === q) { killBot(u); fell++; }
    if (D.ch[q] && S.loot) S.loot = S.loot.filter((l) => tIdx(l.x, l.y) !== q); // (what lay on it is gone)
  }
  woodChanged(go, null);
  const x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5;
  addFx('logbreak', x, y, { life: 1, seed: t % 97 });
  sfx('logbreak', x, y);
  if (fell) for (const P of S.players) postMsg(P.id, `The trunk over the ravine broke: ${fell} robot${fell === 1 ? '' : 's'} fell.`, t % W, (t / W) | 0, 'warn');
}
/** Workers cleared tree k's fallen trunk: all of it is gone, and its wood lies there as Stalks. */
function woodGone(k, p, x, y) {
  const F = S.forest, go = Object.keys(F.log).map(Number).filter((q) => F.log[q] === k), D = wood();
  for (const q of go) { delete F.log[q]; delete F.lcut[q]; S.terrain[q] = D.ch[q] ? T_CHASM : T_GROUND; }
  woodChanged(go, null);
  addLoot(Math.floor(x), Math.floor(y), { stalk: FOREST.stalk });
  const P = S.players[p];
  if (P) P.stats.trunksCleared = (P.stats.trunksCleared || 0) + 1;
  sfx('logbreak', x, y);
}

/* ------------------------------------------------------------------ fire */

/** Tree k is set alight, by player `by` (-1: no one). True if it wasn't burning. */
function woodLight(k, by) {
  const F = S.forest, T = F.trees[k];
  if (F.st[k] === 2 || F.bare[k] || F.fire[k]) return false;
  F.fire[k] = Math.max(S.time, 0.01); F.n++;
  if (by >= 0) F.by[k] = by;
  sfx('treefire', T[0], T[1]);
  for (const P of S.players) {
    if (S.time - (P.woodFireT ?? -99) < 30) continue;
    const at = S.bots.some((u) => u.owner === P.id && !u.dead && !u.inside && dist2(u.x, u.y, T[0], T[1]) <= T[2] * T[2]) || S.buildings.some((b) => b.owner === P.id && !b.dead && dist2(b.x + 0.5, b.y + 0.5, T[0], T[1]) <= T[2] * T[2]);
    if (!at) continue;
    P.woodFireT = S.time;
    postMsg(P.id, 'The trees over your robots are on fire. Move the robots out.', T[0], T[1], 'bad');
    if (isMe(P.id)) sfx('alert');
  }
  return true;
}
/** Everything within r tiles of (x, y) that can burn is set alight (napalm, a nuclear missile). */
function woodIgnite(x, y, r, by) { S.forest.trees.forEach(([tx, ty, c], k) => { if (dist2(tx, ty, x, y) <= sq(r + c * 0.7)) woodLight(k, by ?? -1); }); }

/** The fires go on: from tree to tree, over the robots under them, and out. */
function woodFireTick() {
  const F = S.forest;
  let any = false;
  for (let k = 0; k < F.fire.length; k++) {
    if (!F.fire[k]) continue;
    any = true;
    const age = S.time - F.fire[k];
    if (age >= FOREST.spread && S.tick % 10 === k % 10) for (let q = 0; q < F.trees.length; q++) if (q !== k && !F.fire[q] && !F.bare[q] && F.st[q] === 0 && woodTouch(k, q)) woodLight(q, F.by[k]);
    if (age >= FOREST.burn) { F.fire[k] = 0; F.bare[k] = 1; F.n++; }
  }
  if (!any || S.tick % 20 !== 7) return;
  const D = wood(), dt = 20 * SIM_STEP;
  for (const u of S.bots.slice()) {
    if (u.dead || u.inside || u.under || u.dropping || u.owner < 0 || BOTS[u.type].air) continue;
    if (D.hot[tIdx(Math.floor(u.x), Math.floor(u.y))]) damageBot(u, FOREST.heat * dt, undefined, undefined, true);
  }
}

/* ------------------------------------------------------------------ keeping out from under it */

/** Is tile t where a tree is about to fall, or under one that burns? */
function woodDue(t) { const D = wood(); return D.hot[t] > 0 || D.due[t] > 0; }
/** How many times as dear crossing tile t is for that (tileCost): 0 if it isn't. */
function woodCost(t) { const D = wood(); return D.due[t] ? 12 : D.hot[t] ? 3 : 0; }
/** Robots get out from under a tree about to fall, or one that burns, or stop before they walk in where one falls: those with nothing to do, Workers and Haulers, and a rival's whatever they are at. */
function woodClear() {
  const D = wood();
  for (const u of S.bots) {
    if (u.dead || u.inside || u.owner < 0 || BOTS[u.type].rail || BOTS[u.type].air || u.dropping || u.under || u.ferryWait || (u.task && u.task.type === 'flee')) continue;
    const at = tIdx(Math.floor(u.x), Math.floor(u.y)), ahead = woodDue(at) || !u.path ? undefined : u.path.slice(u.pi, u.pi + 3).find((t) => D.due[t]);
    if (!woodDue(at) && ahead === undefined) continue;
    const ai = !!S.players[u.owner].ai, army = isArmy(u);
    if (army && u.task && !ai) continue; // (it has its orders)
    const to = ahead === undefined ? woodOut(u) : at;
    if (to < 0) continue;
    const was = army ? u.task : null;
    if (!army) cancelTask(u);
    u.path = null; u.fight = 0;
    u.task = { type: 'flee', wood: 1, from: ahead === undefined ? at : ahead, to, ...(was ? { was } : {}) };
  }
}
/** The nearest tile robot u can walk to with nothing about to fall on it and no fire over it, or -1. */
function woodOut(u) {
  const s = tIdx(Math.floor(u.x), Math.floor(u.y)), seen = new Set([s]), q = [s];
  for (let h = 0; h < q.length && h < 500; h++) {
    const a = q[h], i = a % S.W, j = (a / S.W) | 0;
    if (a !== s && !S.bAt[a] && !woodDue(a)) return a;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(i + dx, j + dy)) continue;
      const b = tIdx(i + dx, j + dy);
      if (seen.has(b) || !walkable(b) || S.bAt[b] || !canStep(a, b)) continue;
      seen.add(b); q.push(b);
    }
  }
  return -1;
}
/** Robot u on its way out from under the trees (doFlee): it waits outside till it is over, then goes back to what it was at. */
function woodWalk(u, t, dt) {
  u.busy = 0;
  if (!woodDue(t.from)) { u.path = null; u.vel = 0; u.task = t.was && (t.was.type !== 'hold' || !t.was.rally || rallyById(t.was.rally)) ? t.was : null; return; }
  if (!woodDue(tIdx(Math.floor(u.x), Math.floor(u.y)))) { u.path = null; u.vel = 0; u.moved = 0; return; }
  if (woodDue(t.to)) { const to = woodOut(u); if (to >= 0) { t.to = to; u.path = null; } }
  if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt * (wood().due[t.from] ? FOREST.run : 1)) === null) { u.path = null; u.task = t.was || null; }
}

/* ------------------------------------------------------------------ orders */

/** Why tree k can't be cut or burned by player p's Torches ('' if it can). `burn`: to set it alight. */
function woodWhy(k, burn) {
  const F = S.forest;
  if (!(Number.isInteger(k) && k >= 0 && k < F.trees.length)) return 'There is no tree there.';
  if (F.st[k] === 2) return 'That tree is down.';
  if (F.st[k] === 1) return 'That tree is about to fall.';
  if (burn && F.bare[k]) return 'That tree has burned already.';
  if (burn && F.fire[k]) return 'That tree is on fire.';
  return '';
}
/** Player p's Torches among `ids` get job `T` (woodWork), each on its own copy. { n, why } */
function woodSend(p, ids, T, why) {
  if (why) return { n: 0, why };
  const us = orderable(p, ids).filter((u) => BOTS[u.type].flame);
  if (!us.length) return { n: 0, why: 'Only Torches can do that.' };
  for (const u of us) { readyForOrder(u); u.task = { type: 'tideburn', ...T }; }
  return { n: us.length, why: '' };
}
/** Player `by`'s Torches have begun on tree k, to fall the way a: a word to each enemy with a building there. */
function woodWarn(k, a, by) {
  const T = S.forest.trees[k], on = [...woodOn(k, a)].map(getE);
  for (const P of S.players) {
    const b = foes(P.id, by) && on.find((o) => o.owner === P.id);
    if (!b) continue;
    postMsg(P.id, `Enemy Torches are cutting down a tree by your ${BDEFS[b.type].name}. Stop them or it falls on your buildings.`, T[0], T[1], 'bad');
    if (isMe(P.id)) sfx('alert');
  }
}
/** The order Cut Tree: Torches cut tree k, to fall the way `a` (in 64ths of a turn). */
function woodCutOrder(p, ids, k, a) { return woodSend(p, ids, { wood: 'cut', k, a: (((a | 0) % 64) + 64) % 64 }, woodWhy(k)); }
/** The order Burn Tree. */
function woodBurnOrder(p, ids, k) { return woodSend(p, ids, { wood: 'burn', k }, woodWhy(k, true)); }
/** Torches cut through the fallen trunk on tile t. */
function woodGapOrder(p, ids, t) { return woodSend(p, ids, { wood: 'gap', t }, woodLog(t) < 0 ? 'No fallen trunk there.' : ''); }
/** Player p's Mortar Pits among `ids` shell tree k till it falls. { n, why } */
function woodShoot(p, ids, k) {
  let why = woodWhy(k), n = 0;
  if (why) return { n, why };
  const T = S.forest.trees[k];
  for (const id of new Set(ids)) {
    const e = getE(id);
    if (!e || e.dead || e.owner !== p || e.ent !== 'b' || !BDEFS[e.type].mortar) continue;
    const w = woodMortarWhy(e, T[0], T[1]);
    if (w) { why = why || w; continue; }
    clearFocus(e); e.iceT = k; n++;
  }
  return { n, why: n ? '' : why || 'Only Mortar Pits can shoot a tree down.' };
}
/** Why Mortar Pit b can't reach (x, y) ('' if it can). */
function woodMortarWhy(b, x, y) {
  const def = BDEFS[b.type], d = dist(b.x + 0.5, b.y + 0.5, x, y), R = def.range + auraRange(b);
  return !b.built ? 'The Mortar Pit isn\'t built yet.' : d > R ? `Out of range: the Mortar Pit reaches ${Math.round(R * 10) / 10} tiles.` : d < def.minRange ? `Too close: a Mortar Pit can't hit anything within ${def.minRange} tiles.` : '';
}
/** Mortar Pit b, told to shoot a tree down (b.iceT, the tree): it fires at that and nothing else till it falls. True if that is what it does (updateMortar). */
function woodMortar(b, def) {
  const F = S.forest, k = b.iceT, T = F.trees[k];
  if (b.focus || !T || F.st[k] !== 0 || woodMortarWhy(b, T[0], T[1])) { delete b.iceT; return false; }
  const m = def.mortar, cx = b.x + 0.5, cy = b.y + 0.5;
  if (!(b.shells > 0)) {
    if (!((b.stock.ammo || 0) > 0)) { b.status = 'No Ammo for shells: haulers bring it from storage'; b.cd = 1; return true; }
    bump(b.stock, 'ammo', -1); usedGood(b.owner, 'ammo', 1); b.shells = m.shells;
  }
  b.shells--; b.cd = m.reload * auraRate(b); b.aim = datan2(T[1] - cy, T[0] - cx); b.flash = S.time; b.working = true; b.status = 'Shooting a tree down';
  S.missiles.push({ owner: b.owner, from: b.id, shell: true, t: 0, dur: m.flight, x0: cx, y0: cy, x1: T[0] + (cx - T[0]) * 0.02, y1: T[1] + (cy - T[1]) * 0.02 });
  addFx('muzzle', cx + dcos(b.aim) * 0.2, cy + dsin(b.aim) * 0.2 - 0.35, { a: -Math.PI / 2, color: '#ffd27a', life: 0.12, big: true });
  sfx('thump', cx, cy);
  return true;
}
/** Player p's Workers clear the fallen trunk on tile t: the ones among `ids`, or else the nearest free one. { n, why } */
function woodClearOrder(p, t) {
  const k = woodLog(t);
  if (k < 0) return { n: 0, why: 'No fallen trunk there.' };
  if (S.bots.some((u) => !u.dead && u.owner === p && u.task && u.task.type === 'logclear' && u.task.k === k)) return { n: 0, why: 'A Worker is on its way to clear that trunk.' };
  let best = null, bd = Infinity, to = -1;
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || u.type !== 'worker' || (u.task && u.task.type !== 'home') || mustRecharge(u)) continue;
    const at = u.inside ? getE(u.inside) : null, x = at ? at.x + 0.5 : u.x, y = at ? at.y + 0.5 : u.y, d = dist2(x, y, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5);
    if (d >= bd) continue;
    const b = woodBeside(k, x, y, t);
    if (b >= 0) { bd = d; best = u; to = b; }
  }
  if (!best) return { n: 0, why: 'No free Worker can reach that trunk now.' };
  if (best.task) cancelTask(best);
  best.path = null; best.task = { type: 'logclear', k, t, to, prog: 0 };
  return { n: 1, why: '' };
}
/** The open tile beside tree k's fallen trunk nearest tile t that a robot at (x, y) can walk to, or -1. */
function woodBeside(k, x, y, t) {
  const F = S.forest, z = S.zone[tIdx(Math.floor(x), Math.floor(y))];
  let best = -1, bd = Infinity;
  for (const s in F.log) {
    if (F.log[s] !== k) continue;
    const i = s % S.W, j = (s / S.W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inMap(i + dx, j + dy)) continue;
      const q = tIdx(i + dx, j + dy), d = dist2(i + dx, j + dy, t % S.W, (t / S.W) | 0) + 0.02 * dist(i + dx, j + dy, x, y);
      if (d < bd && walkable(q) && !S.bAt[q] && F.log[q] === undefined && S.zone[q] === z) { bd = d; best = q; }
    }
  }
  return best;
}
/** A Worker clearing a fallen trunk (updateWorker, task logclear): it walks up to it, saws, and leaves the wood. */
function woodClearWork(u, t, dt) {
  const F = S.forest;
  if (!S.forest || !Object.values(F.log).includes(t.k)) { cancelTask(u); return; }
  const x = (t.to % S.W) + 0.5, y = ((t.to / S.W) | 0) + 0.5;
  if (dist2(u.x, u.y, x, y) > 0.3) { if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) === null) cancelTask(u); return; }
  if (mustRecharge(u)) { cancelTask(u); return; }
  u.busy = 1; u.path = null; u.vel = 0;
  t.prog += dt * S.players[u.owner].mult * batFactor(u);
  if (S.tick % 12 === u.id % 12) addFx('dust', x, y, { r: 0.25 });
  if (t.prog < FOREST.clearT) return;
  cancelTask(u); u.idleT = 0;
  woodGone(t.k, u.owner, x, y);
}

/** Where a Torch at (x, y) stands to work on tree k: an open tile round its trunk, out of the way it falls (`a`, if given), or -1. */
function woodStand(k, x, y, a) {
  const T = S.forest.trees[k], z = S.zone[tIdx(Math.floor(x), Math.floor(y))];
  let best = -1, bd = Infinity;
  for (let j = T[1] - 2; j <= T[1] + 1; j++) for (let i = T[0] - 2; i <= T[0] + 1; i++) {
    if (!inMap(i, j) || (i > T[0] - 2 && i < T[0] + 1 && j > T[1] - 2 && j < T[1] + 1)) continue;
    const t = tIdx(i, j);
    if (!walkable(t) || S.bAt[t] || S.zone[t] !== z) continue;
    const d = dist2(i + 0.5, j + 0.5, x, y) + (a !== undefined && woodUnder(k, a, i + 0.5, j + 0.5) ? 40 : 0);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
/** A Torch at work on a tree or a fallen trunk (doTideBurn, task.wood): it walks up, burns away at it, and goes on till it is done. Out of fire, it refills and comes back. */
function woodWork(u, t, dt) {
  const F = S.forest, over = () => { u.task = null; u.path = null; tideBurnDone(u); };
  const k = t.wood === 'gap' ? woodLog(t.t) : t.k;
  if (k < 0 || (t.wood === 'gap' ? false : F.st[k] !== 0) || (t.wood === 'burn' && (F.fire[k] || F.bare[k]))) { over(); return; }
  const T = F.trees[k], x = t.wood === 'gap' ? (t.t % S.W) + 0.5 : T[0], y = t.wood === 'gap' ? ((t.t / S.W) | 0) + 0.5 : T[1], a = t.a === undefined ? undefined : t.a * Math.PI / 32;
  if (!((u.gel ?? botTank(u.type, u.owner).cap) > 0.05)) { u.resume = t; u.task = null; t.on = 0; const f = fuelPoint(u); if (f) u.task = { type: 'refill', bld: f.id }; else u.resume = null; return; }
  if (t.to === undefined || !walkable(t.to) || S.bAt[t.to]) {
    t.to = t.wood === 'gap' ? woodBeside(k, u.x, u.y, t.t) : woodStand(k, u.x, u.y, a);
    u.path = null;
    if (t.to < 0) { over(); return; }
  }
  if (!t.on) {
    if (dist2(u.x, u.y, (t.to % S.W) + 0.5, ((t.to / S.W) | 0) + 0.5) > 0.45) { if (travel(u, t.to % S.W, (t.to / S.W) | 0, dt) === null) over(); return; }
    t.on = 1; u.cd = 0;
  } else if (dist2(u.x, u.y, (t.to % S.W) + 0.5, ((t.to / S.W) | 0) + 0.5) > 1.2) { t.on = 0; return; } // (pushed off)
  u.path = null; u.vel = 0;
  u.gel = Math.max(0, (u.gel ?? botTank(u.type, u.owner).cap) - dt * FOREST.fuel);
  if (u.cd <= 0) {
    u.cd = TORCH.tick;
    const d = dist(u.x, u.y, x, y), ang = datan2(y - u.y, x - u.x), ca = dcos(ang), sa = dsin(ang);
    u.face = ang; u.flameT = S.time;
    addFx('flame', u.x + ca * 0.42, u.y + sa * 0.42, { a: ang, len: Math.max(0.5, d - (t.wood === 'gap' ? 0.2 : 0.7)), life: 0.34, seed: S.tick + u.id * 7, owner: u.owner });
    if (S.time - (u.flSnd || 0) > 0.55) { u.flSnd = S.time; sfx('flame', u.x, u.y); }
  }
  if (t.wood === 'gap') { F.lcut[t.t] = (F.lcut[t.t] || 0) + dt; if (F.lcut[t.t] >= FOREST.gapT - 1e-6) woodSever(t.t); return; }
  if (t.wood === 'burn') { t.heat = (t.heat || 0) + dt; if (t.heat >= FOREST.light) { woodLight(k, u.owner); over(); } return; }
  const was = F.cut[k];
  F.cut[k] += dt * (F.bare[k] ? 2 : 1);
  if (was < 2 && F.cut[k] >= 2) woodWarn(k, a, u.owner);
  if (F.cut[k] >= FOREST.cut - 1e-6) woodFell(k, a, u.owner);
}

/* ------------------------------------------------------------------ each tick; the check of a multiplayer game, and of a save */

/** Each tick (simStep). */
function forestTick() {
  const F = S.forest;
  for (let k = 0; k < F.st.length; k++) if (F.st[k] === 1 && S.time >= F.t[k]) woodFall(k);
  woodFireTick();
  if (S.tick % 5 === 2 && (F.st.includes(1) || F.fire.some((v) => v > 0))) woodClear();
  woodHideTick();
  woodCapsTick();
}
/** The forest, for hashState. */
function forestHash(int, num) {
  const F = S.forest;
  int(-108); int(F.n); int(F.falls);
  for (let k = 0; k < F.st.length; k++) if (F.st[k] || F.bare[k] || F.fire[k] || F.cut[k] || F.hp[k] !== FOREST.hp) { int(k); int(F.st[k]); int(F.bare[k]); num(F.fire[k]); num(F.cut[k]); num(F.hp[k]); num(F.t[k]); num(F.a[k]); int(F.by[k]); num(F.lhp[k]); }
  for (const t in F.log) { int(+t); int(F.log[t]); }
  for (const t in F.lcut) { int(+t); num(F.lcut[t]); }
  for (let q = 0; q < F.lit.length; q++) if (F.lit[q] > S.time) { int(q); num(F.lit[q]); }
  for (const u of S.bots) if (!u.dead && u.khT !== undefined) { int(u.id); int(u.kh); num(u.khT); }
  for (const b of S.buildings) if (!b.dead && b.khT !== undefined) { int(b.id); int(b.kh); num(b.khT); }
  for (const b of S.buildings) if (!b.dead && b.iceT !== undefined) { int(b.id); int(b.iceT); }
  woodAiHash(int, num); // (the rivals: js/forest-ai.js)
}
/** A save's forest (deserializeGame): it is whole, and only on its own map. */
function forestCheckSave(o, bad) {
  const F = o.forest, on = !!(SHAPE_PRESETS[(o.settings && o.settings.shape) || 0] || {}).forest, N = o.W * o.H;
  if (!on) { if (F != null) bad(); return; }
  const int = (v, a, z) => Number.isInteger(v) && v >= a && v <= z, num = (v, a, z) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= z;
  if (!F || typeof F !== 'object' || F.v !== FOREST.ver || !Array.isArray(F.trees) || F.trees.length > 1000) bad();
  const n = F.trees.length, all = (l, f) => Array.isArray(l) && l.length === n && l.every(f), tiles = (l) => Array.isArray(l) && l.length <= N && l.every((t) => int(t, 0, N - 1));
  if (!F.trees.every((T) => Array.isArray(T) && T.length === 4 && int(T[0], 2, o.W - 2) && int(T[1], 2, o.H - 2) && num(T[2], 1, 9) && int(T[3], 0, 9999))) bad();
  if (!tiles(F.ch) || !tiles(F.caps) || !Array.isArray(F.lit) || F.lit.length !== F.caps.length || !F.lit.every((v) => num(v, 0, 1e9)) || !Array.isArray(F.glades) || F.glades.length > 99 || !F.glades.every((g) => Array.isArray(g) && g.length === 3 && g.every((v) => num(v, -99, 9999)))) bad();
  if (!all(F.st, (v) => int(v, 0, 2)) || !all(F.bare, (v) => int(v, 0, 1)) || !all(F.hp, (v) => num(v, -1e4, FOREST.hp)) || !all(F.lhp, (v) => num(v, -1e4, 999)) || !all(F.cut, (v) => num(v, 0, 999)) || !all(F.t, (v) => num(v, 0, 1e9)) || !all(F.a, (v) => num(v, -7, 7)) || !all(F.by, (v) => int(v, -1, o.players.length - 1)) || !all(F.fire, (v) => num(v, 0, 1e9))) bad();
  if (!int(F.n, 0, 1e7) || !int(F.falls, 0, 1e6)) bad();
  const on1 = (m, f) => m && typeof m === 'object' && !Array.isArray(m) && Object.entries(m).every(([t, v]) => /^\d+$/.test(t) && +t < N && f(v));
  if (!on1(F.log, (v) => int(v, 0, n - 1)) || !on1(F.lcut, (v) => num(v, 0, 999))) bad();
  for (const u of o.bots || []) for (const T of u ? [u.task, u.resume, u.task && u.task.was] : []) {
    if (!T) continue;
    if (T.type === 'tideburn' && T.wood !== undefined && (!['cut', 'burn', 'gap'].includes(T.wood) || (T.wood === 'gap' ? !int(T.t, 0, N - 1) : !int(T.k, 0, n - 1)) || (T.a !== undefined && !int(T.a, 0, 63)) || (T.to !== undefined && !int(T.to, -1, N - 1)))) bad();
    if (T.type === 'flee' && T.wood !== undefined && (!int(T.from, 0, N - 1) || !int(T.to, 0, N - 1))) bad();
    if (T.type === 'logclear' && (!int(T.k, 0, n - 1) || !int(T.t, 0, N - 1) || !int(T.to, 0, N - 1) || !num(T.prog, 0, 999))) bad();
  }
  for (const e of [...(o.bots || []), ...(o.buildings || [])]) if (e && (e.kh !== undefined || e.khT !== undefined) && ((e.kh !== 0 && e.kh !== 1) || !Number.isFinite(e.khT))) bad();
  for (const b of o.buildings || []) if (b && b.iceT !== undefined && !int(b.iceT, 0, n - 1)) bad();
  woodAiCheckSave(o, bad); // (the rivals: js/forest-ai.js)
}

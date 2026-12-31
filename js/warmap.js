'use strict';
/*
 * The orders drawn on the map (the owner, Dec 23 2026: "clearly and distinctly shown drawn on the map, sort of like
 * Hearts of Iron IV, where I can see visibly what a commander's orders are"): every commander's order as a battle plan
 * laid on the ground, in its army's colour. Your own armies' only, and never in photo mode or a clean view (R.clean).
 *
 *  - Where an army stands or holds: one bold front line from end to end, teeth toward the enemy, a band on its own side.
 *    It follows the ground (g.ord.fit, js/sim.js cmdFit) as one smooth curve (wmFront): solid where it is open, quiet dots
 *    in the same curve where water, lava or a cliff closes it by itself, a bead on it at each way through (with the robots
 *    it has there, zoomed in; red when nobody is). Buildings do not cut it: it shows through over them (wmDrawOver).
 *  - Where it is going: a broad tapering arrow along the way it will really take, on ground robots can walk, its head at the
 *    target, which is marked. While the army gathers it starts at the edge of the army's ring; then its tail follows the army.
 *    "Push to a line": the front it stands on, the line to reach (paler, long dashes), and from the one to the other an arrow
 *    down each real way (wmBetween), which touches neither. All the lines lie over all the arrows (wmDrawOrder's two passes).
 *  - Labels stand where there is room: off their own arrow, line and robots, off each other and off the panels, with a thin
 *    leader line when that is far off (wmPlaceAll). In the command view (Tab, or zoomed far out) small banners do the same.
 *  - Harass: the ground it raids hatched, a slim dashed arrow for each pack. Territories: outlined and numbered in order.
 *  - Outline only: planned (it gathers, mends or waits for more). Filled: under way. Grey, pointing home: falling back.
 *  - Moving means "going now": while the army is on its way or fighting, bright chevrons run toward the head, the edge
 *    glows about once a second, and the line flares where it meets the enemy. They rest when it stops, when the game is
 *    paused, on Graphics: Saver, and where the device asks for less motion (LESS_MOTION).
 *
 * Display only: it reads the game and never changes it, and nothing here is asked for by the simulation.
 *
 * What it costs: the shapes are made once, in tiles (Path2D), and drawn through the map's own scale; they are made again
 * only when the order, the zoom step (WARMAP.zq to a doubling) or a front changes, an arrow's body also as its tail
 * follows the army. What the armies are doing is looked at WARMAP.look times a second (wmLook). render() calls
 * warmapGround (under the buildings and robots) and warmapTop (the lines over the buildings, and the labels, over everything),
 * its drawCommandView becomes wmBanners while orders are shown; the minimap calls warmapMini.
 */
const WARMAP = {
  look: 5, zq: 3, step: 0.5,
  size: [5, 15, 32],                     // (a defense up to this strong, in Warbots, is light, medium, strong)
  wide: [1.3, 2.05], minW: 15,           // (an arrow's width in tiles, by how many robots; and in pixels at least, zoomed out)
  chev: 1.5, run: 1.9, beat: 0.9,        // (chevrons: tiles apart, tiles a second; the pulse, times a second)
  plan: [0.08, 5, 3, 0.25, 10],          // (the way under the mouse: wmPlan; one being drawn: wmPathNow)
  tooth: 1.15, stray: 0.85, near: 4.5,   // (a front line's teeth: tiles apart; how far smoothing may take it off its ground; how near it a foe makes it flare)
  grey: '#b9c3cf', mark: '#ff5a4a',
  key: 'botfall.orders',
};
const WM = { on: true, of: null, g: new Map(), t: 0, lookAt: -1, lastS: -1, col: new Map(), txt: new Map(), glow: new Map(), own: new Map(), ui: [], uiAt: -9, pick: null, me: [0, 0], lev: 0, ms: 0, foes: [], on2: [], tab: null, tabC: 0, tabR: 0, put: [], ban: new Map() };
try { WM.on = localStorage.getItem(WARMAP.key) !== '0'; } catch (e) { /* storage unavailable */ }

/** Show or hide every order on the map (Shift+Q; the minimap's ORDERS tag). */
function warmapToggle(on) {
  WM.on = on === undefined ? !WM.on : !!on;
  try { localStorage.setItem(WARMAP.key, WM.on ? '1' : '0'); } catch (e) { /* storage unavailable */ }
  warmapTag();
  if (typeof toast === 'function' && UI.inGame) toast(WM.on ? 'Your armies\' orders are shown on the map.' : 'Orders on the map hidden. Shift+Q shows them again.', 'info');
}
/** The minimap's ORDERS tag: there while you have a commander, lit while the orders show. */
function warmapTag() {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('mm-orders'); if (!el) return;
  const can = typeof UI !== 'undefined' && UI.inGame && !UI.watch && !!S && !!S.agroups && agList(ME).some((g) => cmdOn(g));
  el.hidden = !can;
  el.classList.toggle('on', WM.on); el.setAttribute('aria-pressed', WM.on ? 'true' : 'false');
  if (!el.onclick) el.onclick = (e) => { e.stopPropagation(); if (typeof sfx === 'function') sfx('click'); warmapToggle(); };
}

/** Are orders drawn at all now? */
function wmShown() { return typeof UI !== 'undefined' && UI.inGame && !!S && !R.clean && !UI.watch; }
/** Does the picture hold still (asked for less motion, or Graphics: Saver)? */
function wmStill() { return (typeof LESS_MOTION !== 'undefined' && !!LESS_MOTION && LESS_MOTION.matches) || (typeof gfxStep === 'function' && gfxStep() === 'saver'); }

/** The levels in view: the surface [0]; below ground the caves [1], and with them the great cavern under them [1, 2], once you know it: they are one picture (js/deep-look.js). */
function wmLevels() { return !S.ug || !ugOn() ? [0] : typeof dlOn === 'function' && dlOn() ? [1, 2] : [1]; }
/** The one the middle of the screen is on. */
function wmHere() { return !S.ug || !ugOn() ? 0 : typeof dlAt === 'function' && dlAt() ? 2 : 1; }

/* ------------------------------------------------------------------ colours */

/** An army colour's shades: c itself, hi (toward white), rgb. */
function wmCol(hex) {
  let c = WM.col.get(hex);
  if (!c) {
    const q = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)), mix = (k, w) => q.map((v) => Math.round(v + (w - v) * k)).join(',');
    const bed = clamp((Math.min(...q) / 255 - 0.4) / 0.6, 0, 1); // (how near white it is: 0 for most, 0.4 for the lilac, 0.9 for the white: that much darker its bed and its edges, or it is lost on snow)
    c = { bed, c: hex, rgb: q.join(','), hi: `rgb(${mix(0.72, 255)})`, pale: `rgb(${mix(0.3, 255)})`, dark: `rgb(${mix(0.55, 0)})` };
    WM.col.set(hex, c);
  }
  return c;
}
/** A soft round glow in colour hex, for flares (added light). */
function wmGlow(hex) {
  let c = WM.glow.get(hex);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d'), k = g.createRadialGradient(48, 48, 0, 48, 48, 48), q = wmCol(hex).rgb;
    k.addColorStop(0, 'rgba(255,250,235,0.95)'); k.addColorStop(0.18, `rgba(${q},0.75)`); k.addColorStop(0.5, `rgba(${q},0.22)`); k.addColorStop(1, `rgba(${q},0)`);
    g.fillStyle = k; g.fillRect(0, 0, 96, 96);
    WM.glow.set(hex, c);
  }
  return c;
}

/* ------------------------------------------------------------------ ways over the ground */

const WMP = { n: 0, gen: 0, cost: null, from: null, seen: null, done: null };
/**
 * The tiles of a way on foot from tile (ax, ay) to (bx, by), as the ground lies (buildings are passed by, cliffs, water
 * and crags gone round), or null. A search of its own, with its own memory: the game's (findPath) is the simulation's.
 * `under`: down into a cave and up again too, by the openings and tunnels there are (cmdWays).
 */
function wmFoot(ax, ay, bx, by, under = !ugSame(ay, by), most = 9000) {
  const W = S.W, H = mapRows(), N = W * H, L = under ? cmdWays().l : null, fy = ugFlat(by);
  if (!inMap(ax, ay) || !inMap(bx, by)) return null;
  const a = ay * W + ax, b = by * W + bx;
  if (a === b) return [[ax, ay]];
  if (WMP.n !== N) { WMP.n = N; WMP.gen = 0; WMP.cost = new Float32Array(N); WMP.from = new Int32Array(N); WMP.seen = new Int32Array(N); WMP.done = new Int32Array(N); }
  const G = ++WMP.gen, { cost, from, seen, done } = WMP, hk = [], hv = [];
  const push = (v, k) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; } return v; };
  const oct = (dx, dy) => Math.max(dx, dy) + 0.414 * Math.min(dx, dy), gd = ugTier(by) === 2, tops = L && (gd || ugTier(ay) === 2) ? ucWays().map((T) => { const p = T.p[gd ? 0 : 1], q = T.p[gd ? 1 : 0]; return [p % W, ugPlanY((p / W) | 0), tunLen(T) + oct(Math.abs((q % W) - bx), Math.abs(ugPlanY((q / W) | 0) - ugPlanY(by)))]; }) : null; // (to the great cavern, or out of it: by one of its ways down)
  const h = (t) => {
    const x = t % W, y = (t / W) | 0;
    if (tops && (ugTier(y) === 2) !== gd) { let m = Infinity; for (const e of tops) m = Math.min(m, oct(Math.abs(x - e[0]), Math.abs(ugPlanY(y) - e[1])) + e[2]); return m; }
    return oct(Math.abs(x - bx), Math.abs((L && !gd ? ugFlat(y) : y) - (L && !gd ? fy : by)));
  };
  const open = (t) => t === a || t === b || walkable(t);
  cost[a] = 0; seen[a] = G; from[a] = -1; push(a, h(a));
  let n = 0;
  while (hk.length && n++ < most) {
    const t = pop(); if (done[t] === G) continue; done[t] = G;
    if (t === b) { const out = []; for (let q = b; q >= 0; q = from[q]) out.push([q % W, (q / W) | 0]); return out.reverse(); }
    const x = t % W, y = (t / W) | 0, to = L && L.get(t);
    if (to && done[to[0]] !== G) { const u = to[0], c = cost[t] + to[1] / 5; if (seen[u] !== G || cost[u] > c) { seen[u] = G; cost[u] = c; from[u] = t; push(u, c + h(u)); } }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const i = x + di, j = y + dj; if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const u = j * W + i; if (done[u] === G || !open(u)) continue;
      if (di && dj) { const p = y * W + i, q = j * W + x; if (!walkable(p) || !walkable(q) || !canStep(t, p) || !canStep(p, u) || !canStep(t, q) || !canStep(q, u)) continue; } else if (!canStep(t, u)) continue;
      const c = cost[t] + (di && dj ? 1.414 : 1) * (S.bAt[u] && u !== b ? 3 : 1);
      if (seen[u] === G && cost[u] <= c) continue;
      seen[u] = G; cost[u] = c; from[u] = t; push(u, c + h(u));
    }
  }
  return null;
}
/** The points of a way through tiles `via`, filled in along the ground where two are far apart, in the middles of tiles. */
function wmVia(via) {
  const out = [];
  for (let k = 0; k < via.length; k++) {
    const p = via[k], q = via[k - 1];
    if (q && Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) > 1.6) { const e = [q[0], q[1], p[0], p[1]].map(Math.floor), f = wmFoot(...e) || (S.ug && ugSame(e[1], e[3]) ? wmFoot(...e, true) : null); if (f) for (const t of f.slice(1, -1)) out.push([t[0] + 0.5, t[1] + 0.5]); }
    out.push([p[0] + 0.5, p[1] + 0.5]);
  }
  return out;
}
/** Points (tiles, x and y) smoothed into a curve that keeps to ground robots walk on (`free`: wherever it goes), its ends where they were. */
function wmSmooth(P, times, free) {
  let a = P.map((p) => [p[0], p[1]]);
  const ok = (x, y) => { const i = Math.floor(x), j = Math.floor(y); return inMap(i, j) && walkable(j * S.W + i); };
  for (let k = 0; k < times; k++) {
    const b = a.map((p) => [p[0], p[1]]);
    for (let i = 1; i < a.length - 1; i++) {
      const x = (a[i - 1][0] + a[i][0] * 2 + a[i + 1][0]) / 4, y = (a[i - 1][1] + a[i][1] * 2 + a[i + 1][1]) / 4;
      if (free || ok(x, y) || !ok(a[i][0], a[i][1])) { b[i][0] = x; b[i][1] = y; }
    }
    a = b;
  }
  return a;
}
/** How far (x, y) is from ground nobody walks on: tiles, `far` at most. */
function wmRoomAt(x, y, far = 1.6) {
  let b = far * far; const i0 = Math.floor(x - far), i1 = Math.floor(x + far), j0 = Math.floor(y - far), j1 = Math.floor(y + far);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (inMap(i, j) && walkable(j * S.W + i)) continue;
    const dx = Math.max(i - x, 0, x - i - 1), dy = Math.max(j - y, 0, y - j - 1), d = dx * dx + dy * dy; if (d < b) b = d;
  }
  return Math.sqrt(b);
}
/** A way made broad enough for an arrow: its points (tiles) a tile apart, rounded, and held off lava, water and crags where there is room beside them. */
function wmEase(P, times = 16) {
  const C = wmCurve(P), R0 = 1.5; let a = []; for (let k = 0; k < C.n - 1; k += 2) a.push([C.x[k], C.y[k]]); a.push([C.x[C.n - 1], C.y[C.n - 1]]);
  const ok = (x, y) => { const i = Math.floor(x), j = Math.floor(y); return inMap(i, j) && walkable(j * S.W + i); };
  for (let t = 0; t < times; t++) {
    const b = a.map((p) => [p[0], p[1]]);
    for (let i = 1; i < a.length - 1; i++) {
      let x = (a[i - 1][0] + a[i][0] * 2 + a[i + 1][0]) / 4, y = (a[i - 1][1] + a[i][1] * 2 + a[i + 1][1]) / 4, px = 0, py = 0;
      const i0 = Math.floor(x), j0 = Math.floor(y);
      for (let v = j0 - 1; v <= j0 + 1; v++) for (let u = i0 - 1; u <= i0 + 1; u++) {
        if (inMap(u, v) && walkable(v * S.W + u)) continue;
        const dx = x - clamp(x, u, u + 1), dy = y - clamp(y, v, v + 1), d = Math.hypot(dx, dy); if (d >= R0 || d < 1e-6) continue;
        px += (dx / d) * (R0 - d); py += (dy / d) * (R0 - d);
      }
      const l = Math.hypot(px, py), k = l > 0.35 ? 0.35 / l : 1; x += px * k * 0.6; y += py * k * 0.6;
      if (ok(x, y) || !ok(a[i][0], a[i][1])) { b[i][0] = x; b[i][1] = y; }
    }
    a = b;
  }
  return a;
}
/** A curve through points P, a point every WARMAP.step tiles: { n, x, y, tx, ty (which way it runs there), len }. */
function wmCurve(P) {
  const st = WARMAP.step, x = [P[0][0]], y = [P[0][1]];
  let left = st, all = 0;
  for (let k = 1; k < P.length; k++) {
    let [ax, ay] = P[k - 1]; const [bx, by] = P[k]; let d = Math.hypot(bx - ax, by - ay); all += d;
    while (d >= left) { const f = left / d; ax += (bx - ax) * f; ay += (by - ay) * f; x.push(ax); y.push(ay); d -= left; left = st; }
    left -= d;
  }
  const L = P[P.length - 1]; if (Math.hypot(L[0] - x[x.length - 1], L[1] - y[y.length - 1]) > st * 0.3 || x.length < 2) { x.push(L[0]); y.push(L[1]); } else { x[x.length - 1] = L[0]; y[y.length - 1] = L[1]; }
  const n = x.length, tx = new Array(n), ty = new Array(n);
  for (let k = 0; k < n; k++) { const a = Math.max(0, k - 2), b = Math.min(n - 1, k + 2), dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy) || 1; tx[k] = dx / d; ty[k] = dy / d; }
  return { n, x, y, tx, ty, len: all };
}
/** The point s tiles along curve C: [x, y, tx, ty]. */
function wmAt(C, s) {
  const f = clamp(s / WARMAP.step, 0, C.n - 1), k = Math.min(C.n - 2, Math.floor(f)), q = f - k, m = (a) => a[k] + (a[k + 1] - a[k]) * q;
  if (C.n < 2) return [C.x[0], C.y[0], 1, 0];
  return [m(C.x), m(C.y), m(C.tx), m(C.ty)];
}
/** How far along curve C the point nearest (x, y) is, not before s0 - slack; and its distance. */
function wmOn(C, x, y, s0 = -1, slack = 6) {
  let b = 0, bd = Infinity;
  for (let k = s0 < 0 ? 0 : Math.max(0, Math.floor((s0 - slack) / WARMAP.step)); k < C.n; k++) { const d = (C.x[k] - x) * (C.x[k] - x) + (C.y[k] - y) * (C.y[k] - y); if (d < bd) { bd = d; b = k; } }
  return [Math.min(b * WARMAP.step, C.len), Math.sqrt(bd)];
}
function wmBox(b, x, y, m = 0) { if (x - m < b[0]) b[0] = x - m; if (y - m < b[1]) b[1] = y - m; if (x + m > b[2]) b[2] = x + m; if (y + m > b[3]) b[3] = y + m; }
function wmBoxOf(C, m) { const b = [1e9, 1e9, -1e9, -1e9]; for (let k = 0; k < C.n; k++) wmBox(b, C.x[k], C.y[k], m); return b; }

/* ------------------------------------------------------------------ the shapes (in tiles) */

/** A smooth line through the points of side `a` of a shape, on path p. */
function wmTrace(p, a, on) {
  if (!a.length) return;
  if (on) p.lineTo(a[0][0], a[0][1]); else p.moveTo(a[0][0], a[0][1]);
  for (let k = 1; k < a.length - 1; k++) p.quadraticCurveTo(a[k][0], a[k][1], (a[k][0] + a[k + 1][0]) / 2, (a[k][1] + a[k + 1][1]) / 2);
  if (a.length > 1) p.lineTo(a[a.length - 1][0], a[a.length - 1][1]);
}
/** Where segment ab crosses segment cd, or null. */
function wmCross(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], qx = d[0] - c[0], qy = d[1] - c[1], k = rx * qy - ry * qx; if (Math.abs(k) < 1e-9) return null;
  const t = ((c[0] - a[0]) * qy - (c[1] - a[1]) * qx) / k, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / k;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + rx * t, a[1] + ry * t] : null;
}
/** How far (x, y) is in front of line F (wmFront), toward the enemy: tiles, less than 0 behind it; and how near it is. */
function wmAhead(F, x, y) { const [s, d] = wmOn(F.C, x, y), q = wmAt(F.C, s); return [((x - q[0]) * -q[3] + (y - q[1]) * q[2]) * F.side, d]; }
/**
 * The stretch of way C between line F (null: from its start) and line D, reaching `back` tiles behind F so that an arrow's tail can lie along it: a curve;
 * null when they are too close for an arrow between them.
 */
function wmBetween(C, F, D, back) {
  let a = 0, b = C.n - 1, near = Infinity;
  if (F) { let was = -1, hit = -1, by = 0; for (let k = 0; k < C.n; k++) { const [f, d] = wmAhead(F, C.x[k], C.y[k]); if (k && was <= 0 && f > 0 && d < 1.2) hit = k; if (d < near) { near = d; by = k; } was = f; } a = hit >= 0 ? hit : near < 4 ? by : 0; }
  if (D) { let by = b; near = Infinity; for (let k = a + 1; k < C.n; k++) { const [f, d] = wmAhead(D, C.x[k], C.y[k]); if (d < 1 && f > -0.1) { by = k; break; } if (d < near - 0.05) { near = d; by = k; } } b = by; }
  if ((b - a) * WARMAP.step < 2.6) return null;
  const P = []; for (let k = Math.max(0, a - Math.round(back / WARMAP.step)); k <= b; k++) P.push([C.x[k], C.y[k]]);
  if (D) { const e = P[P.length - 1], [s, d] = wmOn(D.C, e[0], e[1]), q = wmAt(D.C, s); if (d > 0.4 && d < 5 && wmAhead(D, e[0], e[1])[0] < 0) P.push([q[0], q[1]]); } // (a way that ends short of the line goes on to it)
  return wmCurve(P);
}
/**
 * The broad arrow along curve C from s0 to its end, `w` tiles wide: { body, w, s0, K (the curve it lies along: C, but straight where it runs into the
 * head, so that its two barbs are always alike), head (where on K the head begins), L (K's length), hw(s) (half its width there), t0 (where on K its tail is) }.
 * Widest at its tail, tapering to the neck, then the barbed head. o: { off: it branches off another, so it starts slim; from: a line (wmFront) its tail lies
 * along, clear of the teeth; ring: [x, y, r] its tail lies round; to: a line its head stops short of; gap: how far it keeps off both }.
 */
function wmArrow(C, s0, w, o = {}) {
  // (its head stops a little shorter, or is a little smaller, till both barbs are clear of the shaft and of the line ahead)
  let best = null; const g0 = o.to ? o.gap : 0;
  for (const short of [0, 0.4, 0.8, 1.3, 2, 2.8]) {
    if (short && C.len - s0 < short + g0 + 3) break;
    for (const size of [1, 0.82, 0.66]) { const q = wmArrowAt(C, s0, w, o, size, short + g0); if (q.good === 2) return q; if (!best || q.good > best.good) best = q; }
  }
  return best;
}
function wmArrowAt(C, s0, w, o, size, short) {
  const st = WARMAP.step, L0 = C.len - short, len = Math.max(0.6, L0 - s0), W = Math.min(w, len * 0.5), hd = Math.min(W * 1.32, len * 0.5) * size, off = o.off, p = new Path2D();
  // The curve it lies along: straight for the head and a little before it, the corner there rounded.
  const run = Math.min(hd * 2, len * 0.85), J = wmAt(C, L0 - run), E = wmAt(C, L0), ch = Math.hypot(E[0] - J[0], E[1] - J[1]) || 0.01, ux = (E[0] - J[0]) / ch, uy = (E[1] - J[1]) / ch, P = []; for (let s = s0; s < L0 - run - 0.1; s += st) { const q = wmAt(C, s); P.push([q[0], q[1]]); }
  const n = Math.max(2, Math.ceil(ch / st)), at0 = P.length; for (let k = 0; k <= n; k++) P.push([J[0] + ((E[0] - J[0]) * k) / n, J[1] + ((E[1] - J[1]) * k) / n]);
  const hold = P.length - 1 - Math.ceil((hd * 1.3) / (ch / n)), first = Math.max(1, at0 - Math.ceil(hd / st) - 2);
  for (let t = 0; t < 10; t++) for (let k = first; k < hold; k++) { P[k][0] = (P[k - 1][0] + P[k][0] * 2 + P[k + 1][0]) / 4; P[k][1] = (P[k - 1][1] + P[k][1] * 2 + P[k + 1][1]) / 4; }
  const K = wmCurve(P), L = K.len, sh = L - hd;
  // (narrower where the ground is, but never thin)
  const rm = C.room, base = (s) => { const k = clamp(s / Math.max(0.1, sh), 0, 1); return (W / 2) * (off ? 0.86 - 0.14 * k : 1.1 - 0.38 * k); };
  const hw = (s) => { const b = base(s); if (!rm || off) return b; const k = clamp(Math.round((s0 + s) / st), 0, rm.length - 1); return Math.min(b, Math.max(b * 0.55, rm[k])); };
  let l = [], r = [];
  for (let s = 0; ; s = Math.min(sh, s + st)) {
    const [x, y, tx, ty] = wmAt(K, s), h = hw(s);
    const a = [x - ty * h, y + tx * h], b = [x + ty * h, y - tx * h], k = Math.round(s / st), m = Math.ceil((h * 3.2) / st);
    // (on the inside of a bend the edge would fold back on itself: points nearer the way than the edge should be are left out)
    const fits = (q) => { for (let i = Math.max(0, k - m); i <= Math.min(K.n - 1, k + m); i++) if ((K.x[i] - q[0]) * (K.x[i] - q[0]) + (K.y[i] - q[1]) * (K.y[i] - q[1]) < h * h * 0.93) return false; return true; };
    if (fits(a)) l.push(a); if (fits(b)) r.push(b);
    if (s >= sh - 1e-6) break;
  }
  // Its tail: along the line it sets off from, or round the ring it gathers in; clear of both.
  let mid = null, t0 = 0;
  if (o.from || o.ring) {
    const out = o.from ? (q) => wmAhead(o.from, q[0], q[1])[0] >= o.gap : (q) => dist2(q[0], q[1], o.ring[0], o.ring[1]) >= sq(o.ring[2] + o.gap), end = Math.min(sh * 0.7, W * 2.4);
    if (o.from) {
      const trim = (e) => { // (from the very place it comes clear)
        let k = -1; for (let i = 0; i < Math.min(e.length - 2, Math.ceil((W * 2.2) / st)); i++) if (!out(e[i])) k = i; if (k < 0) return e;
        let a = e[k], b = e[k + 1]; for (let t = 0; t < 5; t++) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (out(m)) b = m; else a = m; } return [b].concat(e.slice(k + 1));
      };
      l = trim(l); r = trim(r);
      for (let s = 0; s <= end; s += 0.125) { const q = wmAt(K, s); if (out(q)) { mid = q; t0 = s; break; } }
    } else for (let s = 0; s <= end; s += 0.125) { // (round a ring it is cut square, where both its corners are clear of it)
      const [x, y, tx, ty] = wmAt(K, s), h = hw(s), a = [x - ty * h, y + tx * h], b = [x + ty * h, y - tx * h]; if (!out(a) || !out(b)) continue;
      const on = (q) => (q[0] - x) * tx + (q[1] - y) * ty > 0.15 || dist2(q[0], q[1], x, y) > sq(h * 2.5), cut = (e, c) => { let k = 0; while (k < e.length - 2 && !on(e[k])) k++; return [c].concat(e.slice(k)); };
      l = cut(l, a); r = cut(r, b); mid = [x, y]; t0 = s; break;
    }
  }
  const bx = E[0] - ux * hd, by = E[1] - uy * hd;
  const hb = W * (0.42 + 0.5 * size), back = hd * 0.18, nk = base(sh); let good = 2;
  const side = (g, b, h) => [bx - ux * b - uy * h * g, by - uy * b + ux * h * g], barb = [side(1, back, hb), side(-1, back, hb)];
  for (const [e, B, g] of [[l, barb[0], 1], [r, barb[1], -1]]) {
    while (e.length > 1 && (e[e.length - 1][0] - bx) * ux + (e[e.length - 1][1] - by) * uy > -back - 0.1) e.pop();
    for (let k = Math.max(1, e.length - Math.ceil((hd * 2.5) / st)); k < e.length; k++) if (wmCross(e[k - 1], e[k], B, E) || wmCross(e[k - 1], e[k], side(g, back * 0.5, nk), B)) { good = 1; e.length = k; }
    e.push(side(g, back * 0.5, nk));
  }
  if (good === 2 && o.to) for (const q of [E, barb[0], barb[1]]) if (wmAhead(o.to, q[0], q[1])[0] > -o.gap * 0.85) good = 1;
  wmTrace(p, l, false); p.lineTo(barb[0][0], barb[0][1]); p.lineTo(E[0], E[1]); p.lineTo(barb[1][0], barb[1][1]); wmTrace(p, r.reverse(), true);
  if (mid && o.from) { const a = r[r.length - 1], b = l[0]; p.quadraticCurveTo(mid[0] * 2 - (a[0] + b[0]) / 2, mid[1] * 2 - (a[1] + b[1]) / 2, b[0], b[1]); }
  p.closePath();
  return { body: p, w: W, s0, K, head: sh, hw, tail: wmAt(K, t0), t0, L, good, held: mid ? 1 : 0 };
}

/**
 * A front line's parts ({ pts, open, w } in map places, the enemy on their left: js/sim.js cmdFit) made ready: one curve from end to end (C), smooth
 * like a pencil line and nowhere more than WARMAP.stray tiles from the ground it was fitted to; each part its stretch of it, with its line and, where it is open, the teeth
 * and the band behind it; the ways through marked on it. side: 1 or -1, which side of it the enemy is on. dest: a line to reach: no teeth.
 */
function wmFront(parts, gates, side, zz, dest) {
  const all = [], cut = [];
  parts.forEach((q) => { (q.pts || []).forEach((p, k) => { const l = all[all.length - 1]; if (l && Math.hypot(l[0] - p[0], l[1] - p[1]) < 0.05) return; all.push([p[0], p[1]]); }); cut.push(all.length - 1); });
  if (all.length < 2) return null;
  // (filled in where its points are far apart, so that smoothing rounds the corners and not the whole of it)
  const P = [], at = [];
  let i = 0;
  all.forEach((p, k) => {
    const q = all[k - 1];
    if (q) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]), n = Math.floor(d / 0.8); for (let m = 1; m < n; m++) P.push([q[0] + ((p[0] - q[0]) * m) / n, q[1] + ((p[1] - q[1]) * m) / n]); }
    P.push([p[0], p[1]]);
    while (i < cut.length && cut[i] === k) { at[i] = P.length - 1; i++; }
  });
  let M = P;
  for (let t = 0; t < 7; t++) { M = wmSmooth(M, 3, true); M.forEach((p, k) => { const dx = p[0] - P[k][0], dy = p[1] - P[k][1], d = Math.hypot(dx, dy); if (d > WARMAP.stray) { p[0] = P[k][0] + (dx / d) * WARMAP.stray; p[1] = P[k][1] + (dy / d) * WARMAP.stray; } }); }
  M = wmSmooth(M, 2, true);
  const out = [], box = [1e9, 1e9, -1e9, -1e9], T = Math.max(0.42, 8 / zz), gap = Math.max(WARMAP.tooth, 18 / zz), band = Math.max(0.62, 8 / zz), line = new Path2D(), open = new Path2D(), shut = new Path2D(), teeth = new Path2D(), rib = new Path2D(), whole = wmCurve(M);
  let from = 0;
  parts.forEach((q, k) => {
    const to = Math.max(from + 1, at[k] ?? P.length - 1), pts = M.slice(from, Math.min(M.length, to + 1)); from = Math.min(to, M.length - 2);
    if (pts.length < 2) return;
    // (its two ends drawn in a little, so that two armies' stretches meet without running into each other)
    const C = wmCurve(pts), a = k === 0 ? Math.min(0.22, C.len * 0.2) : 0, b = C.len - (k === parts.length - 1 ? Math.min(0.22, C.len * 0.2) : 0);
    const l = [], in2 = [];
    for (let s = a; ; s = Math.min(b, s + WARMAP.step)) { const [x, y, tx, ty] = wmAt(C, s); l.push([x, y]); in2.push([x + ty * side * band, y - tx * side * band]); wmBox(box, x, y, 1.2); if (s >= b - 1e-6) break; }
    wmTrace(line, l, out.length > 0); wmTrace(q.open === false ? shut : open, l, false);
    if (q.open !== false) {
      wmTrace(rib, l, false); wmTrace(rib, in2.reverse(), true); rib.closePath();
      const n = Math.max(1, Math.round((b - a) / gap)), g = (b - a) / n;
      if (!dest) for (let m = 0; m < n; m++) { const [x, y, tx, ty] = wmAt(C, a + (m + 0.5) * g), nx = -ty * side, ny = tx * side, h = Math.min(g * 0.36, T * 0.8); teeth.moveTo(x - tx * h, y - ty * h); teeth.lineTo(x + nx * T, y + ny * T); teeth.lineTo(x + tx * h, y + ty * h); teeth.closePath(); }
    }
    out.push({ C, open: q.open !== false, w: q.w || 0, a });
  });
  if (!out.length) return null;
  // The ways through: a mark on the line itself, in the middle of the part it is.
  const gs = [];
  for (const G of gates || []) {
    let b = null, bd = 9;
    for (const q of out) { if (!q.open) continue; const [s, d] = wmOn(q.C, G[0], G[1]); if (d < bd) { bd = d; b = [q.C, s]; } }
    if (!b) continue;
    const m = wmAt(b[0], b[1]); gs.push({ x: m[0], y: m[1], nx: -m[3] * side, ny: m[2] * side, half: Math.max(0.55, (G[2] || 1) / 2), n: 0 });
  }
  let len = 0; for (const q of out) len += q.C.len;
  const mid = (() => { let s = len / 2; for (const q of out) { if (s <= q.C.len) return wmAt(q.C, s); s -= q.C.len; } return wmAt(out[0].C, 0); })();
  return { parts: out, C: whole, line, open, shut: out.some((p) => !p.open) ? shut : null, teeth, rib, gates: gs, side, box, len, T, zz, mid, nx: -mid[3] * side, ny: mid[2] * side };
}
/**
 * Where line F's open parts run under buildings: they are drawn over those again, fainter (wmDrawOver), so that no building cuts it in pieces.
 * Looked at now and then: F.over is [{ line, s (how far along its part), open }...].
 */
function wmOverOf(F) {
  let key = ''; const runs = [];
  for (const p of F.parts) {
    if (!p.open) continue; let a = -1;
    for (let k = 0; k <= p.C.n; k++) { const on = k < p.C.n && inMap(Math.floor(p.C.x[k]), Math.floor(p.C.y[k])) && S.bAt[tIdx(Math.floor(p.C.x[k]), Math.floor(p.C.y[k]))] > 0; if (on && a < 0) a = k; else if (!on && a >= 0) { runs.push([p, Math.max(0, a - 1), Math.min(p.C.n - 1, k)]); key += `${runs.length},${a},${k};`; a = -1; } }
  }
  if (key === F.overK) return; F.overK = key;
  F.over = runs.map(([p, a, b]) => { const line = new Path2D(), l = []; for (let k = a; k <= b; k++) l.push([p.C.x[k], p.C.y[k]]); wmTrace(line, l, false); return { line, s: Math.max(0, a * WARMAP.step - p.a) }; });
}
/** Is line F (wmFront) on level `lev` (the one in view: the surface, the caves or the great cavern)? */
function wmIn(F, lev = wmHere()) { return !S.ug || ugTier(F.mid[1]) === lev; }
/** Which side of a line the enemy is on: 1 the right hand as it runs, -1 the left (where cmdFit puts him, and the army stands against him). `to`: which side this point is on instead. */
function wmSide(parts, to) {
  const P = []; for (const q of parts) for (const p of q.pts || []) P.push(p);
  if (P.length < 2) return 1;
  if (!to && !parts[0].raw) return -1;
  if (to) to = ugSame(P[0][1], to[1]) ? to : ugTier(P[0][1]) === 2 || ugTier(to[1]) === 2 ? cmdToward(P[0][0], P[0][1], to[0], to[1]) : [to[0], ugFlat(to[1]) + (ugRow(P[0][1]) ? S.ug.k : 0)]; // (above it, or below: as if it were beside it; to the great cavern, or from it: by the way down)
  let s = 0; const L = getE(S.players[ME].lander), foe = [];
  for (const Q of S.players) { if (Q.id === ME || Q.out || Q.absent || !foes(Q.id, ME)) continue; const b = getE(Q.lander); if (b && !b.dead) foe.push(b); }
  for (let k = 0; k + 1 < P.length; k++) {
    const x = (P[k][0] + P[k + 1][0]) / 2, y = (P[k][1] + P[k + 1][1]) / 2, dx = P[k + 1][0] - P[k][0], dy = P[k + 1][1] - P[k][1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const pull = (a, b, w) => { const d = Math.hypot(a - x, b - y) || 1; s += (((a - x) * nx + (b - y) * ny) / d) * w * l; };
    if (to) { pull(to[0], to[1], 4); continue; }
    if (L && !L.dead) pull(L.x + 0.5, L.y + 0.5, -1);
    let b = null, bd = Infinity; for (const f of foe) { const d = dist2(f.x, f.y, x, y); if (d < bd) { bd = d; b = f; } }
    if (b) pull(b.x + 0.5, b.y + 0.5, 1);
    for (const e of [2.5, 5]) for (const u of [1, -1]) { const i = Math.floor(x + nx * e * u), j = Math.floor(y + ny * e * u); if (!inMap(i, j)) continue; const o = S.owner[tIdx(i, j)]; if (o === ME) s -= u * 0.6 * l; else if (o >= 0 && foes(o, ME)) s += u * 0.6 * l; }
  }
  return s < 0 ? -1 : 1;
}

/** Thin slanted lines over the tiles `has(t)`, every `gap`-th slant, and the edge round them: { hatch, edge, box }. */
function wmHatch(has, gap, x0 = 0, y0 = 0, x1 = S.W, y1 = S.H) {
  const W = S.W, h = new Path2D(), e = new Path2D(), box = [1e9, 1e9, -1e9, -1e9], in1 = (i, j) => i >= x0 && j >= y0 && i < x1 && j < y1 && has(j * W + i);
  for (let k = x0 + y0; k <= x1 + y1 - 2; k++) {
    if (k % gap) continue;
    let on = -1;
    for (let i = Math.max(x0, k - y1 + 1); i <= Math.min(x1, k - y0 + 1); i++) { const y = in1(i, k - i); if (y && on < 0) on = i; if (!y && on >= 0) { h.moveTo(on, k - on + 1); h.lineTo(i, k - i + 1); on = -1; } }
  }
  for (let j = y0; j <= y1; j++) for (let i = x0, a = -1; i <= x1; i++) { const d = i < x1 && in1(i, j) !== in1(i, j - 1); if (d && a < 0) a = i; if (!d && a >= 0) { e.moveTo(a, j); e.lineTo(i, j); wmBox(box, a, j); wmBox(box, i, j); a = -1; } }
  for (let i = x0; i <= x1; i++) for (let j = y0, a = -1; j <= y1; j++) { const d = j < y1 && in1(i, j) !== in1(i - 1, j); if (d && a < 0) a = j; if (!d && a >= 0) { e.moveTo(i, a); e.lineTo(i, j); wmBox(box, i, a); wmBox(box, i, j); a = -1; } }
  return { hatch: h, edge: e, box };
}
/** The same for a ring of radius r round (x, y). */
function wmHatchRing(x, y, r, gap) {
  const h = new Path2D(), e = new Path2D(), q = Math.SQRT1_2;
  for (let d = -r + gap / 2; d < r; d += gap) { const l = Math.sqrt(r * r - d * d); h.moveTo(x + d * q - l * q, y + d * q + l * q); h.lineTo(x + d * q + l * q, y + d * q - l * q); }
  e.arc(x, y, r, 0, Math.PI * 2);
  return { hatch: h, edge: e, box: [x - r, y - r, x + r, y + r] };
}
/** An area to defend (its points as an order has them: js/sim.js cmdAreaOf): a circle, or the shape drawn. Kept while it is asked for. */
function wmArea(pts, gap) {
  const key = 'a' + gap + ':' + pts.join('/'), was = WM.own.get(key); if (was) return was;
  const P = pts.map((p) => [p[0] + 0.5, p[1] + 0.5]); let c;
  if (P.length === 2) c = wmHatchRing(P[0][0], P[0][1], Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) + 0.3, gap * 0.71);
  else {
    const h = new Path2D(), e = new Path2D(), box = [1e9, 1e9, -1e9, -1e9], n = P.length; let lo = Infinity, hi = -Infinity;
    P.forEach((p, k) => { if (k) e.lineTo(p[0], p[1]); else e.moveTo(p[0], p[1]); wmBox(box, p[0], p[1]); lo = Math.min(lo, p[0] + p[1]); hi = Math.max(hi, p[0] + p[1]); }); e.closePath();
    for (let d = Math.ceil(lo / gap) * gap + 0.01; d < hi; d += gap) { // (the slant x + y = d, where it is inside)
      const X = []; for (let k = 0; k < n; k++) { const a = P[k], b = P[(k + 1) % n], s = a[0] + a[1] - d, t = b[0] + b[1] - d; if ((s > 0) !== (t > 0)) X.push(a[0] + ((b[0] - a[0]) * s) / (s - t)); }
      X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) { h.moveTo(X[k], d - X[k]); h.lineTo(X[k + 1], d - X[k + 1]); }
    }
    c = { hatch: h, edge: e, box };
  }
  if (WM.own.size > 200) WM.own.clear(); WM.own.set(key, c); return c;
}
/** Colony p's land, hatched (its border stays its own: `theirs`); territory m's ground, outlined. Kept while it stays the same. */
function wmLand(p, gap) {
  const low = ugOn(), key = 'p' + p + ':' + gap + (low ? 'u' : ''), ver = S.territoryVer; let c = WM.own.get(key);
  if (!c || c.of !== S || c.ver !== ver) { c = low ? wmHatch((t) => S.owner[t] === p && !ugHides(ME, t) && (ugTier((t / S.W) | 0) < 2 || ucAt(t)), gap, 0, S.ug.k, S.W, S.ug.rows) : wmHatch((t) => S.owner[t] === p, gap); c.of = S; c.ver = ver; c.theirs = 1; WM.own.set(key, c); }
  return c;
}
function wmTerr(m, gap) {
  const key = 't' + m.id + ':' + gap, map = ttyMap(); let c = WM.own.get(key);
  if (!c || c.ver !== map) { const k = S.terr.m.indexOf(m); c = wmHatch((t) => map[t] === k && !(S.region && S.region[t] & WORLD_SEA), gap); c.ver = map; WM.own.set(key, c); }
  return c;
}

/* ------------------------------------------------------------------ what each order is */

const wmTarget = (o) => { const b = o.tb ? getE(o.tb) : null; if (b && !b.dead) { const c = bCentre(b), F = BDEFS[b.type].foot || 1; return { x: c.x, y: c.y, r: 0.5 * F + 0.45, b }; } const p = o.pts && o.pts[0]; return p ? { x: p[0] + 0.5, y: p[1] + 0.5, r: 0.95, b: null } : null; };
/** A fitted line (js/sim.js cmdShow: in tiles, a tile's middle a whole number) as places on the map; null when there is none. */
const wmFits = (f) => (f && f.parts && f.parts.length ? { parts: f.parts.map((p) => ({ open: p.open, w: p.w, pts: p.pts.map((q) => [q[0] + 0.5, q[1] + 0.5]) })), gates: (f.gates || []).map((q) => [q[0] + 0.5, q[1] + 0.5, q[2]]) } : null);
/** The line an order holds, from its points, for a game whose rules don't fit it to the ground: one open part. */
const wmPlainFit = (pts) => ({ parts: [{ pts: pts.map((p) => [p[0] + 0.5, p[1] + 0.5]), open: true, w: 1, raw: 1 }], gates: [] });
/** How far an arrow keeps off the line it sets off from (its teeth between them) and the line it goes to (tiles). */
const wmGap = (zz) => Math.max(0.62, 11 / zz);
/** What tells one drawing of an order from the next: nothing that only moves along it (its robots, how far they are). */
function wmKey(g) {
  const o = g.ord, f = (q) => (q && q.parts ? q.parts.map((p) => `${p.open ? 1 : 0}${p.pts.length},${p.pts[0]},${p.pts[p.pts.length >> 1]},${p.pts[p.pts.length - 1]}`).join('/') + (q.gates || []).join('/') : ''), w = (q) => (q ? q.join('/') : '');
  const ph = o.ph === 'back' ? 'b' : o.ph === 'fall' ? 'f' : o.ph === 'keep' ? 'k' : o.goal === 'adv' && o.ph === 'line' ? 'l' : o.say === 'noway' ? 'n' : '';
  const t = o.goal === 'push' || o.goal === 'terr' ? wmTarget(o) : null;
  return [o.goal, ph, o.done ? 'd' : '', w(o.pts), o.rt ? `${o.rt.length},${o.rt[0]},${o.rt[o.rt.length - 1]}` : '', o.m, w(o.way), t ? [t.x, t.y] : '', o.sub && getE(o.sub) && !getE(o.sub).dead ? o.sub : 0, f(o.fit), f(o.to), (o.lanes || []).map((l) => [l.length, l[0], l[l.length >> 1], l[l.length - 1]]).join('/'),
    o.goal === 'harass' ? o.co : '', o.goal === 'terr' && S.terr ? cmdTerrMasts(o).map((m) => (cmdTerrOurs(g, m) ? 1 : 0)).join('') : ''].join('|');
}
/** The part of way P (points) on level WM.lev: with the army (at WM.me) on it, the part it is on; with it on another, the first part there still ahead of it. None: []. */
function wmPart(P) {
  const parts = []; P.forEach((p, k) => {
    const l = parts[parts.length - 1], o = P[k - 1]; if (k && ugSame(p[1], o[1])) { l.push(p); return; }
    const T = k ? cmdWayBy(o[0], o[1], p[0], p[1]) : null, e = T ? T.p.map((t) => [t % S.W, (t / S.W) | 0]) : null, d = T && ugTier(o[1]) === 2 ? 1 : 0; // (to the great cavern, or out of it: right to the way's mouth, and on from its other end)
    if (e) { l.push(e[d]); parts.push([e[1 - d], p]); } else parts.push([p]);
  });
  const on = parts.map((q) => ugTier(q[0][1])), far = (q) => Math.min(...q.map((p) => dist2(p[0], p[1], WM.me[0], WM.me[1]))), me = ugTier(WM.me[1]);
  let at = -1; parts.forEach((q, k) => { if (on[k] === me && (at < 0 || far(q) < far(parts[at]))) at = k; }); // (the one it is on now)
  return me === WM.lev ? parts[at] || [] : parts.find((q, k) => k > at && on[k] === WM.lev) || [];
}
/**
 * A way that starts where the army is or gathers, on through `via` and to (x, y): a curve. `cut` tiles short of the end. (Where
 * it goes down into a cave or up from one: the part of it on the level in view, to the opening or from it: wmPart.)
 */
function wmWay(from, via, x, y, cut = 0) {
  let P = wmVia([from].concat(via || [], [[Math.floor(x), Math.floor(y)]]));
  P[P.length - 1] = [x, y];
  if (S.ug) { const q = wmPart(P); if (q[q.length - 1] !== P[P.length - 1]) cut = 0; P = q.length === P.length || q.length > 3 ? q : [[x, y], [x, y]]; } // (a step or two from the opening: nothing to show)
  let C = wmCurve(wmEase(wmSmooth(P, 14)));
  if (cut > 0 && C.len > cut + 2) { const Q = []; for (let k = 0; k < C.n && k * WARMAP.step < C.len - cut; k++) Q.push([C.x[k], C.y[k]]); const e = wmAt(C, C.len - cut); Q.push([e[0], e[1]]); C = wmCurve(Q); }
  return C;
}
/** How far along way C it comes out of ring [x, y, r]. */
function wmOut(C, ring) { let i = 0; while (i < C.n - 1 && dist2(C.x[i], C.y[i], ring[0], ring[1]) < sq(ring[2])) i++; return i * WARMAP.step; }
/** The room beside way C all along (C.room, tiles: wmArrow keeps to it), evened out. */
function wmRoomy(C) {
  const a = []; for (let k = 0; k < C.n; k++) a.push(wmRoomAt(C.x[k], C.y[k]) + 0.12);
  const low = a.map((v, k) => Math.min(...a.slice(Math.max(0, k - 1), k + 2)));
  C.room = low.map((v, k) => { let s = 0, n = 0; for (let i = Math.max(0, k - 4); i <= Math.min(low.length - 1, k + 4); i++) { s += low[i]; n++; } return s / n; });
  return C;
}
/**
 * Way C without its loops: an army that draws up on the far side of its target passes it, turns and comes back over its own way,
 * and a broad arrow can't be drawn over itself. Where the way comes back to within `near` tiles of itself, what lies between is left out.
 */
function wmLoops(C, near) {
  const st = WARMAP.step, X = C.x, Y = C.y, least = Math.max(3, near * 2.6) / st, P = []; let cut = false;
  for (let i = 0; i < C.n; i++) {
    const x = X[i], y = Y[i]; P.push([x, y]);
    for (let j = C.n - 1; j - i > least; j--) { const dx = X[j] - x, dy = Y[j] - y; if (dx * dx + dy * dy < near * near) { i = j - 1; cut = true; break; } }
  }
  return cut && P.length > 1 ? wmCurve(wmSmooth(P, 4)) : C;
}
/** The arrow of a push, from tile `start` through the tiles of its way to target T (wmTarget), for picture G; m: it sets off from the ring there. (Right at it: none.) */
function wmMain(G, start, way, T, w, m) {
  const C = wmLoops(wmWay(start, way, T.x, T.y, T.r + 0.15), 1.1); if (C.len > 2.4) G.arrows.push({ C: wmRoomy(C), w, main: 1, lev: WM.lev, at: m && ugTier(m[1]) === WM.lev ? [m[0] + 0.5, m[1] + 0.5] : null });
}
/** An order made ready to draw (wmMakeOn), for every level in view: its lines and marks once, its arrows level by level (each knows its own: lev). */
function wmMake(g, A, zz) {
  const L = wmLevels(); let G = null;
  for (const lev of L) { WM.lev = lev; const q = wmMakeOn(g, A, zz); for (const a of q.arrows) a.lev = lev; if (G) G.arrows.push(...q.arrows); else G = q; }
  G.low = L.join(); return G;
}
/**
 * The same with the arrows on level WM.lev: { front (wmFront), dest (the same: the line to reach), arrows [{ C, w }], ring (where it gathers: [x, y, r]),
 * aim ({ x, y, r } its target), sub, fort (a target it holds), land [{ hatch, edge, box, n }], grey }.
 */
function wmMakeOn(g, A, zz) {
  const o = g.ord, G = { zz, arrows: [], land: [] }, back = o.ph === 'back', n = Math.max(1, A.n), w = clamp(WARMAP.wide[0] + n / 16, WARMAP.wide[0], WARMAP.wide[1]), at = [Math.floor(A.wx), Math.floor(A.wy)];
  const home = () => { if (o.m) { const C = wmWay(at, [], o.m[0] + 0.5, o.m[1] + 0.5); if (C.len > 1.5) G.arrows.push({ C, w: w * 0.85 }); G.ring = [o.m[0] + 0.5, o.m[1] + 0.5, 1.7]; } };
  G.grey = back; WM.me = [A.wx, A.wy];
  if (o.goal === 'line' || o.goal === 'front' || o.goal === 'adv') {
    const F = wmFits(o.fit) || (o.goal === 'adv' ? null : wmPlainFit(o.pts.length > 1 ? o.pts : [o.pts[0], o.pts[0]])), D = o.goal === 'adv' && o.ph !== 'line' ? wmFits(o.to) || wmPlainFit(o.pts) : null;
    const mid = (f) => { const p = f.parts[f.parts.length >> 1].pts, q = p[p.length >> 1]; return [q[0], q[1]]; };
    if (D) { const s = F && ugSame(mid(F)[1], mid(D)[1]) ? wmSide(D.parts, mid(F)) * -1 : wmSide(D.parts); G.dest = wmFront(D.parts, [], s, zz, true); }
    if (F && !A.left) G.front = wmFront(F.parts, F.gates, wmSide(F.parts), zz, false);
    if (back) home();
    else if (D) {
      const L = (o.lanes || []).filter((l) => l && l.length > 1), lanes = L.length ? L : F || o.m || A.k ? [[F ? mid(F).map(Math.floor) : at, mid(D).map(Math.floor)]] : [];
      const lw = clamp((G.dest ? G.dest.len : 12) / lanes.length * 0.55, 1.1, WARMAP.wide[1]);
      // (each from the line it stands on to the line ahead, neither of them under it: the ways behind are walked already)
      const F1 = G.front && wmIn(G.front, WM.lev) ? G.front : null, D1 = G.dest && wmIn(G.dest, WM.lev) ? G.dest : null; // (one of them down in a cave, or above it: to the opening, or from it)
      lanes.forEach((l) => {
        const e = l[l.length - 1], C = wmBetween(wmWay(l[0], l.slice(1, -1), e[0] + 0.5, e[1] + 0.5), F1, D1, lw * 0.8), B = C ? wmBranch(C, G.arrows) : null; if (!B) return;
        const free = B.len - (B === C && F1 ? lw * 0.8 + wmGap(zz) * 2 : 0); if (free < 2) return; // (its length between the two lines)
        G.arrows.push({ C: wmRoomy(B), w: Math.min(lw, free * (B === C ? 0.4 : 0.3)), lane: 1, off: B !== C, from: B === C ? F1 : null, to: D1, gap: wmGap(zz) });
      });
      G.arrows = wmRoom(G.arrows);
    }
    if (!back && G.front) { // (on its way to a line it isn't at yet; or to the one it goes forward from)
      const f = G.front; let d = Infinity, to = null, td = Infinity;
      for (const p of f.parts) { d = Math.min(d, wmOn(p.C, A.wx, A.wy)[1]); if (!p.open) continue; const m = wmAt(p.C, p.C.len / 2), q = Math.hypot(m[0] - A.wx, m[1] - A.wy) - p.C.len * 0.4; if (q < td) { td = q; to = [m[0] + m[3] * f.side * 0.9, m[1] - m[2] * f.side * 0.9]; } }
      if (A.k && to && (A.away || d > (D ? 5 : 9))) { const C = wmWay(at, [], to[0], to[1]); if (C.len > 3) G.arrows.push({ C, w: w * 0.75, join: 1 }); }
    }
    return G;
  }
  if (o.goal === 'escort') { G.route = wmRoute(o.rt); if (back) home(); return G; }
  if (o.goal === 'area') {
    G.land.push(wmArea(o.pts, zz < 9 ? 6 : zz < 20 ? 4 : 2)); if (back) { home(); return G; }
    const c = cmdAreaOf(o.pts), q = c.circle ? o.pts[0] : (() => { const t = c.T[c.T.length >> 1]; return t === undefined ? o.pts[0] : [t % S.W, (t / S.W) | 0]; })(); if (A.k && c.off(A.wx, A.wy) > 16) { const C = wmWay(at, [], q[0] + 0.5, q[1] + 0.5); if (C.len > 3) G.arrows.push({ C, w: w * 0.75, join: 1 }); } // (on its way there)
    return G;
  }
  if (o.goal === 'harass') {
    const r = CMD.harass.rad, c = o.pts[0], gap = zz < 9 ? 6 : zz < 20 ? 4 : 2;
    G.land.push(o.co < 0 ? wmHatchRing(c[0] + 0.5, c[1] + 0.5, r, gap * 0.71) : wmLand(o.co, gap));
    if (o.m) G.ring = [o.m[0] + 0.5, o.m[1] + 0.5, 1.6];
    G.packs = 1;
    return G;
  }
  if (o.goal === 'terr' && S.terr) wmTerrPlan(G, g, zz);
  const T = wmTarget(o); if (!T) return G;
  if (o.goal === 'terr' && o.ph === 'keep' && cmdTerrMasts(o).every((m) => cmdTerrOurs(g, m))) return G;
  if (o.ph === 'keep' || (o.done && o.ph === 'strike')) { G.fort = [T.x, T.y, T.r + 1.6]; return G; }
  if (!o.done) G.aim = T; // (taken, or wrecked before they were there: nothing left to aim at)
  if (back) { home(); return G; }
  const s = o.sub ? getE(o.sub) : null, way = o.way || [], w1 = o.m && way.length > 1 && way[0][0] === o.m[0] && way[0][1] === o.m[1] ? way.slice(1) : way; // (along a drawn path the first marker is where it set off: cmdTakeWay)
  if (s && !s.dead) G.sub = [s.x + 0.5, s.y + 0.5];
  // From where it gathers; or, setting off from elsewhere, from where it stood.
  const going = o.ph === 'go' || o.ph === 'strike', far = o.m && A.k ? Math.hypot(A.wx - o.m[0] - 0.5, A.wy - o.m[1] - 0.5) : 99;
  let start = o.m || at;
  if (going && far > 4) { const near = o.m ? wmOn(wmCurve([o.m].concat(w1).map((p) => [p[0] + 0.5, p[1] + 0.5])), A.wx, A.wy)[1] : 99; if (near > 2.5) start = at; }
  if (way.length && o.say !== 'noway') wmMain(G, start, start === at ? way.slice(o.wi || 0) : w1, T, w, start === at ? null : o.m); // (no way there, or none picked yet: no arrow, the target says it)
  if (o.m) G.ring = [o.m[0] + 0.5, o.m[1] + 0.5, 1.7];
  return G;
}
/** Territories to take and keep: each outlined, those still to take hatched and numbered in the order it is likely to go for them. */
function wmTerrPlan(G, g, zz) {
  const all = cmdTerrMasts(g.ord), left = all.filter((m) => !cmdTerrOurs(g, m)), cur = all[0], gap = zz < 9 ? 6 : zz < 20 ? 4 : 2;
  const order = []; let at = cur && left.includes(cur) ? cur : null;
  if (at) order.push(at);
  while (order.length < left.length) { const p = order[order.length - 1] || cur; let b = null, bd = Infinity; for (const m of left) if (!order.includes(m)) { const d = dist2(m.x, m.y, p.x, p.y); if (d < bd) { bd = d; b = m; } } order.push(b); }
  for (const m of all) { const h = wmTerr(m, gap), k = order.indexOf(m); G.land.push({ hatch: h.hatch, edge: h.edge, box: h.box, n: k + 1, x: m.x + 0.5, y: m.y + 0.5, held: k < 0, terr: 1, now: k === 0 }); }
}

/* ------------------------------------------------------------------ looking at the armies */

/** What the armies are doing, a few times a second: where each is, whether it moves or fights, where it meets the enemy. */
function wmLook() {
  const gs = agList(ME).filter((g) => cmdOn(g)), ran = S.time !== WM.lastS, dt = S.time - WM.lastS; WM.lastS = S.time;
  for (const id of [...WM.g.keys()]) if (!gs.some((g) => g.id === id)) WM.g.delete(id);
  const by = new Map();
  for (const g of gs) {
    let A = WM.g.get(g.id); if (!A) { A = { id: g.id, key: '', was: new Map(), live: 0, mov: 0, movT: -9, flare: [], lab: null, ban: null, mix: 1, s: [], str: 1 }; WM.g.set(g.id, A); }
    by.set(g.id, { A, g, x: 0, y: 0, k: 0, n: 0, mv: 0, go: [], on: [], fight: [] });
  }
  if (!gs.length) return;
  const foe = WM.foes; foe.length = 0;
  for (const u of S.bots) {
    if (u.dead) continue;
    const q = u.owner === ME && u.grp ? by.get(u.grp) : null;
    if (q) {
      q.n++; if (!armyOut(u)) continue;
      const w = agWhere(u), v = u.inside ? { id: u.id, x: w[0], y: w[1] } : u; // (riding a Troop Carrier: where that is)
      q.on.push(v); if (u.task && u.task.go) q.go.push(v); if (u.fight) q.fight.push(v);
      if (ran) { const p = q.A.was.get(u.id); if (p) { if ((v.x - p[0]) * (v.x - p[0]) + (v.y - p[1]) * (v.y - p[1]) > 0.002) q.mv++; p[0] = v.x; p[1] = v.y; } else q.A.was.set(u.id, [v.x, v.y]); }
    } else if (u.owner !== ME && foe.length < 300 && cmdFoe(ME, u) && !(u.kh === 1 && seaUnseen(u)) && !(S.ug && ugRow(u.y) && ugHides(ME, tIdx(Math.floor(u.x), Math.floor(u.y))))) foe.push(u); // (none in a cave you don't know)
  }
  const on = WM.on2; on.length = 0; for (const u of foe) on.push(u.x, u.y);
  for (const q of by.values()) {
    const { A, g } = q, o = g.ord; let us = q.go.length && ['go', 'strike', 'adv', 'back'].includes(o.ph) ? q.go : q.on;
    A.n = q.n; A.k = us.length; for (const u of q.on) on.push(u.x, u.y);
    if (S.ug) { const on = [0, 1, 2].map((l) => us.filter((u) => ugTier(u.y) === l)); us = on.reduce((a, b) => (b.length > a.length ? b : a)); } // (some of them down in a cave, or in the great cavern: where the most are)
    // (its middle: of those within reach of the rest, so that one gone home to mend doesn't pull it about)
    if (us.length) {
      let x = 0, y = 0; for (const u of us) { x += u.x; y += u.y; } x /= us.length; y /= us.length;
      const near = us.filter((u) => dist2(u.x, u.y, x, y) <= 100); if (near.length * 2 > us.length) { x = y = 0; for (const u of near) { x += u.x; y += u.y; } x /= near.length; y /= near.length; }
      A.wx = x; A.wy = y; if (A.x === undefined || !ugSame(A.y, y)) { A.x = x; A.y = y; }
    } else if (A.wx === undefined) { const r = rallyById(g.flag), h = r || (agHomeXY(g) ? { x: agHomeXY(g)[0], y: agHomeXY(g)[1] } : { x: 0, y: 0 }); A.wx = A.x = h.x; A.wy = A.y = h.y; }
    if (ran && dt < 5) { if (q.mv * 4 >= Math.max(1, us.length) || q.fight.length) A.movT = R.time; }
    if (A.was.size > q.n + 20) A.was.clear();
    const goes = ['go', 'strike', 'adv', 'back'].includes(o.ph) || (o.pk || []).length > 0 || (o.goal === 'front' || o.goal === 'line');
    A.mov = goes && !g.paused && R.time - A.movT < 1.4 ? 1 : 0;
    if (!ran && UI.paused) A.mov = A.movP || 0; else A.movP = A.mov; // (paused: as it was)
    A.gather = o.ph === 'gather' || o.ph === '' || !!g.paused;
    A.away = armyAway(g) ? 1 : 0; // (not at its line yet: an arrow shows it coming)
    A.left = !A.n && ['line', 'front', 'adv'].includes(o.goal) && cmdMates(g).some((m) => m !== g && cmdMen(m)); // (nobody left in it, and others hold that line: theirs is the one drawn)
    const key = wmKey(g) + (A.away ? '|away' : '') + '|' + ugTier(A.wy) + (A.left ? '|left' : '');
    if (key !== A.key) { A.key = key; A.stale = 1; }
    // (far off the way its arrow was drawn along: drawn again, from where it is)
    const W0 = A.geo && A.geo.arrows.find((a) => (a.main || a.join) && (a.lev ?? 0) === ugTier(A.wy)); if (W0 && A.k && (o.ph === 'go' || o.ph === 'strike' || W0.join) && R.time - (A.madeT || 0) > 1.2 && wmOn(W0.C, A.wx, A.wy)[1] > 4) A.stale = 1;
    if (!W0 && A.k && A.geo && A.geo.aim && ugSame(A.wy, A.geo.aim.y) && wmLevels().includes(ugTier(A.wy)) && Math.hypot(A.wx - A.geo.aim.x, A.wy - A.geo.aim.y) > A.geo.aim.r + 4) A.stale = 1;
    wmFlares(A, g, q, foe);
    const F = A.geo && A.geo.front;
    if (A.geo) for (const L of [F, A.geo.dest]) if (L) wmOverOf(L);
    if (F) for (const G of F.gates) { G.n = 0; }
    if (F && F.gates.length) for (const u of q.on) { let b = null, bd = Infinity; for (const G of F.gates) { const d = dist2(u.x, u.y, G.x, G.y); if (d < bd && d <= sq(Math.max(3, G.half + 2.5))) { bd = d; b = G; } } if (b) b.n++; }
  }
}
/** Where army A meets the enemy: up to three spots, [x, y, how strong, along]. */
function wmFlares(A, g, q, foe) {
  const o = g.ord, G = A.geo, out = [];
  const add = (x, y, w) => { for (const f of out) if (dist2(f[0], f[1], x, y) < 9) { f[2] = Math.min(1, f[2] + w); return; } if (out.length < 3) out.push([x, y, w]); };
  if (G && G.front && !G.grey) { const F = G.front; for (const v of foe) { if (v.x < F.box[0] - 4 || v.x > F.box[2] + 4 || v.y < F.box[1] - 4 || v.y > F.box[3] + 4) continue; let b = null, bd = WARMAP.near; for (const p of F.parts) { if (!p.open) continue; const [s, d] = wmOn(p.C, v.x, v.y); if (d < bd) { bd = d; b = wmAt(p.C, s); } } if (b) add(b[0], b[1], 0.4); } }
  for (const u of q.fight) { const v = getE(u.fight); if (v && !v.dead) add((u.x + v.x) / 2, (u.y + v.y) / 2, 0.35); }
  if (o.ph === 'strike' && o.tg) { const b = getE(o.tg); if (b && !b.dead && b.x !== undefined && q.on.some((u) => dist2(u.x, u.y, b.x + 0.5, b.y + 0.5) < 30)) add(b.x + 0.5, b.y + 0.5, 0.6); }
  A.flare = out;
}

/** Once a frame: the clock, the looks, and what eases (an army's middle, how strong it shows, one drawing into the next). */
function wmTick(z) {
  if (WM.of !== S) { if (!WM.of || WM.of.seed !== S.seed || S.time < WM.lastS - 1) WM.g.clear(); WM.of = S; WM.own.clear(); WM.lastS = -1; WM.lookAt = -1; WM.pick = null; }
  const dt = Math.min(0.05, R.dt || 0), rest = (UI.paused && !(typeof MP !== 'undefined' && MP.on)) || S.winner >= 0;
  if (!rest && !wmStill()) WM.t += dt;
  if (R.time - WM.lookAt > 1 / WARMAP.look || R.time < WM.lookAt) { WM.lookAt = R.time; wmLook(); }
  const zz = Math.pow(2, Math.round(Math.log2(z) * WARMAP.zq) / WARMAP.zq), sel = wmPicked(), ease = 1 - Math.exp(-dt * 4);
  for (const g of agList(ME)) {
    const A = WM.g.get(g.id); if (!A || !cmdOn(g) || A.wx === undefined) continue;
    A.x += (A.wx - A.x) * ease; A.y += (A.wy - A.y) * ease;
    A.live += ((A.mov ? 1 : 0) - A.live) * (1 - Math.exp(-dt * 5));
    A.sel = sel.has(g.id); A.str += ((sel.size ? (A.sel ? 1 : 0.62) : 0.88) - A.str) * (1 - Math.exp(-dt * 8));
    if (A.stale || !A.geo || A.geo.zz !== zz || A.geo.low !== wmLevels().join()) {
      const zoomed = !A.stale && A.geo;
      const was = A.geo ? A.geo.arrows.map((a) => (zoomed || a.lane ? a.C.len : -9)) : null; // (the same drawing at another zoom, or the same push a step further on, keeps its tails where they are)
      if (A.geo && !zoomed) { A.old = A.geo; A.mix = 0; }
      A.geo = wmMake(g, A, zz); A.stale = 0; A.madeT = R.time; A.s.length = A.geo.arrows.length;
      A.geo.arrows.forEach((a, k) => { if (!was || A.s[k] === undefined || a.lane || Math.abs((was[k] || 0) - a.C.len) > 0.6) A.s[k] = -1; });
    }
    if (A.mix < 1) A.mix = Math.min(1, A.mix + dt * 2.5); else A.old = null;
    const back = g.ord.ph === 'back', going = back || g.ord.ph === 'go' || g.ord.ph === 'strike';
    let made = 0;
    A.geo.arrows.forEach((a, k) => {
      // Between two lines it lies still. Else its tail follows the army: along the way, never far back, always a few tiles of arrow left; or, while it gathers, it starts at the ring's edge. (While the army is on the other level, above or below: the whole of it.)
      let want = 0; const here = !S.ug || ugTier(A.wy) === a.lev, free = here && (going || a.join), w = Math.min(Math.max(a.w, WARMAP.minW / zz), Math.max(a.w, a.C.len * 0.3)), ring = here && a.at && !free ? [a.at[0], a.at[1], Math.max(1.7, 11 / zz)] : null;
      if (free && !a.lane) want = wmOn(a.C, A.x, A.y, A.s[k])[0] + 0.2;
      else if (ring) { if (a.out === undefined) a.out = wmOut(a.C, ring); want = Math.max(0, a.out - w * 0.6); }
      const most = Math.max(0, a.C.len - Math.min(a.C.len * 0.8, a.w * 1.7)); want = clamp(want, 0, most); if (A.s[k] > most) A.s[k] = most;
      A.s[k] = A.s[k] < 0 || a.ring !== !!ring ? want : A.s[k] + (want - A.s[k]) * ease; a.ring = !!ring;
      if (!a.sh || a.shW !== w || a.shR !== a.ring || Math.abs(a.sh.s0 - A.s[k]) > (z > 20 ? 0.1 : 0.25)) { a.sh = wmArrow(a.C, A.s[k], w, { off: a.off, from: a.from, to: a.to, gap: a.gap || 0.3, ring }); a.shW = w; a.shR = a.ring; a.box = wmBoxOf(a.C, w); a.fill = null; made = 1; }
    });
    if (made) wmJoinUp(A.geo.arrows);
  }
}
/** The armies picked: every robot of theirs selected, or their panel open. */
function wmPicked() {
  const s = new Set();
  if ((UI.sheetKind === 'agroup' || UI.sheetKind === 'cmdnew') && UI.sheetFor) s.add(UI.sheetFor);
  if (UI.agPick && UI.agPick.g) s.add(UI.agPick.g);
  if (UI.sel && UI.sel.length && UI.selSet) {
    const n = new Map(); for (const id of UI.sel) { const u = getE(id); if (u && u.grp) n.set(u.grp, (n.get(u.grp) || 0) + 1); }
    for (const [id, k] of n) { const A = WM.g.get(id); if (A && k >= A.n) s.add(id); }
  }
  return s;
}

/* ------------------------------------------------------------------ drawing: on the ground */

/** Arrows that branch off or run over one another are drawn as one shape: each keeps out of the others (`cutA` its fill: those before it; `cutB` its edge: all). */
function wmJoinUp(arrows) {
  const over = (a, b) => { const r = (a.sh.w + b.sh.w) / 2; if (a.box[0] > b.box[2] || b.box[0] > a.box[2] || a.box[1] > b.box[3] || b.box[1] > a.box[3]) return false; const A = a.sh.K, B = b.sh.K; for (let k = 0; k < A.n; k += 3) if (wmOn(B, A.x[k], A.y[k])[1] < r) return true; return false; };
  if (arrows.length < 2 || !arrows.some((a, k) => a.off || (a.sh && arrows.some((b, q) => q > k && b.sh && over(a, b))))) { for (const a of arrows) a.cutA = a.cutB = null; return; }
  const hole = (a) => { const p = new Path2D(); p.rect(a.box[0] - 60, a.box[1] - 60, a.box[2] - a.box[0] + 120, a.box[3] - a.box[1] + 120); p.addPath(a.sh.body); return p; }, H = arrows.map((a) => (a.sh ? hole(a) : null));
  arrows.forEach((a, k) => { a.cutA = H.filter((h, q) => h && q < k); a.cutB = H.filter((h, q) => h && q !== k); });
}
function wmClip(ctx, cuts) { ctx.save(); for (const c of cuts) ctx.clip(c, 'evenodd'); }
/** Is box b (tiles) in view? */
function wmSee(b, v) { return b[2] >= v[0] && b[0] <= v[2] && b[3] >= v[1] && b[1] <= v[3]; }
const WM_DARK = 'rgba(5,8,13,';

/** One broad arrow: `plan` outline only (0 to 1), `live` its chevrons running, `beat` the pulse (0 to 1). */
function wmDrawArrow(ctx, a, C, z, al, plan, live, beat, view) {
  const H = a.sh, px = 1 / z, w = H.w;
  if (!H || !wmSee(a.box, view)) return;
  if (!a.fill) { // (it fades in from its tail: out of nothing where it follows the army, lightly where it sets off from a line or a ring)
    const t = H.tail, tip = wmAt(H.K, H.L), r = Math.max(1, Math.hypot(tip[0] - t[0], tip[1] - t[1])), near = a.off ? 0.001 : clamp((H.held ? 1.8 : 2.8) / r, 0.1, 0.5), v0 = H.held ? 0.55 : 0, f = (k) => { const g = ctx.createRadialGradient(t[0], t[1], 0, t[0], t[1], r); for (const [q, v] of k) g.addColorStop(q, v); return g; }, c = (v) => `rgba(${C.rgb},${v})`, d = (v) => WM_DARK + v + ')';
    a.fill = { dark: f([[0, d(0.85 * v0)], [near, d(0.85)], [1, d(0.9)]]), edge: f([[0, c(v0)], [near, c(1)], [1, c(1)]]), c: f([[0, c(0.62 * v0)], [near, c(0.66)], [1, c(1)]]), under: f([[0, d((0.2 + 0.28 * C.bed) * v0)], [near, d(0.2 + 0.28 * C.bed)], [1, d(0.24 + 0.28 * C.bed)]]) };
  }
  const F = a.fill, A = a.cutA && a.cutA.length ? a.cutA : null, B = a.cutB && a.cutB.length ? a.cutB : null;
  ctx.lineJoin = 'round';
  if (B) wmClip(ctx, B);
  ctx.globalAlpha = al * (0.75 + 0.25 * (1 - plan)); ctx.strokeStyle = F.dark; ctx.lineWidth = ((plan > 0.5 ? 4 : 5.5) + 2.5 * C.bed) * px; ctx.setLineDash([]); ctx.stroke(H.body);
  if (B) ctx.restore();
  if (A) wmClip(ctx, A);
  ctx.globalAlpha = al * (1 - plan * 0.55); ctx.fillStyle = F.under; ctx.fill(H.body);
  ctx.globalAlpha = al * (0.13 * plan + (0.52 + 0.1 * live * beat + 0.1 * C.bed) * (1 - plan)); ctx.fillStyle = F.c; ctx.fill(H.body);
  if (A) ctx.restore();
  if (B) wmClip(ctx, B);
  if (plan > 0.5) ctx.setLineDash([9 * px, 6 * px]);
  ctx.globalAlpha = al; ctx.strokeStyle = F.edge; ctx.lineWidth = clamp(z * 0.065, 2.2, 3.2) * px; ctx.stroke(H.body); ctx.setLineDash([]);
  if (live > 0.03) { // (the edge's glow)
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al * live * (0.1 + 0.36 * beat) * (1 - 0.7 * C.bed); ctx.lineWidth = Math.max(7, w * z * 0.16) * px; ctx.stroke(H.body); ctx.globalCompositeOperation = 'source-over';
  }
  if (B) ctx.restore();
  if (plan < 0.9) { if (A) wmClip(ctx, A); wmChevrons(ctx, a, C, z, al * (1 - plan), live, view); if (A) ctx.restore(); }
}
/** The chevrons along an arrow: still and dim, or running to the head with a brighter wave through them. */
function wmChevrons(ctx, a, C, z, al, live, view) {
  const H = a.sh, gap = Math.max(WARMAP.chev, 20 / z), end = H.head + (H.L - H.head) * 0.35, len = end - H.t0;
  if (len < gap * 0.8) return;
  // (they keep their places on the map while the tail comes on behind them)
  const off = live > 0.03 ? WM.t * WARMAP.run - H.s0 : gap * 0.5 + H.t0, B = [[], [], [], [], []];
  for (let s = H.t0 + ((((off - H.t0) % gap) + gap) % gap); s < end; s += gap) {
    const u = (s - H.t0) / len, P = wmAt(H.K, s); if (P[0] < view[0] - 2 || P[0] > view[2] + 2 || P[1] < view[1] - 2 || P[1] > view[3] + 2) continue;
    const wave = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * 2 * ((s + H.s0) / 9 - WM.t * WARMAP.beat)), 2), v = clamp(u * 5, 0, 1) * clamp((1 - u) * 6, 0.25, 1) * (0.24 + live * (0.1 + 0.66 * wave));
    B[Math.min(4, Math.floor(v * 5))].push(P, s >= H.head ? H.hw(H.head) * 1.05 : H.hw(s));
  }
  ctx.fillStyle = C.hi;
  for (let k = 0; k < 5; k++) {
    const L = B[k]; if (!L.length) continue;
    ctx.globalAlpha = Math.min(1, al * (k + 0.75) * 0.21); ctx.beginPath();
    for (let q = 0; q < L.length; q += 2) {
      const [x, y, tx, ty] = L[q], h = L[q + 1] * 0.66, d = h * 0.62, th = Math.max(h * 0.42, 2.4 / z);
      ctx.moveTo(x + tx * d, y + ty * d); ctx.lineTo(x - ty * h, y + tx * h); ctx.lineTo(x - ty * h - tx * th, y + tx * h - ty * th); ctx.lineTo(x + tx * (d - th), y + ty * (d - th)); ctx.lineTo(x + ty * h - tx * th, y - tx * h - ty * th); ctx.lineTo(x + ty * h, y - tx * h); ctx.closePath();
    }
    ctx.fill();
    if (k === 4 && live > 0.5) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al * 0.35; ctx.strokeStyle = C.c; ctx.lineWidth = Math.max(5 / z, 0.16); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; } // (the brightest glow)
  }
}
/**
 * A front line: one dark bed from end to end, on it the line in the army's colour with its teeth, and quiet dots where nature closes it.
 * `dest`: the line to reach (long dashes, paler, no teeth); `quiet`: not manned yet; `live`: it presses forward; `wait`: nobody has to be at its ways in yet.
 */
function wmDrawFront(ctx, F, C, z, al, o, view) {
  if (!wmSee(F.box, view)) return;
  const px = 1 / z, lw = clamp(z * 0.15, 4.4, 6.5) * px;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([]);
  ctx.globalAlpha = al * (o.dest ? 0.16 : 0.34); ctx.fillStyle = C.c; ctx.fill(F.rib);
  ctx.globalAlpha = al * 0.6; ctx.strokeStyle = WM_DARK + '0.9)'; ctx.lineWidth = Math.max(5.4 * px, lw * 0.9); ctx.stroke(F.line);
  if (F.shut) { // (closed by nature: a quiet dotted trace)
    ctx.globalAlpha = al * 0.4; ctx.strokeStyle = C.c; ctx.lineWidth = 1.6 * px; ctx.stroke(F.shut);
    ctx.setLineDash([0.01, 8 * px]); ctx.globalAlpha = al * 0.95; ctx.lineWidth = Math.max(3.4 * px, lw * 0.55); ctx.stroke(F.shut); ctx.setLineDash([]);
  }
  if (o.dest) {
    ctx.globalAlpha = al * 0.6; ctx.strokeStyle = WM_DARK + '0.9)'; ctx.lineWidth = lw + 3.4 * px; ctx.stroke(F.open);
    ctx.globalAlpha = al * 0.45; ctx.strokeStyle = C.c; ctx.lineWidth = lw * 0.8; ctx.stroke(F.open);
    ctx.setLineDash([Math.max(0.5, 12 * px), Math.max(0.36, 10 * px)]); ctx.globalAlpha = al; ctx.strokeStyle = C.pale; ctx.lineWidth = lw; ctx.stroke(F.open); ctx.setLineDash([]);
    return;
  }
  ctx.globalAlpha = al * 0.9; ctx.strokeStyle = WM_DARK + '0.9)'; ctx.lineWidth = (3.4 + 1.4 * C.bed) * px; ctx.stroke(F.teeth); ctx.lineWidth = lw + (4 + 1.4 * C.bed) * px; ctx.stroke(F.open);
  ctx.globalAlpha = al; ctx.strokeStyle = C.c; ctx.fillStyle = C.c; ctx.fill(F.teeth);
  if (o.quiet) ctx.setLineDash([12 * px, 8 * px]);
  ctx.lineWidth = lw; ctx.stroke(F.open); ctx.setLineDash([]);
  if (o.live > 0.03) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al * o.live * o.beat * 0.45 * (1 - 0.7 * C.bed); ctx.lineWidth = lw * 2; ctx.stroke(F.open); ctx.fill(F.teeth); ctx.globalCompositeOperation = 'source-over'; } // (pressing forward it glows with the pulse)
  if (z > 15 && !o.quiet) { ctx.globalAlpha = al * 0.65; ctx.strokeStyle = C.hi; ctx.lineWidth = lw * 0.26; ctx.stroke(F.open); }
  // The ways through: a bead on the line at each (red: nobody there).
  for (const G of F.gates) {
    ctx.globalAlpha = al; ctx.beginPath(); ctx.arc(G.x, G.y, lw * 0.95, 0, Math.PI * 2); ctx.fillStyle = WM_DARK + '0.95)'; ctx.fill();
    ctx.beginPath(); ctx.arc(G.x, G.y, lw * 0.95 - 1.6 * px, 0, Math.PI * 2); ctx.fillStyle = G.n || o.wait ? C.hi : '#ff6b6b'; ctx.fill();
  }
}
/** Line F again where buildings stand on it, over them, fainter (warmapTop: ctx is moved to the map's scale). */
function wmDrawOver(ctx, F, C, z, al, dest) {
  if (!F || !F.over || !F.over.length) return;
  const px = 1 / z, lw = clamp(z * 0.15, 4.4, 6.5) * px;
  ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  for (const q of F.over) {
    ctx.setLineDash([]); ctx.globalAlpha = al * 0.5; ctx.strokeStyle = WM_DARK + '0.9)'; ctx.lineWidth = lw + 3 * px; ctx.stroke(q.line);
    if (dest) { ctx.setLineDash([Math.max(0.5, 12 * px), Math.max(0.36, 10 * px)]); ctx.lineDashOffset = q.s; ctx.lineCap = 'round'; }
    ctx.globalAlpha = al * 0.85; ctx.strokeStyle = dest ? C.pale : C.c; ctx.lineWidth = lw * 0.9; ctx.stroke(q.line); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
}
/** The target: a ring with four marks, breathing while the army goes for it. */
function wmDrawAim(ctx, x, y, r, C, z, al, beat, small) {
  const px = 1 / z, q = Math.max(r, (small ? 7 : 12) * px) * (1 + 0.06 * beat), w = small ? 2 : 3;
  ctx.setLineDash([]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x, y, q, 0, Math.PI * 2);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + a * q * 0.72, y + b * q * 0.72); ctx.lineTo(x + a * q * 1.36, y + b * q * 1.36); }
  ctx.globalAlpha = al; ctx.strokeStyle = WM_DARK + '0.85)'; ctx.lineWidth = (w + 3.4) * px; ctx.stroke(); ctx.strokeStyle = small ? C.c : WARMAP.mark; ctx.lineWidth = w * px; ctx.stroke();
  if (!small) { ctx.beginPath(); ctx.arc(x, y, q * 1.17, 0, Math.PI * 2); ctx.strokeStyle = C.c; ctx.lineWidth = 1.6 * px; ctx.stroke(); }
}
/** A route to guard (tiles along a road or track) as a curve; the part of it on the level in view. */
function wmRoute(rt) { const P = (rt || []).filter((p) => ugTier(p[1]) === ugTier(rt[0][1])).map((p) => [p[0] + 0.5, p[1] + 0.5]); return P.length > 1 ? wmCurve(wmSmooth(P, 1, true)) : null; }
/** It drawn: a band along both sides of the road, open in the middle so the road shows, with a post at each end. */
function wmDrawRoute(ctx, K, C, z, al) {
  const px = 1 / z, w = Math.max(0.62, 7 * px);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  for (const s of [-1, 1]) {
    const p = new Path2D(); wmTrace(p, K.x.map((x, k) => [x - K.ty[k] * w * s, K.y[k] + K.tx[k] * w * s]));
    ctx.setLineDash([]); ctx.globalAlpha = al * 0.75; ctx.strokeStyle = WM_DARK + '0.85)'; ctx.lineWidth = 5.4 * px; ctx.stroke(p);
    ctx.setLineDash([11 * px, 6 * px]); ctx.globalAlpha = al; ctx.strokeStyle = C.c; ctx.lineWidth = 2.8 * px; ctx.stroke(p);
  }
  ctx.setLineDash([]);
  for (const k of [0, K.n - 1]) for (const [c, l] of [[WM_DARK + '0.85)', 6.4], [C.hi, 3.4]]) { ctx.beginPath(); ctx.moveTo(K.x[k] - K.ty[k] * w * 1.7, K.y[k] + K.tx[k] * w * 1.7); ctx.lineTo(K.x[k] + K.ty[k] * w * 1.7, K.y[k] - K.tx[k] * w * 1.7); ctx.strokeStyle = c; ctx.lineWidth = l * px; ctx.stroke(); }
  ctx.restore();
}

/** Where it gathers: a ring in the army's colour. */
function wmDrawRing(ctx, R0, C, z, al, plan) {
  const px = 1 / z, r = Math.max(R0[2], 11 * px);
  ctx.beginPath(); ctx.arc(R0[0], R0[1], r, 0, Math.PI * 2);
  if (plan) { ctx.globalAlpha = al * 0.12; ctx.fillStyle = C.c; ctx.fill(); }
  ctx.setLineDash([]); ctx.globalAlpha = al * (plan ? 0.8 : 0.4); ctx.strokeStyle = WM_DARK + '0.85)'; ctx.lineWidth = 4.4 * px; ctx.stroke();
  ctx.setLineDash([7 * px, 5 * px]); ctx.strokeStyle = C.c; ctx.lineWidth = 2 * px; ctx.stroke(); ctx.setLineDash([]);
}
/** A place it holds: a ring of teeth, turned outward. */
function wmDrawFort(ctx, Q, C, z, al) {
  const px = 1 / z, r = Math.max(Q[2], 13 * px), n = 12, h = Math.max(0.4, 6 * px);
  ctx.beginPath(); ctx.arc(Q[0], Q[1], r, 0, Math.PI * 2); ctx.globalAlpha = al * 0.14; ctx.fillStyle = C.c; ctx.fill();
  ctx.globalAlpha = al; ctx.strokeStyle = WM_DARK + '0.9)'; ctx.lineWidth = 8 * px; ctx.stroke();
  const T = new Path2D();
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = h * 0.7; T.moveTo(Q[0] + c * r - s * e, Q[1] + s * r + c * e); T.lineTo(Q[0] + c * (r + h), Q[1] + s * (r + h)); T.lineTo(Q[0] + c * r + s * e, Q[1] + s * r - c * e); T.closePath(); }
  ctx.lineWidth = 3 * px; ctx.stroke(T); ctx.fillStyle = C.c; ctx.fill(T);
  ctx.beginPath(); ctx.arc(Q[0], Q[1], r, 0, Math.PI * 2); ctx.strokeStyle = C.c; ctx.lineWidth = 4 * px; ctx.stroke();
}
/** Land an order is about: hatched, its edge in the army's colour; a colony's own land (L.theirs) hatched lightly, its colour and its border left as they are. */
function wmDrawLand(ctx, L, C, z, al, view) {
  if (!wmSee(L.box, view)) return;
  const px = 1 / z;
  ctx.lineCap = 'butt'; ctx.setLineDash([]);
  if (!L.held) {
    const w = Math.max((L.now ? 3 : 2.2) * px, L.now ? 0.13 : 0.09);
    ctx.globalAlpha = al * 0.16; ctx.strokeStyle = WM_DARK + '1)'; ctx.lineWidth = w + 2.6 * px; ctx.stroke(L.hatch); // (a dark edge under it, or it is lost on snow and sand)
    ctx.globalAlpha = al * (L.theirs ? 0.3 : L.now || !L.terr ? 0.34 : 0.2); ctx.strokeStyle = C.c; ctx.lineWidth = w; ctx.stroke(L.hatch);
  }
  if (L.theirs) return;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalAlpha = al * 0.7; ctx.strokeStyle = WM_DARK + '0.85)'; ctx.lineWidth = (L.terr ? 6.5 : 5) * px; ctx.stroke(L.edge);
  ctx.globalAlpha = al * (L.terr ? 1 : 0.85); ctx.strokeStyle = C.c; if (!L.terr) ctx.setLineDash([10 * px, 7 * px]); ctx.lineWidth = (L.terr ? 3.4 : 2.2) * px; ctx.stroke(L.edge); ctx.setLineDash([]);
}
/** A harassing army's packs: a slim dashed arrow each, out to what it raids (a cross there) or home (grey). */
function wmDrawPacks(ctx, g, A, C, z, al, view) {
  const o = g.ord, px = 1 / z, grey = wmCol(WARMAP.grey);
  A.pk = A.pk || new Map();
  for (const p of o.pk || []) {
    const us = p.us.map(getE).filter((u) => u && !u.dead); if (!us.length) continue;
    const { x: mx, y: my } = cmdMiddle(us), on = wmLevels(), off = !on.includes(ugTier(my)); WM.me = [mx, my]; WM.lev = off ? wmHere() : ugTier(my);
    const home = p.ph === 'home', D = home ? o.m : p.a; if (!D) continue;
    // Its way from the camp (or from where it was sent on), kept while it works there; dim behind it, bright ahead.
    const key = `${home ? 1 : 0}|${D}|${off ? 1 : 0}${WM.lev}${on.length}`, id = p.us[0]; let Q = A.pk.get(id);
    if (!Q || Q.key !== key) {
      const at = [Math.floor(mx), Math.floor(my)], from = home || (p.ph === 'hit' ? !o.m : o.m && dist2(mx, my, o.m[0], o.m[1]) > 144) ? at : o.m || at, via = p.ph === 'go' && p.way ? p.way.slice(from === at ? p.wi || 0 : 0) : [];
      Q = { key, C: wmWay(from, via, D[0] + 0.5, D[1] + 0.5, 0.7), s: 0, at: -9 }; Q.box = wmBoxOf(Q.C, 1); if (A.pk.size > 12) A.pk.clear(); A.pk.set(id, Q); Q.s = wmOn(Q.C, mx, my)[0];
    }
    if (Q.o === undefined) { Q.o = 0; if (!home && o.m) while (Q.o < Q.C.len - 2 && dist2(...wmAt(Q.C, Q.o).slice(0, 2), o.m[0] + 0.5, o.m[1] + 0.5) < sq(1.75)) Q.o += WARMAP.step; } // (its line starts at the edge of the ring they set off from)
    const c = home ? grey : C, end = Math.max(0, Q.C.len - 0.9), want = p.ph === 'hit' ? end : off ? 0 : Math.min(wmOn(Q.C, mx, my, Q.s, 2)[0], end); Q.s += (want - Q.s) * 0.1;
    if (wmSee(Q.box, view)) {
      const hd = Math.max(0.75, 13 * px), e = Math.max(0.05, Q.C.len - hd * 0.8), w = clamp(z * 0.15, 3.4, 6), run = p.ph !== 'hit' && A.live > 0.03;
      if (Q.e !== e || Math.abs(Q.s - Q.at) > (z > 20 ? 0.08 : 0.2)) { // (the two halves of its line: made again as it moves on)
        const way = (a, b) => { if (b - a < 0.3) return null; const P = new Path2D(); for (let s = a, first = 1; ; s = Math.min(b, s + WARMAP.step)) { const q = wmAt(Q.C, s); if (first) { P.moveTo(q[0], q[1]); first = 0; } else P.lineTo(q[0], q[1]); if (s >= b - 1e-6) break; } return P; };
        Q.e = e; Q.at = Q.s; Q.done = way(Q.o, Math.min(Q.s, e)); Q.next = way(Math.min(Math.max(Q.s, Q.o), e), e);
      }
      const line = (P, k, from) => { if (!P) return; ctx.lineCap = 'butt'; ctx.setLineDash([]); ctx.globalAlpha = al * 0.75 * k; ctx.strokeStyle = WM_DARK + '0.85)'; ctx.lineWidth = (w + 4) * px; ctx.stroke(P); ctx.setLineDash([Math.max(0.5, 11 * px), Math.max(0.28, 6 * px)]); ctx.lineDashOffset = from - (run ? WM.t * WARMAP.run : 0); ctx.globalAlpha = al * k; // (its dashes keep their places on the ground)
         ctx.strokeStyle = c.c; ctx.lineWidth = w * px; ctx.stroke(P); ctx.setLineDash([]); ctx.lineDashOffset = 0; };
      ctx.lineJoin = 'round'; line(Q.done, 0.62, Q.o); line(Q.next, 1, Math.min(Math.max(Q.at, Q.o), e));
      const t = wmAt(Q.C, Q.C.len), b = wmAt(Q.C, Math.max(0, Q.C.len - hd)), d = Math.hypot(t[0] - b[0], t[1] - b[1]) || 1, ux = (t[0] - b[0]) / d, uy = (t[1] - b[1]) / d;
      ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(t[0], t[1]); ctx.lineTo(b[0] - uy * hd * 0.7, b[1] + ux * hd * 0.7); ctx.lineTo(b[0] + ux * hd * 0.25, b[1] + uy * hd * 0.25); ctx.lineTo(b[0] + uy * hd * 0.7, b[1] - ux * hd * 0.7); ctx.closePath();
      ctx.strokeStyle = WM_DARK + '0.85)'; ctx.lineWidth = 3.4 * px; ctx.stroke(); ctx.fillStyle = c.c; ctx.fill();
    }
    if (!home) wmDrawAim(ctx, D[0] + 0.5, D[1] + 0.5, 0.6, C, z, al, 0, false);
  }
}
/** One order, drawn: geometry G at strength al. */
function wmDrawOrder(ctx, g, A, G, z, al, view, lines) {
  const C = wmCol(agColor(g)), grey = G.grey ? wmCol(WARMAP.grey) : C, plan = A.gather ? 1 : 0, still = wmStill(), live = still ? 0 : A.live, beat = 0.5 + 0.5 * Math.sin(WM.t * Math.PI * 2 * WARMAP.beat);
  if (!lines) {
    for (const L of G.land) wmDrawLand(ctx, L, C, z, al, view);
    if (G.fort) wmDrawFort(ctx, G.fort, C, z, al);
    if (G.route) wmDrawRoute(ctx, G.route, C, z, al);
    if (G.ring && (plan || G.grey || G.packs)) wmDrawRing(ctx, G.ring, grey, z, al, plan || G.packs || G.grey);
    for (const a of G.arrows) if (a.sh) wmDrawArrow(ctx, a, a.join || !G.grey ? C : grey, z, al, plan, live, beat, view);
    return;
  }
  if (G.dest) wmDrawFront(ctx, G.dest, C, z, al, { dest: 1, live: 0 }, view);
  if (G.front) wmDrawFront(ctx, G.front, G.grey ? grey : C, z, al, { quiet: G.grey, live: G.dest && !plan ? live : 0, beat, wait: G.dest || G.grey || A.away || A.mov || A.mix < 1 }, view);
  if (G.packs) wmDrawPacks(ctx, g, A, C, z, al, view);
  if (G.sub) wmDrawAim(ctx, G.sub[0], G.sub[1], 0.6, C, z, al * 0.9, 0, true);
  if (G.aim) wmDrawAim(ctx, G.aim.x, G.aim.y, G.aim.r, C, z, al * (G.grey ? 0.55 : 1), live * beat, false);
}
/** Where it meets the enemy: light flaring along the line, swelling with the pulse. */
function wmDrawFlares(ctx, g, A, z, al) {
  if (!A.flare.length) return;
  const img = wmGlow('#ff9a4a'), b = wmStill() ? 0.6 : 0.5 + 0.5 * Math.sin(WM.t * Math.PI * 2 * WARMAP.beat + 0.6);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, w] of A.flare) { const r = Math.max(1.5, 22 / z) * (0.8 + 0.5 * w) * (0.85 + 0.25 * b); ctx.globalAlpha = al * (0.35 + 0.35 * b) * (0.5 + 0.5 * w); ctx.drawImage(img, x - r, y - r, r * 2, r * 2); }
  ctx.globalCompositeOperation = 'source-over';
}

/** The orders on the ground: under the buildings and the robots, over the roads and borders (render). */
function warmapGround(ctx, ox, oy, z) {
  if (!wmShown()) return;
  const pick = UI.agPick && UI.agPick.cmd ? UI.agPick : null, any = !!S.agroups && S.agroups.length > 0;
  if (!pick && (!any || !WM.on)) { WM.pick = null; return; }
  const t0 = performance.now();
  wmTick(z);
  const v = viewToWorld(0, 0), e = viewToWorld(R.w, R.h), view = [v.x - 1, v.y - 1, e.x + 1, e.y + 1];
  if (typeof natureTiltAt === 'function' && natureTiltAt(z)) { view[0] -= 20; view[1] -= 20; view[2] += 20; view[3] += 20; }
  ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z);
  if (wmLevels().length > 1) dlClip(ctx); // (in the great cavern: on its floor alone, never on the black round it)
  if (WM.on || pick) {
    const gs = agList(ME).filter((g) => cmdOn(g) && WM.g.get(g.id) && WM.g.get(g.id).geo && !(pick && pick.g === g.id)).sort((a, b) => (WM.g.get(a.id).sel ? 1 : 0) - (WM.g.get(b.id).sel ? 1 : 0) || (WM.g.get(a.id).gather ? 1 : 0) - (WM.g.get(b.id).gather ? 1 : 0) || a.id - b.id); // (an outline over a filled arrow: down one road both can be followed)
    // (the arrows of all first, then the lines they stand on: no arrow, of whichever army, hides a line)
    if (WM.on) for (const lines of [0, 1]) for (const g of gs) {
      const A = WM.g.get(g.id), al = A.str * (g.paused ? 0.6 : 1) * (pick && WM.pick && WM.pick.with === g.id ? 0.35 : 1); // (one whose line is being shared: faint, under the line they will have together)
      if (A.old && A.mix < 1) { for (const a of A.old.arrows) a.fill = a.fill || null; wmDrawOrder(ctx, g, A, A.old, z, al * (1 - A.mix), view, lines); }
      wmDrawOrder(ctx, g, A, A.geo, z, al * (A.old ? A.mix : 1), view, lines);
      if (lines) wmDrawFlares(ctx, g, A, z, al);
    }
  }
  if (pick) wmDrawPick(ctx, pick, z, view); else WM.pick = null;
  ctx.restore();
  ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  WM.ms += (performance.now() - t0 - WM.ms) * 0.05;
}

/* ------------------------------------------------------------------ drawing: an order being given */

/** The arrows to line D (wmFront) from line `fit`, or from an army round `m`: side by side, one for every nine tiles or so. */
function wmAbreast(D, fit, m, w) {
  if (fit && !wmIn(fit, WM.lev)) fit = null; const D1 = wmIn(D, WM.lev) ? D : null;
  const k = clamp(Math.round(D.len / 9), 1, 4), open = D.parts.filter((p) => p.open), all = open.reduce((s, p) => s + p.C.len, 0) || 1, out = [], from = fit ? fit.parts.filter((p) => p.open).map((p) => wmAt(p.C, p.C.len / 2)) : [];
  for (const i of [...Array(open.length ? k : 0).keys()].sort((a, b) => Math.abs(a - (k - 1) / 2) - Math.abs(b - (k - 1) / 2) || a - b)) { // (the middle one first: the rest branch off it)
    let s = ((i + 0.5) / k) * all, p = open[0]; for (const q of open) { p = q; if (s <= q.C.len) break; s -= q.C.len; }
    const e = wmAt(p.C, s), dx = e[0] - m[0], dy = e[1] - m[1], d = Math.hypot(dx, dy) || 1, u = wmAt(D.parts[0].C, 0), v = wmAt(D.parts[D.parts.length - 1].C, 1e9), l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, gap = Math.min(D.len / k, 4) * (i - (k - 1) / 2);
    let a = null, ad = Infinity; for (const q of from) { const f = dist2(q[0], q[1], e[0], e[1]); if (f < ad) { ad = f; a = q; } }
    if (!a) a = d < 3 ? m : [m[0] + ((v[0] - u[0]) / l) * gap, m[1] + ((v[1] - u[1]) / l) * gap];
    let t = [Math.floor(a[0]), Math.floor(a[1])]; if (!inMap(t[0], t[1]) || !walkable(tIdx(t[0], t[1]))) t = agSpot(t[0], t[1]) || [Math.floor(m[0]), Math.floor(m[1])];
    const C = wmBetween(wmWay(t, [], e[0], e[1]), fit, D1, w), B = C ? wmBranch(C, out) : null, free = B ? B.len - (fit && B === C ? w + wmGap(D.zz) * 2 : 0) : 0; if (free > 2) out.push({ C: B, w: Math.min(clamp((D.len / k) * 0.42, 1, w), free * (B === C ? 0.4 : 0.3)), lane: 1, off: B !== C, from: fit && B === C ? fit : null, to: D1, gap: wmGap(D.zz) });
  }
  return wmRoom(out);
}
/** Room for every head: arrows that end right by another are slimmer, or, with hardly any room, left out (the first ones count most). */
function wmRoom(arrows) {
  const out = [];
  for (const a of arrows) {
    let d = Infinity; const e = [a.C.x[a.C.n - 1], a.C.y[a.C.n - 1]];
    for (const b of out) d = Math.min(d, wmOn(b.C, e[0], e[1])[1], wmOn(a.C, b.C.x[b.C.n - 1], b.C.y[b.C.n - 1])[1]);
    if (d < 1.9) continue;
    if (d < a.w * 1.5) { a.w = d / 1.5; for (const b of out) b.w = Math.min(b.w, Math.max(a.w, 1.2)); }
    out.push(a);
  }
  return out;
}
/**
 * Curve C, from where it leaves the ways of `arrows` (several through one pass branch off the first there, in a clean bend
 * where the ground is open), or null when it only runs along one.
 */
function wmBranch(C, arrows) {
  let last = -1, n = 0, off = null;
  for (let k = 0; k < C.n; k++) for (const a of arrows) if (wmOn(a.C, C.x[k], C.y[k])[1] < 1.2) { n++; last = k; off = a.C; break; }
  if (n < 4) return C;
  const rest = (C.n - 1 - last) * WARMAP.step; if (rest < 3) return null;
  const e = [C.x[C.n - 1], C.y[C.n - 1]], s = wmOn(off, C.x[last], C.y[last])[0];
  for (const back of [7, 5, 3, 1.5]) {
    if (s - back < 1) continue;
    const a = wmAt(off, s - back), d = Math.hypot(e[0] - a[0], e[1] - a[1]) * 0.5, P = []; let ok = true, was = -1;
    for (let k = 0; k <= 40 && ok; k++) {
      const u = k / 40, v = 1 - u, x = v * v * a[0] + 2 * v * u * (a[0] + a[2] * d) + u * u * e[0], y = v * v * a[1] + 2 * v * u * (a[1] + a[3] * d) + u * u * e[1], t = tIdx(Math.floor(x), Math.floor(y));
      ok = inMap(Math.floor(x), Math.floor(y)) && walkable(t) && (was < 0 || was === t || Math.abs(S.elev[was] - S.elev[t]) < 1 || canStep(was, t)); was = t; P.push([x, y]);
    }
    if (ok) return wmCurve(P);
  }
  const P = []; for (let k = Math.max(0, last - 1); k < C.n; k++) P.push([C.x[k], C.y[k]]);
  return wmCurve(P);
}
/** The robots an order being given is for: how many, and where they are. */
function wmPickFor(P) {
  const g = P.g ? agById(P.g) : null, us = g ? agMembers(g) : (P.ids || []).map(getE).filter((u) => u && !u.dead);
  const k = us.length, m = k ? cmdMiddle(us) : R.cam; return { g, n: k || 6, x: m.x, y: m.y, z: m.z, k };
}
/**
 * What a push ordered now would do, its target building b or spot t: cmdPushSteps (js/sim.js), the very rule the order goes by (dr: with this path drawn for it), so that the arrow
 * under the mouse is the way they will take as things stand. It only reads the game. A search on a big map can take a while: it starts once the
 * mouse has stayed on the target a moment, and does a few milliseconds of it a frame (WARMAP.plan: [that moment, seconds; milliseconds a frame;
 * how old it may get, seconds; that moment while a way is drawn, seconds; milliseconds for the way as it is drawn: wmPathNow]). null: not known yet. { m, w }
 */
function wmPlan(P, Q, b, t, dr) {
  const K = WM.plan || (WM.plan = { key: '', of: null, since: 0, at: 0, tick: 0, ms: 0, most: 0, p: null, it: null }), key = `${P.g}|${(P.ids || []).length}|${P.st}|${b ? 'b' + b.id : t}${dr ? `|${dr.join('/')}` : ''}`, A = WARMAP.plan;
  if (K.key !== key || K.of !== S) { K.key = key; K.of = S; K.since = R.time; K.p = K.it = null; }
  if (!K.it) {
    if (K.p ? S.tick === K.tick || R.time - K.at < A[2] : R.time - K.since < (dr ? A[3] : A[0])) return K.p;
    const g = Q.g, us = (g ? agMembers(g) : (P.ids || []).map(getE).filter((u) => u && !u.dead)).filter((u) => !u.grpNew && !BOTS[u.type].gunship), st = CMD_STYLES[P.st] ? P.st : g && cmdOn(g) ? g.ord.st : 1;
    if (!us.length) return null;
    K.it = cmdPushSteps({ id: g ? g.id : 0, owner: ME, ord: { k: 'cmd', goal: 'push', pts: [b ? [b.x, b.y] : t], tb: b ? b.id : 0, st, ph: '', ...(dr ? { dr } : {}) } }, us, g && !g.paused && g.flag ? agOnFlag(us, { id: g.flag }) : us.filter(agFree));
    K.ms = 0;
  }
  const t0 = performance.now(); let r, ms = 0;
  do { r = K.it.next(); ms = performance.now() - t0; } while (!r.done && ms < A[1]);
  K.ms += ms; K.most = Math.max(K.most, ms);
  if (r.done) { K.p = r.value; K.it = null; K.at = R.time; K.tick = S.tick; }
  return K.p;
}
/**
 * The way being drawn for a push (dr: its points so far) as it can be walked, from the army to building b or tile t, as wmMain takes it: what the order
 * would fit it to (js/sim.js cmdDrawnSteps), for the arrow while the mouse moves; wmPlan gives the rest once it rests. In WARMAP.plan[4] milliseconds, or as drawn.
 */
function wmPathNow(P, Q, b, t, dr) {
  const c = cmdTile(ME, Q.x, Q.y, Q.z, false, 3), g = { id: 0, owner: ME, ord: { k: 'cmd', goal: 'push', pts: [b ? [b.x, b.y] : t], tb: b ? b.id : 0, st: 1, ph: '', dr } }; if (!c) return dr;
  const it = cmdDrawnSteps(g, c, cmdAim(g), Q.z, dangerMap(ME), { who: ME, breach: true, offMul: WARBOT_OFFROAD, noAir: true, noFerry: true, noRope: true, ew: S.ewK ? 3 : 0 }), t0 = performance.now();
  let r = it.next(); while (!r.done && performance.now() - t0 < WARMAP.plan[4]) r = it.next();
  return !r.done ? dr : r.value ? cmdStrides(r.value) : null;
}
/** How strong the enemy is where the mouse points and whether these robots are enough (js/sim.js cmdSize), in words: [the first line, the second, is it enough]. b: a building, or null for tile t. */
function wmSize(b, t, us) {
  const q = cmdSize(ME, t[0] + 0.5, t[1] + 0.5, b, us), one = (n, a) => `${n} ${a}${n === 1 ? '' : 's'}`, there = [q.guns ? one(q.guns, 'gun') : '', q.foes ? one(q.foes, 'robot') : ''].filter(Boolean).join(', ');
  const D = WARMAP.size, words = !there ? (q.dark ? 'Not scouted yet' : 'No defense seen') : `${q.p <= D[0] ? 'Light' : q.p <= D[1] ? 'Medium' : q.p <= D[2] ? 'Strong' : 'Very strong'} defense: ${there}`;
  if (!q.have) return [words, '', true];
  const on = b ? new Set(us) : null, more = b ? agList(ME).filter((g) => cmdOn(g) && !g.paused && g.ord.goal === 'push' && g.ord.tb === b.id).reduce((a, g) => a.concat(agMembers(g).filter((u) => !on.has(u))), []) : []; // (those of other armies on their way there count too)
  const ok = q.mine + cmdFull(more) >= q.want, step = q.n > 20 ? 5 : 1, need = Math.max(q.have + more.length + 1, Math.ceil(q.n / step) * step);
  return [words, !there ? '' : `You have ${one(q.have, 'robot')}${more.length ? ` and ${more.length} on the way` : ''}${ok ? ': enough' : `. Send about ${need}`}`, ok];
}
/** The strength lines under the mouse's label: pills at (x, y) and below it. */
function wmSizePills(ctx, L, x, y, C) {
  L.slice(0, 2).filter(Boolean).forEach((s, k) => { const w = Math.round(wmText(ctx, WM_FONT, s)) + 18, X = clamp(x + w / 2, w / 2 + 6, Math.max(w / 2 + 6, R.w - w / 2 - 6)); wmPill(ctx, X, y + k * 27, w, 24, k ? wmCol(L[2] ? '#7fe08a' : '#ffb347') : C, 0, s, 1, true); });
}
/** The mouse on an enemy building while a base is picked for the Theater commander: what stands there against all its armies. */
function wmStaffPick(ctx) {
  const how = R.mode === 'staffpick' ? UI.staffPick : ''; if ((how !== 'war' && how !== 'add') || !R.mouse || R.hover < 0) return;
  const K = WM.staff || (WM.staff = { key: '', at: 0, L: null }), id = S.bAt[R.hover], b = id ? getE(id) : null, key = b && !b.dead && b.owner >= 0 && foes(b.owner, ME) && !staffWarWhy(ME, b) ? `${b.id}|${how}` : ''; if (!key) return;
  if (K.key !== key || !(R.time - K.at < 0.5 && R.time >= K.at)) {
    const F = staffLook('t'), no = STF_WAR ? STF_WAR.no : null, gs = F.on && F.gs.length ? F.gs.map((e) => agById(e[0])).filter(Boolean) : agList(ME).filter((g) => (no ? !no.has(g.id) : !staffKeeps(g)));
    K.key = key; K.at = R.time; K.L = wmSize(b, [b.x, b.y], how === 'add' ? [] : gs.flatMap((g) => agMembers(g)));
  }
  ctx.save(); ctx.textBaseline = 'middle'; ctx.setLineDash([]); ctx.lineJoin = 'round'; wmSizePills(ctx, K.L, R.mouse.x + 18, clamp(R.mouse.y + 26, 20, R.h - 47), wmCol('#ff9a4a')); ctx.restore(); ctx.globalAlpha = 1;
}
/**
 * The picture of the order being given, following the mouse: worked out again when the mouse comes to another tile or a
 * point is added. { front, dest, arrows, aim, land, dots, say (its label), size (wmSize), bad (why it can't be) }.
 */
function wmPickMake(P, h, zz) {
  const Q = wmPickFor(P), each = (f) => { for (const l of wmLevels()) { WM.lev = l; f(l); } }; WM.me = [Q.x, Q.y]; // (each level in view: its own part of the way)
  const hp = h >= 0 ? [h % S.W, (h / S.W) | 0] : null, pts = P.pts || [], n = Q.n, G = { zz, arrows: [], land: [], dots: pts, Q, say: '', bad: '' }, at = [Math.floor(Q.x), Math.floor(Q.y)], w = clamp(WARMAP.wide[0] + n / 16, WARMAP.wide[0], WARMAP.wide[1]);
  if (P.cmd === 'push' || P.cmd === 'harass') {
    if (!hp) return G;
    const id = S.bAt[h], b = id ? getE(id) : null, T = b && b.owner >= 0 && foes(b.owner, ME) && !(b.kh === 1 && seaUnseen(b)) ? b : null, c = T ? bCentre(T) : { x: hp[0] + 0.5, y: hp[1] + 0.5 }, r = T ? 0.5 * (BDEFS[T.type].foot || 1) + 0.45 : 0.95;
    if (P.cmd === 'push') {
      G.aim = { x: c.x, y: c.y, r }; G.say = T ? `take the ${BDEFS[T.type].name}` : 'take this spot';
      const t = T || (walkable(h) && !b) ? hp : b ? null : agSpot(hp[0], hp[1]), dr = P.path && P.path.length > 1 ? cmdPathPts(P.path) : null, long = !!dr && cmdDrawnLen(dr) > CMD.drawn.far, W0 = Q.k && t && !long ? wmPlan(P, Q, T, t, dr) : null; // (as a click here takes it: js/armies.js cmdPickTap; or the way being drawn, let go here)
      if (long) { G.say += ': too long for one march'; each(() => wmMain(G, at, dr, G.aim, w, null)); }
      if (Q.k && t && !long) { G.plan = W0; G.ask = () => wmPlan(P, Q, T, t, dr); }
      if (dr && !long && !W0 && Q.k && t) { const V = wmPathNow(P, Q, T, t, dr); if (V) each(() => wmMain(G, at, V, G.aim, w, null)); else G.say += ': this path can\'t be walked'; }
      if (dr && W0 && W0.w && !W0.w.drawn) G.say += ': this path can\'t be walked, so they pick their own';
      if (W0) { if (W0.m) G.ring = [W0.m[0] + 0.5, W0.m[1] + 0.5, 1.7]; if (W0.w) each(() => wmMain(G, W0.m || at, W0.w.way, G.aim, w, W0.m)); else G.say += ': robots can\'t walk there'; }
      if (Q.k && t && !long && !(W0 && !W0.w)) G.size = wmSize(T, t, Q.g ? agMembers(Q.g) : (P.ids || []).map(getE).filter((u) => u && !u.dead));
    }
    else { const co = T ? T.owner : -1, gap = zz < 9 ? 6 : zz < 20 ? 4 : 2; G.land.push(co < 0 ? wmHatchRing(c.x, c.y, CMD.harass.rad, gap * 0.71) : wmLand(co, gap)); G.say = co < 0 ? 'raid the ground here' : `raid ${playerName(co)}'s colony`; } // (no arrow: its packs pick their own ways when they set off)
    return G;
  }
  if (P.cmd === 'terr') { if (S.terr) { const m = hp ? ttyOf(h) : null, gap = zz < 20 ? 4 : 2; pts.forEach((p) => { const q = ttyMastAt(tIdx(p[0], p[1])); if (q) { const l = wmTerr(q, gap); G.land.push({ hatch: l.hatch, edge: l.edge, box: l.box, x: q.x + 0.5, y: q.y + 0.5, tick: 1, terr: 1, now: 1 }); } }); if (m && !pts.some((p) => p[0] === m.x && p[1] === m.y)) { const l = wmTerr(m, gap); G.land.push({ hatch: l.hatch, edge: l.edge, box: l.box }); } G.dots = []; } return G; }
  if (P.cmd === 'area') {
    const dr = P.path && P.path.length > 2 ? cmdAreaDrawn(P.path) : null, a = dr ? (dr.length > 2 ? dr : null) : pts.length && hp ? cmdAreaRing(pts[0], hp[0], hp[1]) : null; if (!a) return G;
    const f = cmdAreaFit(ME, a); G.land.push(wmArea(a, zz < 9 ? 6 : zz < 20 ? 4 : 2)); G.bad = f.why; G.say = `defend this area, ${cmdAreaWords(a)}${n && f.n / n > CMD.area.big ? `: large for ${robotsWord(n)}` : ''}`; return G;
  }
  if (P.cmd === 'escort') { const q = P.next || P.fit; if (q && q.pts.length > 1) { G.route = wmRoute(q.pts); G.say = `guard ${q.len} tiles`; } else if (hp && !pts.length) G.say = 'no road or track here'; return G; }
  // A front to defend, a line to hold, a line to push to: what Done gives now, or with a click here (js/armies.js has worked them out).
  const nx = hp ? P.next : null, one = pts.length === 1 && P.cmd === 'front' ? wmFits(P.front) : null, had = pts.length > 1 ? P.fit : one ? P.front : hp ? P.near : null, by = one ? had : nx || had, bad = one ? '' : (by && by.why) || '', w2 = by && by.with ? agById(by.with) : null;
  const F = one || wmFits(by) || (bad && pts.length + (nx ? 1 : 0) > 1 ? wmPlainFit(nx ? pts.concat([hp]) : pts) : null), own = pts.length + (nx && !one ? 1 : 0) > 1;
  G.bad = bad; G.with = w2 ? w2.id : 0; if (!F) return G;
  G.say = (P.cmd === 'adv' ? 'push to this line' : P.cmd === 'fall' ? 'fall back to this line' : own ? 'defend this line' : 'defend this front') + (w2 ? `, with the ${w2.name}` : '');
  if (one && nx) { const l = wmFits(nx); if (!nx.why) G.say = 'Done keeps this front. Click to draw your own line'; if (l) G.alt = wmFront(l.parts, [], wmSide(l.parts), zz, false); } // (the front found is what Done takes: a line of your own from here on is shown beside it, faint)
  if (P.cmd === 'adv') {
    const m = [Q.x, Q.y], D = wmFront(F.parts, [], ugSame(m[1], F.parts[0].pts[0][1]) ? -wmSide(F.parts, m) : wmSide(F.parts), zz, true); G.dest = D;
    if (D && Q.k) { const L = Q.g && wmFits(Q.g.ord.fit); const f = L && wmFront(L.parts, [], wmSide(L.parts, D.mid), zz); each((l) => { for (const a of wmAbreast(D, f, m, w)) { a.lev = l; G.arrows.push(a); } }); }
  } else G.front = wmFront(F.parts, F.gates, wmSide(F.parts), zz, false);
  return G;
}
function wmDrawPick(ctx, P, z, view) {
  const zz = Math.pow(2, Math.round(Math.log2(z) * WARMAP.zq) / WARMAP.zq), h = R.mouse ? R.hover : -1, key = `${P.cmd}|${h}|${P.path ? P.path.length : 0}|${P.next ? 1 : 0}${P.near ? 1 : 0}|${(P.pts || []).join('/')}|${zz}|${wmLevels()}`;
  let G = WM.pick;
  if (!G || (G.key !== key && R.time - G.at > 0.05) || (G.ask && G.key === key && G.ask() !== G.plan)) { G = WM.pick = wmPickMake(P, h, zz); G.arrows = G.arrows.filter((a) => a.C.len > 0.3); G.key = key; G.at = R.time; for (const F of [G.front, G.dest]) if (F) wmOverOf(F); }
  const C = wmCol(G.Q.g ? agColor(G.Q.g) : wmNextColor()), bad = G.bad ? wmCol('#ff6b6b') : C, px = 1 / z;
  for (const L of G.land) wmDrawLand(ctx, L, bad, z, 0.95, view);
  if (G.arrows.length && !G.arrows[0].sh) { for (const a of G.arrows) { const w = Math.max(a.w, WARMAP.minW / zz), ring = a.at ? [a.at[0], a.at[1], Math.max(1.7, 11 / zz)] : null, s0 = ring ? clamp(wmOut(a.C, ring) - w * 0.6, 0, Math.max(0, a.C.len - Math.min(a.C.len * 0.8, w * 1.7))) : a.off || a.from ? 0 : Math.min(1, a.C.len * 0.2); a.sh = wmArrow(a.C, s0, w, { off: a.off, from: a.from, to: a.to, gap: a.gap || 0.3, ring }); a.box = wmBoxOf(a.C, w); } wmJoinUp(G.arrows); }
  if (G.ring) wmDrawRing(ctx, G.ring, C, z, 1, 1);
  for (const a of G.arrows) wmDrawArrow(ctx, a, C, z, 1, 0.7, 0, 0, view);
  if (G.route) wmDrawRoute(ctx, G.route, C, z, 1);
  if (G.alt) wmDrawFront(ctx, G.alt, C, z, 0.4, { dest: 1, live: 0 }, view);
  if (G.dest) wmDrawFront(ctx, G.dest, bad, z, 1, { dest: 1, live: 0 }, view);
  if (G.front) wmDrawFront(ctx, G.front, bad, z, 1, { live: 0, wait: 1 }, view);
  if (G.aim) wmDrawAim(ctx, G.aim.x, G.aim.y, G.aim.r, C, z, 1, 0, false);
  if (G.dots.length && P.cmd !== 'push') G.dots.forEach((p) => { ctx.beginPath(); ctx.arc(p[0] + 0.5, p[1] + 0.5, 6.5 * px, 0, Math.PI * 2); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(10,14,20,0.95)'; ctx.fill(); ctx.strokeStyle = C.hi; ctx.lineWidth = 2.6 * px; ctx.stroke(); });
}
/** The colour a new army will have. */
function wmNextColor() { const used = agList(ME).map((g) => g.n); let n = 1; while (used.includes(n)) n++; return AGROUP.colors[(n - 1) % AGROUP.colors.length]; }

/* ------------------------------------------------------------------ the labels, over everything */

/** What army g's label says: its goal and what it is doing, in the words of its card (js/armies.js); `brief` (zoomed out): what it is doing alone, the drawing says the rest. */
function wmWords(g, brief) { const s = armySay(g, agStats(g)), goal = g.paused ? 'Your orders' : cmdGoalShort(g.ord); return !s ? goal : brief ? s : `${goal} · ${s[0].toLowerCase()}${s.slice(1)}`; }
/** Text's width, kept. */
function wmText(ctx, font, s) { const k = font + s; let w = WM.txt.get(k); if (w === undefined) { ctx.font = font; w = ctx.measureText(s).width; if (WM.txt.size > 300) WM.txt.clear(); WM.txt.set(k, w); } return w; }
const WM_FONT = "600 12.5px 'Chakra Petch', system-ui, sans-serif", WM_FONTN = "700 12.5px 'Chakra Petch', system-ui, sans-serif";
/** The parts of the screen labels keep off: the bars, the minimap, the cards, an open panel. */
function wmUi() {
  if (R.time - WM.uiAt < 1.5 && R.time >= WM.uiAt) return WM.ui;
  WM.uiAt = R.time; WM.ui = [];
  const add = (el) => { if (!el || el.hidden) return; const r = el.getBoundingClientRect(); if (r.width > 4 && r.height > 4 && r.width < R.w * 1.1 && r.height < R.h * 0.95) WM.ui.push([r.left, r.top, r.right, r.bottom]); };
  const bar = $('topbar'); if (bar && !bar.hidden) { const r = bar.getBoundingClientRect(); if (r.width > 4) WM.ui.push([r.left, r.top, r.right, barBottom()]); } // (the bar alone: the cards that hang under it are named below, and beside them the map is free)
  for (const id of ['bottombar', 'minimap', 'agcards', 'uc-card', 'objective', 'btn-msgs', 'banner', 'sheet', 'goal', 'selbar', 'groupbar', 'paint-bar', 'plan-banner', 'mp-banner', 'event-card', 'storm-card', 'nuke-card', 'gup-card', 'win-card', 'cmdmenu']) add(document.getElementById(id));
  const T = document.getElementById('toasts'); if (T) for (const el of T.children) add(el);
  return WM.ui;
}
/** Where army A's label may go, best first: [x, y (tiles), which way off it (a unit vector), how far (tiles), how close it may come (1: clear of all of it)]. */
function wmSpots(A) {
  const G = A.geo, out = [], here = wmHere(), on = G.arrows.filter((a) => (a.lev ?? here) === here);
  const arrow = on.find((a) => a.main) || on[0];
  const F = arrow && G.dest ? null : G.front && wmIn(G.front) ? G.front : G.dest && wmIn(G.dest) ? G.dest : null; // (its front above, the line to reach down in a cave: by the one in view)
  if (F) { // (behind the parts it holds, the middle ones first; further back where its robots stand)
    const P = F.parts.filter((p) => p.open), at = (P.length ? P : F.parts).map((p) => wmAt(p.C, p.C.len / 2)), sd = F.side, mid = at[at.length >> 1];
    at.sort((a, b) => dist2(a[0], a[1], mid[0], mid[1]) - dist2(b[0], b[1], mid[0], mid[1]));
    for (const m of at.slice(0, 4)) for (const d of [1.5, 3, 4.6]) out.push([m[0], m[1], m[3] * sd, -m[2] * sd, d]);
    // (off its two ends, beside the line; further back; in front of it)
    const a = P[0], b = P[P.length - 1], m = at[0];
    if (a) { const p = wmAt(a.C, 0), q = wmAt(b.C, b.C.len); out.push([p[0], p[1], -p[2], -p[3], 0.7, 0.75], [q[0], q[1], q[2], q[3], 0.7, 0.75]); }
    out.push([m[0], m[1], m[3] * sd, -m[2] * sd, 6.4], [m[0], m[1], -m[3] * sd, m[2] * sd, 1.5]);
  }
  if (arrow && arrow.sh) { const H = arrow.sh; for (const f of [0.45, 0.62, 0.28, 0.12, 0.8]) { const s = H.t0 + (H.L - H.t0) * f, m = wmAt(H.K, s), h = H.hw(Math.min(s, H.head)) + 0.2, up = m[2] > 0 ? 1 : -1; for (const c of [0.8, 1]) out.push([m[0], m[1], m[3] * up, -m[2] * up, h, c], [m[0], m[1], -m[3] * up, m[2] * up, h, c]); } }
  if (G.route) { const c = G.route; for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) { const m = wmAt(c, c.len * f), up = m[2] > 0 ? 1 : -1; out.push([m[0], m[1], m[3] * up, -m[2] * up, 0.9], [m[0], m[1], -m[3] * up, m[2] * up, 0.9]); } }
  if (G.fort) out.push([G.fort[0], G.fort[1], 0, 1, G.fort[2] + 0.5], [G.fort[0], G.fort[1], 0, -1, G.fort[2] + 0.5]);
  if (G.ring && !arrow) out.push([G.ring[0], G.ring[1], 0, 1, G.ring[2]], [G.ring[0], G.ring[1], 0, -1, G.ring[2]]);
  if (!out.length || ugTier(A.y) === here) out.push([A.x, A.y, 0, 1, 1.8], [A.x, A.y, 0, -1, 1.8]);
  return out;
}
/** The points of army A's drawing its label keeps off (tiles, about `gap` apart): [x, y, ...]. */
function wmBody(A, gap) {
  const G = A.geo, out = [], n = Math.max(1, Math.round(gap / WARMAP.step)), ring = (x, y, r) => { const m = Math.max(6, Math.ceil((r * 6.3) / gap)); for (let k = 0; k < m; k++) { const a = (k / m) * Math.PI * 2; out.push(x + Math.cos(a) * r, y + Math.sin(a) * r); } };
  for (const a of G.arrows) if (a.sh) { const H = a.sh, K = H.K; for (let k = Math.floor(H.t0 / WARMAP.step); k < K.n; k += n) { const h = k * WARMAP.step < H.head ? H.hw(k * WARMAP.step) : H.w * 0.92 * clamp((H.L - k * WARMAP.step) / Math.max(0.1, H.L - H.head), 0, 1); out.push(K.x[k], K.y[k]); if (h > gap * 0.4) out.push(K.x[k] - K.ty[k] * h, K.y[k] + K.tx[k] * h, K.x[k] + K.ty[k] * h, K.y[k] - K.tx[k] * h); } }
  for (const F of [G.front, G.dest]) if (F) for (const p of F.parts) if (p.open) for (let k = 0; k < p.C.n; k += n) out.push(p.C.x[k], p.C.y[k]);
  if (G.ring && (A.gather || G.grey || G.packs)) ring(G.ring[0], G.ring[1], G.ring[2]);
  if (G.aim) { out.push(G.aim.x, G.aim.y); ring(G.aim.x, G.aim.y, G.aim.r * 1.3); }
  if (G.fort) ring(G.fort[0], G.fort[1], G.fort[2] + 0.3);
  if (G.route) for (let k = 0; k < G.route.n; k += n) out.push(G.route.x[k], G.route.y[k]);
  if (G.packs && A.pk) for (const Q of A.pk.values()) for (let k = 0; k < Q.C.n; k += n) out.push(Q.C.x[k], Q.C.y[k]);
  if (S.uc && S.uc.open) for (let k = out.length - 2; k >= 0; k -= 2) if (ugTier(out[k + 1]) === 2 && !ucAt(tIdx(Math.floor(out[k]), Math.floor(out[k + 1])))) out.splice(k, 2); // (what would lie on the black round the great cavern is not drawn: no label stands by it)
  out.to = out.length; // (a label is about these: not about where nature closes a line)
  for (const F of [G.front, G.dest]) if (F) for (const p of F.parts) if (!p.open) for (let k = 0; k < p.C.n; k += n) out.push(p.C.x[k], p.C.y[k]);
  return out;
}
/**
 * What the labels keep off, counted so that any box on the screen is asked about at once: WM.tab holds, for each corner of a grid of WM_CELL pixels,
 * all that lies left of and above it (robots 45 each, the points of the orders drawn 90 each). wmUnder(x0, y0, x1, y1): what lies in that box.
 */
const WM_CELL = 8;
function wmCount(its) {
  const c = Math.ceil(R.w / WM_CELL) + 1, r = Math.ceil(R.h / WM_CELL) + 1; let T = WM.tab;
  if (!T || T.length !== c * r) T = WM.tab = new Int32Array(c * r); else T.fill(0);
  WM.tabC = c; WM.tabR = r;
  const add = (l, w) => { let n = 0; for (let q = 0; q < l.length; q += 2) { const p = worldToScreen(l[q], l[q + 1]), i = Math.floor(p.x / WM_CELL) + 1, j = Math.floor(p.y / WM_CELL) + 1; if (i > 0 && j > 0 && i < c && j < r) { T[j * c + i] += w; n++; } } return n; };
  add(WM.on2, 45); for (const it of its) { it.pts = it.own(); it.L.off = !add(it.pts, 90) && it.pts.length > 0; } // (off: nothing of it on the screen, so no label either)
  for (let j = 1; j < r; j++) { let s = 0; for (let i = 1, t = j * c + 1; i < c; i++, t++) { s += T[t]; T[t] = T[t - c] + s; } }
}
function wmUnder(x0, y0, x1, y1) {
  const c = WM.tabC, T = WM.tab, i0 = clamp(Math.round(x0 / WM_CELL), 0, c - 1), i1 = clamp(Math.round(x1 / WM_CELL), 0, c - 1), j0 = clamp(Math.round(y0 / WM_CELL), 0, WM.tabR - 1) * c, j1 = clamp(Math.round(y1 / WM_CELL), 0, WM.tabR - 1) * c;
  return T[j1 + i1] - T[j0 + i1] - T[j1 + i0] + T[j0 + i0];
}
/** Does the stretch from (x, y) on by (dx, dy) cross box b? */
function wmBoxHit(x, y, dx, dy, b) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[x, dx, b[0], b[2]], [y, dy, b[1], b[3]]]) {
    if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return false; continue; }
    const a = (lo - p) / d, c = (hi - p) / d; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); if (t0 > t1) return false;
  }
  return true;
}
/**
 * Labels put where there is room: `its` [{ L (what is kept of it from frame to frame: {}), w, h, at ([x, y] it belongs to), spots() (where it may go, best first: wmSpots), own() (the points
 * of its own drawing: wmBody), draw(x, y), C, click (one that is clicked: it stays put under the mouse) }...]. Each keeps off every order drawn, the robots, what is on the screen already (put) and the panels; one that
 * finds room only further off gets a thin line to what it is about. Weighed a few times a second; between, it glides after its place.
 */
function wmPlaceAll(ctx, its, z, put) {
  const ui = wmUi(), now = R.time - (WM.labAt || 0) > 0.25 || R.time < WM.labAt || its.length !== WM.labN || Math.abs(z - WM.labZ) > z * 0.02;
  const hit = (r, l) => { let k = 0; for (const q of l) { const w = Math.min(r[2], q[2]) - Math.max(r[0], q[0]), h = Math.min(r[3], q[3]) - Math.max(r[1], q[1]); if (w > 0 && h > 0) k += w * h; } return k; };
  const rect = (s, w, h) => { const q = worldToScreen(s[0] + s[2] * s[4], s[1] + s[3] * s[4]), d = ((Math.abs(s[2]) * w) / 2 + (Math.abs(s[3]) * h) / 2) * (s[5] || 1) + 7, x = q.x + s[2] * d, y = q.y + s[3] * d; return [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; }; // (clear of what it stands by, whichever way that runs)
  if (now) {
    WM.labAt = R.time; WM.labN = its.length; WM.labZ = z; wmCount(its);
  }
  const low = z > 20 ? 6 + z * 0.4 : 5, cost = (r) => hit(r, put) * 3 + hit([r[0] - 6, r[1] - 6, r[2] + 6, r[3] + 6], ui) * 3 + wmUnder(r[0] - 6, r[1] - 6, r[2] + 6, r[3] + low) + Math.max(0, 6 - r[0]) * 40 + Math.max(0, r[2] - R.w + 6) * 40 + Math.max(0, 6 - r[1]) * 40 + Math.max(0, r[3] - R.h + 6) * 40; // (a robot's number stands over it)
  const ease = 1 - Math.exp(-(R.dt || 0) * 7);
  for (const it of its) {
    const L = it.L, { w, h } = it;
    if (L.off) { L.s = L.x = null; continue; }
    const m = R.mouse, held = it.click && L.s && L.r && m && m.x >= L.r[0] - 3 && m.x <= L.r[2] + 3 && m.y >= L.r[1] - 3 && m.y <= L.r[3] + 3; // (the mouse is on a banner: it does not slip away from under it)
    if ((now && !held) || !L.s) {
      // (it stays where it is while it can: another spot only when this one is covered or off the screen)
      const sp = it.spots(), a = sp[0] || [it.at[0], it.at[1]], E = it.pts || (it.pts = it.own()), m = E.to ?? E.length, own = [];
      for (let q = 0; q < m; q += 2) { const p = worldToScreen(E[q], E[q + 1]); own.push(p.x, p.y); }
      let k0 = -1; const off = (r) => { let d = Infinity; k0 = -1; for (let q = 0; q < own.length; q += 2) { const dx = own[q] - clamp(own[q], r[0], r[2]), dy = own[q + 1] - clamp(own[q + 1], r[1], r[3]), e = dx * dx + dy * dy; if (e < d) { d = e; k0 = q; } } return k0 < 0 ? 0 : Math.sqrt(d); }; // (how far it is from what it is about)
      const worth = (t, most) => { const r = rect(t, w, h), c = cost(r); return c >= most ? c : c + off(r) * 1.3; };
      const was = L.s ? (L.k >= 0 && L.k < sp.length ? sp[L.k] : L.far) : null, c0 = was ? worth(was, Infinity) : Infinity;
      let s = was, bs = c0;
      if (c0 > 150 && !(was && R.time < L.wait && R.time > L.wait - 1.5)) { // (in a crowd: not all the time)
        let b = -1; bs = Infinity; L.wait = R.time + 1;
        for (let k = 0; k < sp.length; k++) { const c = worth(sp[k], bs) + k * 2; if (c < bs) { bs = c; b = k; s = sp[k]; } }
        if (bs > 60) for (const px of [24, 56, 92, 132, 180]) for (let q = 0; q < 12; q++) { const n = (q / 12) * Math.PI * 2 - Math.PI / 2, t = [a[0], a[1], Math.cos(n), Math.sin(n), px / z, 1], c = worth(t, bs) + 20; if (c < bs) { bs = c; s = t; b = -1; } } // (further off, on any side)
        if (was && bs > c0 - 80) s = was; else { L.k = b; L.far = b < 0 ? s : null; }
      }
      L.s = s; const r = rect(s, w, h), d0 = off(r); L.to = k0 < 0 ? it.at : [E[k0], E[k0 + 1]];
      if (k0 >= 0 && d0 > 20 && put.length) { // (its leader line goes round the counts and labels there: to the nearest point it can reach past them)
        let d1 = Infinity;
        for (let q = 0; q < own.length; q += 2) {
          const x = own[q], y = own[q + 1], dx = clamp(x, r[0], r[2]) - x, dy = clamp(y, r[1], r[3]) - y, e = Math.hypot(dx, dy); if (e >= d1 || e > d0 * 2.5 + 40) continue;
          if (!put.some((b) => wmBoxHit(x, y, dx, dy, b))) { d1 = e; L.to = [E[q], E[q + 1]]; }
        }
      }
    }
    const s = L.s, X = L.x;
    if (!X || Math.hypot(X[0] - s[0], X[1] - s[1]) > 40) L.x = [s[0], s[1], s[2], s[3], s[4], s[5] || 1]; else for (let k = 0; k < 6; k++) X[k] += ((k < 5 ? s[k] : s[5] || 1) - X[k]) * ease;
    const r = rect(L.x, w, h);
    if (r[2] < 0 || r[0] > R.w || r[3] < 0 || r[1] > R.h) continue;
    if (L.to) {
      const p = worldToScreen(L.to[0], L.to[1]), x = clamp(p.x, r[0], r[2]), y = clamp(p.y, r[1], r[3]);
      if (Math.hypot(p.x - x, p.y - y) > 20) {
        ctx.globalAlpha = 0.9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(p.x, p.y); ctx.strokeStyle = WM_DARK + '0.7)'; ctx.lineWidth = 3.4; ctx.stroke(); ctx.strokeStyle = it.C.c; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fillStyle = it.C.c; ctx.fill(); ctx.strokeStyle = WM_DARK + '0.8)'; ctx.lineWidth = 1; ctx.stroke();
      }
    }
    it.draw(Math.round((r[0] + r[2]) / 2), Math.round((r[1] + r[3]) / 2)); put.push(r); L.r = r;
  }
}
/** A label: its army's number on a diamond, then a few words. */
function wmPill(ctx, x, y, w, h, C, n, text, al, sel) {
  ctx.globalAlpha = al;
  const l = x - w / 2, t = y - h / 2, c = 5;
  ctx.beginPath(); ctx.moveTo(l + c, t); ctx.lineTo(l + w, t); ctx.lineTo(l + w, t + h - c); ctx.lineTo(l + w - c, t + h); ctx.lineTo(l, t + h); ctx.lineTo(l, t + c); ctx.closePath();
  ctx.fillStyle = sel ? 'rgba(6,11,18,0.94)' : 'rgba(6,11,18,0.84)'; ctx.fill(); ctx.strokeStyle = C.c; ctx.lineWidth = sel ? 2 : 1.2; ctx.stroke();
  let tx = l + 9;
  if (n) {
    const bx = l + 13, r = 9.5; ctx.fillStyle = C.c; ctx.beginPath(); ctx.moveTo(bx, y - r); ctx.lineTo(bx + r, y); ctx.lineTo(bx, y + r); ctx.lineTo(bx - r, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0a0f15'; ctx.font = WM_FONTN; ctx.textAlign = 'center'; ctx.fillText(String(n), bx, y + 0.7); tx = l + 28;
  }
  ctx.fillStyle = '#f2f8fc'; ctx.font = WM_FONT; ctx.textAlign = 'left'; ctx.fillText(text, tx, y + 0.7);
}
/** The labels, the gates' counts and the territories' numbers: over everything standing, at one size whatever the zoom. */
function warmapTop(ctx, z) {
  if (!wmShown()) return;
  const pick = UI.agPick && UI.agPick.cmd ? UI.agPick : null; if (!pick) wmStaffPick(ctx);
  if ((!WM.on || !S.agroups || !S.agroups.length) && !pick) return;
  const t0 = performance.now(), gs = WM.on ? agList(ME).filter((g) => cmdOn(g) && WM.g.get(g.id) && WM.g.get(g.id).geo && !(pick && pick.g === g.id)) : [], wide = cmdViewOn();
  ctx.save(); ctx.textBaseline = 'middle'; ctx.setLineDash([]); ctx.lineJoin = 'round';
  const put = (S.ug && R.linkHit ? R.linkHit : []).map((h) => [h.x, h.y, h.x + h.w, h.y + h.h]); // (what is on the screen already: the caves' names (js/hubs-ui.js), gates' counts, numbers, labels)
  const marks = (G, C, al, wait) => {
    for (const L of G.land) if (L.x !== undefined) {
      const q = worldToScreen(L.x, L.y), r = L.now ? 14 : 12, y = q.y - Math.max(16, z * 0.95); if (q.x < -20 || y < -20 || q.x > R.w + 20 || y > R.h + 20) continue;
      ctx.globalAlpha = al; ctx.beginPath(); ctx.arc(q.x, y, r, 0, Math.PI * 2); ctx.fillStyle = L.now ? C.c : 'rgba(6,11,18,0.9)'; ctx.fill(); ctx.strokeStyle = L.now ? 'rgba(6,11,18,0.9)' : C.c; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = L.now ? '#0a0f15' : C.hi; ctx.strokeStyle = C.hi; ctx.font = "700 15px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center';
      if (L.held || L.tick) { if (L.tick) ctx.strokeStyle = '#0a0f15'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(q.x - 5, y); ctx.lineTo(q.x - 1, y + 4.5); ctx.lineTo(q.x + 5.5, y - 4.5); ctx.stroke(); } else ctx.fillText(String(L.n), q.x, y + 1);
      put.push([q.x - r, y - r, q.x + r, y + r]);
    }
    if (G.front && z >= 20 && !G.grey) for (const K of G.front.gates) {
      const q = worldToScreen(K.x, K.y), e = worldToScreen(K.x - K.nx, K.y - K.ny), d = Math.hypot(e.x - q.x, e.y - q.y) || 1, o = Math.max(19, z * 0.72), x = q.x + ((e.x - q.x) / d) * o, y = q.y + ((e.y - q.y) / d) * o, w = K.n > 9 ? 40 : 33, h = 18, x0 = x - w / 2 + 16.5;
      if (x < -30 || y < -20 || x > R.w + 30 || y > R.h + 20) continue;
      ctx.globalAlpha = al; ctx.beginPath(); roundRect(ctx, x - w / 2, y - h / 2, w, h, 4); ctx.fillStyle = 'rgba(6,11,18,0.9)'; ctx.fill(); ctx.strokeStyle = K.n || G.Q || wait ? C.c : '#ff6b6b'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = C.c; ctx.fillRect(x0 - 11.5, y - 5, 2.6, 10); ctx.fillRect(x0 - 4.5, y - 5, 2.6, 10); ctx.fillRect(x0 - 12.5, y - 5, 11.6, 2.4);
      ctx.fillStyle = '#f2f8fc'; ctx.font = WM_FONTN; ctx.textAlign = 'center'; ctx.fillText(G.Q ? '?' : String(K.n), x0 + (K.n > 9 ? 10.5 : 7), y + 0.8);
      put.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]);
    }
  };
  for (const g of gs) { const A = WM.g.get(g.id); marks(A.geo, wmCol(agColor(g)), Math.min(1, A.str + 0.1), A.away || A.mov || A.mix < 1 || A.geo.dest); } // (nobody at a way in yet, but they are coming: not marked red)
  if (!(typeof natureTiltAt === 'function' && natureTiltAt(z))) { // (the lines, over the buildings they run under)
    const o = worldToScreen(0, 0); ctx.save(); ctx.translate(o.x, o.y); ctx.scale(z, z);
    for (const g of gs) { const A = WM.g.get(g.id), c = wmCol(A.geo.grey ? WARMAP.grey : agColor(g)), al = A.str * (g.paused ? 0.6 : 1) * A.mix; wmDrawOver(ctx, A.geo.dest, c, z, al, true); wmDrawOver(ctx, A.geo.front, c, z, al, false); }
    if (pick && WM.pick) { const c = WM.pick.bad ? wmCol('#ff6b6b') : wmCol(WM.pick.Q.g ? agColor(WM.pick.Q.g) : wmNextColor()); wmDrawOver(ctx, WM.pick.dest, c, z, 1, true); wmDrawOver(ctx, WM.pick.front, c, z, 1, false); }
    ctx.restore(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  }
  const pre = pick && WM.pick; if (pre) marks(pre, wmCol(pre.Q.g ? agColor(pre.Q.g) : wmNextColor()), 1);
  WM.put = put;
  if (!wide) {
    const its = gs.slice().sort((a, b) => (WM.g.get(b.id).sel ? 1 : 0) - (WM.g.get(a.id).sel ? 1 : 0) || a.id - b.id).map((g) => {
      const A = WM.g.get(g.id), C = wmCol(agColor(g)), brief = z < 23 && !A.sel;
      if (A.brief !== brief || A.paused !== g.paused || !(R.time - A.wordAt < 0.25 && R.time >= A.wordAt)) { A.words = wmWords(g, brief); A.wordAt = R.time; A.brief = brief; A.paused = g.paused; } // (looked up now and then)
      const text = A.words;
      return { L: A.lab || (A.lab = {}), w: Math.round(wmText(ctx, WM_FONT, text)) + 38, h: 24, at: [A.x, A.y], spots: () => wmSpots(A), own: () => wmBody(A, 14 / z), C, draw(x, y) { wmPill(ctx, x, y, this.w, 24, C, g.n, text, A.sel ? 1 : Math.min(1, A.str + 0.22), A.sel); } };
    });
    wmPlaceAll(ctx, its, z, put);
  }
  if (pre && (pre.say || pre.bad) && R.mouse) {
    const C = wmCol(pre.bad ? '#ff6b6b' : pre.Q.g ? agColor(pre.Q.g) : wmNextColor()), text = pre.bad || pre.say[0].toUpperCase() + pre.say.slice(1), w = Math.round(wmText(ctx, WM_FONT, text)) + (pre.Q.g ? 38 : 18), m = R.mouse, y = clamp(m.y + 26, 20, R.h - 20 - (pre.size ? 54 : 0));
    const end = wmUi().reduce((e, b) => (b[0] > m.x && b[1] < y + 12 && b[3] > y - 12 ? Math.min(e, b[0]) : e), R.w), x = clamp(m.x + 18 + w / 2, w / 2 + 6, Math.max(w / 2 + 6, end - w / 2 - 6)); // (never under the cards)
    wmPill(ctx, x, y, w, 24, C, pre.Q.g ? pre.Q.g.n : 0, text, 1, true);
    if (pre.size) wmSizePills(ctx, pre.size, x - w / 2, y + 27, C);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  WM.msTop = (WM.msTop || 0) + (performance.now() - t0 - (WM.msTop || 0)) * 0.05;
}

/* ------------------------------------------------------------------ the command view's banners */

/**
 * The armies' banners in the command view (Tab, or zoomed far out), while orders are shown: small ones that stand aside from the lines and arrows, with a thin
 * line to what each is about, so that the orders stay the thing you see. The big ones of js/render.js (drawCommandView) are for orders hidden. A banner's click and drag
 * are as they were (UI.cmdIcons: js/ui.js cmdGrab).
 */
function wmBanners(ctx, ox, oy, z) {
  UI.cmdIcons = [];
  if (typeof drawFrontsCmd === 'function') drawFrontsCmd(ctx, ox, oy, z);
  const at = new Map(), H = 21, F1 = "700 12px 'Chakra Petch', system-ui, sans-serif", F2 = "600 10.5px 'Chakra Petch', system-ui, sans-serif", put = (WM.put || []).concat((typeof FR !== 'undefined' && FR.tags ? FR.tags : []).map((q) => [q.x, q.y, q.x + q.w, q.y + q.h]));
  const gs = agList(ME); for (const g of gs) at.set(g.id, { us: [], n: 0, hp: 0, max: 0 });
  for (const u of S.bots) { if (u.dead || !u.grp || u.owner !== ME) continue; const a = at.get(u.grp); if (!a) continue; a.n++; a.hp += u.hp; a.max += u.maxHp; if (armyOut(u)) a.us.push(u); }
  ctx.save(); ctx.textBaseline = 'middle'; ctx.setLineDash([]); ctx.lineJoin = 'round';
  for (const g of gs) { const a = at.get(g.id), r = rallyById(g.flag), m = a.us.length ? cmdMiddle(a.us) : r || { x: 0, y: 0 }; a.x = m.x; a.y = m.y; } // (js/sim.js: robots riding a Troop Carrier are where that is)
  const its = gs.filter((g) => !S.ug || ugRow(at.get(g.id).y) === ugOn()).map((g) => { // (down in a cave, or above it: not on the level in view)
    const a = at.get(g.id), r = rallyById(g.flag), C = wmCol(agColor(g)), A = cmdOn(g) ? WM.g.get(g.id) : null, x = a.x, y = a.y, drag = UI.cmdDrag && UI.cmdDrag.n === g.n;
    if (!(A && A.geo) && r && a.us.length && ugSame(y, r.y) && dist2(x, y, r.x, r.y) > 2.25) { // (its flag away from its units: a line there, an arrowhead at the end)
      const p = worldToScreen(x, y), f = worldToScreen(r.x, r.y), an = Math.atan2(f.y - p.y, f.x - p.x), q = 9; ctx.globalAlpha = 1; ctx.strokeStyle = ctx.fillStyle = C.c; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(f.x - Math.cos(an) * q * 0.6, f.y - Math.sin(an) * q * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - Math.cos(an - 0.45) * q, f.y - Math.sin(an - 0.45) * q); ctx.lineTo(f.x - Math.cos(an + 0.45) * q, f.y - Math.sin(an + 0.45) * q); ctx.closePath(); ctx.fill();
    }
    let L = A ? A.ban || (A.ban = {}) : WM.ban.get(g.id); if (!L) WM.ban.set(g.id, (L = {}));
    const num = cmdOn(g) ? String(a.n) : `${a.n}/${g.size}`, word = cmdvWord(g).toUpperCase(), wn = Math.ceil(wmText(ctx, F1, num)), w = 27 + wn + (word ? 6 + Math.ceil(wmText(ctx, F2, word)) : 0) + 8, hp = a.max ? a.hp / a.max : 0, sel = A && A.sel;
    return { L, w, h: H, at: [x, y], C, click: 1, own: () => (A && A.geo ? wmBody(A, 14 / z) : []), spots: () => (A && A.geo ? wmSpots(A) : [[x, y, 0, -1, 1], [x, y, 0, 1, 1], [x, y, 1, 0, 1], [x, y, -1, 0, 1]]), draw(cx, cy) {
      const l = cx - w / 2, t = cy - H / 2; ctx.globalAlpha = 1; ctx.fillStyle = drag ? 'rgba(10,28,40,0.97)' : 'rgba(6,11,18,0.88)'; ctx.fillRect(l, t, w, H); ctx.strokeStyle = C.c; ctx.lineWidth = drag || sel ? 2 : 1; ctx.strokeRect(l + 0.5, t + 0.5, w - 1, H - 1);
      const bx = l + 13, by = cy - 1, q = 7.5; ctx.fillStyle = C.c; ctx.beginPath(); ctx.moveTo(bx, by - q); ctx.lineTo(bx + q, by); ctx.lineTo(bx, by + q); ctx.lineTo(bx - q, by); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0a0f15'; ctx.font = "700 11px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.fillText(String(g.n), bx, by + 0.6);
      ctx.textAlign = 'left'; ctx.fillStyle = '#f2f8fc'; ctx.font = F1; ctx.fillText(num, l + 25, by + 0.6); ctx.fillStyle = g.paused ? '#ffcf4a' : '#a9c4d1'; ctx.font = F2; ctx.fillText(word, l + 31 + wn, by + 0.6);
      ctx.fillStyle = 'rgba(157,188,203,0.2)'; ctx.fillRect(l + 3, t + H - 4, w - 6, 2); ctx.fillStyle = cbc(hp >= 0.66 ? '#7dffa0' : hp >= 0.33 ? '#ffcf4a' : '#ff6b6b'); ctx.fillRect(l + 3, t + H - 4, (w - 6) * hp, 2); // (its health)
      UI.cmdIcons.push({ n: g.n, x: l, y: t, w, h: H });
    } };
  });
  wmPlaceAll(ctx, its, z, put);
  // Dragging a banner: a line to where it would attack.
  const d = UI.cmdDrag, ic = d && d.moved ? UI.cmdIcons.find((q) => q.n === d.n) : null, g = ic ? agByN(d.n) : null;
  if (g) {
    const c = agColor(g); ctx.globalAlpha = 1; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.beginPath(); ctx.moveTo(clamp(d.x, ic.x, ic.x + ic.w), clamp(d.y, ic.y, ic.y + ic.h)); ctx.lineTo(d.x, d.y); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(d.x, d.y, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.font = "700 12px 'Chakra Petch', system-ui, sans-serif"; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.fillStyle = '#fff'; ctx.strokeText('ATTACK HERE', d.x, d.y - 22); ctx.fillText('ATTACK HERE', d.x, d.y - 22);
  }
  ctx.restore(); ctx.globalAlpha = 1;
}
if (typeof drawCommandView === 'function') { const big = drawCommandView; drawCommandView = function (ctx, ox, oy, z) { if (WM.on && cmdViewOn() && agList(ME).some((g) => cmdOn(g))) wmBanners(ctx, ox, oy, z); else big(ctx, ox, oy, z); }; }

/* ------------------------------------------------------------------ the minimap */

/** The orders on the minimap (k pixels a tile): the same picture, small: lines, arrows, targets. */
function warmapMini(ctx, k) {
  if (!wmShown() || !WM.on || !S.agroups) return;
  const line = (C, a, b, w, c, dash) => { ctx.beginPath(); for (let s = a, f = 1; ; s = Math.min(b, s + 1.5)) { const q = wmAt(C, s); if (f) { ctx.moveTo(q[0] * k, q[1] * k); f = 0; } else ctx.lineTo(q[0] * k, q[1] * k); if (s >= b - 1e-6) break; } ctx.setLineDash([]); ctx.strokeStyle = 'rgba(4,8,13,0.8)'; ctx.lineWidth = w + 1.8; ctx.stroke(); if (dash) ctx.setLineDash(dash); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]); };
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
  for (const g of agList(ME)) {
    const A = WM.g.get(g.id); if (!A || !A.geo || !cmdOn(g)) continue;
    const G = A.geo, c = G.grey ? WARMAP.grey : agColor(g), w = A.sel ? 2.6 : 2;
    if (g.paused) ctx.globalAlpha = 0.5; else ctx.globalAlpha = 1;
    for (const L of G.land) if (!L.theirs) { ctx.save(); ctx.scale(k, k); ctx.strokeStyle = c; ctx.lineWidth = 1.3 / k; ctx.stroke(L.edge); ctx.restore(); }
    for (const F of [G.front, G.dest]) if (F) {
      for (const p of F.parts) if (p.open) line(p.C, 0, p.C.len, w, c, F === G.dest ? [3, 2] : null);
      if (F.shut) { ctx.save(); ctx.scale(k, k); ctx.globalAlpha *= 0.75; ctx.strokeStyle = c; ctx.lineWidth = 1 / k; ctx.setLineDash([1.5 / k, 1.5 / k]); ctx.stroke(F.shut); ctx.restore(); }
    }
    for (const a of G.arrows) {
      const K = a.sh ? a.sh.K : a.C, s0 = a.sh ? a.sh.t0 : 0, L = K.len, q = Math.max(4.5, 1.6 * k), e = Math.max(s0, L - (q * 0.7) / k);
      if (e > s0) line(K, s0, e, w, c, A.gather ? [3, 2] : null);
      const t = wmAt(K, L), b = wmAt(K, Math.max(0, L - 2)), d = Math.hypot(t[0] - b[0], t[1] - b[1]) || 1, ux = (t[0] - b[0]) / d, uy = (t[1] - b[1]) / d, x = t[0] * k, y = t[1] * k;
      ctx.beginPath(); ctx.moveTo(x + ux, y + uy); ctx.lineTo(x - ux * q - uy * q * 0.62, y - uy * q + ux * q * 0.62); ctx.lineTo(x - ux * q + uy * q * 0.62, y - uy * q - ux * q * 0.62); ctx.closePath(); ctx.strokeStyle = 'rgba(4,8,13,0.8)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.fillStyle = c; ctx.fill();
      if (A.live > 0.3 && !G.grey) { const s = s0 + ((WM.t * 7) % Math.max(2, L - s0)), m = wmAt(K, s); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(m[0] * k, m[1] * k, 1.5, 0, Math.PI * 2); ctx.fill(); }
    }
    if (G.aim) { ctx.beginPath(); ctx.arc(G.aim.x * k, G.aim.y * k, 3.6, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(4,8,13,0.8)'; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = WARMAP.mark; ctx.lineWidth = 1.4; ctx.stroke(); }
    if (G.packs) for (const p of g.ord.pk || []) if (p.ph !== 'home') { ctx.beginPath(); ctx.arc((p.a[0] + 0.5) * k, (p.a[1] + 0.5) * k, 2.2, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = 'rgba(4,8,13,0.8)'; ctx.lineWidth = 1; ctx.stroke(); }
    if (G.route) line(G.route, 0, G.route.len, w, c, [3, 2]);
    if (G.fort) { ctx.beginPath(); ctx.arc(G.fort[0] * k, G.fort[1] * k, 4, 0, Math.PI * 2); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); }
  }
  ctx.restore();
}

if (typeof document !== 'undefined' && typeof setInterval === 'function') setInterval(warmapTag, 700);

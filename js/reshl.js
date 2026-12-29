'use strict';
/*
 * Terrafall — Highlight a resource (the owner's request, Dec 20 2026: "a way to highlight a certain resource on the map
 * ... just to assist in finding where resources are and planning"). The FIND tag at the minimap's foot (#mm-res) opens
 * the picker: every kind of deposit on this map with what is left of it; Shift+X steps through them; Esc (or picking the
 * lit one again) turns it off.
 *
 *  - The minimap: everything else dims under a dark veil; the picked kind's deposits show bright and enlarged, each
 *    field ringed (red where it lies on a rival's land). Hover a field for what it holds; a click near one jumps there.
 *  - The map: every deposit of the kind in view gets a pulsing outline (dashed red on a rival's land), each field a tag
 *    with what is left; the nearest fields off the screen get arrows at its edge with their distance, and a click on an
 *    arrow takes the camera there.
 *
 * What it shows is only what the map already shows: there is no fog of war, and hidden seams count only once a drill of
 * yours has found them (seamFound). Display only: worked out from S and never written to it (hashState is untouched, so
 * multiplayer and co-op are unaffected: each player picks their own). The fields are grouped (tiles within 2 of each
 * other) at most once every RHL_EVERY seconds while it is on, not per frame; drawing walks only the fields in view.
 */

const RHL_EVERY = 1; // seconds between regroupings of the picked kind's fields while it shows
const RHL_ARROWS = 4; // arrows to the nearest fields off the screen
const RHL_FOE = '#ff4d4d';

/** The kinds of deposit: `res` a deposit type (S.res), `seam` found seams of that good, `fert` fertile soil, `scrap` war scrap. */
const RHL_KINDS = [
  { k: 'ore', name: 'Ore', unit: 'Ore', res: R_ORE, seam: 'ore', col: '#ff8a3d' },
  { k: 'crystal', name: 'Crystal', unit: 'Crystal', res: R_CRYSTAL, seam: 'crystal', col: '#b98cff' },
  { k: 'stone', name: 'Stone', sub: 'boulders', unit: 'Stone', res: R_BOULDER, col: '#d8d0c2' },
  { k: 'fiber', name: 'Fiber', sub: 'stalk groves', unit: 'Fiber', res: R_STALK, col: '#3fd8a6' },
  { k: 'vein', name: 'Bloom veins', sub: 'Fiber', unit: 'Fiber', res: R_VEIN, col: '#d68cff' },
  { k: 'oil', name: 'Oil seeps', sub: 'Crude', unit: 'Crude', res: R_OIL, col: '#ffd45a' },
  { k: 'uranium', name: 'Uranium', unit: 'Uranium', res: R_URANIUM, col: '#9dff3a' },
  { k: 'titanium', name: 'Titanium', unit: 'Titanium', res: R_TITANIUM, col: '#cddef6' },
  { k: 'fert', name: 'Fertile soil', sub: 'Bio Farms', unit: 'tiles', fert: true, col: '#c8d45a' },
  { k: 'scrap', name: 'Scrap', sub: 'Alloy', unit: 'Alloy', scrap: true, col: '#8ec3e6' },
];

const RHL = { on: '', of: null, data: null, at: -99, pick: false, arrows: [], tot: null, totAt: -99, found: null, ms: 0 };

function rhlKind(k) { return RHL_KINDS.find((d) => d.k === k) || null; }

/** Each tile of kind `d` that the player can see, on the level in view (caves under the map: those it knows): calls f(t, amount). */
function rhlEach(d, f) {
  const N = S.W * S.H, below = ugOn();
  if (S.fog) { const g = f; f = (t, a) => { if (!fogDark(t)) g(t, a); }; } // (Fog of war: only on ground you've seen)
  if (below) { if (d.res) for (let t = N; t < S.res.length; t++) if (S.res[t] === d.res && S.amt[t] > 0 && ugKnownAt(t % S.W, (t / S.W) | 0) && ucxSaw(t)) f(t, S.amt[t]); return; } // (in the great cavern: what has been seen of it)
  if (d.res) { for (let t = 0; t < N; t++) if (S.res[t] === d.res && S.amt[t] > 0) f(t, S.amt[t]); }
  else if (d.fert) { if (S.fert) for (let t = 0; t < N; t++) if (S.fert[t] && S.terrain[t] === T_GROUND && !S.bAt[t] && !S.res[t]) f(t, 1); }
  else if (d.scrap) { for (const s of S.scrap || []) if (s && s.n > 0) { const i = Math.floor(s.x), j = Math.floor(s.y); if (inMap(i, j)) f(tIdx(i, j), s.n); } }
  if (d.seam && S.seams && typeof seamFound === 'function') {
    for (const s of S.seams) if (s.g === d.seam && s.n > 0 && seamFound(s, ME) && s.t && s.t.length) for (const t of s.t) f(t, s.n / s.t.length);
  }
}

/** What's left of every kind on the map: { k: { n tiles, amt } } (for the picker; once a second while it's open). */
function rhlTotals() {
  if (RHL.tot && RHL.totOf === S && R.time - RHL.totAt < 1) return RHL.tot;
  const o = {};
  for (const d of RHL_KINDS) { const v = { n: 0, amt: 0 }; rhlEach(d, (t, a) => { v.n++; v.amt += a; }); o[d.k] = v; }
  RHL.tot = o; RHL.totOf = S; RHL.totAt = R.time;
  return o;
}

/** The picked kind's fields: tiles within 2 of each other grouped; each with its middle, box, amount and whose land it is on. */
function rhlGroup(d) {
  const W = S.W, H = mapRows(), amt = new Map();
  rhlEach(d, (t, a) => amt.set(t, (amt.get(t) || 0) + a));
  const seen = new Set(), fields = [], foeT = new Set();
  for (const t0 of amt.keys()) {
    if (seen.has(t0)) continue;
    const F = { tiles: [], amt: 0, x0: W, y0: H, x1: 0, y1: 0, sx: 0, sy: 0, foe: 0, own: 0 };
    const q = [t0]; seen.add(t0);
    while (q.length) {
      const t = q.pop(), i = t % W, j = (t / W) | 0, o = S.owner[t];
      F.tiles.push(t); F.amt += amt.get(t); F.sx += i; F.sy += j;
      if (i < F.x0) F.x0 = i; if (j < F.y0) F.y0 = j; if (i > F.x1) F.x1 = i; if (j > F.y1) F.y1 = j;
      if (o >= 0 && foes(o, ME)) { F.foe++; foeT.add(t); } else if (o >= 0) F.own++;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= W || b >= H) continue;
        const u = b * W + a;
        if (amt.has(u) && !seen.has(u)) { seen.add(u); q.push(u); }
      }
    }
    F.x = F.sx / F.tiles.length + 0.5; F.y = F.sy / F.tiles.length + 0.5;
    F.rival = F.foe * 2 > F.tiles.length; // (most of it on a rival's land)
    fields.push(F);
  }
  return { of: S, k: d.k, fields, foeT, amt: [...amt.values()].reduce((s, v) => s + v, 0) };
}

/** The picked kind's fields, regrouped at most every RHL_EVERY seconds (deposits are dug out, fall from the Ring, ripen...). */
function rhlData() {
  const d = rhlKind(RHL.on);
  if (!d || !S) return null;
  if (!RHL.data || RHL.data.of !== S || RHL.data.k !== d.k || R.time - RHL.at >= RHL_EVERY || R.time < RHL.at) {
    const t0 = performance.now();
    RHL.data = rhlGroup(d); RHL.at = R.time;
    RHL.ms = performance.now() - t0;
  }
  return RHL.data;
}

function rhlNum(v) { v = Math.round(v); return v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v); }
function rhlAmtText(d, F) { return d.fert ? `${F.tiles.length} tile${F.tiles.length === 1 ? '' : 's'}` : `${rhlNum(F.amt)} ${d.unit}`; }

/* ------------------------------------------------------------------ turning it on and off */

/** Highlight kind k ('' or the lit one again: off). */
function rhlSet(k, quiet) {
  if (!S) return;
  const was = RHL.on;
  RHL.on = k && k !== was ? k : '';
  RHL.of = S; RHL.data = null; RHL.arrows = [];
  if (typeof MM !== 'undefined') MM.overAt = -99; // (the minimap's layer drawn again now)
  if (RHL.on) {
    const d = rhlKind(RHL.on), D = rhlData();
    RHL.found = { s: S, k: new Set([...(RHL.found && RHL.found.s === S ? RHL.found.k : []), RHL.on]) }; // (a mission's goal: Frontier, js/missions.js)
    if (!quiet && typeof toast === 'function') {
      const n = D.fields.length, rival = D.fields.filter((F) => F.rival).length;
      toast(n ? `${d.name}: ${n} field${n === 1 ? '' : 's'}, ${d.fert ? `${D.fields.reduce((s, F) => s + F.tiles.length, 0)} tiles` : `${rhlNum(D.amt)} ${d.unit} left`}${rival ? ` (${rival} on a rival's land, in red)` : ''}. Arrows at the screen's edge point to the nearest; click one to go there. Shift+X for the next kind, Esc turns it off.`
        : `No ${d.name.toLowerCase()} left on this map that you know of.`, n ? 'info' : 'warn');
    }
  }
  if (typeof sfx === 'function' && !quiet) sfx('click');
  rhlTag(); rhlPicker();
}

/** Shift+X: the next kind there is any of on this map (after the last, off). */
function rhlCycle() {
  if (!S || typeof UI === 'undefined' || !UI.inGame) return;
  const tot = rhlTotals(), have = RHL_KINDS.filter((d) => tot[d.k].n > 0);
  if (!have.length) { if (typeof toast === 'function') toast('No deposits left on this map.', 'warn'); return; }
  const i = have.findIndex((d) => d.k === RHL.on);
  rhlSet(i + 1 < have.length ? have[i + 1].k : RHL.on);
}

/** Esc: the picker shuts first, then the highlight goes. True if it did something. */
function rhlEsc() {
  if (RHL.pick) { rhlPickOpen(false); return true; }
  if (RHL.on) { rhlSet(RHL.on); return true; }
  return false;
}

/* ------------------------------------------------------------------ drawing: the minimap */

/** Over the great cavern the minimap has a scale and a corner of its own (ucxMini, js/deep-ui.js) and shows nothing of the caves: that, else null. */
function rhlDeep() { return ugOn() && dlAt() ? ucxMini() : null; }

/** Over the minimap's layer (minimapOverlay, MM_OVER_HZ a second): the rest veiled, the picked kind bright and big. */
function rhlMini(ctx, sx, sy) {
  const D = rhlData(), d = rhlKind(RHL.on), M = rhlDeep(), at = (F) => !M || F.y0 >= dlTop();
  if (!D || !d) return;
  ctx.save();
  ctx.fillStyle = 'rgba(4,6,10,0.62)'; ctx.fillRect(0, 0, MM.w, MM.h);
  if (M) ctx.translate(-M.x * sx, -M.y * sy); else if (ugOn()) ctx.translate(0, -S.ug.k * sy);
  const W = S.W, l = D.fields.filter(at), s = Math.max(2.2, sx * 1.7), pulse = LESS_MOTION && LESS_MOTION.matches ? 0.75 : 0.55 + 0.45 * Math.sin(R.time * 4);
  if (M) { // (there each field is one smooth patch, as on the map under it)
    ctx.save(); ctx.scale(sx, sy); ctx.lineJoin = 'round'; ctx.fillStyle = d.col; const P = l.map((F) => ugPathOf(ugTrace(new Set(F.tiles), W, 0)));
    for (const [c, w] of [['rgba(0,0,0,0.75)', 2.6], [d.col, 1.2]]) { ctx.strokeStyle = c; ctx.lineWidth = w / sx; for (const p of P) ctx.stroke(p); } for (const p of P) ctx.fill(p); ctx.restore();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  if (!M) for (const F of l) for (const t of F.tiles) ctx.fillRect(((t % W) + 0.5) * sx - s / 2 - 0.6, (((t / W) | 0) + 0.5) * sy - s / 2 - 0.6, s + 1.2, s + 1.2);
  ctx.fillStyle = d.col;
  if (!M) for (const F of l) for (const t of F.tiles) ctx.fillRect(((t % W) + 0.5) * sx - s / 2, (((t / W) | 0) + 0.5) * sy - s / 2, s, s);
  ctx.lineWidth = 1.2;
  for (const F of l) {
    const r = Math.max(3.5, Math.hypot((F.x1 - F.x0 + 1) * sx, (F.y1 - F.y0 + 1) * sy) / 2 + 2);
    ctx.strokeStyle = F.rival ? RHL_FOE : d.col; ctx.globalAlpha = F.rival ? 0.9 : 0.35 + 0.5 * pulse;
    ctx.beginPath(); ctx.arc(F.x * sx, F.y * sy, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** The field under minimap point (x, y) in CSS pixels, if one is near. */
function rhlMiniField(x, y) {
  const D = RHL.on ? rhlData() : null;
  if (!D || !MM.w) return null;
  const M = rhlDeep(), sx = M ? M.s : MM.w / S.W, sy = M ? M.s : MM.h / S.H;
  if (M) { x += M.x * sx; y += M.y * sy; } else if (ugOn()) y += S.ug.k * sy;
  let best = null, bd = 64; // (8 px)
  for (const F of D.fields) {
    if (M && F.y0 < dlTop()) continue;
    const dx = Math.max(F.x0 * sx - x, 0, x - (F.x1 + 1) * sx), dy = Math.max(F.y0 * sy - y, 0, y - (F.y1 + 1) * sy), dd = dx * dx + dy * dy;
    if (dd < bd || (dd === 0 && bd === 0 && (F.x * sx - x) ** 2 + (F.y * sy - y) ** 2 < (best.x * sx - x) ** 2 + (best.y * sy - y) ** 2)) { bd = dd; best = F; }
  }
  return best;
}

/* ------------------------------------------------------------------ drawing: the map */

/** Over the map (after the buildings, before the minimap): outlines in view, the fields' tags, arrows to those off screen. */
function rhlOver(ctx, ox, oy, z) {
  if (!RHL.on || typeof UI === 'undefined' || !UI.inGame || UI.photo) { RHL.arrows = []; return; }
  const D = rhlData(), d = rhlKind(RHL.on);
  if (!D || !d) return;
  const W = S.W, still = LESS_MOTION && LESS_MOTION.matches, pulse = still ? 0.7 : 0.5 + 0.5 * Math.sin(R.time * 4.5);
  // (zoomed far out the map is drawn tilted, js/nature.js: the rings, tags and arrows follow it, the tiles' outlines are left out)
  const tilt = typeof natureTiltAt === 'function' && natureTiltAt(z) > 0;
  const pt = (wx, wy) => (tilt ? natureWarpPt(ox + wx * z, oy + wy * z) : { x: ox + wx * z, y: oy + wy * z });
  const vx0 = -ox / z, vy0 = -oy / z, vx1 = (R.w - ox) / z, vy1 = (R.h - oy) / z;
  const onScreen = (F) => {
    if (!tilt) return F.x1 + 1 >= vx0 && F.x0 <= vx1 && F.y1 + 1 >= vy0 && F.y0 <= vy1;
    const p = pt(F.x, F.y);
    return p.x >= 0 && p.x <= R.w && p.y >= 0 && p.y <= R.h;
  };
  const seen = D.fields.filter(onScreen);
  ctx.save();
  ctx.lineJoin = 'round';
  const tiles = z >= 9 && !tilt;
  if (tiles) {
    // each deposit: a glow and a crisp line round its tile (dashed red on a rival's land)
    const mine = new Path2D(), foe = new Path2D(), m = Math.max(1, z * 0.06);
    for (const F of seen) for (const t of F.tiles) {
      const i = t % W, j = (t / W) | 0;
      if (i + 1 < vx0 || i > vx1 || j + 1 < vy0 || j > vy1) continue;
      (D.foeT.has(t) ? foe : mine).rect(ox + i * z + m, oy + j * z + m, z - 2 * m, z - 2 * m);
    }
    ctx.globalAlpha = 0.22 + 0.3 * pulse; ctx.lineWidth = Math.max(4, z * 0.22);
    ctx.strokeStyle = d.col; ctx.stroke(mine); ctx.strokeStyle = RHL_FOE; ctx.stroke(foe);
    ctx.globalAlpha = 0.75 + 0.25 * pulse; ctx.lineWidth = Math.max(1.5, z * 0.06);
    ctx.strokeStyle = d.col; ctx.stroke(mine);
    ctx.setLineDash([Math.max(3, z * 0.18), Math.max(2, z * 0.12)]); ctx.strokeStyle = RHL_FOE; ctx.stroke(foe); ctx.setLineDash([]);
  }
  // each field: a ring zoomed out, and its tag (what's left), tags kept from lying on one another
  ctx.globalAlpha = 1;
  ctx.font = '700 11px "Chakra Petch", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const boxes = [], free = (b) => !boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  const tag = (x, y, text, col) => {
    const w = ctx.measureText(text).width + 12, b = { x0: x - w / 2, x1: x + w / 2, y0: y - 9, y1: y + 9 };
    if (!free(b)) return false;
    boxes.push(b); rhlPill(ctx, x, y, text, col);
    return true;
  };
  for (const F of seen) {
    const c = pt(F.x, F.y), col = F.rival ? RHL_FOE : d.col, r = Math.max(10, (Math.hypot(F.x1 - F.x0 + 1, F.y1 - F.y0 + 1) * z) / 2 + 4);
    if (!tiles) {
      ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.globalAlpha = 0.45 + 0.5 * pulse;
      if (F.rival) ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    tag(c.x, tiles ? oy + F.y0 * z - 9 : c.y - r - 9, rhlAmtText(d, F) + (F.rival ? ' · rival land' : ''), col);
  }
  // arrows at the screen's edge to the nearest fields off it, clear of the top bar, the bottom bar and the minimap; and beside
  // the open picker, to those that lie behind it
  RHL.arrows = [];
  const pk = RHL.pickRect, on = (p, m) => !!pk && p.x > pk.left - m && p.x < pk.right + m && p.y > pk.top - m && p.y < pk.bottom + m;
  const cxS = R.w / 2, cyS = R.h / 2, wc = { x: (cxS - ox) / z, y: (cyS - oy) / z };
  const off = D.fields.filter((F) => !onScreen(F) || on(pt(F.x, F.y), 0)).map((F) => ({ F, d: Math.hypot(F.x - wc.x, F.y - wc.y) })).sort((a, b) => a.d - b.d);
  const top = Math.min(150, R.h * 0.25), bot = Math.max(top + 40, R.h - 128), lft = 40, rgt = Math.max(lft + 40, R.w - 40), mm = RHL.mmRect;
  for (const { F, d: dist } of off) {
    if (RHL.arrows.length >= RHL_ARROWS) break;
    const p = pt(F.x, F.y), dx = p.x - cxS, dy = p.y - cyS;
    if (!dx && !dy) continue;
    // where the line from the middle of the screen to the field meets the inset frame
    const k = Math.min(dx > 0 ? (rgt - cxS) / dx : dx < 0 ? (lft - cxS) / dx : Infinity, dy > 0 ? (bot - cyS) / dy : dy < 0 ? (top - cyS) / dy : Infinity);
    let ax = cxS + dx * k, ay = cyS + dy * k;
    if (mm && ax > mm.left - 24 && ay < mm.bottom + 24) ay = Math.min(bot, mm.bottom + 30); // (under the minimap, not over it)
    const hid = on(p, 0), by = hid || on({ x: ax, y: ay }, 16);
    if (by) { ax = pk.left - 22; if (hid) ay = p.y; if (ax < lft) continue; }
    if (RHL.arrows.some((a) => Math.hypot(a.x - ax, a.y - ay) < 44)) continue; // (one arrow a direction: the nearest)
    const ang = hid ? 0 : Math.atan2(dy, dx), col = F.rival ? RHL_FOE : d.col;
    const text = `${rhlAmtText(d, F)} · ${Math.round(dist)} tiles`, hw = ctx.measureText(text).width / 2 + 10, side = Math.abs(Math.cos(ang)) > 0.7;
    const lx = by ? pk.left - 6 - hw : clamp(side ? ax : ax - Math.cos(ang) * 40, hw, R.w - hw), ly = side ? ay + 27 : clamp(ay - Math.sin(ang) * 28, top - 22, bot + 22); // (at a side: under the arrow)
    if (!tag(lx, ly, text, col)) continue;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(8,10,16,0.85)'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke();
    const nudge = still ? 0 : 2 * Math.sin(R.time * 5);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(10 + nudge, 0); ctx.lineTo(-4 + nudge, -7); ctx.lineTo(-1 + nudge, 0); ctx.lineTo(-4 + nudge, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
    RHL.arrows.push({ x: ax, y: ay, lx, ly, F });
  }
  ctx.restore();
}

/** A small dark tag with coloured text, centred on (x, y). */
function rhlPill(ctx, x, y, text, col) {
  const w = ctx.measureText(text).width + 12, h = 16;
  ctx.fillStyle = 'rgba(8,10,16,0.82)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, 4); else ctx.rect(x - w / 2, y - h / 2, w, h);
  ctx.fill();
  ctx.strokeStyle = col; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = col; ctx.fillText(text, x, y + 0.5);
}

/** A pointer down on the map (mapGrab in js/ui.js): on an arrow, a tap takes the camera to its field. */
function rhlGrab(x, y) {
  if (!RHL.on || !RHL.arrows.length) return null;
  const a = RHL.arrows.find((A) => Math.hypot(A.x - x, A.y - y) <= 20 || (Math.abs(A.lx - x) < 50 && Math.abs(A.ly - y) < 10));
  if (!a) return null;
  const f = () => {};
  f.tap = () => { centerOn(a.F.x, a.F.y); if (typeof sfx === 'function') sfx('click'); };
  return f;
}

/* ------------------------------------------------------------------ the FIND tag and the picker (the page) */

/** The FIND tag at the minimap's foot: lit, in the kind's colour, while a kind is highlighted; a click opens the picker. */
function rhlTag() {
  const el = document.getElementById('mm-res');
  if (!el) return;
  const d = rhlKind(RHL.on), txt = d ? d.name.toUpperCase() : 'FIND';
  if (el.textContent !== txt) el.textContent = txt;
  el.classList.toggle('on', !!d);
  el.style.setProperty('--rhl', d ? d.col : '');
  el.setAttribute('aria-expanded', RHL.pick ? 'true' : 'false');
  if (!el.onclick) el.onclick = (e) => { e.stopPropagation(); if (typeof sfx === 'function') sfx('click'); rhlPickOpen(!RHL.pick); };
}

function rhlPickOpen(on) { RHL.pick = !!on; rhlPicker(); rhlTag(); }

/** The picker: every kind with what's left of it, the lit one marked; a row toggles its kind. */
function rhlPicker() {
  let el = document.getElementById('rhl-pick');
  const show = RHL.pick && typeof UI !== 'undefined' && UI.inGame && !!S && MM.on;
  if (!el) {
    if (!show) return;
    el = document.createElement('div');
    el.id = 'rhl-pick'; el.className = 'rhl-pick'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Highlight a resource');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.k) rhlSet(b.dataset.k);
      else if (b.dataset.act === 'off') rhlSet(RHL.on);
      else if (b.dataset.act === 'close') { if (typeof sfx === 'function') sfx('click'); rhlPickOpen(false); }
    });
  }
  el.hidden = !show;
  if (!show) { RHL.pickRect = null; return; }
  const r = document.getElementById('minimap').getBoundingClientRect();
  el.style.top = `${Math.round(r.bottom + 8)}px`;
  el.style.right = `${Math.round(window.innerWidth - r.right)}px`;
  const tot = rhlTotals();
  const rows = RHL_KINDS.filter((d) => tot[d.k].n > 0 || d.k === RHL.on).map((d) => {
    const v = tot[d.k], on = d.k === RHL.on;
    return `<button type="button" data-k="${d.k}" class="${on ? 'on' : ''}" aria-pressed="${on}"><i class="rhl-sw" style="background:${d.col}"></i>` +
      `<span class="rhl-n">${d.name}${d.sub ? ` <small>${S.ocean ? seaDesc(d.sub) : d.sub}</small>` : ''}</span><b>${d.fert ? `${v.n} tiles` : rhlNum(v.amt)}</b></button>`;
  }).join('') || '<p class="rhl-none">No deposits left on this map.</p>';
  const html = `<div class="rhl-head"><b>Highlight a resource</b><button type="button" class="rhl-x" data-act="close" aria-label="Close" title="Close (Esc)">×</button></div>` +
    `<div class="rhl-rows">${rows}</div>` +
    `<div class="rhl-foot">${RHL.on ? '<button type="button" class="btn small" data-act="off">Off</button> ' : ''}<kbd>Shift</kbd>+<kbd>X</kbd> next · <kbd>Esc</kbd> off · <span style="color:${RHL_FOE}">red</span>: a rival's land</div>`;
  liveHtml(el, html);
  // For the arrows (a field behind it gets one): what it covers, and the army cards under it, which stand out a little to its left.
  const q = el.getBoundingClientRect(), ag = document.getElementById('agcards'), a = ag && ag.getBoundingClientRect();
  RHL.pickRect = { left: a && a.width && a.top < q.bottom && a.bottom > q.top ? Math.min(q.left, a.left) : q.left, top: q.top, right: q.right, bottom: q.bottom };
}

/** The minimap's hover tag (a mouse over a field: what it holds) and a click near a field centring on it. */
function rhlMiniInit() {
  const cv = document.getElementById('mm-canvas');
  if (!cv || cv.dataset.rhl) return;
  cv.dataset.rhl = '1';
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (MM.w / r.width), (e.clientY - r.top) * (MM.h / r.height)]; };
  const tip = () => {
    let t = document.getElementById('rhl-tip');
    if (!t) { t = document.createElement('div'); t.id = 'rhl-tip'; t.className = 'rhl-tip'; t.hidden = true; document.body.appendChild(t); }
    return t;
  };
  cv.addEventListener('pointermove', (e) => {
    const F = e.pointerType === 'mouse' && RHL.on && !UI.mmDrag ? rhlMiniField(...at(e)) : null, t = tip();
    if (!F) { t.hidden = true; return; }
    const d = rhlKind(RHL.on);
    t.textContent = `${d.name}: ${rhlAmtText(d, F)}${d.fert ? '' : ` in ${F.tiles.length} tile${F.tiles.length === 1 ? '' : 's'}`}${F.rival ? ', on a rival\'s land' : ''}. Click to go there.`;
    t.style.color = F.rival ? RHL_FOE : d.col;
    t.hidden = false;
    t.style.top = `${Math.round(e.clientY + 14)}px`;
    t.style.right = `${Math.round(window.innerWidth - e.clientX + 6)}px`;
  });
  cv.addEventListener('pointerleave', () => { tip().hidden = true; });
  // (after the minimap's own: the view jumps to the pointer, then onto the field's middle)
  cv.addEventListener('pointerdown', (e) => {
    if (!RHL.on || !UI.inGame) return;
    const F = rhlMiniField(...at(e));
    if (F) centerOn(F.x, F.y);
  });
}

/** Twice a second: the tag and the picker follow the game; a new game starts with it off. */
function rhlWatch() {
  const el = document.getElementById('mm-res');
  const can = typeof UI !== 'undefined' && UI.inGame && !!S;
  if (el) el.hidden = !can;
  if (RHL.of !== S || !can) { if (RHL.on || RHL.pick) { RHL.on = ''; RHL.pick = false; RHL.data = null; RHL.arrows = []; } RHL.of = S; }
  if (!can) { rhlPicker(); return; }
  rhlMiniInit();
  const mm = document.getElementById('minimap');
  RHL.mmRect = mm && !mm.hidden ? mm.getBoundingClientRect() : null; // (for the arrows: kept clear of it)
  rhlTag();
  if (RHL.pick) rhlPicker();
}

if (typeof document !== 'undefined' && typeof setInterval === 'function') setInterval(rhlWatch, 500);

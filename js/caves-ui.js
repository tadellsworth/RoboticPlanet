'use strict';
/*
 * Terrafall — caves under the map: the view below ground, and a cave's marks on the surface. The rules are in js/caves.js.
 *
 *  - R.ug: 1 while the view is below ground. The camera then moves over the caves' own rows of the grid (S.ug.k rows below
 *    the surface tile each lies under), so clicks, picking and drawing work there as they do above; ugFlip keeps the spot.
 *  - What is drawn below: only the caves you know (c.kn: 2 their outline, 3 all of it), as open floor in solid rock. Their
 *    walls are one smooth line round each cave (ugShape), never the tiles' edges: it leans up to a quarter tile into the
 *    rock, so no floor is hidden. The rock is baked with the sharp ground chunks (ugPaint); a faint outline of what stands
 *    above shows through it, and your tunnels, lit.
 *  - The light: no day, no weather. The floor is in the cave's own dim light and lit again round every lamp (buildings,
 *    lamps, robots, deposits, daylight down an opening) as far as the walls let it: each light is a shape with the walls'
 *    edges, not a soft blob (ugLight).
 *  - UG_BIOMES: which of the three looks a cave has, by the biome of the ground over its middle (ugLookOf). One cave never
 *    mixes two; the rock far from any cave is the map's own. The art is art/caves (renderer/terrain/terrain_caves.py), and
 *    only the looks a map needs are loaded (ensureCaveArt).
 * Looks only: nothing here changes the simulation.
 */

/** A cave's look by the biome of the ground above it: the one place that says so. */
const UG_BIOMES = {
  desert: 'sandstone', savanna: 'sandstone', autumn: 'sandstone',
  jungle: 'limestone', polar: 'limestone', swamp: 'limestone', springs: 'limestone', tropical: 'limestone',
  volcanic: 'geode', alien: 'geode', lunar: 'geode',
};
const UG_LOOKS = {
  // pale limestone, flowstone, quiet pools; cool light
  limestone: { amb: [0.43, 0.44, 0.46], rockAmb: [0.5, 0.52, 0.55], face: [[34, 42, 49], [142, 154, 158]], bands: 0, rim: 'rgba(214,232,236,0.5)', deep: 'rgba(7,10,14,0.96)', reach: 2.6, night: 0.62,
    lamp: [1, 0.86, 0.66], day: [1, 0.98, 0.9], h: 0.62, ghost: '170,200,214', off: '#0a0d11' },
  // the land's own beds of stone, cut open; warm light
  sandstone: { amb: [0.5, 0.42, 0.38], rockAmb: [0.62, 0.52, 0.47], face: [[62, 33, 24], [190, 124, 80]], bands: 1, rim: 'rgba(255,214,160,0.55)', deep: 'rgba(24,12,9,0.8)', reach: 3.6, night: 0.5,
    lamp: [1, 0.84, 0.58], day: [1, 0.97, 0.86], h: 0.7, ghost: '255,220,180', off: '#170d0a' },
  // black columns, seams of lit crystal
  geode: { amb: [0.45, 0.51, 0.62], rockAmb: [0.52, 0.56, 0.66], face: [[10, 12, 18], [64, 72, 88]], bands: 2, rim: 'rgba(120,236,238,0.75)', deep: 'rgba(5,6,10,0.95)', reach: 2.2, night: 0.72,
    lamp: [1, 0.9, 0.76], day: [0.94, 0.98, 1], h: 0.6, ghost: '130,214,222', off: '#07080c' },
  // Blackrock: coal-black rock with white quartz veins, pale gray grit
  vein: { amb: [0.60, 0.61, 0.64], rockAmb: [0.98, 1, 1.05], face: [[20, 21, 25], [112, 114, 120]], bands: 0, rim: 'rgba(236,236,230,0.6)', deep: 'rgba(8,8,10,0.86)', reach: 3.6, night: 0.62,
    lamp: [1, 0.88, 0.7], day: [1, 0.98, 0.92], h: 0.62, ghost: '214,216,220', off: '#0b0b0d' },
};
for (const k in UG_LOOKS) UG_LOOKS[k].key = k;
const UG_DEEP = 'rgba(9,9,11,0.97)'; // (the dark far into the rock, where a map has caves of two looks: theirs meet there unseen)
/** What the player sees of cave c: as its own colony knows it (kn), all of every cave in a game being watched. */
function ugView(c) { return UI.watch ? 3 : ugKnows(ME, c); }
/** The look of the ground over surface tile t. */
function ugLookAt(t) { return S.brock ? UG_LOOKS.vein : UG_LOOKS[UG_BIOMES[renderBiomeAt(t)] || 'sandstone']; }
/** Cave c's look. (Worked out once a game; the biomes are in by the first frame: applyBiome.) */
function ugLookOf(c) {
  if (R.ugL?.of !== S.ug || R.ugL.n !== S.ug.c.length) R.ugL = { of: S.ug, n: S.ug.c.length, by: S.ug.c.map((q) => (q.deep ? UG_LOOKS.deep : ugLookAt(q.y * S.W + q.x))), main: S.brock ? UG_LOOKS.vein : UG_LOOKS[UG_BIOMES[R.biome] || 'sandstone'], at: -1, now: null };
  return R.ugL.by[c.id - 1];
}
/** The map's own look: the rock far from any cave. */
function ugMain() { if (R.ugL?.of !== S.ug) ugLookOf({ id: 1 }); return R.ugL.main; }
/** The look in the middle of the view: that of the nearest cave you know (what stands down there is lit by it). */
function ugLook() {
  const m = ugMain(), Q = R.ugL;
  if (Q.at === R.time && Q.now) return Q.now;
  if (dlAt()) { Q.at = R.time; return (Q.now = UG_LOOKS.deep); } // (over the deep cavern: js/deep-look.js)
  let best = m, bd = Infinity;
  for (const c of S.ug.c) if (!c.deep && ugView(c) >= 2) { const d = dist2(c.x, c.y + S.ug.k, R.cam.x, R.cam.y) - c.r * c.r; if (d < bd) { bd = d; best = ugLookOf(c); } }
  Q.at = R.time; Q.now = best;
  return best;
}

/* ------------------------------------------------------------------ the art */

const _ugArt = {};
/** Load what this map's caves are drawn with (applyBiome): the looks it needs, each once. In a single-file copy each is a bundle beside the page (cave-<look>.js). */
function ensureCaveArt() {
  if (typeof ART_MANIFEST !== 'object' || !S.ug.c.length) return;
  for (const L of new Set([ugMain(), ...S.ug.c.map(ugLookOf), ...(S.uc ? [UG_LOOKS.deep, UG_LOOKS.geode] : [])])) { // (the deep cavern's as soon as anyone has heard it: ready long before it is dug down to)
    if (_ugArt[L.key]) continue;
    _ugArt[L.key] = 1;
    const keys = Object.keys(ART_MANIFEST).filter((k) => k.startsWith('cave-' + L.key + '-')), entryOf = (k) => (typeof ART_MANIFEST[k] === 'string' ? { src: ART_MANIFEST[k] } : ART_MANIFEST[k]);
    if (typeof window !== 'undefined' && window.CAVE_BUNDLE) {
      const s = document.createElement('script');
      s.src = `cave-${L.key}.js`;
      s.onload = () => { const d = window.CAVE_DATA && window.CAVE_DATA[L.key]; if (d) for (const k of keys) if (d[k]) loadArtKey(k, { ...entryOf(k), src: d[k] }); };
      document.head.appendChild(s); // (missing: the rock is drawn plain)
      continue;
    }
    for (const k of keys) loadArtKey(k, entryOf(k));
  }
}
function ugArt(L, n) { return ART[`cave-${L.key}-${n}`] || null; }

/** Is the view below ground? */
function ugOn() { return !!(R.ug && S && S.ug); }
/** Turn the view to below ground or back up, over the same spot. */
function ugFlip(on) {
  if (!S || !S.ug) return;
  if (S.brock && on === undefined && R.ug) { ucxSwap(); return; } // (Blackrock has no surface: its two levels are the caves and the Underway)
  const to = on === undefined ? !R.ug : !!on;
  if (to === !!R.ug || (S.brock && !to)) return; // (Blackrock has no surface to look at)
  if (typeof followStop === 'function') followStop(); // (the player's own look elsewhere)
  if (UI.watch && UI.watch.follow) watchFollow(false);
  if (!dlFlip(to)) R.cam.y += to ? S.ug.k : -S.ug.k;
  ugLevel(to);
  if (typeof sfx === 'function') sfx('click');
  clampCam();
  dlFlipped();
}
function ugLevel(to) {
  R.ug = to ? 1 : 0; R.ugAt = R.time;
  if (typeof MM !== 'undefined' && MM) { MM.overAt = -1e9; MM.dirty = true; }
  if (typeof RHL !== 'undefined') RHL.data = null;
  if (typeof tunTag === 'function') tunTag();
}
/** The camera is going to row y (a jump, a robot followed): the view goes to that row's level. True if it wasn't on it. */
function ugShow(y) {
  if (!S || !S.ug || ugRow(y) === !!R.ug) return false;
  ugLevel(ugRow(y));
  return true;
}

/** The switch between the levels, by the minimap: SURFACE | CAVES (in place of the UNDER tag, on a map with caves); on Blackrock, CAVES | UNDERWAY. */
function ugTag(el) {
  const on = !!(S && S.ug), deep = on && !!S.brock;
  if (on !== el.classList.contains('two') || deep !== !!el._deep) {
    el.classList.toggle('two', on); el._deep = deep;
    if (deep) { el.innerHTML = '<span>CAVES</span><span>UNDERWAY</span>'; el.title = 'Look at the caves or at the Underway below them (U)'; }
    else if (on) { el.innerHTML = '<span>SURFACE</span><span>CAVES</span>'; el.title = 'Look at the surface or below ground: the caves you know, your tunnels (U)'; }
    else { el.textContent = 'UNDER'; el.classList.remove('low'); el.title = 'Underground view: your tunnels lit, the surface faded (U)'; }
    el.setAttribute('aria-label', el.title);
  }
  if (!on) return false;
  el.hidden = !(typeof UI !== 'undefined' && UI.inGame) || (deep && !ucxSeen()); // (Blackrock: no surface, so nothing to switch between until you know the Underway)
  const low = deep ? dlAt() : !!R.ug; el.classList.remove('on'); el.classList.toggle('low', low); el.setAttribute('aria-pressed', low ? 'true' : 'false');
  ucxTag(el);
  if (!el.onclick) el.onclick = (e) => { e.stopPropagation(); if (!ucxTagTap(e)) tunToggleView(); }; // (as tunTag's, js/tunnel.js)
  return true;
}

/* ------------------------------------------------------------------ a cave's outline */

/** The loops of a set of tiles' edges, each a smooth closed line of points in tiles, leaning into the rock by up to `lean`. */
function ugTrace(set, W, lean) {
  const out = [], from = new Map(), key = (x, y) => y * 4096 + x;
  const add = (x, y, dx, dy) => { const k = key(x, y), l = from.get(k); const e = { x, y, dx, dy, used: false }; if (l) l.push(e); else from.set(k, [e]); };
  for (const t of set) {
    const i = t % W, j = (t / W) | 0;
    if (!set.has(t - W)) add(i, j, 1, 0);
    if (!set.has(t + 1)) add(i + 1, j, 0, 1);
    if (!set.has(t + W)) add(i + 1, j + 1, -1, 0);
    if (!set.has(t - 1)) add(i, j + 1, 0, -1);
  }
  for (const l of from.values()) for (const e0 of l) {
    if (e0.used) continue;
    const pts = [];
    let e = e0;
    while (e && !e.used) {
      e.used = true;
      for (const f of [0.25, 0.75]) {
        const x = e.x + e.dx * f, y = e.y + e.dy * f, n = fbm(x * 0.9 + 7, y * 0.9 + 3, 771, 2);
        const w = 0.03 + lean * clamp(n * 1.5 - 0.25, 0, 1);
        pts.push([x + e.dy * w, y - e.dx * w, e.dy, -e.dx, x, y]);
      }
      const nx = from.get(key(e.x + e.dx, e.y + e.dy));
      let best = null; // (where two loops touch at a corner: keep to the same tile)
      for (const q of nx || []) if (!q.used && (!best || (q.dx === -e.dy && q.dy === e.dx))) best = q;
      e = best;
    }
    // The tiles' steps worn away: each point drawn toward its neighbours, but never more than an eighth of a tile onto
    // the floor nor half a tile into the rock.
    const n = pts.length;
    if (n > 12) for (let q = 0; q < 14; q++) {
      const was = pts.map((p) => [p[0], p[1]]);
      for (let k = 0; k < n; k++) {
        const p = pts[k], a = was[(k + n - 1) % n], b = was[(k + 1) % n], a2 = was[(k + n - 2) % n], b2 = was[(k + 2) % n];
        const x = was[k][0] * 0.4 + (a[0] + b[0]) * 0.2 + (a2[0] + b2[0]) * 0.1, y = was[k][1] * 0.4 + (a[1] + b[1]) * 0.2 + (a2[1] + b2[1]) * 0.1;
        const off = (x - p[4]) * p[2] + (y - p[5]) * p[3], lim = clamp(off, -0.12, 0.55) - off;
        p[0] = x + p[2] * lim; p[1] = y + p[3] * lim;
      }
    }
    out.push(pts);
  }
  return out;
}
function ugPathOf(loops) {
  const p = new Path2D();
  for (const l of loops) {
    const n = l.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const s = m(l[n - 1], l[0]); p.moveTo(s[0], s[1]);
    for (let k = 0; k < n; k++) { const q = m(l[k], l[(k + 1) % n]); p.quadraticCurveTo(l[k][0], l[k][1], q[0], q[1]); }
    p.closePath();
  }
  return p;
}
/**
 * The caves you know: each { c, L: its look, know, path (its floor's edge), x0, y0, x1, y1 }, and `near`: tiles by one of them. With caves of
 * more than one look (or another than the map's), `at`: whose look each tile's rock has (an index into `looks`, 0 the map's own), that of the
 * nearest cave within 8 tiles; and `areas`: for each look but the first, a smooth outline round the rock of that look and of every one after it (so
 * painted in turn, one over the other, they meet in a curve without a gap). Made again when any of that changes, or the art comes in.
 */
function ugShapes() {
  ugMain(); if (R.land) landBare(); // (window.NEWLAND: the deposits' pictures, js/landres.js)
  let art = '', see = '';
  for (const k in UG_LOOKS) if (k !== 'deep') art += (ugArt(UG_LOOKS[k], 'ground') ? 1 : 0) + (ugArt(UG_LOOKS[k], 'rock') ? 2 : 0);
  const fell = S.fallV || 0; for (const c of S.ug.c) see += Math.max(1, ugView(c));
  const was = R.ugS && R.ugS.of === S.ug && R.ugS.art === art ? R.ugS : null, dug = ugDugSeen(was);
  if (was && was.dug === dug && was.fell === fell && was.see === see) return was;
  const W = S.W, list = [], own = [], near = new Uint8Array(W * S.ug.rows);
  for (const g of ugGroups(dug.set)) {
    const { c, tiles, floor } = g;
    let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
    for (const t of tiles) { const i = t % W, j = (t / W) | 0; x0 = Math.min(x0, i); x1 = Math.max(x1, i + 1); y0 = Math.min(y0, j); y1 = Math.max(y1, j + 1); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) near[t + b * W + a] = 1; }
    const loops = ugTrace(floor, W, 0.26);
    list.push({ c, L: g.L, know: ugView(c), floor, tiles, looks: g.looks, path: ugPathOf(loops), rim: ugPathOf(loops.slice().sort((a, b) => b.length - a.length).slice(0, 1)), x0, y0, x1, y1 }); // (rim: round the whole of it, without the pillars)
    if (R.land && !c.deep) { const q = list[list.length - 1], big = Math.max(...loops.map((l) => l.length)), hole = (l) => l.length <= 12 && l.length < big, few = loops.filter(hole), b = landBroken(loops.filter((l) => !hole(l))); q.pillars = landPillars(few); q.soft = q.path; q.floorAll = landLine(b); q.path = landLine([...b, ...q.pillars.map((p) => p.foot)]); q.rim = landLine(b.slice().sort((a, d) => d.length - a.length).slice(0, 1)); q.loops = b; } // (window.NEWLAND: the wall as rock breaks, js/land-look.js; soft: the smooth line, for the wide strokes of the dark)
    // Each cave by itself, without the tunnels into it: what its name and its marks go by.
    for (const e of g.caves) {
      if (!g.tun) { own.push(list[list.length - 1]); continue; }
      let a0 = 1e9, b0 = 1e9, a1 = 0, b1 = 0; for (const t of ugTiles(e)) { const i = t % W, j = (t / W) | 0; a0 = Math.min(a0, i); a1 = Math.max(a1, i + 1); b0 = Math.min(b0, j); b1 = Math.max(b1, j + 1); }
      const l = ugTrace(new Set(ugTiles(e).filter((t) => S.terrain[t] !== T_ROCK)), W, 0.26);
      own.push({ c: e, path: ugPathOf(l), rim: ugPathOf(l.sort((a, b) => b.length - a.length).slice(0, 1)), x0: a0, y0: b0, x1: a1, y1: b1 });
    }
  }
  const looks = [...new Set([ugMain(), ...list.filter((q) => !q.c.deep).flatMap((q) => q.looks)])]; // (the deep cavern is painted by js/deep-look.js, its own rows and nothing else)
  let at = null, areas = null;
  if (looks.length > 1) {
    at = new Uint8Array(W * S.ug.rows);
    const far = new Uint8Array(at.length).fill(255), q = [];
    for (const c of list) if (!c.c.deep) for (const t of c.tiles) { const d = ugCaveAt(t); at[t] = looks.indexOf(d ? ugLookOf(d) : ugTunLook(t, c.L)); far[t] = 0; q.push(t); }
    for (let h = 0; h < q.length; h++) {
      const t = q[h], i = t % W; if (far[t] >= 8) continue;
      for (const u of [i > 0 ? t - 1 : -1, i < W - 1 ? t + 1 : -1, t - W, t + W]) if (u >= S.W * S.H && u < at.length && far[u] === 255) { far[u] = far[t] + 1; at[u] = at[t]; q.push(u); }
    }
    areas = looks.map((L, v) => { if (!v) return null; const l = new Set(); for (let t = W * S.H; t < at.length; t++) if (at[t] >= v) l.add(t); return ugPathOf(ugTrace(l, W, 0.26)); });
  }
  R.ugS = { of: S.ug, art, fell, see, list, own, near, looks, at, areas, dug };
  R.ugVis = new Map();
  const m = looks.length > 1 ? 10 : 6;
  if (!was) { R.ugBase = R.ugTodo = R.ugStale = null; hdReset(); }
  else if (was.fell !== fell || was.looks.length !== looks.length || was.looks.some((l, n) => l !== looks[n])) R.ugTodo = [[0, S.ug.k, W - 1, S.ug.rows - 1]];
  else { // (a cave found or opened up: the rock round it)
    ugDugMark(was.dug.set, dug.set, m);
    S.ug.c.forEach((c, n) => { if (was.see[n] === see[n] || c.deep) return; let a = 1e9, b = 1e9, p = 0, q = 0; for (const t of ugTiles(c)) { const i = t % W, j = (t / W) | 0; a = Math.min(a, i); b = Math.min(b, j); p = Math.max(p, i); q = Math.max(q, j); } if (p) R.ugTodo.push([a - m, b - m, p + m, q + m]); });
  }
  return R.ugS;
}
/** The floor of the dug tunnels you know (js/caves.js, wkTiles): { v, set }, the same one as long as nothing of it changes. */
function ugDugSeen(was) {
  const l = (S.tunnels || []).filter((T) => T.wk && (UI.watch || wkKnows(ME, T))), v = _wkV + ':' + l.map((T) => T.id).join(), d = was && was.dug;
  if (d && d.v === v) return d;
  const set = new Set(); for (const T of l) for (const t of wkTiles(T)) if (S.cave[t] > 2) set.add(t);
  if (d && d.set.size === set.size && [...set].every((t) => d.set.has(t))) { d.v = v; return d; }
  return { v, set };
}
/** The look of a tunnel's rock at tile t: the ground's above it, if this map's caves have that look, else `L`. */
function ugTunLook(t, L) { const q = ugLookAt(ugFold(t)); return q === ugMain() || R.ugL.by.includes(q) ? q : L; }
/** The open spaces you know: each cave with the dug tunnels (`dug`: their tiles) that open into it, as one floor; caves a tunnel joins are one. { c: the cave it is named by (or the tunnel alone), caves, L, looks, tiles, floor, tun } */
function ugGroups(dug) {
  const W = S.W, out = [], of = new Map();
  for (const c of S.ug.c) {
    if (ugView(c) < 2) continue;
    const tiles = ugTiles(c), g = { c, caves: [c], L: ugLookOf(c), looks: [ugLookOf(c)], tiles, floor: new Set(c.deep ? tiles : tiles.filter((t) => S.terrain[t] !== T_ROCK)), tun: 0 }; // (the deep cavern's pillars and mound stand on its floor)
    out.push(g); if (!c.deep && dug.size) for (const t of g.floor) of.set(t, g);
  }
  const seen = new Set();
  for (const s of dug) {
    if (seen.has(s)) continue;
    const q = [s], by = new Set(); seen.add(s);
    for (let h = 0; h < q.length; h++) for (const d of [1, -1, W, -W]) { const u = q[h] + d; if (dug.has(u)) { if (!seen.has(u)) { seen.add(u); q.push(u); } } else if (of.has(u)) by.add(of.get(u)); }
    const L = ugTunLook(s, ugMain());
    let g = [...by][0];
    if (!g) { g = { c: { id: 0, kn: S.players.map(() => 3), x: s % W, y: ((ugFold(s) / W) | 0), r: 1 }, caves: [], L, looks: [L], tiles: [], floor: new Set(), tun: 1 }; out.push(g); }
    else if (!g.tun) { g.tiles = g.tiles.slice(); g.tun = 1; }
    for (const o of by) if (o !== g) { g.caves.push(...o.caves); g.looks.push(...o.looks); g.tiles = g.tiles.concat(o.tiles); for (const t of o.floor) { g.floor.add(t); of.set(t, g); } out.splice(out.indexOf(o), 1); }
    for (const t of q) { g.floor.add(t); of.set(t, g); g.tiles.push(t); const l = ugTunLook(t, g.L); if (!g.looks.includes(l)) g.looks.push(l); }
  }
  return out;
}
/** Only the dug floor changed (`a` to `b`): the rock round those tiles, `m` tiles each way, is to be painted again (ugDugPaint), and nowhere else. */
function ugDugMark(a, b, m) {
  const W = S.W, l = [...a].filter((t) => !b.has(t)).concat([...b].filter((t) => !a.has(t))), box = R.ugTodo || (R.ugTodo = []);
  for (const t of l) {
    const i = t % W, j = (t / W) | 0, q = box.find((e) => i >= e[0] && i <= e[2] && j >= e[1] && j <= e[3]);
    if (!q) box.push([i - m, j - m, i + m, j + m]); else { q[0] = Math.min(q[0], i - m); q[1] = Math.min(q[1], j - m); q[2] = Math.max(q[2], i + m); q[3] = Math.max(q[3], j + m); }
  }
}
/** ... which is noted when the level is next drawn (ugBaseMap): on the surface nothing waits for it. */
function ugDugPaint() { const box = R.ugTodo; R.ugTodo = null; for (const b of box) ugStale(...b); }
/*
 * What is painted already and has to be painted again (Blackrock lagged, Jan 1 2027: every changed tile, seen or not, had whole chunks painted again at
 * once). It is only noted: on each sharp chunk (ch.bad, a box of tiles), painted when the chunk is next on the screen, and for the whole-map bake by
 * blocks of 8 tiles (R.ugStale), painted when that is what shows, or else one now and then. Either way a few ms a frame (UG_PAINT_MS), at least one.
 */
const UG_PAINT_MS = 5;
/** Tiles i0..i1 x j0..j1 below ground are to be painted again. */
function ugStale(i0, j0, i1, j1) {
  const W = S.W, C = HD_CHUNK, join = (b, a0, b0, a1, b1) => (b ? [Math.min(b[0], a0), Math.min(b[1], b0), Math.max(b[2], a1), Math.max(b[3], b1)] : [a0, b0, a1, b1]);
  if (R.hd) for (const [k, ch] of R.hd.chunks) {
    if (ch.j0 < S.H + 16 && ch.j0 + C <= S.H) continue;
    if (ch.i0 > i1 || ch.i0 + C <= i0 || ch.j0 > j1 || ch.j0 + C <= j0) continue;
    if (ch.j0 < S.H + 16) { R.hd.px -= ch.c.width * ch.c.height; ch.c.width = 0; R.hd.chunks.delete(k); continue; } // (a chunk with the surface's own last rows: baked anew)
    ch.bad = join(ch.bad, Math.max(ch.i0, i0), Math.max(ch.j0, j0), Math.min(ch.i0 + C - 1, i1), Math.min(ch.j0 + C - 1, j1));
  }
  if (!R.ugBase) return;
  const M = R.ugStale || (R.ugStale = new Map()), a0 = Math.max(0, i0), b0 = Math.max(S.ug.k, j0), a1 = Math.min(W - 1, i1), b1 = Math.min(S.ug.k + S.H - 1, j1);
  for (let y = Math.floor(b0 / C); y * C <= b1; y++) for (let x = Math.floor(a0 / C); x * C <= a1; x++) { const k = y * 4096 + x; M.set(k, join(M.get(k), Math.max(a0, x * C), Math.max(b0, y * C), Math.min(a1, x * C + C - 1), Math.min(b1, y * C + C - 1))); }
}
/** Sharp chunk ch, on the screen: painted again where it has to be, 16 tiles at a time, as far as this frame has time for it. */
function ugFresh(ch) {
  if (R.ugT.f !== R.hd.frame) { R.ugT.f = R.hd.frame; R.ugT.ms = 0; }
  while (ch.bad && R.ugT.ms < UG_PAINT_MS) {
    const b = ch.bad, t = performance.now(), y = Math.min(b[3], b[1] + Math.max(1, Math.floor(16 / (b[2] - b[0] + 1))) - 1);
    ugPaint(ch.ctx, b[0], b[1], b[2], y); ch.bad = y < b[3] ? [b[0], y + 1, b[2], b[3]] : null; R.ugT.ms += Math.max(0.1, performance.now() - t);
  }
}
/** The same for the whole-map bake (`shows`: it is what is on the screen). */
function ugFreshBase(shows) {
  const M = R.ugStale; if (!M || !M.size || !R.ugBase) return;
  if (!shows && (++R.ugT.n % 8 || R.ugT.ms > 1)) return;
  const x = R.ugBase.getContext('2d'), t = performance.now();
  for (const [k, b] of M) { M.delete(k); ugPaint(x, b[0], b[1], b[2], b[3]); if (!shows || performance.now() - t > UG_PAINT_MS) break; }
}

/* ------------------------------------------------------------------ the rock and the floor, baked */

/** Paint the tiles i0..i1 x j0..j1 below ground into ctx (its transform: TP a tile, from the grid's corner; ctx.hdScale). */
function ugPaint(ctx, i0, j0, i1, j1) {
  const V = ugShapes(), W = S.W;
  if (!V.at) { ugPaintAs(ctx, i0, j0, i1, j1, ugMain(), ugMain().deep); return; }
  // (caves of more than one look: the rock in each in turn, inside its outline. Each after the first is painted on a sheet of its
  // own and laid down once: painted straight in, layer on layer along the outline's soft edge left a thin bright line)
  const got = new Set();
  for (let j = Math.max(0, j0 - 2); j <= Math.min(S.ug.rows - 1, j1 + 2); j++) for (let i = Math.max(0, i0 - 2); i <= Math.min(W - 1, i1 + 2); i++) got.add(V.at[j * W + i]);
  const l = [...got].sort((a, b) => a - b);
  if (!l.length) l.push(0);
  l.forEach((v, n) => {
    if (!n) { ctx.save(); ugPaintAs(ctx, i0, j0, i1, j1, V.looks[v], UG_DEEP); ctx.restore(); return; }
    const m = ctx.getTransform(), x = Math.floor(m.a * i0 * TP + m.e), y = Math.floor(m.d * j0 * TP + m.f), w = Math.ceil(m.a * (i1 + 1) * TP + m.e) - x, h = Math.ceil(m.d * (j1 + 1) * TP + m.f) - y;
    const C = R.ugSheet || (R.ugSheet = document.createElement('canvas'));
    if (C.width < w || C.height < h) { C.width = Math.max(C.width, w); C.height = Math.max(C.height, h); }
    const s = C.getContext('2d');
    s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, w, h); s.setTransform(m.a, 0, 0, m.d, m.e - x, m.f - y); s.hdScale = ctx.hdScale;
    s.save(); ugPaintAs(s, i0, j0, i1, j1, V.looks[v], UG_DEEP); s.restore();
    ctx.save(); ctx.scale(TP, TP); ctx.clip(V.areas[v]); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(C, 0, 0, w, h, x, y, w, h); ctx.restore();
  });
}
/** The stretches of caves `l`'s outlines within m tiles of x0..x1 x y0..y1, to be stroked there: as the whole outline would look. Null without the corners they run by. */
function ugEdgeBy(l, x0, y0, x1, y1, m) {
  if (l.some((q) => !q.loops || !q.floorAll)) return null;
  const P = new Path2D(), by = (p) => p[0] > x0 - m && p[0] < x1 + m && p[1] > y0 - m && p[1] < y1 + m;
  for (const q of l) for (const o of q.loops) {
    const n = o.length, s = o.findIndex((p) => !by(p)); // (from a corner too far off, so no stretch is cut at the start)
    if (s < 0) { o.forEach((p, k) => (k ? P.lineTo(p[0], p[1]) : P.moveTo(p[0], p[1]))); P.closePath(); continue; }
    for (let k = 1, on = false; k <= n; k++) {
      const a = o[(s + k - 1) % n], b = o[(s + k) % n];
      if (!by(a) && !by(b)) { on = false; continue; }
      if (!on) P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]); on = true;
    }
  }
  return P;
}
/** ugPaint, all of it in look L; `deep`: the dark far into the rock. */
function ugPaintAs(ctx, i0, j0, i1, j1, L, deep) {
  const V = ugShapes(), W = S.W, g = ugArt(L, 'ground'), rk = ugArt(L, 'rock'), sc = ctx.hdScale || 1;
  const x = i0 * TP, y = j0 * TP, w = (i1 - i0 + 1) * TP, h = (j1 - j0 + 1) * TP;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const tiles = (f) => { for (let j = Math.max(0, j0); j <= Math.min(S.ug.rows - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) f(i, j, i * TP, j * TP, j * W + i); };
  const rock = (art, f) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!f || f(i, j)) drawTexture(ctx, art, ((i % 4) + 4) % 4, ((j % 4) + 4) % 4, i * TP, j * TP); }; // (it goes on past the map's edges)
  const caves = V.list.filter((q) => q.x1 + 5 > i0 && q.x0 - 5 < i1 + 1 && q.y1 + 5 > j0 && q.y0 - 5 < j1 + 1);
  if (caves.length && g) tiles((i, j, px, py, t) => { if (V.near[t]) drawTexture(ctx, g, i, j, px, py); });
  const gg = ugArt(L, 'ground-glow'), kg = ugArt(L, 'rock-glow');
  if (caves.length && gg) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; tiles((i, j, px, py, t) => { if (V.near[t]) drawTexture(ctx, gg, i, j, px, py); }); ctx.restore(); }
  // The rock: everything but the caves' floors.
  const all = new Path2D(), floor = new Path2D(); all.rect(i0 - 1, j0 - 1, i1 - i0 + 3, j1 - j0 + 3);
  for (const q of caves) { const p = q.floorAll || q.path; all.addPath(p); floor.addPath(p); } // (floorAll: its pillars left out, painted on the floor at the end)
  const edge = ugEdgeBy(caves, i0, j0, i1 + 1, j1 + 1, L.reach * 1.25 + L.h + 0.5) || floor; // (for the many wide strokes: no more of the outline than can reach here)
  const T = (dy) => { ctx.translate(0, dy); };
  ctx.save(); ctx.scale(TP, TP);
  ctx.save(); ctx.clip(all, 'evenodd');
  // its face, where the wall comes down to the floor: from the foot up, course by course
  const n = L.bands === 1 ? 16 : 12, [lo, hi] = L.face;
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1), s = L.bands === 1 ? [0.62, 0.95, 0.74, 1, 0.55, 0.86, 0.7, 0.98][(k * 5 + 2) % 8] : 1, m = (1 - f) * (1 - f) * 0.75 + 0.25 * (1 - f);
    ctx.fillStyle = `rgb(${[0, 1, 2].map((q) => Math.round((lo[q] + (hi[q] - lo[q]) * (L.bands === 1 ? 0.35 + 0.65 * (1 - f) : m)) * s)).join(',')})`;
    ctx.save(); T(-L.h * f); ctx.fill(all, 'evenodd'); ctx.restore();
  }
  if (rk && L.bands !== 1) { ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.55; ctx.scale(1 / TP, 1 / TP); tiles((i, j, px, py, t) => { if (V.near[t]) drawTexture(ctx, rk, i, j, px, py); }); ctx.restore(); }
  if (R.land) for (const q of caves) if (q.loops) landWall(ctx, q.loops, L.h, i0, j0, i1 + 1, j1 + 1);
  // its top, back from the edge by the wall's height, darker the further into the rock
  ctx.save(); T(-L.h);
  ctx.clip(all, 'evenodd'); T(L.h);
  ctx.save(); ctx.scale(1 / TP, 1 / TP);
  if (rk) rock(rk); else { ctx.fillStyle = L.off; ctx.fillRect(x, y, w, h); }
  if (kg) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1; rock(kg); }
  ctx.restore();
  const D = R.ugDark || (R.ugDark = document.createElement('canvas')), dw = Math.ceil(w * sc), dh = Math.ceil(h * sc);
  if (D.width < dw || D.height < dh) { D.width = Math.max(D.width, dw); D.height = Math.max(D.height, dh); }
  const d = D.getContext('2d');
  d.setTransform(1, 0, 0, 1, 0, 0); d.save(); d.beginPath(); d.rect(0, 0, dw, dh); d.clip(); // (no more of the sheet than is used: it is as large as the largest yet)
  d.globalCompositeOperation = 'copy'; d.fillStyle = deep; d.fillRect(0, 0, dw, dh);
  if (caves.length) {
    d.globalCompositeOperation = 'destination-out'; d.setTransform(sc * TP, 0, 0, sc * TP, -x * sc, (-y - L.h * TP) * sc); d.lineJoin = 'round';
    for (let k = 1; k <= 26; k++) { d.strokeStyle = `rgba(0,0,0,${(0.012 + 0.13 * (1 - k / 26) ** 1.4).toFixed(3)})`; d.lineWidth = 2 * L.reach * 1.25 * (k / 26) ** 1.15; d.stroke(edge); } // (many faint steps: no ring shows)
  }
  d.restore();
  ctx.save(); ctx.scale(1 / TP, 1 / TP); ctx.drawImage(D, 0, 0, dw, dh, x, y, dw / sc, dh / sc); ctx.restore();
  // the lit edge
  T(-L.h); ctx.lineJoin = 'round';
  ctx.strokeStyle = L.rim; ctx.lineWidth = 0.1; if (R.land) { ctx.lineWidth = 0.045; ctx.setLineDash([0.7, 0.24, 1.3, 0.4, 0.5, 0.3]); } ctx.stroke(floor); // (window.NEWLAND: a worn edge, lit here and there)
  ctx.restore();
  ctx.restore();
  // the wall's shade on the floor under it, crisp at the foot
  ctx.save(); ctx.clip(floor, 'evenodd'); ctx.lineJoin = 'round';
  for (let k = 1; k <= 7; k++) { ctx.strokeStyle = 'rgba(3,4,8,0.11)'; ctx.lineWidth = 0.13 * k * 1.7; ctx.save(); T(0.05 * k); ctx.stroke(edge); ctx.restore(); }
  ctx.restore();
  ctx.restore();
  // A Farm Lamp's ground (js/lamps.js), up to the foot of the walls.
  if (S.buildings.some((b) => !b.dead && b.type === 'farmlamp')) { ctx.save(); ctx.scale(TP, TP); ctx.clip(floor, 'evenodd'); ctx.scale(1 / TP, 1 / TP); tiles((i, j, px, py, t) => { if (V.near[t] && fertNear(i, j)) lampPaint(ctx, i, j, px, py, t); }); ctx.restore(); }
  // What lies on the floor: pools or rubble, road, track, deposits (of a cave you have been in).
  ctx.over = true;
  const lie = (i, j, t) => { if (V.near[t] && S.cave[t] !== 2 && S.terrain[t] === T_GROUND && ugKnownAt(i, j)) drawTile(i, j, ctx); };
  if (R.land) { // (window.NEWLAND: those of the tiles round it too, for they lean over their own tile's edge, and were cut off there; and row by row with the stone pillars, from the back to the front, for a pillar's top stands before what lies behind it)
    const up = caves.flatMap((q) => q.pillars || []);
    for (let j = j0 - 2; j <= j1 + 2; j++) {
      if (j >= Math.max(0, j0 - 1) && j <= Math.min(S.ug.rows - 1, j1 + 1)) for (let i = Math.max(0, i0 - 1); i <= Math.min(W - 1, i1 + 1); i++) lie(i, j, j * W + i);
      const row = up.filter((p) => Math.floor(p.y) === j); if (row.length) { ctx.over = false; landPillarsDraw(ctx, row, L, i0, j0, i1 + 1, j1 + 1); ctx.over = true; }
    }
  }
  else tiles((i, j, px, py, t) => lie(i, j, t));
  ctx.over = false;
  if (V.near && (S.brock || S.buildings.some((b) => BDEFS[b.type].lamp)) && caves.some((q) => ugView(q.c) >= 3 || q.tun)) drawStalks(ctx, i0 - 1, j0, i1 + 1, j1 + 2); // (a Grove Lamp's stalks: js/lamps.js)
  ctx.restore();
}
/** The whole level at the whole-map bake's sharpness (far out). */
function ugBaseMap() {
  ugShapes(); if (R.ugTodo) ugDugPaint();
  R.ugT = R.ugT || { f: -1, ms: 0, n: 0 };
  if (R.ugBase) return R.ugBase;
  const c = document.createElement('canvas'), px = R.mapPx; c.width = S.W * px; c.height = S.H * px;
  const x = c.getContext('2d'), k = px / TP; x.hdScale = k;
  x.setTransform(k, 0, 0, k, 0, -S.ug.k * px);
  for (let j = 0; j < S.H; j += 16) for (let i = 0; i < S.W; i += 16) ugPaint(x, i, j + S.ug.k, Math.min(S.W - 1, i + 15), Math.min(S.H - 1, j + 15) + S.ug.k);
  R.ugBase = c; R.ugStale = null;
  return c;
}
/** A changed tile below ground, to be painted again (ugStale) if what is on it shows. (A cave or tunnel you come to know is painted then: ugShapes.) */
function ugRepaint(i, j) {
  dlRepaint(i, j); if (dlTop() && j > dlTop() + 1) return; // (the deep cavern's: js/deep-look.js)
  const V = R.ugS; if (!V || V.of !== S.ug || !V.near[j * S.W + i] || !ugKnownAt(i, j)) return;
  ugStale(i - 1, j - 1, i + 1, j + 1);
}

/* ------------------------------------------------------------------ the light */

/** The time of day below ground (todNow): none, the lamps on: between the day's art and the night's, by the look. */
function ugTod() {
  const L = ugLook(), s = todMix('day', 'night', L.night);
  s.name = 'night'; s.lights = 1; s.headlights = 0.9; s.pools = 0; s.mul = L.amb; s.add = [0, 0, 0];
  s.shadow = { dx: 0.03, dy: 0.06, alpha: 0.38, blur: 1.1 };
  return s;
}
/** How much daylight comes down an opening now (0 night to 1 noon), and its colour. */
function ugDay() {
  const s = todSky();
  const m = (s.mul[0] + s.mul[1] + s.mul[2]) / 3, k = clamp((m - 0.2) / 0.75, 0, 1);
  return { k, c: k > 0.05 ? [1, 0.72 + 0.26 * k, 0.5 + 0.4 * k] : [0.42, 0.52, 0.78] };
}
/** How far light from (x, y) reaches each way: a ring of points at the walls or at r. */
function ugVisible(x, y, r, n, keep) {
  const k = keep ? Math.round(x * 16) + ',' + Math.round(y * 16) + ',' + Math.round(r * 8) : '';
  if (keep) { const v = R.ugVis.get(k); if (v) return v; }
  const W = S.W, out = new Float32Array(n * 2), rock = (a, b) => { const t = (b | 0) * W + (a | 0); return !S.cave[t] || S.cave[t] === 2 || S.terrain[t] === T_ROCK; };
  for (let q = 0; q < n; q++) {
    const a = (q / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    let d = 0;
    while (d < r) { d += 0.16; if (rock(x + dx * d, y + dy * d)) { let lo = d - 0.16, hi = d; for (let s = 0; s < 4; s++) { const m = (lo + hi) / 2; if (rock(x + dx * m, y + dy * m)) hi = m; else lo = m; } d = lo + (dy < 0 ? 0.75 : 0.3); break; } }
    d = Math.min(d, r);
    out[q * 2] = x + dx * d; out[q * 2 + 1] = y + dy * d;
  }
  if (keep) R.ugVis.set(k, out);
  return out;
}
/** Every light in view: { x, y, r, c, k, s: 1 it stays where it is }. */
function ugLamps(v0, v1) {
  const main = ugMain(), lit = (x, y) => { const c = ugCaveAt((y | 0) * S.W + (x | 0)); return c ? ugLookOf(c) : main; };
  const out = [], see = (x, y, m) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  for (const b of S.buildings) {
    if (b.dead || b.y < S.H || !see(b.x, b.y, 6) || !ugKnownAt(b.x, b.y) || (S.uc && ucBroken(b))) continue; // (a broken drill down there is dark)
    const portal = b.type === 'portal', D = BDEFS[b.type];
    if (D.barrier) continue;
    if (D.lamp && b.built) { out.push(lampLight(b)); continue; } // (a grow lamp: js/lamps.js)
    if (D.light && b.built) { out.push(brockLightLamp(b)); continue; } // (a Work Light: js/blackrock-ui.js)
    out.push({ x: b.x + 0.5, y: b.y + 0.62, r: !b.built ? 1.6 : portal ? 3.6 : D.turret || D.range ? 3.4 : 3.9, c: portal ? [1, 0.74, 0.42] : lit(b.x, b.y).lamp, k: b.built ? 0.8 : 0.4, s: 1 });
  }
  for (const u of S.bots) if (!u.dead && !u.inside && u.y >= S.H && see(u.x, u.y, 4) && ugKnownAt(u.x | 0, u.y | 0)) {
    // (a land robot's own light reaches ahead of it, farther for a big one: its headlights on the floor)
    const B = BOTS[u.type], big = B.tunneler, f = B.wild ? 0 : B.btruck ? 0.9 : B.jugg || B.crawler || B.mcb ? 1.4 : big ? 0 : 0.7, fx = u.x + Math.cos(u.face || 0) * f, fy = u.y + Math.sin(u.face || 0) * f, on = f && ugKnownAt(fx | 0, fy | 0);
    out.push({ x: on ? fx : u.x, y: on ? fy : u.y, r: big ? 3.6 : B.wild ? 1.9 : f > 1 ? 3.4 : 2.4, c: lit(u.x, u.y).lamp, k: big ? 0.8 : B.wild ? 0.42 : 0.6 });
    if (BOTS[u.type].tunneler) { const x = u.x + Math.cos(u.face || 0) * 1.7, y = u.y + Math.sin(u.face || 0) * 1.7; if (ugKnownAt(x | 0, y | 0)) out.push({ x, y, r: 3, c: [1, 0.93, 0.78], k: 0.7 }); } // (its headlights on the floor ahead)
  }
  for (const e of streetLamps(v0, v1)) if (e.j >= S.H) out.push({ x: e.i + 0.5, y: e.j + 0.5, r: 3.6, c: [1, 0.88, 0.68], k: 0.8, s: 1 });
  const W = S.W;
  for (let j = Math.max(S.H, Math.floor(v0.y) - 2); j <= Math.min(S.ug.rows - 1, Math.ceil(v1.y) + 2); j++) for (let i = Math.max(0, Math.floor(v0.x) - 2); i <= Math.min(W - 1, Math.ceil(v1.x) + 2); i++) {
    const t = j * W + i, r = S.res[t];
    if (r === R_STALK && S.brock) { if (ugKnownAt(i, j) && !reedUnder(t)) out.push(brockGroveLamp(i, j)); continue; } // (Blackrock's mushrooms glow)
    if ((r !== R_CRYSTAL && r !== R_URANIUM) || S.bAt[t] || !ugKnownAt(i, j)) continue;
    out.push({ x: i + 0.5, y: j + 0.5, r: 1.7, c: r === R_CRYSTAL ? [0.55, 0.85, 1] : [0.6, 1, 0.45], k: lit(i, j).key === 'geode' ? 0.55 : 0.36, s: 1 });
  }
  const day = ugDay();
  for (const T of S.tunnels || []) if (T.nat && !T.deep && !T.plug && !T.sh) { const u = T.p[1], i = u % W, j = (u / W) | 0; if (see(i, j, 7) && ugKnownAt(i, j)) out.push({ x: i + 0.5, y: j + 0.5, r: 4.6, c: day.c, k: 0.35 + 0.75 * day.k, s: 1, day: 1 }); }
  for (const T of S.tunnels || []) { // dug tunnels: a lamp every four tiles, and one where it comes down from its portal
    if (T.sh) { const u = T.p[1], i = u % W, j = (u / W) | 0; if (see(i, j, 5) && ugKnownAt(i, j)) out.push({ x: i + 0.5, y: j + 0.5, r: 3.4, c: [1, 0.78, 0.48], k: 0.8, s: 1 }); continue; }
    if (!T.wk) continue;
    for (let q = 2; q < Math.min(T.d, T.p.length); q += 4) { const u = wkFloor(T, q), i = u % W, j = (u / W) | 0; if (see(i, j, 5) && S.cave[u] > 2 && !wkCaved(T, q) && ugKnownAt(i, j)) out.push({ x: i + (T.wide ? 1 : 0.5), y: j + (T.wide ? 1 : 0.5), r: T.wide ? 4.4 : 3.6, c: [1, 0.78, 0.48], k: 0.85, s: 1, bulb: 1 }); }
  }
  return out;
}
/** Is (i, j) in a cave you know all of (what stands in one shows only then: ugHides), or in a dug tunnel you know? */
function ugKnownAt(i, j) { const t = j * S.W + i, c = ugCaveAt(t); return c ? ugView(c) >= 3 : wkOn(t) && (!!UI.watch || wkAt(t).some((T) => wkKnows(ME, T))); }
/** Is the spot (x, y) below ground in a cave or a dug tunnel you don't know? (Not in the rock itself: what digs there shows.) */
function ugUnseen(x, y) { const i = Math.floor(x), j = Math.floor(y), t = j * S.W + i; return j >= S.H && inMap(i, j) && !!(ugCaveAt(t) || wkOn(t)) && !ugKnownAt(i, j); }
/** Lamps `l` shining into light layer b (its transform: the grid's). */
function ugShine(b, l, low) {
  b.globalCompositeOperation = 'screen'; // (lamps over one another brighten toward white evenly, never past it in one color first)
  for (const q of l) {
    if (q.y >= low) continue; // (the deep cavern lights its own rows: dlLight)
    const p = ugVisible(q.x, q.y, q.r, q.s ? 72 : 32, q.s), g = b.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r), c = (m) => `rgba(${q.c.map((v) => Math.round(v * 255)).join(',')},${q.k * m})`;
    g.addColorStop(0, c(1)); g.addColorStop(0.35, c(0.8)); g.addColorStop(0.7, c(0.32)); g.addColorStop(1, c(0));
    b.fillStyle = g; b.beginPath(); b.moveTo(p[0], p[1]);
    for (let n = 2; n < p.length; n += 2) b.lineTo(p[n], p[n + 1]);
    b.closePath(); b.fill();
  }
}
/**
 * The light that stays the same from frame to frame: the dim of the caves and the lamps that don't move, on a sheet a little larger than the screen
 * (so a pan can go on for a while without a new one). Made again when the zoom, the caves' shapes or any of those lamps change. { c, x, y: where the grid's corner is on it }
 */
function ugStill(V, ox, oy, z, k, w, h, low, rgb) {
  const A = R.ugLA || (R.ugLA = { c: document.createElement('canvas') }), zoom = A.z !== z || A.k !== k, m = zoom ? 0 : Math.round(Math.max(w, h) * 0.15);
  const fits = A.of === V && !zoom && A.w >= w && A.h >= h && A.x - ox * k > -1e-6 && A.y - oy * k > -1e-6 && A.x - ox * k + w < A.w + 1e-6 && A.y - oy * k + h < A.h + 1e-6;
  const nx = fits ? A.x : ox * k + m, ny = fits ? A.y : oy * k + m, nw = fits ? A.w : w + 2 * m, nh = fits ? A.h : h + 2 * m, s = k * z;
  const v0 = { x: -nx / s, y: -ny / s }, v1 = { x: (nw - nx) / s, y: (nh - ny) / s }, lamps = ugLamps(v0, v1).filter((l) => l.s && !l.day);
  let sig = `${ugLook().key};`; for (const l of lamps) sig += `${l.x},${l.y},${l.r},${l.k},${l.c};`;
  if (fits && A.sig === sig) return A;
  Object.assign(A, { of: V, sig, z, k, x: nx, y: ny, w: nw, h: nh });
  if (A.c.width !== nw || A.c.height !== nh) { A.c.width = nw; A.c.height = nh; }
  const b = A.c.getContext('2d');
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.fillStyle = rgb(ugLook().rockAmb, 1); b.fillRect(0, 0, nw, nh);
  b.setTransform(s, 0, 0, s, nx, ny);
  if (V.areas) V.areas.forEach((p, n) => { if (n) { b.fillStyle = rgb(V.looks[n].rockAmb, 1); b.fill(p); } });
  for (const q of V.list) { if (q.c.deep || q.x1 < v0.x - 1 || q.x0 > v1.x + 1 || q.y1 < v0.y - 1 || q.y0 > v1.y + 1) continue; b.fillStyle = rgb((V.areas && q.looks.length > 1 ? V.looks[0] : q.L).amb, 1); b.fill(q.floorAll || q.path, 'evenodd'); if (V.areas && q.looks.length > 1) V.looks.forEach((l, n) => { if (n) { b.save(); b.clip(V.areas[n]); b.fillStyle = rgb(l.amb, 1); b.fill(q.floorAll || q.path, 'evenodd'); b.restore(); } }); }
  ugShine(b, lamps, low);
  // (the rock's top, to be laid over the lamps that move: they reach the floor and the walls' faces, and never lie as shapes on the rock)
  const O = A.o || (A.o = document.createElement('canvas')), L = ugLook(); if (O.width !== nw || O.height !== nh) { O.width = nw; O.height = nh; }
  const r = O.getContext('2d'); r.setTransform(1, 0, 0, 1, 0, 0); r.clearRect(0, 0, nw, nh); r.setTransform(s, 0, 0, s, nx, ny);
  const all = new Path2D(); all.rect(v0.x - 3, v0.y - 3, v1.x - v0.x + 6, v1.y - v0.y + 6); let any = false;
  for (const q of V.list) if (q.x1 > v0.x - 3 && q.x0 < v1.x + 3 && q.y1 > v0.y - 3 && q.y0 < v1.y + 3) { all.addPath(q.floorAll || q.path); any = true; }
  r.save(); if (any) { r.clip(all, 'evenodd'); r.translate(0, -L.h); r.clip(all, 'evenodd'); r.translate(0, L.h); } r.fillStyle = rgb(L.rockAmb, 1); r.fillRect(v0.x - 2, v0.y - 2, v1.x - v0.x + 4, v1.y - v0.y + 4); r.restore();
  return A;
}
/** Grade the ground below: the dim of the cave, and every lamp's light on it as far as the walls let it. */
function ugLight(ctx, ox, oy, z, v0, v1) {
  const L = ugLook(), k = Math.min(1, R.dpr * 0.5) * dlFine(v0, z), B = R.ugLB || (R.ugLB = document.createElement('canvas')), w = Math.ceil(R.w * k), h = Math.ceil(R.h * k);
  if (B.width !== w || B.height !== h) { B.width = w; B.height = h; }
  const b = B.getContext('2d'), rgb = (c, m) => `rgb(${c.map((v) => Math.round(clamp(v * m, 0, 1) * 255)).join(',')})`;
  const low = dlTop() || 1e9; b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; if (v0.y < low) { b.fillStyle = rgb(L.rockAmb, 1); b.fillRect(0, 0, w, h); }
  b.setTransform(k * z, 0, 0, k * z, ox * k, oy * k);
  const lamps = ugLamps(v0, v1);
  if (v0.y >= low) { dlLight(b, k, ox, oy, z, v0, v1, lamps); ugLay(ctx, B, w, h, k); return; } // (nothing but the deep cavern in view)
  const V = ugShapes(), lay = ugStill(V, ox, oy, z, k, w, h, low, rgb);
  const lx = Math.round(ox * k - lay.x), ly = Math.round(oy * k - lay.y);
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'copy'; b.drawImage(lay.c, lx, ly); b.setTransform(k * z, 0, 0, k * z, ox * k, oy * k);
  ugShine(b, lamps.filter((l) => !l.s || l.day), low);
  b.globalCompositeOperation = 'source-over'; b.setTransform(1, 0, 0, 1, 0, 0); b.drawImage(lay.o, lx, ly);
  dlLight(b, k, ox, oy, z, v0, v1, lamps);
  ugLay(ctx, B, w, h, k, v1.y < low ? ugLit(V) : null, ox, oy, z);
}
/** The light layer B laid over the screen: all of it, or only the boxes `lit` (ugLit). */
function ugLay(ctx, B, w, h, k, lit, ox, oy, z) {
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = true;
  if (!lit) ctx.drawImage(B, 0, 0, w, h, 0, 0, w / k, h / k);
  else for (const q of lit) {
    const x = Math.max(0, Math.floor((ox + q[0] * z) * k)), y = Math.max(0, Math.floor((oy + q[1] * z) * k)), a = Math.min(w, Math.floor((ox + q[2] * z) * k)), c = Math.min(h, Math.floor((oy + q[3] * z) * k));
    if (a > x && c > y) ctx.drawImage(B, x, y, a - x, c - y, x / k, y / k, (a - x) / k, (c - y) / k);
  }
  ctx.restore();
}
/**
 * Where the light changes anything, as boxes of tiles [x0, y0, x1, y1]: in and round the caves you know. Only if the rock's own light is all but full
 * (Blackrock's is), so that leaving the rest of the rock as it is painted can't be seen; else null.
 */
function ugLit(V) {
  if (V.lit !== undefined) return V.lit;
  if (V.looks.some((l) => l.rockAmb.some((c) => c < 0.97))) return (V.lit = null);
  const C = 4, W = S.W, on = new Set(), out = [], open = new Map();
  for (const q of V.list) if (!q.c.deep) for (const t of q.tiles) { const i = t % W, j = (t / W) | 0; for (const y of [j - 2, j, j + 2]) for (const x of [i - 2, i, i + 2]) on.add(Math.floor(y / C) * 4096 + Math.floor(x / C) + 64); }
  const rows = [...new Set([...on].map((v) => Math.floor(v / 4096)))].sort((a, b) => a - b);
  for (const y of rows) { // (runs along each row of cells; one just like the run above it goes on down)
    const l = [...on].filter((v) => Math.floor(v / 4096) === y).map((v) => v - y * 4096 - 64).sort((a, b) => a - b);
    for (let n = 0; n < l.length;) { let m = n; while (l[m + 1] === l[m] + 1) m++; const key = l[n] + ',' + l[m], q = open.get(key); if (q && q[3] === y * C) q[3] += C; else { const r = [l[n] * C, y * C, (l[m] + 1) * C, y * C + C]; out.push(r); open.set(key, r); } n = m + 1; }
  }
  return (V.lit = out);
}

/* ------------------------------------------------------------------ each frame, below ground */

/** Does the view show nothing past the caves' plan? (Then all of it is drawn over.) */
function ugInside(ox, oy, z) { return ox <= 0 && ox + S.W * z >= R.w && oy + S.ug.k * z <= 0 && oy + S.ug.rows * z >= R.h; }
/** Below ground, past the map: the same rock, dark (before the level itself is drawn over it). */
function ugOffMap(ctx, ox, oy, z) {
  if (ugInside(ox, oy, z) || dlAll(oy, z)) return;
  const L = ugMain(), rk = ugArt(L, 'rock'), many = !!ugShapes().at;
  const box = ugPast(ox, oy, z, 1);
  if (!rk) { ctx.fillStyle = L.off; for (const q of box) ctx.fillRect(...q); return; }
  // (four tiles of it, shade and all, as one small picture at the size it is shown)
  const n = Math.max(8, Math.min(rk.img.width, Math.round(4 * z * R.dpr))), deep = many ? UG_DEEP : L.deep, P = R.ugPat && R.ugPat.img === rk.img && R.ugPat.n === n && R.ugPat.deep === deep ? R.ugPat : (R.ugPat = { img: rk.img, n, deep, c: (R.ugPat && R.ugPat.c) || document.createElement('canvas'), pat: null });
  if (!P.pat) {
    P.c.width = P.c.height = n; const x = P.c.getContext('2d');
    x.fillStyle = L.off; x.fillRect(0, 0, n, n); x.drawImage(rk.img, 0, 0, n, n); x.fillStyle = deep; x.fillRect(0, 0, n, n);
    P.pat = ctx.createPattern(P.c, 'repeat');
  }
  const s = (4 * z) / n;
  if (P.pat.setTransform) P.pat.setTransform(new DOMMatrix([s, 0, 0, s, ox, oy]));
  ctx.fillStyle = P.pat; for (const q of box) ctx.fillRect(...q);
}
/** What of the screen lies past the map's edge below ground (and `m` pixels inside it): up to four boxes [x, y, w, h]. */
function ugPast(ox, oy, z, m) {
  const x0 = clamp(ox + m, 0, R.w), x1 = clamp(ox + S.W * z - m, x0, R.w), y0 = clamp(oy + S.ug.k * z + m, 0, R.h), y1 = clamp(oy + (S.ug.k + S.H) * z - m, y0, R.h);
  return [[0, 0, R.w, y0], [0, y0, x0, y1 - y0], [x1, y0, R.w - x1, y1 - y0], [0, y1, R.w, R.h - y1]].filter((q) => q[2] > 0 && q[3] > 0);
}
/** Below ground, over the rock: past the map's edges it is darker still, with a fine line where the ground you can use ends. */
function ugMapEdge(ctx, ox, oy, z) {
  if (ugInside(ox, oy, z) || dlAll(oy, z)) return;
  const x = ox, y = oy + S.ug.k * z, w = S.W * z, h = S.H * z;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; for (const q of ugPast(ox, oy, z, 0)) if (!dlTop() || q[1] < y + h - 0.01) ctx.fillRect(...q); // (the deep cavern's rows, below: their own dark)
  if (dlAt()) return; // (seen from the deep cavern, zoomed far out, it would be a stray line over the dark)
  ctx.strokeStyle = `rgba(${ugLook().ghost},0.25)`; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
}
/** The ground below: rock and caves, whole or in sharp chunks (drawMapLayer does those), then the openings' foot. */
function ugOpenings(ctx, ox, oy, z, v0, v1) {
  if (S.uc) dlDigs(ctx, ox, oy, z, v0, v1, false); // (a dig down to the deep cavern, not through yet)
  for (const T of S.tunnels || []) {
    if (T.sh) { if (R.ug) ugShaft(ctx, T, ox, oy, z, v0, v1); continue; }
    if (!T.nat) continue;
    if (T.deep) { if (R.ug) dlWay(ctx, T, ox, oy, z, v0, v1); continue; } // (the way down to the deep cavern)
    const t = R.ug ? T.p[1] : T.p[0], x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
    if (x < v0.x - 3 || x > v1.x + 3 || y < v0.y - 3 || y > v1.y + 3) continue;
    const art = ugArt(ugLookOf(ugCaveAt(T.p[1])), (R.ug ? 'mouth-in' : 'mouth') + (T.plug ? '-shut' : '')), w = UG_MOUTH.w * z; // (shut: filled by a Grader, Cave in)
    if (art) ctx.drawImage(art.img, ox + x * z - w / 2, oy + y * z - w * UG_MOUTH.y, w, w);
    for (let j = -2; j <= 0; j++) for (let i = -1; i <= 1; i++) { const q = t + j * S.W + i; if (q >= 0 && q !== t && S.res[q] && S.res[q] !== R_OIL) lmDeposit(ctx, q, ox, oy, z); } // (what lies under its rocks shows on them)
  }
}
/** Where a dug tunnel comes down from its portal: the same portal seen from inside, at the end of its floor. */
function ugShaft(ctx, X, ox, oy, z, v0, v1) {
  const t = X.p[1], i = t % S.W, j = (t / S.W) | 0, T = tunById(X.sh);
  if (!T || i < v0.x - 2 || i > v1.x + 2 || j < v0.y - 2 || j > v1.y + 2 || !ugKnownAt(i, j)) return;
  const n = T.p.length - 1, k = T.op && (X.p[0] === T.p[n] || (T.wide && X.p[0] === wkPair(T.p, 1))) ? 1 : 0, d = { s: 'n', n: 's', e: 'w', w: 'e' }[tunFacing(T, k)], art = tunArt(`portal-${d}`, T.o);
  if (!art) return;
  const q = ugShapes().list.find((o) => o.floor.has(t)); if (!q) return;
  ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z); ctx.clip(q.path, 'evenodd'); ctx.scale(1 / z, 1 / z); ctx.translate(-ox, -oy); // (its berm is in the rock)
  drawArt(ctx, art, ox + (i + 0.5) * z, oy + (j + 0.5) * z, z, 0); ctx.restore();
}
/** The way into a cave: a rock arch, its mouth on the opening's tile. How wide its picture is (tiles) and how far down it the middle of that tile lies. */
const UG_MOUTH = { w: 5, y: 0.6, hide: 0.8 }; // (hide: how much of a robot behind the rock it hides)
/**
 * Robots behind an arch's rock go behind it: the rock as it has just been drawn and lit on the ground, cut out by its shape, goes among the items
 * (render), to be drawn after them. Only for an arch with a robot behind it, and none of it over a building.
 */
function ugMouthItems(items, ox, oy, z, v0, v1) {
  let n = 0;
  for (const T of S.tunnels || []) {
    if (!T.nat || T.deep || T.sh) continue;
    const t = R.ug ? T.p[1] : T.p[0], x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
    if (x < v0.x - 3 || x > v1.x + 3 || y < v0.y - 2 || y > v1.y + 3) continue;
    const rock = ugArt(ugLookOf(ugCaveAt(T.p[1])), 'mouth-rock'); if (!rock) continue;
    let on = false, bar = false;
    for (const e of items) if (e.ent === 'u') { if (Math.abs(e.x - x) < 2 && e.y > y - 2.9 && e.y < y - 0.2 && !BOTS[e.type].air) on = true; } else if (e.ent === 'b' && Math.abs(e.x + 0.5 - x) < 2 && e.y + 0.5 > y - 2.5 && e.y + 0.5 < y) bar = true;
    if (!on || bar) continue;
    const w = UG_MOUTH.w * z, X = ox + x * z - w / 2, Y = oy + y * z - w * UG_MOUTH.y, k = R.dpr, L = R.ugMouths || (R.ugMouths = []), c = L[n] || (L[n] = document.createElement('canvas')), m = Math.ceil(w * k); n++;
    items.push({ ent: 'mouth', x: x - 0.5, y: y - 0.2, img: c, rock: rock.img, m, px: Math.round(X * k), py: Math.round(Y * k), fx: X * k - Math.round(X * k), fy: Y * k - Math.round(Y * k), pw: w * k });
  }
}
/** Cut those rocks out of the ground as it stands now, all its light on it (render, before the first of the items is drawn). */
function ugMouthCut(ctx, items) {
  for (const e of items) {
    if (e.ent !== 'mouth') continue;
    const c = e.img, g = c.getContext('2d'), m = e.m; if (c.width !== m || c.height !== m) c.width = c.height = m; else { g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, m, m); }
    g.drawImage(ctx.canvas, -e.px, -e.py); g.globalCompositeOperation = 'destination-in'; g.drawImage(e.rock, e.fx, e.fy, e.pw, e.pw);
  }
}
/** Does an arch's rock stand over surface tile t? (Animals go round it: js/wildlife.js.) */
function ugMouthOver(t) { if (S.tunnels) for (const T of S.tunnels) if (T.nat && !T.deep && !T.sh) { const d = T.p[0] - t + S.W + 1, j = Math.floor(d / S.W), i = d - j * S.W; if (j >= 1 && j <= 3 && i <= 2) return true; } return false; }
function ugMouthDraw(ctx, e) { const a = ctx.globalAlpha; ctx.globalAlpha = a * UG_MOUTH.hide; ctx.drawImage(e.img, e.px / R.dpr, e.py / R.dpr, e.m / R.dpr, e.m / R.dpr); ctx.globalAlpha = a; }
/** After the grade: an opening's own light (crystal round its mouth). */
function ugOpenLight(ctx, ox, oy, z, v0, v1) {
  const day = ugDay();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (R.ug) lampGlows(ctx, ox, oy, z, v0, v1);
  if (R.ug && S.brock) brockLightGlows(ctx, ox, oy, z, v0, v1);
  if (S.uc) dlDigs(ctx, ox, oy, z, v0, v1, true);
  for (const T of S.tunnels || []) {
    if (!T.nat || T.sh) continue;
    if (T.plug) continue; // (filled: no light through it)
    if (T.deep) { if (R.ug) { dlWayLight(ctx, T, ox, oy, z, v0, v1); ctx.globalAlpha = 1; } continue; }
    const t = R.ug ? T.p[1] : T.p[0], x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5;
    if (x < v0.x - 4 || x > v1.x + 4 || y < v0.y - 6 || y > v1.y + 6) continue;
    if (R.ug && day.k > 0.03) { // (daylight in its mouth)
      const X = ox + x * z, Y = oy + (y - 0.25) * z, r = 0.85 * z, g = ctx.createRadialGradient(X, Y, 0, X, Y, r), c = day.c.map((v) => Math.round(v * 255)).join(',');
      g.addColorStop(0, `rgba(${c},0.75)`); g.addColorStop(0.45, `rgba(${c},0.42)`); g.addColorStop(1, `rgba(${c},0)`); ctx.globalAlpha = day.k; ctx.fillStyle = g; ctx.fillRect(X - r, Y - r, r * 2, r * 2);
    }
    const glow = R.ug ? null : ugArt(ugLookOf(ugCaveAt(T.p[1])), 'mouth-glow');
    if (glow) { // (crystal glows a little by day too; stone gives back a faint light by night, so the way in is found)
      const w = UG_MOUTH.w * z, night = S.mn && skyMoving() ? skyStateAt(x, y).lights : TOD.active && TOD.state ? TOD.state.lights || 0 : 0;
      ctx.globalAlpha = ugLookOf(ugCaveAt(T.p[1])).key === 'geode' ? 0.25 + 0.75 * night : 0.55 * night; ctx.drawImage(glow.img, ox + x * z - w / 2, oy + y * z - w * UG_MOUTH.y, w, w); }
  }
  ctx.restore();
}
/** Tunnel T's cave-ins, filled with rubble (P: its route on the screen). */
function ugRubble(ctx, T, P, z) {
  const wide = T.wide ? 2 : 1;
  for (const c of T.cv || []) { // a cave-in: the bore filled with rubble
    const Q = P.slice(Math.max(0, c[0]), c[1] + 1); if (!Q.length) continue;
    if (Q.length === 1) Q.push([Q[0][0] + 0.1, Q[0][1]]);
    ctx.lineCap = 'round'; for (const [col, w] of S.brock ? [['#0b0b0d', 0.8], ['#2a2b2f', 0.66]] : [['#241910', 0.8], ['#5c4331', 0.66]]) { ctx.strokeStyle = col; ctx.lineWidth = w * z * wide; ctx.beginPath(); Q.forEach(([x, y], q) => (q ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    Q.forEach(([x, y], q) => { for (let s = 0; s < 7 * wide; s++) { const a = s * 2.4 + q, r = wide * z * (0.08 + 0.2 * ((s * 0.37 + q * 0.21) % 1)), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r, d = z * (0.06 + 0.05 * ((s * 0.61) % 1)); ctx.fillStyle = 'rgba(20,13,8,0.8)'; ctx.beginPath(); ctx.arc(X, Y + d * 0.35, d * 1.15, 0, 7); ctx.fill(); ctx.fillStyle = S.brock ? (s % 5 ? s % 2 ? '#3d3e43' : '#55565c' : '#c9c8c4') : s % 2 ? '#8d6d52' : '#a98a6c'; ctx.beginPath(); ctx.arc(X, Y, d, 0, 7); ctx.fill(); } });
  }
}
/** Through the rock: what stands above, in outline, and your tunnels, lit. */
function ugThrough(ctx, ox, oy, z, v0, v1) {
  if (dlAll(oy, z)) return; // (nothing of yours stands or runs over the deep cavern's rows)
  const L = ugLook(), k = S.ug.k, W = S.W;
  ctx.save();
  // (only over solid rock: nothing over a cave's floor)
  const V = ugShapes(), rock = new Path2D(); rock.rect(v0.x - 2, v0.y - 2, v1.x - v0.x + 4, v1.y - v0.y + 4); for (const q of V.list) rock.addPath(q.path);
  ctx.translate(ox, oy); ctx.scale(z, z); ctx.clip(rock, 'evenodd'); ctx.scale(1 / z, 1 / z); ctx.translate(-ox, -oy);
  ctx.strokeStyle = `rgba(${L.ghost},0.34)`; ctx.fillStyle = `rgba(${L.ghost},0.05)`; ctx.lineWidth = Math.max(1, z * 0.03);
  for (const b of S.buildings) {
    if (b.dead || b.y >= S.H || BDEFS[b.type].barrier || BDEFS[b.type].wild) continue;
    const y = b.y + k, F = BDEFS[b.type].foot || (b.type === 'lander' ? 1 : 1);
    if (b.x + F < v0.x || b.x > v1.x + 1 || y + F < v0.y || y > v1.y + 1) continue;
    ctx.beginPath(); ctx.roundRect(ox + (b.x + 0.12) * z, oy + (y + 0.12) * z, (F - 0.24) * z, (F - 0.24) * z, z * 0.12); ctx.fill(); ctx.stroke();
  }
  ctx.beginPath();
  for (let j = Math.max(S.ug.k, Math.floor(v0.y)); j <= Math.min(S.ug.rows - 1, Math.ceil(v1.y)); j++) for (let i = Math.max(0, Math.floor(v0.x)); i <= Math.min(W - 1, Math.ceil(v1.x)); i++) {
    const t = (j - k) * W + i; if (!S.road[t]) continue;
    for (const [d, a, b] of [[1, 1, 0], [W, 0, 1]]) if (S.road[t + d] && (a === 0 || i < W - 1)) { ctx.moveTo(ox + (i + 0.5) * z, oy + (j + 0.5) * z); ctx.lineTo(ox + (i + 0.5 + a) * z, oy + (j + 0.5 + b) * z); }
  }
  ctx.strokeStyle = `rgba(${L.ghost},0.16)`; ctx.lineWidth = Math.max(1, z * 0.06); ctx.stroke();
  if (S.rail) { // (track up there, two fine rails: where a line comes up from its tunnel shows from below)
    ctx.beginPath();
    for (let j = Math.max(k, Math.floor(v0.y)); j <= Math.min(S.ug.rows - 1, Math.ceil(v1.y)); j++) for (let i = Math.max(0, Math.floor(v0.x)); i <= Math.min(W - 1, Math.ceil(v1.x)); i++) {
      const t = (j - k) * W + i; if (!S.rail[t]) continue;
      for (const [d, a, b] of [[1, 1, 0], [W, 0, 1]]) if (S.rail[t + d] && (a === 0 || i < W - 1)) for (const s of z < 16 ? [0] : [-0.09, 0.09]) { ctx.moveTo(ox + (i + 0.5 + b * s) * z, oy + (j + 0.5 + a * s) * z); ctx.lineTo(ox + (i + 0.5 + a + b * s) * z, oy + (j + 0.5 + b + a * s) * z); }
    }
    ctx.strokeStyle = `rgba(${L.ghost},0.42)`; ctx.lineWidth = Math.max(1, z * 0.035); ctx.stroke();
  }
  // the tunnels: a bore in the rock, its lamps, road or track on its floor
  for (const T of S.tunnels || []) {
    if (T.nat || (T.o !== ME && !UI.watch)) continue;
    const n = T.op ? T.p.length : Math.min(T.d, T.p.length), P = [], half = T.wide ? 1 : 0.5;
    for (let q = 0; q < n; q++) { const t = T.p[q], j = (t / W) | 0; P.push([ox + ((t % W) + half) * z, oy + ((j < S.H ? j + k : j) + half) * z]); }
    if (n < T.p.length) { // the stretch still to cut: short faint dashes
      ctx.beginPath(); for (let q = Math.max(0, n - 1); q < T.p.length; q++) { const [a, b] = tunPt(T.p[q], ox, oy, z), x = a + (half - 0.5) * z, y = b + (half - 0.5) * z; if (q > Math.max(0, n - 1)) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = 'rgba(255,192,106,0.4)'; ctx.lineWidth = Math.max(1.5, z * 0.08); ctx.setLineDash([z * 0.22, z * 0.2]); ctx.stroke(); ctx.setLineDash([]);
    }
    if (P.length < 2) continue;
    if (T.wk) { ugRubble(ctx, T, P, z); continue; } // (dug as floor: drawn with the caves, ugShapes)
    const line = (c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w * z; ctx.beginPath(); P.forEach(([x, y], q) => (q ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    line('rgba(0,0,0,0.75)', 0.86); line('#8a5f36', 0.74); line('#cbbfae', 0.62); line('#85817a', 0.5);
    if (T.rd > 0) { line('#4c5058', 0.38); ctx.setLineDash([z * 0.2, z * 0.18]); ctx.lineCap = 'butt'; line('#ffd36b', 0.03); ctx.setLineDash([]); }
    if (T.rl > 0) { // track, as far as it is laid: sleepers and two rails
      const Q = P.slice(0, T.rl >= tunIn(T) ? P.length : Math.min(P.length, T.rl + 1)), way = (s) => { ctx.beginPath(); Q.forEach(([x, y], q) => { const [ax, ay] = Q[Math.max(0, q - 1)], [bx, by] = Q[Math.min(Q.length - 1, q + 1)], l = Math.hypot(bx - ax, by - ay) || 1, X = x - ((by - ay) / l) * s * z, Y = y + ((bx - ax) / l) * s * z; if (q) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }); };
      ctx.lineCap = 'butt'; ctx.setLineDash([z * 0.07, z * 0.13]); ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = z * 0.3; way(0); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#d3d7dc'; ctx.lineWidth = Math.max(1, z * 0.035); for (const s of [-0.09, 0.09]) { way(s); ctx.stroke(); }
    }
    ctx.fillStyle = '#ffc06a'; for (let q = 1; q < P.length - 1; q += 2) for (const s of [-1, 1]) { const [ax, ay] = P[q], [bx, by] = P[q + 1], l = Math.hypot(bx - ax, by - ay) || 1; ctx.beginPath(); ctx.arc(ax - ((by - ay) / l) * s * z * 0.31, ay + ((bx - ax) / l) * s * z * 0.31, Math.max(1.2, z * 0.045), 0, 7); ctx.fill(); }
    ugRubble(ctx, T, P, z);
    for (const [x, y, col, big] of tunTraffic(T)) { if (big && z >= LINK_TRAIN) continue; const r = Math.max(2.5, z * (big ? 0.15 : 0.11)); ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.beginPath(); ctx.arc(ox + x * z, oy + y * z, r + 1.5, 0, 7); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ox + x * z, oy + y * z, r, 0, 7); ctx.fill(); }
    const e = T.p[0], ex = e % W, ey = ((e / W) | 0) + ((e / W) | 0 < S.H ? k : 0);
    if (((e / W) | 0) < S.H) { ctx.strokeStyle = '#ffc06a'; ctx.lineWidth = Math.max(1.5, z * 0.05); ctx.beginPath(); ctx.roundRect(ox + (ex + 0.1) * z, oy + (ey + 0.1) * z, z * 0.8, z * 0.8, z * 0.12); ctx.fillStyle = 'rgba(20,14,8,0.8)'; ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffc06a'; ctx.beginPath(); ctx.moveTo(ox + (ex + 0.5) * z, oy + (ey + 0.28) * z); ctx.lineTo(ox + (ex + 0.72) * z, oy + (ey + 0.62) * z); ctx.lineTo(ox + (ex + 0.28) * z, oy + (ey + 0.62) * z); ctx.closePath(); ctx.fill(); }
  }
  ctx.restore();
}
/** On the surface (or below, in the rock): the rough patch of each cave a Survey has found, not its true shape. */
function ugPatches(ctx, ox, oy, z, v0, v1) {
  for (const c of S.ug.c) {
    if (ugView(c) !== 1 || c.deep) continue;
    const p = ugPatch(c), py = p.y + (R.ug ? S.ug.k : 0);
    if (p.x + p.r < v0.x || p.x - p.r > v1.x || py + p.r < v0.y || py - p.r > v1.y) continue;
    const m = Math.ceil((p.r * 1.16 * z + 4) * R.dpr), key = `${z},${R.dpr},${document.fonts ? document.fonts.status : ''}`, K = R.ugPch && R.ugPch.of === S.ug && R.ugPch.key === key ? R.ugPch : (R.ugPch = { of: S.ug, key, new: 1, n: 0, m: new Map() });
    const wide = z >= 16 ? Math.ceil(Math.max(m, clamp(z * 0.34, 11, 17) * 9 * R.dpr)) : m, V = R.ug ? ugShapes() : null;
    if (K.new || wide > 900) { ugPatchDraw(ctx, c, p, py, ox, oy, z, V); continue; } // (while the zoom changes, or too large a picture to keep)
    let e = K.m.get(c.id);
    if (!e || e.V !== V) {
      K.m.set(c.id, e = { V, c: (e && e.c) || document.createElement('canvas') }); e.c.width = wide * 2; e.c.height = m * 2;
      const x = e.c.getContext('2d'); x.scale(R.dpr, R.dpr); ugPatchDraw(x, c, p, py, wide / R.dpr - p.x * z, m / R.dpr - py * z, z, V);
    }
    e.n = ++K.n;
    ctx.drawImage(e.c, Math.round((ox + p.x * z) * R.dpr - wide) / R.dpr, Math.round((oy + py * z) * R.dpr - m) / R.dpr, wide * 2 / R.dpr, m * 2 / R.dpr);
  }
  const K = R.ugPch; if (!K) return;
  K.new = 0;
  if (K.m.size > 24) for (const [id, e] of [...K.m].sort((a, b) => a[1].n - b[1].n).slice(0, K.m.size - 24)) if (e.n <= K.n - 24) { e.c.width = 0; K.m.delete(id); } // (those longest out of view)
}
/** The patch of cave c (p: ugPatch's, its middle at row py), the grid's corner at ox, oy; not over the caves of V. */
function ugPatchDraw(ctx, c, p, py, ox, oy, z, V) {
  const pts = [];
  for (let q = 0; q < 48; q++) { const a = (q / 48) * Math.PI * 2, r = p.r * (0.93 + 0.07 * Math.sin(3 * a + c.id) + 0.05 * Math.sin(5 * a + 2 * c.id)); pts.push([ox + (p.x + Math.cos(a) * r) * z, oy + (py + Math.sin(a) * r) * z]); }
  const path = ugPathOf([pts]);
  ctx.save();
  const a = p.r * 1.2 + 9 * Math.max(1, 17 / z), by = V ? V.list.filter((q) => q.x1 > p.x - a && q.x0 < p.x + a && q.y1 > py - a && q.y0 < py + a) : [];
  if (by.length) { const rock = new Path2D(); rock.rect(p.x - a - 60, py - a - 60, 2 * a + 120, 2 * a + 120); for (const q of by) rock.addPath(q.path); ctx.translate(ox, oy); ctx.scale(z, z); ctx.clip(rock, 'evenodd'); ctx.scale(1 / z, 1 / z); ctx.translate(-ox, -oy); } // (not over a cave you know)
  ctx.fillStyle = 'rgba(20,12,4,0.3)'; ctx.fill(path);
  ctx.save(); ctx.clip(path); ctx.strokeStyle = 'rgba(255,200,110,0.34)'; ctx.lineWidth = Math.max(1, z * 0.035); ctx.beginPath();
  const s = z * 0.5, X0 = ox + (p.x - p.r * 1.1) * z, X1 = ox + (p.x + p.r * 1.1) * z, Y0 = oy + (py - p.r * 1.1) * z, Y1 = oy + (py + p.r * 1.1) * z;
  for (let q = X0 - (Y1 - Y0); q < X1; q += s) { ctx.moveTo(q, Y1); ctx.lineTo(q + (Y1 - Y0), Y0); }
  ctx.stroke(); ctx.restore();
  ctx.strokeStyle = 'rgba(10,6,2,0.6)'; ctx.lineWidth = Math.max(3, z * 0.12); ctx.stroke(path);
  ctx.strokeStyle = '#ffca7a'; ctx.lineWidth = Math.max(1.5, z * 0.055); ctx.setLineDash([z * 0.3, z * 0.2]); ctx.stroke(path); ctx.setLineDash([]);
  if (z >= 16 && R.ug) ugPatchName(ctx, c, ox + p.x * z, oy + py * z, z); // (on the surface: over the buildings, ugPatchNames)
  ctx.restore();
}

/** The name on cave c's patch, its middle at (cx, cy) on screen. */
function ugPatchName(ctx, c, cx, cy, z) {
  const f = clamp(z * 0.34, 11, 17), txt = `HOLLOW GROUND · CAVE ${c.id}`; ctx.font = `700 ${f}px 'Chakra Petch', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(txt).width + f * 1.4;
  ctx.fillStyle = 'rgba(14,10,6,0.82)'; ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - f * 0.95, w, f * 1.9, f * 0.4); ctx.fill();
  ctx.strokeStyle = 'rgba(255,202,122,0.6)'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = '#ffd99a'; ctx.fillText(txt, cx, cy + 1);
}
/** On the surface: the names of the patches in view, over everything that stands there. */
function ugPatchNames(ctx, ox, oy, z, v0, v1) {
  if (z < 16) return;
  for (const c of S.ug.c) {
    if (ugView(c) !== 1 || c.deep) continue;
    const p = ugPatch(c); if (p.x + 9 < v0.x || p.x - 9 > v1.x || p.y + 2 < v0.y || p.y - 2 > v1.y) continue;
    ctx.save(); ugPatchName(ctx, c, ox + p.x * z, oy + p.y * z, z); ctx.restore();
  }
}

/** Planning a Bore on the surface: the caves you know, each its floor's shape, under the faded ground (tunUnderView). */
function ugUnderSurface(ctx, ox, oy, z, v0, v1) {
  const k = S.ug.k;
  ctx.save(); ctx.translate(ox, oy - k * z); ctx.scale(z, z);
  for (const q of ugShapes().list) {
    if (q.c.deep || q.x1 < v0.x || q.x0 > v1.x || q.y1 - k < v0.y || q.y0 - k > v1.y) continue;
    ctx.fillStyle = 'rgba(8,8,10,0.72)'; ctx.fill(q.path, 'evenodd');
    ctx.strokeStyle = 'rgba(255,202,122,0.95)'; ctx.lineWidth = Math.max(0.06, 1.6 / z); ctx.stroke(q.path);
  }
  ctx.restore();
}
/** Clip ctx to the floors of the caves you know (a colony's land and border show on them, not in the rock). */
function ugClipFloor(ctx, ox, oy, z) {
  const V = ugShapes(); let p = V.clip; if (!p) { p = V.clip = new Path2D(); for (const q of V.list) p.addPath(q.path); }
  ctx.translate(ox, oy); ctx.scale(z, z); ctx.clip(p, 'evenodd'); ctx.scale(1 / z, 1 / z); ctx.translate(-ox, -oy);
}

/* ------------------------------------------------------------------ the minimap below ground */

function ugMinimap(ctx, sx, sy) {
  if (dlAt()) { ucMinimap(ctx); return; } // (over the deep cavern: its own plan, js/deep-ui.js)
  const L = ugMain(), k = S.ug.k, W = S.W;
  ctx.fillStyle = L.off; ctx.fillRect(0, 0, MM.w, MM.h);
  ctx.globalAlpha = 0.2; if (MM.base) ctx.drawImage(MM.base, 0, 0, MM.w, MM.h); ctx.globalAlpha = 1;
  ctx.save(); ctx.scale(sx, sy); ctx.translate(0, -k);
  for (const q of ugShapes().list) { if (q.c.deep) continue; ctx.fillStyle = `rgb(${q.L.face[1].join(',')})`; ctx.fill(q.path, 'evenodd'); ctx.strokeStyle = q.L.rim; ctx.lineWidth = 0.35; ctx.stroke(q.path); }
  for (const c of S.ug.c) if (ugView(c) === 1 && !c.deep) { const p = ugPatch(c); ctx.strokeStyle = '#ffca7a'; ctx.lineWidth = 0.5; ctx.setLineDash([1.2, 0.8]); ctx.beginPath(); ctx.arc(p.x, p.y + k, p.r, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  linkMini(ctx, sx); // (your tunnels, and which caves they join: js/hubs-ui.js)
  for (const q of ugShapes().list) if (!q.c.deep) for (const t of q.floor) if (S.res[t] && ugKnownAt(t % W, (t / W) | 0)) { const c = MM_COLORS[S.res[t]]; if (c) { ctx.fillStyle = `rgb(${c.join(',')})`; ctx.fillRect((t % W) + 0.1, ((t / W) | 0) + 0.1, 0.8, 0.8); } }
  if (S.brock && S.brock.dk && typeof fogMiniDark === 'function') fogMiniDark(ctx); // (Blackrock's dark: js/fog-ui.js)
  for (const b of S.buildings) if (!b.dead && b.y >= S.H && ugKnownAt(b.x, b.y)) { ctx.fillStyle = '#0a0d12'; ctx.fillRect(b.x - 0.4, b.y - 0.4, 1.8, 1.8); ctx.fillStyle = PLAYER_COLORS[b.owner] || '#fff'; ctx.fillRect(b.x - 0.15, b.y - 0.15, 1.3, 1.3); }
  for (const u of S.bots) if (!u.dead && !u.inside && u.y >= S.H && isArmy(u) && ugKnownAt(u.x | 0, u.y | 0)) { ctx.fillStyle = MM_WARBOT[u.owner] || '#fff'; ctx.fillRect(u.x - 0.6, u.y - 0.6, 1.2, 1.2); }
  if (typeof dlWays === 'function' && S.uc && S.uc.open) for (const T of dlWays()) { const t = dlEnds(T).a; ctx.fillStyle = '#b06bff'; ctx.strokeStyle = '#160b26'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc((t % W) + 0.5, ((t / W) | 0) + 0.5, Math.max(1.3, 2.6 / sx), 0, 7); ctx.fill(); ctx.stroke(); } // (the way down to the deep cavern)
  ctx.restore();
  linkMiniMarks(ctx, sx, sy);
  tunMini(ctx, sx, sy); // (enemy digs you hear: js/tunnel.js)
  if (typeof drawCmdMinimap === 'function') { ctx.save(); ctx.translate(0, -k * sy); drawCmdMinimap(ctx, sx); ctx.restore(); } // (your commanders' orders down here: js/warmap.js)
  if (S.terr && supOn()) supDraw(ctx, (p) => [p[0] * sx, p[1] * sy], 1.3, true, 4); // (Territories: the supply lines that run through the caves)
  if (typeof RHL !== 'undefined' && RHL.on) rhlMini(ctx, sx, sy);
  if ((S.crew || (typeof COOP !== 'undefined' && COOP.pings.length)) && typeof drawCoopMini === 'function') { ctx.save(); ctx.translate(0, -k * sy); drawCoopMini(ctx, sx, sy); ctx.restore(); }
}

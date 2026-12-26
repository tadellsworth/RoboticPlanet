'use strict';
/*
 * How Ithaca I looks and sounds (js/worldmap.js): many biomes on one map. Each tile is drawn with its own region's ground,
 * cliffs, water and plants, its neighbour's laid over it for a few tiles either side of a border; what belongs to a whole
 * view (the weather, the light, the birds and the wind you hear) goes by the region under the middle of the view
 * (viewBiome). Only for the eye and the ear: the rules ask biomeAt (js/world.js).
 */

/** Tiles either side of a border over which the ground (and, further, the sea's colour) of two regions mix. */
const WORLD_BLEND = { land: 3, sea: 5, near: { polar: 4, tropical: 6 } }; // (near: how far from its own land a region's own water reaches)
/** The regions whose own water looks right as a sea; off any other's shore the sea is the plain one. */
const WORLD_SEA_LOOK = ['desert', 'jungle', 'autumn', 'polar', 'tropical'];

/**
 * R.world, made with the map's first bake (applyBiome) and kept for the game: { of, reg (the regions as drawn, biomeRegion, by their
 * place in BIOME_ORDER), loc (which each tile is drawn with), oth (its neighbour across the nearest border), mix (how much of that, 0..0.5) }.
 */
function worldLook() {
  if (!S || !S.region) return null;
  let L = R.world;
  if (!L || L.of !== S) {
    const N = S.W * S.H, W = S.W, loc = new Uint8Array(N), oth = new Uint8Array(N), mix = new Float32Array(N), sea = WORLD_SEA_LOOK.map((b) => BIOME_ORDER.indexOf(b)), plain = BIOME_ORDER.indexOf('desert');
    for (let t = 0; t < N; t++) { const v = S.region[t] & 31; loc[t] = S.region[t] & WORLD_SEA && !sea.includes(v) ? plain : v; }
    // (The floes only within a few tiles of the ice itself, or a third of the sea was floes; the Shoals' turquoise only round
    // the islands: the open sea lies between the two, so no three waters meet.)
    for (const [b, F] of Object.entries(WORLD_BLEND.near)) {
      const k = BIOME_ORDER.indexOf(b);
      for (let t = 0; t < N; t++) if (S.region[t] === k + WORLD_SEA) {
        const x0 = t % W, y0 = (t / W) | 0, r = F - 1.5 * hash2(x0 >> 1, y0 >> 1, 77);
        let near = false;
        for (let y = Math.max(0, y0 - F); !near && y <= Math.min(S.H - 1, y0 + F); y++) for (let x = Math.max(0, x0 - F); x <= Math.min(W - 1, x0 + F); x++) if (S.region[y * W + x] === k && dist2(x, y, x0, y0) <= r * r) { near = true; break; }
        if (!near) loc[t] = plain;
      }
    }
    const q = [], d = new Uint8Array(N).fill(255), wet = (t) => (S.region[t] & WORLD_SEA ? 1 : 0);
    const nb = (t, fn) => { const i = t % W; if (i > 0) fn(t - 1); if (i < W - 1) fn(t + 1); if (t >= W) fn(t - W); if (t < N - W) fn(t + W); };
    for (let t = 0; t < N; t++) nb(t, (u) => { if (d[t] === 255 && loc[u] !== loc[t] && wet(u) === wet(t)) { d[t] = 0; oth[t] = loc[u]; q.push(t); } });
    for (let h = 0; h < q.length; h++) nb(q[h], (u) => { const n = d[q[h]] + 1; if (d[u] === 255 && loc[u] === loc[q[h]] && wet(u) === wet(q[h]) && n < (wet(u) ? WORLD_BLEND.sea : WORLD_BLEND.land)) { d[u] = n; oth[u] = oth[q[h]]; q.push(u); } });
    for (let t = 0; t < N; t++) if (d[t] < 255) { const f = 1 - (d[t] + 0.5) / (wet(t) ? WORLD_BLEND.sea : WORLD_BLEND.land); mix[t] = 0.5 * f * f * (3 - 2 * f) + 0.02; }
    // (The nearest to the landing site first: their art is asked for in that order.)
    const L0 = getE(S.players[ME] ? S.players[ME].lander : 0), near = new Map();
    for (let t = 0; t < N; t++) { const e = dist2(t % W, (t / W) | 0, L0 ? L0.x : W / 2, L0 ? L0.y : S.H / 2); if (!near.has(loc[t]) || near.get(loc[t]) > e) near.set(loc[t], e); }
    L = R.world = { of: S, reg: [], loc, oth, mix, order: [...near.keys()].sort((a, b) => near.get(a) - near.get(b)), near, at: 0, since: 0, want: -1 };
  }
  if (typeof landNear === 'function' && L.near) { landNear(L, L.near); L.near = null; } // (what the first view can't show is sent for later: js/land-ready.js)
  for (const k of L.order) L.reg[k] = biomeRegion(BIOME_ORDER[k]); // (again at each bake: its art may have come in)
  return L;
}

/** Once a frame, before anything is drawn: which region the view is over. It changes once the camera has been there half a second. */
function worldViewTick() {
  const L = R.world;
  if (!S || !S.region || !L || L.of !== S) return;
  // (Up against the north or the south edge, the middle of the view can't get to the ice, a few rows wide: what is looked at is nearer the edge.)
  const hh = R.h / 2 / R.cam.z, cy = ugFlat(R.cam.y), y = cy + 3 * (Math.max(0, cy + hh - S.H) - Math.max(0, hh - cy)); // (in a cave: the land above it)
  const t = tIdx(clamp(Math.floor(R.cam.x), 0, S.W - 1), clamp(Math.floor(y), 0, S.H - 1)), k = S.region[t] & 31, now = R.time || 0;
  if (k !== L.want) { L.want = k; L.since = now; }
  if (L.view && (BIOME_ORDER[k] === L.view || now - L.since < 0.5)) return;
  L.view = BIOME_ORDER[k];
  const P = L.reg[k] || (L.reg[k] = biomeRegion(L.view));
  R.primaryRegion = P; R.biome = P.biome; R.look = P.look; R.tex = P.tex; THEME = P.theme;
}

/** Draw with region `g`'s palette and textures, then back to what was set. */
function asRegion(g, fn) {
  if (!g || g.tex === R.tex) { fn(); return; }
  const b = R.biome, l = R.look, t = R.tex, th = THEME;
  R.biome = g.biome; R.look = g.look; R.tex = g.tex; THEME = g.theme;
  try { fn(); } finally { R.biome = b; R.look = l; R.tex = t; THEME = th; }
}

/* ------------------------------------------------------------------ Custom Game: the Global War, a choice under Mode (#m-mode), and its landing sites (#m-start) */

/** The map type the Global War is played on: its place in SHAPE_PRESETS. */
const gwarShape = () => SHAPE_PRESETS.findIndex((p) => p.world);
const worldMenuShape = () => !UI.menu.shapeRnd && !!(SHAPE_PRESETS[UI.menu.shape || 0] || {}).world;
/** Its own settings: one colony against one, Territories, planetary events, the day and night, moving, and local storms (js/skies.js). All of it can be changed after, and is kept (gwarSet) for the next time it's picked. */
const GWAR = { players: 2, teams: 0, shapeRnd: 0, biomeRnd: 0, biome2: null, victory: 'territories', events: 1, moving: 1, storms: 1, nuke: 1, mega: 1 }; // (moving, storms: Moving night and Local storms)
const GWAR_KEPT = ['victory', 'events', 'moving', 'storms', 'nuke', 'mega'];
/** Is the menu set for a Global War: a rival (Versus), on Ithaca I? */
function gwarOn() { return UI.menu.mode === 'versus' && worldMenuShape(); }
/** Picked (setMenuMode has put the mode on Versus): what was set is kept (gwarBack), its own settings go on. */
function gwarEnter() {
  const m = UI.menu, keep = { shape: m.shape, tod: todStored() };
  for (const k in GWAR) keep[k] = m[k];
  m.gwarBack = keep;
  Object.assign(m, GWAR, m.gwarSet, { shape: gwarShape() });
  if (keep.tod !== 'cycle') setTodMode('cycle');
}
/** Another mode picked: back to what was set before. (A menu remembered from before the Global War was a Mode has none.) */
function gwarLeave(v) {
  const m = UI.menu, b = m.gwarBack;
  m.gwarSet = Object.fromEntries(GWAR_KEPT.map((k) => [k, m[k]]));
  m.gwarBack = null;
  if (b) { for (const k in GWAR) if (b[k] !== undefined) m[k] = b[k]; m.shape = b.shape; if (['day', 'night'].includes(b.tod)) setTodMode(b.tod); }
  else { m.victory = 'capture'; if (v !== 'colony') Object.assign(m, { shape: 0, events: 0, moving: 0, storms: 0 }); }
  checkMenuSettings();
}
/** The remembered start, end and settings as this version has them (checkMenuSettings; a planet's own shape is checked there). */
function gwarCheck(m) {
  m.start = Number.isInteger(m.start) && m.start >= 0 && m.start <= WORLD_STARTS.length ? m.start : 0;
  m.end = m.end === 1 || m.end === -1 ? m.end : 0;
  const b = m.gwarBack, k = m.gwarSet;
  m.gwarBack = b && typeof b === 'object' && Number.isInteger(b.shape) && b.shape >= 0 && b.shape < SHAPE_PRESETS.length ? { ...b, shape: liveShape(b.shape) } : null;
  m.gwarSet = {};
  if (k && typeof k === 'object') for (const q of GWAR_KEPT) if (q === 'victory' ? Object.prototype.hasOwnProperty.call(VICTORY, k[q]) : k[q] === 0 || k[q] === 1) m.gwarSet[q] = k[q];
}
/**
 * The landing sites for a game starting now (settings.landing: WORLD_STARTS in js/worldmap.js): the pair picked, or one of them by
 * chance, and the end picked, or either by chance. Drawn once, by whoever starts the game (in multiplayer the host), and part of its settings.
 */
function gwarLanding() {
  const m = UI.menu, n = m.start || 1 + Math.floor(Math.random() * WORLD_STARTS.length);
  return n * ((m.start && m.end) || (Math.random() < 0.5 ? 1 : -1));
}
/** ...as the menu and the lobby show it: the pair picked, its first end first unless the other is picked; 0: Random. */
function gwarShown() { const m = UI.menu; return gwarOn() && m.start ? m.start * (m.end || 1) : 0; }
/** Territories on Ithaca I: how many to hold to win, and how many there are. */
function gwarNeed() { const n = CONT_TERR.filter((t) => WORLD_GROUND[t[2]]).length; return [Math.round(n * TERR.share), n]; }
/** The Mode's line: how it's won, by the Victory picked, or its own before it is. (What else is different about it is under its map: gwarFacts.) */
function gwarInfo() {
  const [need, n] = gwarNeed(), v = gwarOn() ? menuVictory() : 'territories', base = 'take the rival\'s Command Base';
  return `Global War: all of Ithaca I in one battle. ${v === 'territories' ? `Hold ${need} of its ${n} territories for ${Math.round(TERR.hold / 60)} minutes, or ${base}` : v === 'capture' ? base[0].toUpperCase() + base.slice(1) : `Win by ${VICTORY[v].name}, or ${base}`}. An early version.`;
}
/** What is in store in a Global War, as it is set: a few facts under its map. */
function gwarFacts() {
  const m = UI.menu, [need, n] = gwarNeed(), v = menuVictory();
  return [['To win', v === 'territories' ? `Hold ${need} of ${n} territories for ${Math.round(TERR.hold / 60)} minutes` : v === 'capture' ? 'Take the rival\'s Command Base' : VICTORY[v].name], ['Robots', `Up to ${MAX_BOTS_WORLD} a colony`],
    ['Night', m.moving ? 'Crosses from the east' : 'Comes everywhere at once'], ['Storms', m.storms ? 'Region by region' : m.events ? 'Over the whole planet' : 'None']];
}
/** Territory names of start n (from 1), first end first. */
function startSites(n) { const A = worldLayout(), D = WORLD_STARTS[n - 1]; return [D.a, D.b].map(([id]) => A.list[A.idx.get(id)].name); }
/** Landing v in a line for the lobby: 'The neck of land'. */
function landingName(v) { return worldLandingOk(v) ? WORLD_STARTS[Math.abs(v) - 1].name : 'Random'; }

function initStarts() {
  const list = $('m-start-list');
  list.innerHTML = `<button type="button" role="radio" data-v="0"><b>Random</b><small>One of the six pairs, a new one each game</small></button>` + WORLD_STARTS.map((D, k) => `<button type="button" role="radio" data-v="${k + 1}"><b>${D.name}</b><small></small></button>`).join('');
  const set = (fn) => () => { fn(); UI.startPeek = null; syncMenu(); saveSettings(); sfx('click'); };
  for (const b of list.children) {
    const v = +b.dataset.v, peek = (on) => () => { UI.startPeek = on ? v : null; drawStartMap(); };
    b.onclick = set(() => { UI.menu.start = v; });
    b.onpointerenter = (e) => { if (e.pointerType === 'mouse') peek(1)(); };
    b.onpointerleave = peek(0);
  }
  for (const b of $('m-end').children) b.onclick = set(() => { UI.menu.end = +b.dataset.v; });
}
function syncStarts() {
  const m = UI.menu, on = gwarOn(), mark = (b, y) => { b.classList.toggle('on', y); b.setAttribute('aria-checked', y ? 'true' : 'false'); };
  $('m-start').hidden = !on;
  if (!on) return;
  for (const b of $('m-start-list').children) {
    const v = +b.dataset.v;
    mark(b, v === m.start);
    if (v) b.lastChild.textContent = startSites(v).map((s) => s.replace(/^the /, '')).join(' – ');
    b.dataset.info = v ? `${WORLD_STARTS[v - 1].name}: ${startSites(v).join(' against ')}. ${WORLD_STARTS[v - 1].say}` : 'Random: one of the six pairs, and either end of it, picked as you land. Each game is a new planet, too.';
  }
  // (Which end: once a pair is picked. Random picks that too, the row staying so nothing moves under the mouse.)
  const sites = m.start ? startSites(m.start) : null;
  $('m-end-why').textContent = sites ? '' : 'Pick a pair to choose';
  for (const b of $('m-end').children) {
    const v = +b.dataset.v, k = v > 0 ? 0 : 1;
    mark(b, v === (sites ? m.end : 0));
    offerBtn(b, !!sites || !v, 'Pick a pair to choose');
    b.textContent = !v ? 'Either' : sites ? sites[k].replace(/^the /, 'The ') : k ? 'The other end' : 'One end';
    b.dataset.info = !v ? 'Either: one end or the other, picked as you land.' : sites ? `${b.textContent}: you land at ${sites[k]}, the rival at ${sites[1 - k]}.` : 'You land at: with Random, the end is picked for you too. Pick a pair of landing sites to choose yours.';
  }
  liveHtml($('m-start-facts'), gwarFacts().map(([k, t]) => `<div><dt>${k}</dt><dd>${t}</dd></div>`).join(''));
  drawStartMap();
}
/**
 * The map in the planet's place: Ithaca I with the pair picked, or under the pointer, on it; Random: every site there is.
 * (In Advanced the small one beside Start's line, #m-mini, without names.)
 */
function drawStartMap() {
  const mini = UI.setupView === 'adv', cv = $(mini ? 'm-mini' : 'm-start-map');
  if (!gwarOn() || !cv.clientWidth) return;
  const m = UI.menu, n = UI.startPeek ?? m.start, end = n === m.start ? m.end : 0, key = [n, end, cv.clientWidth, artCount()].join(':');
  if (cv.dataset.key === key) return;
  cv.dataset.key = key;
  if (!mini) $('m-start-say').innerHTML = n ? `<b>${WORLD_STARTS[n - 1].name}</b>${WORLD_STARTS[n - 1].say}` : '<b>Random</b>One of the six pairs, and either end of it, picked as you land.';
  drawGwarMap(cv);
  const { width: pw } = cv, w = cv.clientWidth, h = cv.clientHeight, ctx = cv.getContext('2d'), A = worldLayout(), at = (t) => [((t % A.W) + 0.5) / A.W * w, (((t / A.W) | 0) + 0.5) / A.H * h];
  ctx.setTransform(pw / w, 0, 0, pw / w, 0, 0);
  const pin = (x, y, c, r) => { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.shadowColor = c; ctx.shadowBlur = 8; ctx.fillStyle = c; ctx.fillRect(-r, -r, 2 * r, 2 * r); ctx.shadowBlur = 0; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(-r, -r, 2 * r, 2 * r); ctx.restore(); };
  if (!n) {
    const seen = new Set();
    for (let k = 1; k <= WORLD_STARTS.length; k++) { const P = worldStart(k); for (const [q, t] of [[P.a, P.ta], [P.b, P.tb]]) if (!seen.has(q)) { seen.add(q); pin(...at(t), 'rgba(255,214,170,0.95)', mini ? 2.5 : 3.5); } }
    return;
  }
  ctx.fillStyle = 'rgba(5,10,20,0.45)'; ctx.fillRect(0, 0, w, h);
  const P = worldStart(n), names = startSites(n), ends = [at(P.ta), at(P.tb)], mine = end > 0 ? 0 : end < 0 ? 1 : -1;
  ctx.strokeStyle = 'rgba(255,241,236,0.75)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(...ends[0]); ctx.lineTo(...ends[1]); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '600 13px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle';
  ends.forEach(([x, y], q) => {
    pin(x, y, mine < 0 ? '#ffc778' : q === mine ? PLAYER_COLORS[0] : PLAYER_COLORS[1], mini ? 3 : 5);
    if (mini) return;
    // (A name on the side away from the other site, inside the map.)
    const o = ends[1 - q], t = (q === mine ? 'You: ' : '') + names[q].replace(/^the /, 'The '), tw = ctx.measureText(t).width + 12, up = y <= o[1] === !(y === o[1] && q) ? -20 : 20, x0 = clamp(x - tw / 2, 4, w - tw - 4), y0 = clamp(y + up, 13, h - 13);
    ctx.fillStyle = 'rgba(8,14,26,0.88)'; ctx.fillRect(x0, y0 - 10, tw, 20);
    ctx.fillStyle = '#fff1ec'; ctx.fillText(t, x0 + 6, y0 + 0.5);
  });
}
/** The planet from the atlas, flat: each region in its own ground's colour on a dark sea, the coasts lit. */
function drawGwarMap(cv) {
  const { ctx, w, h } = fitCanvas(cv), A = worldLayout(), C = { w: A.W, h: A.H }, G = document.createElement('canvas'), k = 2;
  if (!w || !h) return;
  G.width = C.w * k; G.height = C.h * k;
  const g = G.getContext('2d'), at = (x, y) => (y < 0 || y >= C.h || x < 0 || x >= C.w || !A.land[y * C.w + x] ? -1 : A.terr[y * C.w + x]);
  const cols = A.list.map((t) => { const l = CONT_REGIONS[t.reg] && biomeLook(CONT_REGIONS[t.reg][1]); return (l && l.mm && l.mm.ground) || [150, 130, 110]; });
  for (let y = 0; y < C.h; y++) for (let x = 0; x < C.w; x++) {
    const v = at(x, y), t = y * C.w + x;
    if (v < 0) continue;
    // (Lit from the north west, as the atlas is: the ranges stand up.)
    const c = cols[v], shore = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)], up = x && y ? A.high[t] - A.high[t - C.w - 1] : 0, f = A.river[t] ? 0.6 : (shore.includes(-1) ? 1.3 : shore.some((q) => q !== v) ? 0.7 : 0.95) + clamp(up * 0.09, -0.3, 0.35);
    g.fillStyle = `rgb(${c.map((q) => Math.min(255, Math.round(q * f))).join(',')})`; g.fillRect(x * k, y * k, k, k);
  }
  ctx.fillStyle = '#0a1a2b'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120,170,220,0.12)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let q = 1; q < 6; q++) { ctx.moveTo((w * q) / 6, 0); ctx.lineTo((w * q) / 6, h); }
  for (let q = 1; q < 3; q++) { ctx.moveTo(0, (h * q) / 3); ctx.lineTo(w, (h * q) / 3); }
  ctx.stroke();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(G, 0, 0, w, h);
}

/* ------------------------------------------------------------------ the landing: where you are, where they are, what lies between */

/** The seas between two continents, by which two (LORE.md). */
const WORLD_SEAS = { '0,1': 'the Warm Sea', '1,2': 'the Narrows', '0,2': 'the Long Sea' };
/** Colony p's landing site: { name ('the Terraces'), region ('Steamwells'), cont }; null off Ithaca I. */
function worldSite(p) {
  const k = S.region && S.world.home[p], t = Number.isInteger(k) && CONT_TERR[k];
  return t ? { name: t[1], region: CONT_REGIONS[t[2]][0], cont: WORLD_LAND[t[2]] } : null;
}
function worldLog() { const a = worldSite(ME); return `${NARRATOR.start}${a ? ` Landing site: ${a.name}, ${a.region}.` : ''}`; }
function worldBriefing() {
  const a = worldSite(ME), b = worldSite(ME ? 0 : 1);
  if (!a) return 'Your bots have landed.';
  if (S.mode === 'colony' || !b) return `Your bots have landed at ${a.name}. The rest of Ithaca I is empty ground with names on it. Build, expand and make this planet home.`;
  const [L, E] = [ME, ME ? 0 : 1].map((p) => getE(S.players[p].lander)), who = `Your bots have landed at ${a.name}. A rival colony, ${callsign(ME ? 0 : 1, true)}, landed at ${b.name}`;
  // (Some of the starts to pick from are joined by land: WORLD_STARTS.)
  if (L && E && walkZones()[tIdx(L.x, L.y)] === walkZones()[tIdx(E.x, E.y)]) {
    const dx = E.x - L.x, dy = E.y - L.y, way = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';
    return `${who}, to the ${way}${a.cont === b.cont ? ' on this same continent' : ''}. ${a.cont === b.cont ? 'Their army can walk here' : 'One way by land joins your continent to theirs'}, so guard that side first. For the rest of the planet, build a Port on the shore: robots cross by Ferry, goods by Container Ship.`;
  }
  const sea = WORLD_SEAS[[a.cont, b.cont].sort().join(',')] || 'the sea';
  return `${who}, across ${sea}. Settle your own continent first, then build a Port on the shore: robots cross by Ferry, goods by Container Ship.`;
}

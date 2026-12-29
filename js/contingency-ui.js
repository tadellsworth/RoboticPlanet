'use strict';
/*
 * Terrafall: Contingency's screens (CONTINGENCY.md, Screens): the globe, the territory card, the Spend panel, the
 * battle cards and the year report. The engine is js/contingency.js; the new run and the Campaigns screen are
 * js/contingency-setup.js; this only shows a run and
 * passes the person's choices to it (contBuy*, contOrder, contEndTurn...), saving it to the Contingency slot after
 * each step (contStore).
 *
 * The globe is Ithaca I seen from orbit (js/contingency-draw.js: drawn in WebGL from art/globe/, per pixel without it),
 * turned by drag, swipe or the arrow keys, each territory tinted by its owner and outlined in its colour, the borders
 * smooth lines from the atlas (js/contingency-globe.js), and a tap picks the territory whose outline holds it.
 * Markers over it: each territory's Uplink, home, Command Groups, fortifications and Murmur; the moon, Argos, beside it
 * with its two territories; the orders as arcs. Drawn only when something changed.
 *
 * openContingency() is the one way in (from the main menu's Contingency button, #m-contingency).
 */

const CGV = { maxRes: 560, turnKey: 0.18, tilt: 1.25, minR: 120 };
const CG = { pick: -1, pickTo: -1, coach: -1, run: null, on: false, yaw: 0, pitch: 0.3, sel: -1, group: 0, sheet: null, dirty: true, raf: 0, map: null, cells: null,
  geo: null, img: null, off: null, drag: null, v: { w: 0, h: 0, dpr: 1, cx: 0, cy: 0, r: 100, moon: null }, note: '', battleAt: 0, marks: [] };
const CG_RES_ICON = { ore: 'Ore', fiber: 'Fiber', stone: 'Stone', crude: 'Crude', fuel: 'Fuel', crystal: 'Crystal' };
const CG_REGION_SHAPES_NOTE = 'Each battle is a normal match on a map of that territory.';

/**
 * The one way in: the main menu's Contingency button, to the Campaigns screen (or, with none saved, a new run). After
 * a battle, resume: straight back to the campaign it belongs to (contBattleOver makes that one active first); 'room': to
 * a campaign's room, with others (js/contingency-mp-ui.js).
 */
function openContingency(resume) {
  if (typeof audioUnlock === 'function') audioUnlock();
  const scr = $('screen-contingency');
  scr.hidden = false;
  $('screen-menu').hidden = true;
  CG.on = true;
  cgInit();
  CG.run = null; CG.peek = null; CG.confirm = 0; CG.replace = 0; CG.pending = null; CG.note = ''; CGA.fresh = true; CGA.lines = 1;
  const run = resume && resume !== 'room' ? contRestore() : null;
  if (run) cgOpenRun(run);
  else { cgSync(); cgSheet(resume === 'room' ? 'room' : contSlots().list.length ? 'slots' : 'new'); }
  cgMusic();
  cgResize();
  cgLoop();
  queueMicrotask(() => { const f = $('cg-sheet-box').querySelector('.cg-focus'); if (CG.on && CG.sheet && f) f.focus({ preventScroll: true }); }); // (after initDialogs has put it on the screen itself)
}
/** Carry on with this run (the active campaign's): to the globe, and whatever it waits on. */
function cgOpenRun(run) {
  CG.run = run; CG.peek = null; CG.sel = -1; CG.group = 0; CG.pick = -1; CG.pickTo = -1; CG.note = '';
  cgFace(run.sides[contMe(run)].home);
  cgSheet(null);
  cgAfter();
  cgMusic();
}
/** The top bar's Campaigns: leave this run (saved already) for the Campaigns screen. */
function cgToCampaigns() {
  cgSave();
  if (cgmOn() && !cgmLeave('camps')) return; // (several people: asked first)
  CG.run = null; CG.sel = -1; CG.group = 0; CG.pick = -1; CG.pickTo = -1; CG.confirm = 0; CG.replace = 0; CG.pending = null; CG.note = '';
  $('cg-coach').hidden = true; CG.coach = -1;
  cgSync();
  cgSheet('slots');
  cgMusic();
}
/** Back to the main menu (the run is saved already). */
function closeContingency() {
  cgShowEnd();
  $('screen-contingency').hidden = true;
  $('screen-menu').hidden = false;
  CG.on = false; CG.sheet = null;
  cancelAnimationFrame(CG.raf);
  if (typeof musicLore === 'function') { MUSIC.loreLevel = null; musicLore(false); }
}
/** Is the globe showing (main.js then skips drawing the demo game behind it)? */
function contCovers() { return CG.on; }

let _cgReady = false;
function cgInit() {
  if (_cgReady) return;
  _cgReady = true;
  const c = $('cg-globe');
  CG.g = c.getContext('2d');
  // the territory map: one byte a spot, from the atlas's run-length rows
  const W = CONT_CELLS.w, H = CONT_CELLS.h, cells = new Int8Array(W * H), ALPHA = 'abcdefghijklmnopqrstuvwxyzAB';
  CONT_CELLS.rows.forEach((row, j) => {
    let i = 0;
    for (const m of row.matchAll(/([a-zA-Z.])(\d+)/g)) { const v = m[1] === '.' ? -1 : ALPHA.indexOf(m[1]); for (let k = 0; k < +m[2]; k++) cells[j * W + i++] = v; }
  });
  CG.cells = cells;
  cglInit();
  window.addEventListener('resize', () => { if (CG.on) cgResize(); });
  c.addEventListener('pointerdown', cgDown);
  c.addEventListener('pointermove', cgMove);
  c.addEventListener('pointerup', cgUp);
  c.addEventListener('pointercancel', () => { CG.drag = null; if (cgsOn()) cgsTurned(); });
  c.addEventListener('wheel', (e) => { e.preventDefault(); CG.yaw += e.deltaX * 0.004; CG.pitch = clamp(CG.pitch - e.deltaY * 0.003, -CGV.tilt, CGV.tilt); CG.dirty = true; if (cgsOn()) cgsTurned(); }, { passive: false });
  document.addEventListener('keydown', cgKey);
  $('cg-end').onclick = () => cgEndTurn();
  $('cg-spend').onclick = () => { if (CG.sheet === 'spend') { cgSheetAct('close', {}); return; } sfx('click'); cgSheet('spend'); };
  $('cg-report').onclick = () => { if (CG.sheet === 'report') { cgSheetAct('close', {}); return; } sfx('click'); cgSheet('report'); };
  $('cg-file').onclick = () => { if (CG.sheet === 'file') { cgSheetAct('close', {}); return; } sfx('click'); cgSheet('file'); };
  $('cg-exit').onclick = () => { sfx('click'); if (cgmOn() && !cgmLeave()) return; closeContingency(); };
  $('cg-camps').onclick = () => { sfx('click'); cgToCampaigns(); };
  $('cg-import-file').onchange = () => { const f = $('cg-import-file').files && $('cg-import-file').files[0]; $('cg-import-file').value = ''; if (f) cgImport(f); };
  $('cg-help').onclick = () => { sfx('click'); cgHelp(); };
  $('cg-battles').onclick = () => { sfx('click'); if (cgmOn()) cgmBoardTap(); else cgSheet('battle'); };
}
function cgHelp() {
  showHelp();
  helpPage('hs-contingency');
}

/** The campaign theme, at Contingency's place in the story (missions 7 to 10 of CAMPAIGN.md), darkening year by year. */
function cgMusic() {
  if (typeof musicLore !== 'function' || typeof MUSIC === 'undefined') return;
  const t = CG.run ? CG.run.turn : 1;
  MUSIC.loreLevel = 6 / 14 + (3 / 14) * Math.min(1, (t - 1) / 30);
  musicLore(true);
}

/* ------------------------------------------------------------------ the globe */

/** Spend, the year report and the Sealed orders dock on the left of a wide screen (the globe stays live beside them); the rest cover it. */
const CG_DOCK = { spend: 1, report: 1, file: 1, board: 1 };
const CG_DOCK_W = 1000;
/**
 * Fit the globe to the room the panels leave: under the top bar, over the foot, between a docked sheet on the left and
 * the territory card on the right (a wide screen), or above the card (a phone, where it's a sheet across the bottom).
 * It also tells the CSS where the panels start and end (--cg-top, --cg-foot).
 */
function cgResize() {
  const c = $('cg-globe'), scr = $('screen-contingency'), dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
  cgsFlyEnd();
  const cw = Math.round(w * dpr), ch = Math.round(h * dpr), fit = cgsFit(w, h);
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
  const gap = w < 760 ? 8 : 16, tb = $('cg-top').hidden ? 0 : $('cg-top').getBoundingClientRect().bottom, fb = $('cg-foot').hidden ? h : $('cg-foot').getBoundingClientRect().top;
  scr.style.setProperty('--cg-top', `${Math.round(tb + gap)}px`);
  scr.style.setProperty('--cg-foot', `${Math.round(h - fb + gap)}px`);
  const who = $('cg-people'); // (several people: their bar of names, over the globe)
  const card = $('cg-card'), box = $('cg-sheet-box'), top = tb + 8 + (who.hidden ? 0 : who.offsetHeight + 4), foot = h - fb + 8;
  const right = w >= 760 && !card.hidden ? w - card.getBoundingClientRect().left + 8 : 0;
  const left = w >= CG_DOCK_W && CG_DOCK[CG.sheet] && !$('cg-sheet').hidden ? box.getBoundingClientRect().right + 8 : 0;
  const cardUp = w < 760 && !card.hidden ? Math.min(card.offsetHeight, h * 0.46) : 0;
  const aw = w - left - right, ah = h - top - foot - cardUp, wide = w >= CG_DOCK_W;
  const r = Math.max(CGV.minR * 0.6, Math.min(aw * (wide ? 0.44 : 0.4), ah * (wide ? 0.45 : 0.42)));
  const cx = left + aw / 2;
  CG.v = { w, h, dpr, cx, cy: top + ah / 2 + r * 0.06, r, top: tb + gap, bottom: fb - gap, moon: { x: cx + r * 0.98, y: top + ah / 2 - r * 0.78, r: Math.max(18, Math.min(60, r * 0.17)) } };
  if (CG.v.moon.x + CG.v.moon.r > left + aw - 6) CG.v.moon.x = left + aw - 6 - CG.v.moon.r;
  if (CG.v.moon.y - CG.v.moon.r < top + 4) CG.v.moon.y = top + 4 + CG.v.moon.r;
  if (fit) Object.assign(CG.v, cgsRoom(w, h, fit)); // (a setup screen: large, beside the deck)
  scr.style.setProperty('--gx', `${CG.v.cx.toFixed(1)}px`); scr.style.setProperty('--gy', `${CG.v.cy.toFixed(1)}px`); scr.style.setProperty('--gr', `${CG.v.r.toFixed(1)}px`);
  cglStars(); cglPlace();
  CG.dirty = true;
  cgPlaceBattle();
}
/**
 * The battle card on a wide screen: across the bottom of the globe, its territory turned to just above it (where
 * cgOverlay rings it), so the card reads as that territory's. On a small screen it stays a panel in the middle.
 */
function cgPlaceBattle() {
  const box = $('cg-sheet-box'), run = CG.run, V = CG.v;
  const b = run && CG.sheet === 'battle' ? run.battles.find((x) => !x.result) : null, on = !!b && V.w >= 760 && V.h >= 560;
  box.classList.toggle('cg-placed', on);
  if (!on) { box.style.left = box.style.top = ''; return; }
  const bw = box.offsetWidth, bh = box.offsetHeight, top = Math.max(V.top, V.bottom - bh);
  box.style.left = `${Math.round(clamp(V.cx - bw / 2, 16, V.w - bw - 16))}px`;
  box.style.top = `${Math.round(top)}px`;
  if (contIsArgos(b.at)) return;
  const T = CONT_MAP.T[b.at], up = (V.cy - (top - 70)) / V.r;
  CG.yaw = T.lon * Math.PI / 180;
  CG.pitch = clamp(T.lat * Math.PI / 180 - Math.asin(clamp(up, -0.9, 0.9)), -CGV.tilt, CGV.tilt);
  CG.dirty = true;
}
/** Which columns are taken (the CSS puts the walkthrough and the weapons in a free one). */
function cgFlags() {
  const scr = $('screen-contingency');
  scr.classList.toggle('cg-carded', !$('cg-card').hidden);
  scr.classList.toggle('cg-docked', !!CG_DOCK[CG.sheet]);
  $('cg-spend').setAttribute('aria-pressed', CG.sheet === 'spend' ? 'true' : 'false');
  $('cg-report').setAttribute('aria-pressed', CG.sheet === 'report' ? 'true' : 'false');
  cgFileBadge();
}
/** Turn the globe to face territory t. */
function cgFace(t) {
  if (t < 0 || contIsArgos(t)) return;
  const T = CONT_MAP.T[t];
  CG.yaw = T.lon * Math.PI / 180; CG.pitch = clamp(T.lat * Math.PI / 180, -CGV.tilt, CGV.tilt); CG.dirty = true;
}
function cgLoop() {
  cancelAnimationFrame(CG.raf);
  const step = () => {
    if (!CG.on) return;
    cgsTick();
    cglTick();
    if (!CGS.gl && CG.map && !CG.map.done) { CG.map.step(6); if (CG.map.done) CG.dirty = true; } // (the per-pixel globe's face, being made)
    const battling = CG.run && CG.run.battles.some((b) => !b.result);
    if (CG.dirty || battling) { CG.dirty = false; cgDraw(); }
    CG.raf = requestAnimationFrame(step);
  };
  CG.raf = requestAnimationFrame(step);
}
/** Where (lon, lat in degrees) is on screen now: { x, y, z } (z > 0 faces you). */
function cgProject(lon, lat) {
  const la = lat * Math.PI / 180, d = lon * Math.PI / 180 - CG.yaw, cp = Math.cos(CG.pitch), sp = Math.sin(CG.pitch);
  const X = Math.cos(la) * Math.sin(d), Y = Math.sin(la), Z = Math.cos(la) * Math.cos(d);
  const y = Y * cp - Z * sp, z = Y * sp + Z * cp, V = CG.v;
  return { x: V.cx + X * V.r, y: V.cy - y * V.r, z };
}
/** The point of the globe under screen (x, y): { lon, lat } in degrees, or null off the globe. */
function cgUnproject(x, y) {
  const V = CG.v, u = (x - V.cx) / V.r, v = -(y - V.cy) / V.r, rr = u * u + v * v;
  if (rr > 1) return null;
  const z = Math.sqrt(1 - rr), cp = Math.cos(CG.pitch), sp = Math.sin(CG.pitch);
  const Y = v * cp + z * sp, Z = -v * sp + z * cp;
  let lon = (Math.atan2(u, Z) + CG.yaw) * 180 / Math.PI;
  lon = ((lon + 180) % 360 + 360) % 360 - 180;
  return { lon, lat: Math.asin(clamp(Y, -1, 1)) * 180 / Math.PI };
}
function cgCellAt(lon, lat) {
  const W = CONT_CELLS.w, H = CONT_CELLS.h, i = Math.min(W - 1, Math.floor((lon + 180) / 360 * W)), j = Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / 180 * H)));
  return CG.cells[j * W + i];
}
function cgColor(s) { const run = CG.run || CG.peek; return s >= 0 && run ? CONT_CS_COLORS[run.sides[s].cs] : '#8a8f99'; }
function cgRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

/** The move targets of the selected group (each territory index it may be ordered to). */
function cgTargets() {
  const run = CG.run, me = contMe(run);
  if (run && CG.pick >= 0 && cgPlans(run)) return new Set(contWeaponTargets(run, CG.pick).map((x) => x.to)); // (a weapon's range)
  const g = run && CG.group ? contGroup(run, CG.group) : null;
  if (!g || g.side !== me || !cgPlans(run)) return new Set();
  const out = new Set(contRoutes(run, g.id).keys()); // (next door, and as far as Through Road or the Grand Trunk takes it)
  const path = run.orders[g.id];
  if (run.sides[me].silent === g.id && path && path.length === 1 && run.t[path[0]].owner === me) for (const m of contMovesFrom(run, me, path[0])) if (contMayEnter(run, me, m.to)) out.add(m.to);
  return out;
}

function cgDraw() {
  // (on the Campaigns screen, the war of the campaign pointed at; as a run starts, its owners come up as the seal breaks)
  const V = CG.v, g = CG.g, dpr = V.dpr, run = CGA.fly && CGA.lines <= 0 && performance.now() - CGA.fly.t0 < CGX.crack + 80 ? null : CG.run || CG.peek, targets = cgTargets();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, V.w, V.h);
  // the planet (js/contingency-draw.js): in WebGL beneath this canvas, or per pixel on it; then the lines over it
  const tinted = cglTint(run, targets);
  if (!cglRender(tinted)) cgDraw2d(g);
  if (!cgsOn() || CG.peek) { g.globalAlpha = CGA.lines; if (CGA.lines > 0) cglLines(g, run, targets); g.globalAlpha = 1; }
  if (cgsOn() || CGA.lines < 1) cgsOverlay(g);
  else if (CG.run) cgOverlay(g);
}

/** Markers, the moon and the orders' arcs, over the sphere. */
function cgOverlay(g) {
  const run = CG.run, me = contMe(run), V = CG.v, small = V.r < 190, marks = [];
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
  cgBezel(g);
  // orbit: a dashed line from the launch sites to the moon
  run.t.forEach((T, t) => {
    if (!contLaunch(run, t) || (t !== CONT_MAP.ix.pathfinder && !T.mega && t !== CG.sel)) return; // (Station Keepers launch from anywhere: only the one picked shows)
    const p = cgProject(CONT_MAP.T[t].lon, CONT_MAP.T[t].lat);
    if (p.z <= 0.05) return;
    g.save(); g.setLineDash([4, 5]); g.strokeStyle = 'rgba(200,220,255,0.45)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(V.moon.x, V.moon.y); g.stroke(); g.restore();
  });
  // the moon, Argos: its two territories as its two halves
  const Mo = V.moon;
  g.drawImage(cglMoon(Mo.r, V.dpr), Mo.x - Mo.r, Mo.y - Mo.r, Mo.r * 2, Mo.r * 2);
  [CONT_MAP.ix.lunar, CONT_MAP.ix.silent].forEach((t, k) => {
    const T = run.t[t];
    g.beginPath(); g.moveTo(Mo.x, Mo.y - Mo.r); g.arc(Mo.x, Mo.y, Mo.r, -PI_2(), PI_2(), k === 0); g.closePath();
    if (T.owner >= 0) { g.fillStyle = cgColor(T.owner); g.globalAlpha = 0.3; g.fill(); g.globalAlpha = 1; }
    else if (CG.sel === t) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fill(); }
    g.lineWidth = CG.sel === t ? 2.4 : cgTargets().has(t) ? 2 : 1;
    g.strokeStyle = CG.sel === t ? '#fff' : cgTargets().has(t) ? '#ffdc78' : T.owner >= 0 ? cgColor(T.owner) : 'rgba(255,255,255,0.35)'; g.stroke();
    marks.push({ t, x: Mo.x + (k === 0 ? -Mo.r * 0.45 : Mo.r * 0.45), y: Mo.y, r: Mo.r * 0.6 });
  });
  g.font = `700 ${small ? 10 : 11}px system-ui, sans-serif`; g.textAlign = 'center';
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText('Argos', Mo.x, Mo.y + Mo.r + 13);
  g.fillStyle = 'rgba(230,235,245,0.9)'; g.fillText('Argos', Mo.x, Mo.y + Mo.r + 13);
  // the orders: arcs from where each group stands to where it goes
  for (const [id, path] of Object.entries(run.orders)) {
    const gr = contGroup(run, +id);
    if (!gr || gr.side !== me) continue;
    let a = gr.at;
    for (const b of path) { cgArc(g, a, b, '#ffdc78'); a = b; }
  }
  // (with several people: everyone's moves, shown at the reveal, till the year's battles are settled)
  if (run.phase !== 'plan' && run.mp && run.mp.moves) for (const [s, from, ...path] of run.mp.moves) { let a = from; for (const b of path) { cgArc(g, a, b, s === me ? '#ffdc78' : cgColor(s)); a = b; } }
  // your weapons' aims this year: a red line from the weapon to its target
  for (const [w, a] of Object.entries(run.aims || {})) if (a && !a.skip && run.t[+w].owner === me) cgArc(g, +w, a.to, '#ff6a5a');
  if (CG.pick >= 0) { const p = cgSpot(CG.pick); if (p) { g.strokeStyle = '#ff6a5a'; g.lineWidth = 3; g.setLineDash([5, 4]); g.beginPath(); g.arc(p.x, p.y, 20, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); } }
  // the battles waiting; the one on the battle card in its target ring
  for (const b of run.battles) if (!b.result) {
    const p = cgSpot(b.at);
    if (!p) continue;
    g.strokeStyle = `rgba(255,90,90,${0.5 + 0.5 * pulse})`; g.lineWidth = 3;
    g.beginPath(); g.arc(p.x, p.y, 16 + 4 * pulse, 0, Math.PI * 2); g.stroke();
  }
  const fight = CG.sheet === 'battle' ? run.battles.find((b) => !b.result) : null, fp = fight && cgSpot(fight.at);
  if (fp) cgReticle(g, fp, contName(fight.at));
  // each territory's marker: its owner's colour, an Uplink's diamond, a home's ring; groups above, forts below
  for (let t = 0; t < CONT_MAP.n; t++) {
    if (contIsArgos(t)) { cgMarker(g, t, cgSpot(t), small, marks, true); continue; }
    const p = cgSpot(t);
    if (!p) continue;
    cgMarker(g, t, p, small, marks, false);
  }
  // a group being dragged: a line from where it stands to the pointer
  const dg = CG.dragAt && CG.group ? contGroup(run, CG.group) : null, from = dg && cgSpot(dg.at);
  if (from) {
    const to = cgPick(CG.dragAt.x, CG.dragAt.y), ok = to >= 0 && cgTargets().has(to);
    g.strokeStyle = ok ? '#ffdc78' : 'rgba(255,255,255,0.6)'; g.lineWidth = 3; g.setLineDash(ok ? [] : [6, 5]);
    g.beginPath(); g.moveTo(from.x, from.y); g.lineTo(CG.dragAt.x, CG.dragAt.y); g.stroke(); g.setLineDash([]);
    g.fillStyle = cgColor(me); g.beginPath(); g.arc(CG.dragAt.x, CG.dragAt.y, 7, 0, Math.PI * 2); g.fill();
  }
  CG.marks = marks;
}
function PI_2() { return Math.PI / 2; }
/** The orbit bezel round the globe (a wide one): a ring, its ticks, the four marks, and where the view is centred. */
function cgBezel(g, col, bare) {
  const V = CG.v;
  if (V.r < 150) return;
  const [r, gg, b] = cgRgb(col || cgColor(contMe(CG.run))), R = V.r + 8, c = bare ? null : cgUnproject(V.cx, V.cy);
  g.save();
  g.strokeStyle = `rgba(${r},${gg},${b},0.26)`; g.lineWidth = 1;
  g.beginPath(); g.arc(V.cx, V.cy, R, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = `rgba(${r},${gg},${b},0.32)`; g.lineWidth = 6; g.setLineDash([1, (2 * Math.PI * (R + 8)) / 200 - 1]);
  g.beginPath(); g.arc(V.cx, V.cy, R + 8, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.strokeStyle = `rgb(${r},${gg},${b})`; g.lineWidth = 1.5; g.beginPath();
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { g.moveTo(V.cx + dx * (R - 2), V.cy + dy * (R - 2)); g.lineTo(V.cx + dx * (R + 18), V.cy + dy * (R + 18)); }
  g.stroke();
  g.font = '500 11px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'left'; g.fillStyle = 'rgba(147,180,196,0.9)';
  if (c) g.fillText(cgCoords(c.lon, c.lat), V.cx + 8, V.cy - R - 6);
  if (!bare && V.cy + R + 16 < V.bottom - 6) g.fillText('ITHACA I · ORBIT VIEW', V.cx + 8, V.cy + R + 16);
  g.restore();
}
/** A battle's target ring: two rings, a crosshair and its name, in the alarm red. */
function cgReticle(g, p, name) {
  g.save();
  g.strokeStyle = '#ff5a6e'; g.lineWidth = 1.5; g.setLineDash([6, 5]);
  g.beginPath(); g.arc(p.x, p.y, 34, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, 22, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2; g.beginPath();
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { g.moveTo(p.x + dx * 28, p.y + dy * 28); g.lineTo(p.x + dx * 44, p.y + dy * 44); }
  g.stroke();
  g.font = '500 12px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'left';
  const label = `CONTACT · ${name.toUpperCase()}`, x = p.x + 46 + g.measureText(label).width > CG.v.w - 8 ? p.x - 46 - g.measureText(label).width : p.x + 46;
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(label, x, p.y - 30);
  g.fillStyle = '#ffb3bd'; g.fillText(label, x, p.y - 30);
  g.restore();
}
/** Degrees as the atlas gives them, as a position: "22°W 20°N". */
function cgCoords(lon, lat) {
  const a = Math.round(lon), b = Math.round(lat);
  return `${Math.abs(a)}°${a < 0 ? 'W' : a > 0 ? 'E' : ''} ${Math.abs(b)}°${b < 0 ? 'S' : b > 0 ? 'N' : ''}`;
}
/** Where territory t's marker sits now ({ x, y, z }), or null when it's round the back. */
function cgSpot(t) {
  const V = CG.v, T = CONT_MAP.T[t];
  if (contIsArgos(t)) { const k = T.id === 'lunar' ? -1 : 1; return { x: V.moon.x + k * V.moon.r * 0.45, y: V.moon.y, z: 1 }; }
  const p = T.id === 'hollow' ? cgProject(T.lon + 4, T.lat - 9) : cgProject(T.lon, T.lat);
  return p.z > 0.12 ? p : null;
}
function cgArc(g, a, b, col) {
  const A = cgSpot(a), B = cgSpot(b);
  if (!A || !B) return;
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 - Math.hypot(B.x - A.x, B.y - A.y) * 0.25;
  g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash([]);
  g.beginPath(); g.moveTo(A.x, A.y); g.quadraticCurveTo(mx, my, B.x, B.y); g.stroke();
  const ang = Math.atan2(B.y - my, B.x - mx);
  g.fillStyle = col; g.beginPath(); g.moveTo(B.x, B.y);
  g.lineTo(B.x - 10 * Math.cos(ang - 0.4), B.y - 10 * Math.sin(ang - 0.4)); g.lineTo(B.x - 10 * Math.cos(ang + 0.4), B.y - 10 * Math.sin(ang + 0.4)); g.fill();
}
function cgMarker(g, t, p, small, marks, moon) {
  if (!p) return;
  const run = CG.run, me = contMe(run), T = run.t[t], R = small ? 6 : 7.5, col = T.owner >= 0 ? cgColor(T.owner) : '#3a3f4a', hollow = t === CONT_MAP.hollow;
  if (hollow) {
    g.strokeStyle = T.murmur ? '#c79bff' : '#6b6f78'; g.lineWidth = 2; g.setLineDash([3, 3]);
    g.beginPath(); g.arc(p.x, p.y, R + 3, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  } else if (T.uplink) {
    g.beginPath(); g.moveTo(p.x, p.y - R - 2); g.lineTo(p.x + R + 1, p.y); g.lineTo(p.x, p.y + R + 2); g.lineTo(p.x - R - 1, p.y); g.closePath();
    g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#9ff0ff'; g.stroke();
  } else {
    g.beginPath(); g.arc(p.x, p.y, R, 0, Math.PI * 2); g.fillStyle = col; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.stroke();
  }
  if (T.home >= 0) { g.strokeStyle = cgColor(T.home); g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, R + 4.5, 0, Math.PI * 2); g.stroke(); }
  if (T.special && !hollow) { g.fillStyle = T.special === 'trade' ? '#8cffaa' : '#ffe27a'; g.beginPath(); g.arc(p.x + R + 3, p.y - R, 3, 0, Math.PI * 2); g.fill(); }
  // forts: pips below
  for (let k = 0; k < contFortOf(run, t); k++) { g.fillStyle = '#e8e2d0'; g.fillRect(p.x - 7 + k * 5, p.y + R + 3, 4, 4); }
  // the Murmur: violet dots on the left
  for (let k = 0; k < T.murmur && !hollow; k++) { g.fillStyle = '#c08cff'; g.beginPath(); g.arc(p.x - R - 4, p.y - 4 + k * 5, 2, 0, Math.PI * 2); g.fill(); }
  if (T.mega) { g.fillStyle = '#ffffff'; g.font = '700 10px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('◆', p.x + R + 1, p.y + R + 6); }
  // the groups: a pill each side, with its stars
  const sides = [0, 1, 2, 3].filter((s) => run.groups.some((x) => x.at === t && x.side === s));
  sides.forEach((s, k) => {
    const gs = run.groups.filter((x) => x.at === t && x.side === s), best = Math.max(...gs.map((x) => x.stars));
    const label = (gs.length > 1 ? gs.length + '×' : '') + '★' + best, w = 9 + label.length * 6.2, x = p.x - w / 2 + (k - (sides.length - 1) / 2) * (w + 3), y = p.y - R - 17;
    g.fillStyle = cgColor(s); g.globalAlpha = 0.95;
    g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, 13, 6); else g.rect(x, y, w, 13); g.fill(); g.globalAlpha = 1;
    if (s === me && gs.some((x) => x.id === CG.group)) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    if (s === me) marks.push({ t, x: x + w / 2, y: y + 6.5, r: 14, pill: true });
    g.fillStyle = '#071018'; g.font = '700 10px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(label, x + w / 2, y + 10);
  });
  // the name: all of them on a big globe, the picked one and the move targets on a small one
  const name = CONT_MAP.T[t].name;
  if (!moon && (!small || t === CG.sel || cgTargets().has(t))) {
    g.font = `${t === CG.sel ? 700 : 500} ${small ? 10 : 11}px system-ui, sans-serif`; g.textAlign = 'center';
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(name, p.x, p.y + R + 16); g.fillStyle = '#f3efe4'; g.fillText(name, p.x, p.y + R + 16);
  }
  marks.push({ t, x: p.x, y: p.y, r: R + 8 });
}

/* ------------------------------------------------------------------ turning and tapping */

/** Where a pointer event is on the globe's canvas (css px). */
function cgAt(e) { const r = $('cg-globe').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
/** The territory under (x, y): a marker first, then the globe's own cells. */
function cgPick(x, y) {
  let t = -1, best = 1e9;
  for (const m of CG.marks) { const d = Math.hypot(m.x - x, m.y - y); if (d < m.r && d < best) { best = d; t = m.t; } }
  if (t < 0) { const q = cgUnproject(x, y); if (q) t = CGS.rings && !CGS.rings.length ? cgCellAt(q.lon, q.lat) : cglPick(q.lon, q.lat); }
  return t;
}
/**
 * A press on the globe: on one of your groups' pills (or the marker of a territory where you have one), it picks the
 * group up, to drag onto a neighbour; anywhere else it turns the globe.
 */
function cgDown(e) {
  if (!CG.run && !cgsOn()) return;
  $('cg-globe').setPointerCapture(e.pointerId);
  const p = cgAt(e);
  let grab = null;
  if (CG.run && cgPlans(CG.run)) {
    const hit = CG.marks.filter((m) => Math.hypot(m.x - p.x, m.y - p.y) < m.r).sort((a, b) => (b.pill ? 1 : 0) - (a.pill ? 1 : 0))[0];
    const gs = hit ? contGroupAt(CG.run, hit.t, contMe(CG.run)) : [];
    if (gs.length) grab = (gs.find((g) => g.id === CG.group) || gs.find((g) => !CG.run.orders[g.id]) || gs[0]).id;
  }
  CG.drag = { x: e.clientX, y: e.clientY, yaw: CG.yaw, pitch: CG.pitch, moved: false, grab };
}
function cgMove(e) {
  const D = CG.drag;
  if (!D) return;
  const dx = e.clientX - D.x, dy = e.clientY - D.y;
  if (!D.moved && Math.hypot(dx, dy) < 7) return;
  D.moved = true;
  if (D.grab) { CG.group = D.grab; CG.dragAt = cgAt(e); CG.dirty = true; return; }
  CG.yaw = D.yaw - dx / CG.v.r; CG.pitch = clamp(D.pitch + dy / CG.v.r, -CGV.tilt, CGV.tilt); CG.dirty = true;
}
function cgUp(e) {
  const D = CG.drag; CG.drag = null;
  if (!D) return;
  const p = cgAt(e);
  if (D.grab && D.moved) {
    // a group dropped: on a territory it may move to, the order; anywhere else, nothing
    CG.dragAt = null; CG.dirty = true;
    const t = cgPick(p.x, p.y), gr = contGroup(CG.run, D.grab);
    if (gr && t >= 0 && cgTargets().has(t)) { CG.sel = gr.at; cgTap(t); return; }
    if (gr && t === gr.at) { cgTap(t); return; }
    CG.note = 'Drop a Command Group on a highlighted territory to move it there.'; CG.sel = gr ? gr.at : CG.sel; cgSync();
    return;
  }
  if (!CG.run) { cgsTurned(); return; } // (a setup screen: the globe turns, there's nothing to tap)
  if (D.moved) return;
  cgTap(cgPick(p.x, p.y));
}
function cgKey(e) {
  if (!CG.on || e.defaultPrevented || $('screen-contingency').hidden || !$('screen-help').hidden) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (CG.pick >= 0) { CG.pick = -1; CG.pickTo = -1; cgSync(); return; } // (aiming a weapon: put it down)
    if (cgsDrawerOpen()) { sfx('click'); cgsDrawer(false); return; }
    if (CG.sheet === 'slots') closeContingency();
    else if (CG.sheet === 'room') cgSheetAct('back', {});
    else if ((CG.sheet === 'new' || CG.sheet === 'replace') && !CG.run) cgSheetAct('back', {});
    else if (CG.sheet && CG.sheet !== 'new' && CG.sheet !== 'battle' && CG.sheet !== 'over') cgSheet(null);
    else if (CG.group) { CG.group = 0; cgSync(); }
    else if (CG.sel >= 0) { CG.sel = -1; cgSync(); }
    else if (!cgmOn() || cgmLeave()) closeContingency();
    return;
  }
  if (CG.sheet || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) return;
  const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (!k) return;
  e.preventDefault();
  CG.yaw += k[0] * CGV.turnKey; CG.pitch = clamp(CG.pitch + k[1] * CGV.turnKey, -CGV.tilt, CGV.tilt); CG.dirty = true;
}
/** A tap on territory t (or on nothing: -1): with a group picked, a move order there; else the territory's card. */
function cgTap(t) {
  const run = CG.run;
  if (CG.pick >= 0 && cgPlans(run)) { cgPickTarget(t); return; }
  if (CG.group && t >= 0 && cgPlans(run)) {
    const gr = contGroup(run, CG.group), targets = cgTargets();
    if (gr && targets.has(t)) {
      const path = run.orders[gr.id];
      const way = contRoutes(run, gr.id).get(t), two = !way && run.sides[contMe(run)].silent === gr.id && path && path.length === 1;
      if (cgDo('order', gr.id, two ? [path[0], t] : way ? way.path : [t])) { sfx('click'); if (CG.coach === 1) cgCoach(2); CG.note = `Command Group ${gr.id} ordered to ${contName(t)}${way && way.path.length > 1 ? `, by ${way.by === 'road' ? CONT_FACTIONS[0].globe[0] : CONT_ORDERS.trunk.name}` : ''}.`; CG.group = 0; cgSave(); cgSync(); return; }
      CG.note = 'That order can\'t be given (not enough Reserve for the launch?).';
    } else if (gr && t === gr.at) { cgDo('order', gr.id, []); CG.note = `Command Group ${gr.id} holds position.`; CG.group = 0; cgSave(); cgSync(); return; }
  }
  CG.sel = t; if (t < 0) CG.group = 0;
  cgSync();
}

/* ------------------------------------------------------------------ the bars and the territory card */

function cgSave() { if (cgmOn()) cgmKeep(); else if (CG.run && CG.run.phase !== 'over') contStore(CG.run); } // (a run that's over is forgotten: cgAfter)
/** Can this device's person plan now? (With several people: not once they've said Ready.) */
function cgPlans(run) { return run.phase === 'plan' && (!run.mp || cgmMayPlan()); }
/** Do something this year (CGM_ACTS, js/contingency-mp.js), as the side played here: on the run, or on this device's copy with several people. What it gives back, or false. */
function cgDo(k, ...v) { return cgmOn() ? cgmAct(CGP.G, k, ...v) : CGM_ACTS[k](CG.run, contMe(CG.run), ...v); }
/** After every step of the engine: save, redraw, and open what the person has to see or do next. */
function cgAfter() {
  const run = CG.run;
  if (cgmOn()) { cgmAfter(); return; } // (several people: js/contingency-mp-ui.js)
  cgSave(); cgMusic();
  if (!run) return;
  if (run.phase === 'over') { contForget(); cgSheet('over'); }
  else if (run.battles.some((b) => !b.result)) cgSheet('battle');
  else if (CG.showReport) { CG.showReport = false; cgSheet('report'); }
  else if (cgOfferAt(run) >= 0) cgSheet('offer');
  else if (!CG.sheet && cgFileDue()) cgSheet('file');
  cgSync();
}

function cgSync() {
  const run = CG.run, me = contMe(run), scr = $('screen-contingency');
  CG.dirty = true;
  $('cg-top').hidden = $('cg-foot').hidden = !run;
  if (!run) { $('cg-card').hidden = true; cgFlags(); if (cgsOn()) cgResize(); return; } // (--c: cgsColour)
  scr.style.setProperty('--c', CONT_CS_COLORS[run.sides[me].cs]);
  $('cg-cs').textContent = CONT_CS_NAMES[run.sides[me].cs];
  const em = cgsEmblem(run.sides[me].cs, true); if ($('cg-cs-em').getAttribute('src') !== em) $('cg-cs-em').src = em;
  const S = run.sides[me], up = contUplinksToward(run, me), leaders = contLeaders(run, me);
  $('cg-clock').textContent = `T+${run.turn}`;
  $('cg-clock').title = `Arrival clock: T+${run.turn} (one turn is ${run.opts.short ? 'three years' : 'one year'}). ${run.window ? 'This is the last turn.' : `The run ends at T+${CONT.lastTurn}${run.opts.turnCap ? '' : ' (turn cap off: it runs until someone wins)'}.`}`;
  $('cg-clock-end').textContent = run.window ? 'the last turn' : run.opts.turnCap ? `ends T+${CONT.lastTurn}` : '';
  const inc = contIncome(run, me);
  $('cg-reserve').textContent = `${S.reserve}`;
  $('cg-reserve').parentElement.parentElement.title = `This ${contTurnWord(run)}'s income: ${cgIncomeWords(run)}.`;
  $('cg-reserve-inc').textContent = `${inc >= 0 ? '+' : ''}${inc} / ${run.opts.short ? 'turn' : 'yr'}`;
  $('cg-uplinks').textContent = `${up}/5`;
  [...$('cg-uppips').children].forEach((i, k) => i.classList.toggle('on', k < up));
  const word = contTurnWord(run), need = contUplinkYears(run, me), count = S.streak ? `${word} ${S.streak} of ${contUplinkYears(run, me)}` : leaders.length ? `${contSideName(run, leaders[0])}: ${word} ${run.sides[leaders[0]].streak} of ${contUplinkYears(run, leaders[0])}` : `hold ${CONT.uplinksToWin} for ${need > 1 ? `${need} ${word}s` : `a ${word}`}`;
  $('cg-upcount').textContent = count;
  $('cg-upchip').title = `Uplinks held (of 5): hold 3 at the end of ${need > 1 ? `${need} ${word}s in a row` : `a ${word}`} to win`;
  $('cg-upchip').classList.toggle('warn', !!leaders.length);
  $('cg-upchip').classList.toggle('good', !!S.streak);
  const seg = $('cg-meter'), lit = Math.ceil(clamp(run.meter, 0, 100) / 5);
  if (seg.children.length !== 20) seg.innerHTML = '<i></i>'.repeat(20);
  [...seg.children].forEach((i, k) => i.classList.toggle('on', k < lit));
  $('cg-meter-v').textContent = Math.round(run.meter);
  const pend = run.battles.filter((b) => !b.result).length;
  $('cg-battles').hidden = !pend;
  $('cg-battles').textContent = `Battles: ${pend}`;
  $('cg-end').disabled = run.phase !== 'plan';
  $('cg-end').textContent = run.window ? 'End the last turn' : 'End turn';
  $('cg-spend').disabled = !cgPlans(run);
  // the orders given: each Command Group and where it goes
  const ords = Object.entries(run.orders).map(([id, p]) => [+id, p]).filter(([id, p]) => p.length && contGroup(run, id) && contGroup(run, id).side === me).sort((a, b) => a[0] - b[0]);
  $('cg-orders').innerHTML = ords.length
    ? `<span class="cg-led amber" aria-hidden="true"></span><span class="cg-lbl">Orders</span><b>${ords.length}</b><span class="cg-olist">${ords.map(([id, p]) => `Group ${id} <em>→ ${cgWay(p)}</em>`).join(' · ')}</span>`
    : contGroups(run, me).length ? '<span class="cg-led off" aria-hidden="true"></span><span class="cg-lbl">Orders</span><span class="cg-olist">No orders yet</span>' : '';
  $('cg-phase').textContent = `Year T+${run.turn} · ${CG.sheet === 'report' ? 'report' : run.phase === 'plan' ? 'plan' : 'battles'}`;
  cgCard();
  cgWeapons();
  cgFlags();
  cgmSync();
  cgResize();
}

/** The territory card: owner, income, specials, fortification, Murmur, megastructure, the groups there, the moves. */
function cgCard() {
  const run = CG.run, t = CG.sel, el = $('cg-card');
  if (!run || t < 0) { el.hidden = true; return; }
  el.hidden = false;
  const T = run.t[t], M = CONT_MAP.T[t], me = contMe(run), plan = cgPlans(run), mine = T.owner === me;
  const owner = T.owner >= 0 ? `<b style="color:${cgColor(T.owner)}">${contSideName(run, T.owner)}</b>${T.owner === me ? ' (you)' : ` · ${esc(cgWho(run, T.owner))}`}` : t === CONT_MAP.hollow ? 'The Murmur' : 'Not held';
  const region = CONT_REGIONS[M.region][0];
  const spec = [];
  if (T.uplink) spec.push(`<b>Uplink</b> (hold 3 of the 5 for ${contPace(run).hold} ${contTurnWord(run)}s to win${contUplinkYears(run, me) < contPace(run).hold ? `, ${contUplinkYears(run, me)} for you` : ''})`);
  if (T.special === 'pathfinder') spec.push('<b>The Pathfinder\'s landing site</b>: Command Groups can launch to Argos from here');
  if (T.special === 'passenger') spec.push('<b>Passenger Town</b>: the site for the Arrival City megastructure');
  if (T.special === 'trade') spec.push('<b>A Trade Post</b> (neutral): hold it to use the Accord Ledger Deal card');
  if (T.res) spec.push(`${CG_RES_ICON[T.res]}: every battle starts with more of it while you hold this`);
  if (T.home >= 0) spec.push(`Home of <b style="color:${cgColor(T.home)}">${contSideName(run, T.home)}</b>${T.home === me ? ': losing it costs a third of your Reserve' : ''}`);
  if (CONT_MAP.coastal[t]) spec.push('Coastal: a Port, for the sea crossings');
  if (contIsArgos(t)) spec.push('Reached only by orbit. No Murmur.');
  if (t === CONT_MAP.hollow) spec.push(run.hollowDone ? 'The Deep\'s mound was destroyed at T+' + run.hollowDone + '.' : 'An optional assault from Violet Reach: destroy the Deep\'s mound and every territory\'s Murmur falls to 0.');
  const inc = T.owner >= 0 ? contIncomeOf(run, t) : 0;
  const fort = contFortOf(run, t), mur = ['none', 'Quiet', 'Active', 'Active, with nests'][T.murmur];
  const where = contIsArgos(t) ? 'Argos, by orbit' : cgCoords(M.lon, M.lat);
  let h = `<header class="cg-card-head"><div><p class="cg-lbl">Territory · ${where}</p><h3>${esc(M.name)}</h3><p class="cg-sub">${esc(region)} · ${owner}</p></div><button type="button" class="sheet-close" id="cg-card-x" aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></header>`;
  h += '<div class="cg-sec"><dl class="cg-facts">';
  if (T.owner >= 0) h += `<dt>Income</dt><dd><span><span class="cg-inc">${inc >= 0 ? '+' : ''}${inc}</span> <small>Reserve a ${contTurnWord(run)}</small></span></dd>`;
  h += `<dt>Fortification</dt><dd><span>${fort || 'none'}${cgLevel(fort, CONT.maxFort)}${T.mega === 'city' && T.fort < 3 ? ' <small>(Arrival City)</small>' : ''}</span>${mine && plan && T.fort < CONT.maxFort ? `<button type="button" class="btn small" data-act="fort">Fortify <span class="cg-cost">${contFortCost(run, me)}</span></button>` : ''}</dd>`;
  if (!contIsArgos(t)) h += `<dt>The Murmur</dt><dd><span><span class="cg-led ${T.murmur ? '' : 'off'}" style="${T.murmur ? 'background:#c58cff;box-shadow:0 0 6px #c58cff;' : ''}margin-right:8px" aria-hidden="true"></span>${T.murmur ? `level ${T.murmur}: ${mur}` : 'none'}</span></dd>`;
  if (T.mega) h += `<dt>Megastructure</dt><dd><span><b>${CONT_MEGA[T.mega].name}</b>: <small>${CONT_MEGA[T.mega].desc}</small></span></dd>`;
  h += '</dl>';
  if (spec.length) h += `<ul class="cg-spec">${spec.map((s) => `<li>${s}</li>`).join('')}</ul>`;
  if (plan) h += cgFileCard(run, t);
  h += '</div>';
  // the groups here
  const gs = contGroupAt(run, t);
  if (gs.length || (mine && plan && contCanBuyGroup(run, me))) h += '<div class="cg-sec">';
  if (gs.length) {
    h += '<h4>Command Groups here</h4><ul class="cg-groups">';
    for (const gr of gs) {
      const ord = run.orders[gr.id], picked = CG.group === gr.id;
      h += `<li class="${picked ? 'on' : ''}"><span class="cg-dot" style="background:${cgColor(gr.side)};color:${cgColor(gr.side)}"></span><span class="cg-gname"><b>${gr.side === me ? 'Group ' + gr.id : contSideName(run, gr.side)}${cgStars(gr.stars)}</b><small>${contWarbots(run, gr)} warbots${ord ? ` <span class="cg-ord">→ ${cgWay(ord)}</span>` : ''}</small></span>`;
      if (gr.side === me && plan) {
        h += `<button type="button" class="btn small ${picked ? 'primary' : ''}" data-act="pick" data-g="${gr.id}">${picked ? 'Tap where to' : 'Move'}</button>`;
        if (ord) h += `<button type="button" class="btn small ghost" data-act="hold" data-g="${gr.id}">Hold</button>`;
        if (run.sides[me].cards.includes('silent') && run.sides[me].silent == null) h += `<button type="button" class="btn small ghost" data-act="silent" data-g="${gr.id}" title="Silent Running: this group moves two borders this turn">Silent Running</button>`;
      }
      h += '</li>';
    }
    h += '</ul>';
  }
  if (mine && plan && contCanBuyGroup(run, me)) h += `<p><button type="button" class="btn small" data-act="buy">Buy a Command Group here <span class="cg-cost">${contGroupCost(run, me)}</span></button></p>`;
  if (gs.length || (mine && plan && contCanBuyGroup(run, me))) h += '</div>';
  // the neighbours, with odds for the picked group
  const links = CONT_MAP.links[t].filter((L) => L.kind !== 'orbit').concat(contLaunch(run, t) ? CONT_MAP.argos.map((m) => ({ to: m, kind: 'orbit' })) : []);
  if (contIsArgos(t)) run.t.forEach((X, i) => { if (contLaunch(run, i) && (i === CONT_MAP.ix.pathfinder || X.mega || contGroupAt(run, i, me).length)) links.push({ to: i, kind: 'orbit' }); });
  const gr = CG.group ? contGroup(run, CG.group) : null, targets = cgTargets();
  h += '<div class="cg-sec"><h4>Borders</h4><ul class="cg-links">';
  for (const L of links) {
    const N = run.t[L.to], how = { land: '', sea: ` (by sea: ${L.sea || ''})`, orbit: ' (by orbit)', below: ' (underground, by the Breach Fields)' }[L.kind];
    let odds = '';
    if (gr && targets.has(L.to)) { const o = contOddsAgainst(run, me, gr, L.to); odds = ` <span class="cg-odds">${cgOddsWord(run, L.to, o)}</span>`; }
    const dc = N.owner >= 0 ? cgColor(N.owner) : '#6b7480';
    h += `<li><button type="button" class="cg-link ${targets.has(L.to) ? 'go' : ''}" data-act="to" data-t="${L.to}"><span class="cg-dot" style="background:${dc};color:${N.owner >= 0 ? dc : 'transparent'}"></span>${esc(contName(L.to))}${how}${odds}</button></li>`;
  }
  h += '</ul>';
  if (gr && gr.at === t && plan) h += cgFarLinks(run, gr.id);
  if (T.owner >= 0 && T.owner !== me && plan) {
    const tr = contTruce(run, me, T.owner), al = contAllies(run, me).includes(T.owner);
    h += `<p class="cg-truce">${al ? 'Allied for the run.' : tr ? `Truce: ${tr.left} year${tr.left > 1 ? 's' : ''} left${tr.notice ? ', as an Uplink win is near' : ''}. ${tr.firm ? 'Neither side can break it.' : '<button type="button" class="btn small danger" data-act="break">Break the truce</button>'} ${cgmDealBtn(T.owner)}` : run.sides[T.owner].human ? cgmDealBtn(T.owner) : `<button type="button" class="btn small" data-act="truce">${cgTruceLabel(run, me, T.owner)}</button>`}</p>`;
  }
  h += '</div>';
  if (CG.note) h += `<p class="cg-note" role="status">${esc(CG.note)}</p>`;
  el.innerHTML = h;
  $('cg-card-x').onclick = () => { CG.sel = -1; CG.group = 0; cgSync(); };
  cgWire(el); // (offers to other people: cgmDealBtn)
  el.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => cgCardAct(b.dataset.act, +b.dataset.g || 0, b.dataset.t !== undefined ? +b.dataset.t : -1); });
}
/** A level as lit bars (fortification): n of max. */
function cgLevel(n, max) { return `<span class="cg-lv" aria-hidden="true">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(Math.max(0, max - n))}</span>`; }
/** A Command Group's stars as diamonds, lit to its rank. */
function cgStars(n) { return ` <span class="cg-stars" role="img" aria-label="${n} star${n === 1 ? '' : 's'}">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(Math.max(0, CONT.maxStars - n))}</span>`; }
function cgCardAct(act, gid, to) {
  const run = CG.run, me = contMe(run), t = CG.sel;
  sfx('click');
  CG.note = '';
  if (act === 'fort' && !cgDo('fort', t)) CG.note = `Fortifying costs ${contFortCost(run, me)} Reserve.`;
  if (act === 'buy' && cgDo('group', t)) CG.note = 'New Command Group here, at 1 star.';
  if (act === 'pick') { CG.group = CG.group === gid ? 0 : gid; if (CG.group) CG.note = 'Tap a highlighted territory to move there; tap this one again to hold.'; }
  if (act === 'hold') { cgDo('order', gid, []); CG.note = `Command Group ${gid} holds position.`; }
  if (act === 'silent' && cgDo('use', 'silent', gid)) { CG.group = gid; CG.note = 'Silent Running: move it to one of your territories, then across one more border.'; }
  if (act === 'to') {
    if (CG.group && cgTargets().has(to)) { cgTap(to); return; }
    CG.sel = to; cgFace(to);
  }
  if (act === 'truce') cgOfferTruce(run, me, run.t[t].owner);
  if (act === 'break') cgDo('break', run.t[t].owner);
  if (act.startsWith('call-')) cgCallOrder(act.slice(5), t);
  cgSave(); cgSync();
}

/* ------------------------------------------------------------------ the sheets: new run, Spend, battles, report */

/** The buttons in el do what their data-x says (cgSheetAct): once for each piece of a sheet as it's drawn. */
function cgWire(el) { el.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => cgSheetAct(b.dataset.x, b.dataset); }); }
function cgSheet(kind) {
  CG.sheet = kind;
  const el = $('cg-sheet'), box = $('cg-sheet-box');
  el.hidden = !kind;
  el.className = `cg-sheet${kind ? ' cg-sheet-' + kind : ''}${CG_DOCK[kind] ? ' cg-dock' : ''}`;
  if (!kind) { cgSync(); return; }
  const html = { slots: cgSlotsSheet, replace: cgReplace, new: cgNewRun, spend: cgSpend, battle: cgBattle, report: cgReport, file: cgFile, offer: cgOffer, over: cgOver, board: cgmBoard, room: cgmRoom, leave: cgmLeaving, deal: cgmDealSheet }[kind]();
  box.innerHTML = html;
  box.scrollTop = 0;
  cgWire(box);
  cgSync(); // (the globe makes room for a docked sheet or a setup screen's deck; the battle card goes under its territory)
  if (CGS_SETUP[kind]) cgsOpened(kind);
  const first = box.querySelector('.cg-focus') || box.querySelector('button');
  if (first) first.focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ campaigns as files (the Campaigns screen and the new run: js/contingency-setup.js) */

/** A campaign to a file (terrafall-contingency-<callsign>-T<year>-<date>.json), as the pause menu's Save → File does. */
async function cgExport(id) {
  const run = contSlotRun(id);
  if (!run || run.opts.ironman) return;
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const name = `terrafall-contingency-${CONT_CS_NAMES[run.sides[contMe(run)].cs].toLowerCase()}-T${run.turn}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  const text = contFileText(run), ok = `Saved ${name}: load it here with Load from file, on any device.`;
  const say = (m) => { CG.note = m; if (CG.sheet === 'slots') cgSheet('slots'); };
  let dl = null;
  try { if (window.claude && typeof window.claude.use === 'function') dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
  if (dl) {
    try { await dl.save({ filename: name, data: text }); say(ok); } catch (e) {
      const c = e && e.code;
      say(c === 'declined' ? 'Download canceled.' : c === 'rate_limited' ? 'A download is already waiting for your OK.' : plainDownload(name, text) ? ok : 'Downloads aren\'t possible here.');
    }
    return;
  }
  say(plainDownload(name, text) ? ok : 'Downloads aren\'t possible here.');
}
/** A campaign file picked with Load from file: a new campaign (or, with every slot taken, one you pick to replace). */
function cgImport(file) {
  const r = new FileReader();
  r.onerror = () => { CG.note = 'That file couldn\'t be read.'; cgSheet('slots'); };
  r.onload = () => {
    const run = contFromFile(r.result);
    if (!run) { CG.note = 'That isn\'t a Contingency campaign file (or it\'s from a version this one can\'t read). Ironman campaigns aren\'t saved to files.'; cgSheet('slots'); return; }
    CG.pending = run;
    if (contSlotsFull()) { cgSheet('replace'); return; }
    cgImportDone();
  };
  r.readAsText(file);
}
function cgImportDone() {
  const run = CG.pending;
  CG.pending = null;
  if (!run || !contSlotNew() || !contStore(run)) { CG.note = 'That campaign couldn\'t be kept on this device (storage full?).'; cgSheet('slots'); return; }
  CG.note = `Loaded ${CONT_CS_NAMES[run.sides[contMe(run)].cs]}, T+${run.turn}, as a campaign of its own.`;
  cgSheet('slots');
}

function cgSpend() {
  const run = CG.run, me = contMe(run), S = run.sides[me], held = contHeld(run, me);
  let h = `<header class="cg-sh-head"><div><p class="cg-lbl">Carrier stock</p><h2>Spend</h2></div><div class="cg-sh-tools"><span class="cg-rd"><small>Reserve</small><b>${S.reserve}</b></span><button type="button" class="btn small primary cg-focus" data-x="close">Done</button></div></header>`;
  // Command Groups
  const n = contGroups(run, me).length, cap = contGroupCap(run, me);
  h += `<section><h3>Command Groups <small>${n} of ${cap}</small></h3><p class="hint">Each one is a Command Base with its own warbots and starting goods. You can have ${contPace(run).groups}, plus 1 for every ${CONT.groupsPer} territories, up to ${CONT.maxGroups}. A new one starts at 1 star.</p>`;
  h += `<div class="cg-buyrow"><select id="cg-buy-at" aria-label="Where it lands">${held.map((t) => `<option value="${t}" ${t === CG.sel ? 'selected' : ''}>${esc(contName(t))}</option>`).join('')}</select><button type="button" class="btn small" data-x="group" ${contCanBuyGroup(run, me) ? '' : 'disabled'}>Buy one <span class="cg-cost">${contGroupCost(run, me)}</span></button></div></section>`;
  // Fortify
  const fort = contFortCost(run, me);
  h += `<section><h3>Fortify <small>${fort} a level, up to ${CONT.maxFort}</small></h3><p class="hint">Level 1: two turrets. Level 2: walls and a Keep. Level 3: a Shield Dome site and Mortar Pits. The Murmur can't spread into a fortified territory.</p><ul class="cg-list">`;
  for (const t of held) h += `<li><span><b>${esc(contName(t))}</b>${run.t[t].uplink ? ' <span class="cg-tag">UPLINK</span>' : ''}${cgLevel(run.t[t].fort, CONT.maxFort)} <small class="vh">level ${run.t[t].fort}</small></span><button type="button" class="btn small" data-x="fort" data-t="${t}" aria-label="Fortify ${esc(contName(t))}, ${fort} Reserve" ${run.t[t].fort >= CONT.maxFort || S.reserve < fort ? 'disabled' : ''}>+1 <span class="cg-cost">${fort}</span></button></li>`;
  h += '</ul></section>';
  // Refits
  h += '<section><h3>Refits <small>for the whole run</small></h3><ul class="cg-list">';
  for (const [k, R] of Object.entries(CONT_REFITS)) {
    const own = S.refits.includes(k);
    const pick = k === 'research' ? (own ? ` <small>(${TECHS[S.sealed || 'tools'].name})</small>` : `<select id="cg-sealed" aria-label="The Research Lab upgrade to seal">${TECH_ORDER.map((t) => `<option value="${t}"${t === 'tools' ? ' selected' : ''}>${TECHS[t].name}</option>`).join('')}</select>`) : '';
    h += `<li><span><b>${R.name}</b>: ${R.desc}.${own ? pick : ''}</span>${own ? '<small class="cg-own">Fitted</small>' : `${pick}<button type="button" class="btn small" data-x="refit" data-k="${k}" aria-label="Fit ${R.name}, ${R.cost} Reserve" ${S.reserve < R.cost ? 'disabled' : ''}><span class="cg-cost">${R.cost}</span></button>`}</li>`;
  }
  h += '</ul></section>';
  // Cards
  h += '<section><h3>Cards <small>one use each</small></h3><ul class="cg-list">';
  for (const k of contCardsFor(run, me)) {
    const C = CONT_CARDS[k], cost = contCardCost(run, me, k);
    h += `<li><span><b>${C.name}</b>${C.own !== undefined ? ' <small>(your callsign\'s)</small>' : ''}: ${C.desc}.${C.battle ? ' <small>Played in a battle.</small>' : ''}</span><button type="button" class="btn small" data-x="card" data-k="${k}" aria-label="Buy ${C.name}, ${cost} Reserve" ${S.reserve < cost || S.cards.length >= 6 ? 'disabled' : ''}><span class="cg-cost">${cost}</span></button></li>`;
  }
  h += '</ul>';
  if (S.cards.length) {
    h += '<h4>In hand</h4><ul class="cg-list">';
    S.cards.forEach((k, i) => {
      const C = CONT_CARDS[k];
      let use = '';
      if (C.globe === 'fort') use = `<select id="cg-use-${i}" aria-label="Target">${run.t.map((T, j) => j).filter((j) => run.t[j].owner >= 0 && run.t[j].owner !== me && run.t[j].fort > 0 && run.t[j].mega !== 'dome' && !contFriends(run, me, run.t[j].owner) && CONT_MAP.links[j].some((L) => run.t[L.to].owner === me)).map((j) => `<option value="${j}">${esc(contName(j))} (level ${run.t[j].fort})</option>`).join('')}</select>`;
      if (C.globe === 'reseed') use = `<select id="cg-use-${i}" aria-label="Territory">${held.map((j) => `<option value="${j}">${esc(contName(j))}${run.t[j].murmur ? ' (Murmur ' + run.t[j].murmur + ')' : ''}</option>`).join('')}</select>`;
      const can = C.globe && C.globe !== 'silent';
      h += `<li><span><b>${C.name}</b>${C.globe === 'silent' ? ' <small>(use it from a group\'s card)</small>' : C.battle ? ' <small>(played from a battle card)</small>' : ''}</span>${use}${can ? `<button type="button" class="btn small" data-x="use" data-i="${i}">Use</button>` : ''}</li>`;
    });
    h += '</ul>';
  }
  h += '</section>';
  // Truces
  h += '<section><h3>The rivals</h3><ul class="cg-list">';
  for (let r = 0; r < 4; r++) {
    if (r === me) continue;
    const R = run.sides[r], tr = contTruce(run, me, r), al = contAllies(run, me).includes(r);
    h += `<li><span><span class="cg-dot" style="background:${cgColor(r)};color:${cgColor(r)}"></span><b>${contSideName(run, r)}</b> · ${R.human ? esc(cgWho(run, r)) : docLabel(R.doctrine)} · ${R.alive ? `${contHeld(run, r).length} territories, ${contUplinks(run, r)} Uplinks` : 'out of the campaign'}${al ? ' · <i>allied</i>' : tr ? ` · <i>truce, ${tr.left} year${tr.left > 1 ? 's' : ''} left${tr.notice ? ', as an Uplink win is near' : ''}</i>` : ''}</span>${R.human ? cgmDealBtn(r) : R.alive && !tr && !al ? `<button type="button" class="btn small" data-x="truce" data-r="${r}">${cgTruceLabel(run, me, r)}</button>` : ''}</li>`;
  }
  h += '</ul></section>';
  if (CG.note) h += `<p class="cg-note" role="status">${esc(CG.note)}</p>`;
  return h;
}

/** The battle card: where, who's in it, the kit, the odds, a card to play, and Play or Auto-resolve. */
/** What side s brings to battle b, in words: its Command Groups, its walls, its card, its sealed orders. */
function cgKit(run, b, s) {
  if (s === CONT_MURMUR) return b.kind === 'hollow' ? 'the Deep\'s mound, at full strength' : 'nests and packs';
  const gs = (b.groups[s] || []).map((id) => contGroup(run, id)).filter(Boolean), ord = cgBattleOrders(run, b, s);
  let kit = gs.length ? gs.map((g) => `${'★'.repeat(g.stars)} ${contWarbots(run, g)} warbots`).join(', ') : 'the garrison only';
  if (b.defender === s && contFortOf(run, b.at)) kit += `; fortification level ${contFortOf(run, b.at)}`;
  if (b.cards[s]) kit += `; ${CONT_CARDS[b.cards[s]].name}`;
  return ord.length ? `${kit}; ${ord.join(', ')}` : kit;
}
function cgBattle() {
  const run = CG.run, me = contMe(run), b = run.battles.find((x) => !x.result);
  if (!b) { CG.sheet = null; return ''; }
  const T = run.t[b.at], M = CONT_MAP.T[b.at], setup = typeof contBattleSetup === 'function' ? contBattleSetup(run, b) : null;
  const kind = { assault: 'Assault', claim: 'Landing', murmur: 'Landing on Murmur ground', surge: 'Murmur surge: hold until dawn', hollow: 'The Hollow assault' }[b.kind];
  const left = run.battles.filter((x) => !x.result).length;
  let h = `<header class="cg-sh-head"><div><p class="cg-lbl"><span class="cg-led" aria-hidden="true"></span> Battle · ${left > 1 ? left + ' battles left' : 'the last battle'}</p><h2>Battle for ${esc(contName(b.at))}</h2>`;
  h += `<p class="cg-sub">${kind} · ${esc(CONT_REGIONS[M.region][0])}${setup ? ` · ${esc(setup.shapeName)} · ${esc(setup.sizeName)} · ${setup.minutes}-minute cap` : ''}${T.murmur && b.kind !== 'surge' ? ` · Murmur level ${T.murmur}` : ''}</p></div></header>`;
  h += '<ul class="cg-sides">';
  b.sides.forEach((s, k) => {
    const pct = Math.round(b.odds[k] * 100);
    let who, kit = '';
    if (s === CONT_MURMUR) { who = 'The Murmur'; kit = cgKit(run, b, s); }
    else {
      who = `${contSideName(run, s)}${s === me ? ' (you)' : ` · ${cgWho(run, s)}`}${b.defender === s ? ' · defending' : ''}`;
      kit = cgKit(run, b, s);
    }
    const sc = s === CONT_MURMUR ? '#a070e0' : cgColor(s);
    h += `<li><span class="cg-dot" style="background:${sc};color:${sc}"></span><span><b>${esc(who)}</b><small>${esc(kit)}</small></span><span class="cg-pct"><i style="width:${pct}%;background:${sc}"></i><b>${pct}%</b></span></li>`;
  });
  h += '</ul>';
  const hand = run.sides[me].cards.filter((k) => CONT_CARDS[k].battle);
  if (hand.length && !b.cards[me]) h += `<div class="cg-buyrow"><span class="cg-lbl">Card</span><select id="cg-bcard" aria-label="A card for this battle">${hand.map((k) => `<option value="${k}">${CONT_CARDS[k].name}</option>`).join('')}</select><button type="button" class="btn small ghost" data-x="bcard">Play this card</button></div>`;
  h += cgCrewRow(run, b);
  const live = typeof contPlayBattle === 'function', resume = live && contBattleWaiting(run, b);
  h += `<div class="cg-bfoot"><p class="hint">These are the odds if you auto-resolve. Playing the battle well gives you a better chance. Reloading does not change an auto-resolved result.</p>${resume && run.opts.ironman ? '' : `<button type="button" class="btn ${live ? 'ghost' : 'primary cg-focus'}" data-x="auto">Auto-resolve</button>`}<button type="button" class="btn ${live ? 'primary cg-focus' : ''}" data-x="play">${resume ? 'Resume the battle' : live ? 'Play' : 'Play (battles coming soon: auto-resolves for now)'}</button></div>${resume && run.opts.ironman ? '<p class="hint">Ironman: this battle has started. You must play it to the end or withdraw.</p>' : ''}`;
  if (CG.lastBattle) h += `<p class="cg-note" role="status">${esc(CG.lastBattle)}</p>`;
  return h;
}

function cgReport() {
  const run = CG.run, me = contMe(run), R = run.reports[run.reports.length - 1];
  let h = `<header class="cg-sh-head"><div><p class="cg-lbl">Command log</p><h2>Year report${R ? ` <small>T+${R.turn}</small>` : ''}</h2></div><button type="button" class="btn small primary cg-focus" data-x="close">Continue</button></header>`;
  if (!R) return h + '<p class="cg-log">Arrival clock: T+1. No reports yet.</p>';
  h += cgLog(contReportOf(R, me));
  if (run.reports.length > 1) h += `<details class="cg-adv"><summary>Earlier years <small>T+${run.reports[0].turn}${run.reports.length > 2 ? ` – T+${run.reports[run.reports.length - 2].turn}` : ''}</small></summary>${run.reports.slice(0, -1).reverse().map((r) => cgLog(contReportOf(r, me))).join('<hr>')}</details>`;
  return h;
}
/** A report's lines as the log: its '§' lines as headings, a rival's quoted line set apart. */
function cgLog(lines) {
  return '<div class="cg-log">' + lines.map((l) => l.startsWith('§ ') ? `<h4>${esc(l.slice(2))}</h4>` : `<p${/: “/.test(l) ? ' class="cg-voice"' : ''}>${esc(l)}</p>`).join('') + '</div>';
}
/** The first offer waiting for your answer, by its place in run.offers (-1: none). */
function cgOfferAt(run) { return run.offers.findIndex((O) => O.to === contMe(run)); }
/** Who's behind side s, in a word or two: its person's name, or the computer's doctrine. */
function cgWho(run, s) { const S = run.sides[s]; return S.human ? (run.mp && run.mp.names[s]) || 'Player' : PERSONALITIES[S.doctrine || 'balanced'].name; }
/** What the button that offers rival r a truce says: with the price it asks, before you pay it. */
function cgTruceLabel(run, me, r) { const n = contTruceAnswer(run, r, me, 0).price; return `Offer a truce${n ? ` <span class="cg-cost">${n} Reserve</span>` : ''}`; }
/** Offer rival r a truce at the price it asks, and note its answer. */
function cgOfferTruce(run, me, r) {
  const price = contTruceAnswer(run, r, me, 0).price || 0;
  if (run.sides[me].reserve < price) { CG.note = `${contSideName(run, r)} wants ${price} Reserve for a truce, and you have ${run.sides[me].reserve}.`; return; }
  const A = cgDo('truce', r, price);
  CG.note = `${contSideName(run, r)}: “${A.line}”${A.yes && price ? ` (${price} Reserve paid)` : ''}`;
}
function cgOfferWhat(kind) { // (how long a truce is goes by this campaign's clock)
  return kind === 'alliance' ? 'an alliance for the run (allied Command Groups in neighboring territories join each other\'s battles, and your Uplinks count together, until a win is near)' : `a truce for ${CG.run ? contPace(CG.run).truce : CONT.truceTurns} years (neither side moves into the other's territory)`;
}
function cgOffer() {
  const run = CG.run, O = run.offers[cgOfferAt(run)];
  if (!O) return '';
  return `<header class="cg-sh-head"><div><p class="cg-lbl">Offer</p><h2>${contSideName(run, O.from)} offers ${O.kind === 'alliance' ? 'an alliance' : 'a truce'}</h2></div></header>
    <p class="cg-log">“${esc(O.line)}”</p><p>${contSideName(run, O.from)} (${run.sides[O.from].human ? esc(cgWho(run, O.from)) : docLabel(run.sides[O.from].doctrine)}) offers ${cgOfferWhat(O.kind)}.</p>
    <div class="cg-btns"><button type="button" class="btn big primary cg-focus" data-x="yes">Accept</button><button type="button" class="btn big" data-x="no">Decline</button></div>`;
}
function cgOver() {
  const run = CG.run, me = contMe(run), R = run.reports[run.reports.length - 1], won = contWon(run, me), lines = contReportOf(R, me);
  metaConquest(run, won); // (its medal: js/goals.js)
  return `<header class="cg-sh-head"><div><p class="cg-lbl">Arrival clock: T+${run.turn}</p><h2>${won ? 'Ithaca I secured' : run.over.winner < 0 ? 'You are out of the campaign' : 'The run is over'}</h2></div></header>
    ${cgLog(R ? lines.slice(Math.max(0, lines.indexOf('§ The end of the run'))) : contEnding(run))}
    <div class="cg-btns"><button type="button" class="btn big primary cg-focus" data-x="again">New run</button><button type="button" class="btn big" data-x="camps">Campaigns</button><button type="button" class="btn big" data-x="back">Main menu</button></div>`;
}

function cgSheetAct(x, d) {
  const run = CG.run, me = contMe(run);
  sfx('click');
  CG.note = '';
  if (cgmSheetAct(x, d)) return; // (several people: js/contingency-mp-ui.js)
  if (x === 'back') {
    if (CG.sheet === 'new' && CG.run) { cgSheet(null); return; }
    if ((CG.sheet === 'new' || CG.sheet === 'replace') && contSlots().list.length) { CG.replace = 0; CG.pending = null; cgSheet('slots'); return; }
    closeContingency(); return;
  }
  // the Campaigns screen
  if (x === 'slot-go') { CG.confirm = 0; if ((contSlots().list.find((y) => y.id === +d.id) || {}).gid) { cgmResume(+d.id); return; } if (contSlotUse(+d.id)) { const r = contRestore(); if (r) { cgOpenRun(r); return; } } CG.note = 'That campaign couldn\'t be read.'; cgSheet('slots'); return; }
  if (x === 'del') { CG.confirm = +d.id; cgSheet('slots'); return; }
  if (x === 'del-no') { CG.confirm = 0; cgSheet('slots'); return; }
  if (x === 'del-yes') {
    const id = +d.id, sb = typeof contSavedBattle === 'function' && contSavedBattle(), r = contSlotRun(id);
    if (sb && r && sb.run === r.seed && (!sb.slot || sb.slot === id)) clearSave(); // (its battle in the normal save goes with it)
    contSlotDelete(id); CG.confirm = 0; CG.note = 'Campaign deleted.';
    cgSheet(contSlots().list.length ? 'slots' : 'new'); return;
  }
  if (x === 'slot-file') { cgExport(+d.id); return; }
  if (x === 'load-file') { $('cg-import-file').click(); return; }
  if (x === 'new-camp') { CG.confirm = 0; CG.replace = 0; CG.pending = null; cgSheet(contSlotsFull() ? 'replace' : 'new'); return; }
  if (x === 'replace') {
    if (CG.pending) { contSlotDelete(+d.id); cgImportDone(); return; }
    CG.replace = +d.id; cgSheet('new'); return;
  }
  if (x === 'close') { cgSheet(null); cgAfter(); return; }
  if (x.startsWith('o-')) { cgFileAct(x, d); return; } // (the Sealed orders: js/contingency-orders-ui.js)
  if (x === 'camps') { CG.run = null; cgSync(); cgSheet('slots'); return; }
  if (x === 'cs' || x === 'diff' || x === 'murmur') {
    cgsPick(x, d.k);
    return;
  }
  if (x === 'adv' || x === 'dos') { cgsDrawer(undefined, `cgs-${x}`); return; }
  if (x === 'start') {
    cgReadNew();
    const before = cgsBefore();
    if (CG.replace) { contSlotDelete(CG.replace); CG.replace = 0; }
    if (!contSlotNew()) { cgSheet('replace'); return; }
    const seed = CGN.seed ? (+CGN.seed >>> 0) || 1 : (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
    CG.run = contNewRun({ seed, callsign: CGN.cs, difficulty: CGN.diff, doctrines: CGN.docs, murmur: CGN.murmur, events: CGN.events, turnCap: CGN.cap, ironman: CGN.ironman });
    CG.peek = null; CG.sel = CG.run.sides[contMe(CG.run)].home; CG.group = 0;
    cgFace(CG.sel);
    CG.note = 'Your home territory. Pick a Command Group (Move), then tap a highlighted territory to send it. End turn when your orders are in.';
    if (!cgCoachSeen()) CG.note = ''; // (the walkthrough says it)
    cgSheet(null); cgAfter();
    cgCoach(0);
    cgShow(before); // (the seal breaks: looks only, the run is made and saved)
    return;
  }
  if (x === 'group') { if (!cgDo('group', +$('cg-buy-at').value)) CG.note = 'No room for another Command Group, or not enough Reserve.'; }
  if (x === 'fort') cgDo('fort', +d.t);
  if (x === 'refit') cgDo('refit', d.k, $('cg-sealed') ? $('cg-sealed').value : undefined);
  if (x === 'card') cgDo('card', d.k);
  if (x === 'use') {
    const k = run.sides[me].cards[+d.i], sel = $('cg-use-' + d.i);
    if (!cgDo('use', k, sel ? +sel.value : undefined)) CG.note = k === 'ledger' ? 'The Ledger Deal needs a Trade Post territory you hold.' : 'That card can\'t be used there.';
  }
  if (x === 'truce') cgOfferTruce(run, me, +d.r);
  if (x === 'bcard') { const b = run.battles.find((y) => !y.result); contBattleCard(run, b, me, $('cg-bcard').value); cgSheet('battle'); cgSave(); return; }
  if (x === 'crew') { contHireCrew(run, run.battles.find((y) => !y.result), me); cgSave(); cgSheet('battle'); return; }
  if (x === 'auto' || x === 'play') {
    const b = run.battles.find((y) => !y.result);
    if (x === 'play' && typeof contPlayBattle === 'function') { contPlayBattle(run, b); return; }
    contAutoResolve(run, b);
    const W = b.result.winner;
    CG.lastBattle = `${contName(b.at)}: ${W === me ? 'won' : W === CONT_MURMUR ? 'the Murmur won' : contSideName(run, W) + ' won'}${b.result.scarred ? ', with heavy losses' : ''}.`;
    if (run.phase === 'plan' || run.phase === 'over') { CG.lastBattle = ''; CG.showReport = run.phase === 'plan'; cgSheet(null); cgAfter(); return; }
    cgSave(); cgSheet('battle'); cgSync();
    return;
  }
  if (x === 'yes' || x === 'no') { const O = run.offers[cgOfferAt(run)]; if (O) cgDo('answer', O.from, O.kind, x === 'yes'); cgSave(); if (cgOfferAt(run) >= 0) cgSheet('offer'); else { cgSheet(null); cgAfter(); } return; }
  if (x === 'again') { CG.run = null; CG.replace = 0; cgSheet(contSlotsFull() ? 'replace' : 'new'); return; }
  cgSave();
  if (CG.sheet === 'spend') cgSheet('spend');
  cgSync();
}

function cgEndTurn() {
  const run = CG.run;
  if (cgmOn()) { cgmEnd(); return; } // (several people: Ready)
  if (!run || run.phase !== 'plan') return;
  sfx('click');
  CG.group = 0; CG.note = '';
  if (CG.coach >= 0 && !$('cg-coach').hidden) cgCoachDone(); // (the walkthrough ends with the first turn)
  contEndTurn(run);
  CG.showReport = run.phase === 'plan';
  cgAfter();
}

/* ------------------------------------------------------------------ the first-turn walkthrough (plan stage 8) */

const CG_COACH_KEY = 'terrafall.contingency.coach';
const CG_COACH = [
  'Year one: T+1. This is Ithaca I. Drag or swipe to turn it (or the arrow keys). Your territories have your callsign\'s color, and your home has a ring around it.',
  'Your home\'s card is open. Tap <b>Move</b> on a Command Group, then a highlighted territory next to it. Or drag the group\'s pill on the globe onto a neighboring territory.',
  '<b>Spend</b> buys Command Groups, fortifications, refits and cards with your Reserve. The diamonds are the Uplinks: hold 3 of the 5 for 3 years to win the run. <b>Sealed orders</b> holds three upgrades only your callsign gets: the first opens at T+6.',
  'When your orders are in, tap <b>End turn</b>. Everyone moves at once, then come the battles: <b>Play</b> one as a match, or <b>Auto-resolve</b> it on the odds shown.',
];
/** The walkthrough's third step, as this campaign's clock has it. */
function cgCoachSpend(run) { return CG_COACH[2].replace('for 3 years', `for ${contPace(run).hold} ${contTurnWord(run)}s`).replace(/T\+6/, `T+${contOrderDate(run, 0)}`); }
/** Has the walkthrough been seen (or skipped) on this device? */
function cgCoachSeen() { try { return localStorage.getItem(CG_COACH_KEY) === '1'; } catch (e) { return true; } }
/** Show step k of the walkthrough, on the first turn of a run, unless it has been seen. */
function cgCoach(k) {
  const el = $('cg-coach'), run = CG.run, say = cgmOn() ? [...CG_COACH.slice(0, 2), cgCoachSpend(run), contByTurn(run, CGM_COACH)] : CG_COACH;
  if (!run || run.turn !== 1 || run.phase !== 'plan' || cgCoachSeen() || k >= say.length) { el.hidden = true; if (k >= say.length) cgCoachDone(); return; }
  CG.coach = k;
  el.hidden = false;
  $('cg-coach-text').innerHTML = say[k];
  $('cg-coach-n').textContent = `${k + 1} of ${say.length}`;
  $('cg-coach-next').textContent = k === say.length - 1 ? 'Got it' : 'Next';
  $('cg-coach-next').onclick = () => { sfx('click'); cgCoach(k + 1); };
  $('cg-coach-skip').onclick = () => { sfx('click'); cgCoachDone(); };
}
function cgCoachDone() { try { localStorage.setItem(CG_COACH_KEY, '1'); } catch (e) { /* storage unavailable */ } $('cg-coach').hidden = true; CG.coach = -1; }

/** The main menu's Campaigns card line for Contingency: the campaign last played (and how many there are), if any. */
function contingencyMenuLine() {
  const ix = contSlots(), n = ix.list.length, run = contRestore() || (n ? contSlotRun(ix.list.slice().sort((a, b) => (b.at || 0) - (a.at || 0))[0].id) : null);
  if (!run || run.phase === 'over') return null;
  const held = contHeld(run, contMe(run)).length, up = contUplinksToward(run, contMe(run));
  return `Year T+${run.turn} · ${CONT_CS_NAMES[run.sides[contMe(run)].cs]} · ${held} of ${CONT_MAP.n} territories${up ? ` · ${up} Uplink${up > 1 ? 's' : ''}` : ''}${run.playing ? ' · a battle under way' : ''}${n > 1 ? ` · ${n} campaigns` : ''}`;
}

/* ------------------------------------------------------------------ your weapons: aiming the Lance and the Ray */

/**
 * Your Lance of Corvane and Sundering Ray, when one fires at this year's end: a line each in #cg-weapons with Pick a
 * target (its range lights up on the globe: tap a territory in it) and Skip (it chooses, as a rival's does).
 */
function cgWeapons() {
  const run = CG.run, el = $('cg-weapons');
  const ready = run && cgPlans(run) && !CG.sheet ? run.t.map((T, t) => t).filter((t) => run.t[t].owner === contMe(run) && contWeaponReady(run, t)) : [];
  el.hidden = !ready.length;
  if (!ready.length) { if (CG.pick >= 0) { CG.pick = -1; CG.pickTo = -1; } return; }
  el.innerHTML = ready.map((t) => {
    const T = run.t[t], name = CONT_MEGA[T.mega].name, a = run.aims && run.aims[t], picking = CG.pick === t;
    const what = a && !a.skip ? `Target: <b>${esc(contName(a.to))}</b>${T.mega === 'ray' ? (a.mode === 'murmur' ? ' (the Murmur)' : ' (their fortification)') : ''}.` : a && a.skip ? 'It will choose for itself.' : 'No target yet: it will choose for itself.';
    let btns = `<button type="button" class="btn small ${picking ? 'primary' : ''}" data-w="${t}" data-wa="pick">${picking ? 'Tap a territory in range' : a && !a.skip ? 'Change' : 'Pick a target'}</button><button type="button" class="btn small ghost" data-w="${t}" data-wa="skip">Skip</button>`;
    if (picking && CG.pickTo >= 0) btns = `<button type="button" class="btn small primary" data-w="${t}" data-wa="murmur">Hit the Murmur (−1)</button><button type="button" class="btn small" data-w="${t}" data-wa="fort">Hit their fortification (−1)</button><button type="button" class="btn small ghost" data-w="${t}" data-wa="cancel">Cancel</button>`;
    const range = T.mega === 'lance' ? 'strikes a territory two borders away: −1 fortification, its groups −1 star' : 'hits a neighboring territory: −1 Murmur, or −1 enemy fortification';
    return `<div class="cg-weapon"><p class="cg-lbl"><span class="cg-led" aria-hidden="true"></span>Charged · fires at the ${contTurnWord(run)}'s end</p><p><b>${name}</b> at ${esc(contName(t))} is charged and fires at the ${contTurnWord(run)}'s end: it ${range}. ${what}</p><div class="cg-weapon-btns">${btns}</div></div>`;
  }).join('');
  el.querySelectorAll('[data-wa]').forEach((b) => { b.onclick = () => cgWeaponAct(+b.dataset.w, b.dataset.wa); });
}
function cgWeaponAct(t, act) {
  const run = CG.run, me = contMe(run);
  sfx('click');
  if (act === 'pick') { CG.pick = CG.pick === t ? -1 : t; CG.pickTo = -1; CG.group = 0; if (CG.pick >= 0) { CG.sel = t; CG.note = `${CONT_MEGA[run.t[t].mega].name}: the territories in range are lit. Tap one to aim at it.`; } }
  if (act === 'skip') { cgDo('aim', t, null); CG.pick = -1; CG.pickTo = -1; CG.note = `${CONT_MEGA[run.t[t].mega].name} will choose its own target.`; }
  if (act === 'murmur' || act === 'fort') { if (cgDo('aim', t, CG.pickTo, act)) CG.note = `${CONT_MEGA[run.t[t].mega].name} aimed at ${contName(CG.pickTo)}.`; CG.pick = -1; CG.pickTo = -1; }
  if (act === 'cancel') { CG.pickTo = -1; }
  cgSave(); cgSync();
}
/** A tap while aiming: a territory in range takes the aim (the Ray, where it could do either, asks which). */
function cgPickTarget(t) {
  const run = CG.run, w = CG.pick, opts = contWeaponTargets(run, w).filter((x) => x.to === t);
  if (!opts.length) { CG.note = t === w ? 'Tap a lit territory in range, or Skip.' : `${t >= 0 ? contName(t) : 'That'} is out of range.`; cgSync(); return; }
  if (opts.length > 1) { CG.pickTo = t; CG.sel = t; cgSync(); return; }
  if (cgDo('aim', w, t, opts[0].mode)) { sfx('click'); CG.note = `${CONT_MEGA[run.t[w].mega].name} aimed at ${contName(t)}.`; }
  CG.pick = -1; CG.pickTo = -1; CG.sel = t;
  cgSave(); cgSync();
}

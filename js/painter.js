'use strict';
/*
 * Terrafall — the Terrain painter, a part of the hidden Boosts menu (tap the clock three times, or press `): for fun in a
 * game of your own. Paint the terrain opens it: the Boosts card closes, the game stays paused and a toolbar sits over the
 * map. A left click or drag on the map brushes the tool over the tiles under the brush (1, 3 or 5 tiles across; a tile
 * highlight under the cursor shows where, red where the tool can't go). Each stamp of the brush is an order
 * (ORDERS.paint: paintTerrain in js/sim.js does the work), so saves and replays have it, as every order. Right or middle
 * drag and the wheel still move the map. Done, Esc or ` leaves it: the game resumes unless it was paused before the
 * Boosts menu opened. Single player only, as the rest of the Boosts menu. Nothing here changes the game but the orders.
 */

const PNT = { on: false, tool: 'rock', brush: 1, wasPaused: false, down: false, stroke: null, last: -1, hover: -1, strokeN: 0 };
const PAINT_LABEL = {
  rock: ['Rock', 'Impassable rock on open ground'], clear: ['Clear rock', 'Rock back to open ground'],
  raise: ['Raise', 'The ground a level up'], lower: ['Lower', 'The ground a level down'],
  ramp: ['Add Ramp', 'A Ramp where the ground beside it is a level up or down'], unramp: ['Delete Ramp', 'The Ramp goes: a cliff edge again'],
  ore: ['Ore', 'An Ore vein'], crystal: ['Crystal', 'A Crystal cluster'], boulder: ['Stone', 'A Boulder (Stone)'], stalk: ['Fiber', 'A Stalk grove (Fiber)'],
  oil: ['Oil', 'An oil seep (an Oil Pump goes on it)'], uranium: ['Uranium', 'A Uranium deposit'], titanium: ['Titanium', 'A Titanium deposit'], unres: ['Remove deposit', 'Takes away the deposit'],
};
const PAINT_COL = { rock: '#c9b8a6', clear: '#8fe08a', raise: '#ffc457', lower: '#5fb8ff', ramp: '#ffe08a', unramp: '#ff8a6a', unres: '#ff8a6a' };

/** The tools this map offers: Uranium only in a Nuclear race game (or where the map has some), Titanium only with it switched on. */
function paintTools() {
  return PAINT.tools.filter((k) => (k !== 'titanium' || advOn()) && (k !== 'uranium' || (S.settings && S.settings.nuke) || S.res.includes(R_URANIUM)));
}

function openPaint() {
  if ((typeof MP !== 'undefined' && MP.on) || !UI.inGame || !S || RP.on) return;
  if (PNT.on) { $('screen-boost').hidden = true; return; } // (Boosts opened again over the painter: back to painting, the pause as it was)
  PNT.wasPaused = $('screen-boost').hidden ? UI.paused : !!UI.boostWasPaused;
  $('screen-boost').hidden = true;
  UI.paused = true;
  PNT.on = true;
  if (!paintTools().includes(PNT.tool)) PNT.tool = 'rock';
  renderPaintBar();
  $('paint-bar').hidden = false;
  document.body.classList.add('painting');
  paintMsg('Click or drag on the map. Right-drag moves the map. Esc or ` when done.');
  sfx('click');
}

function closePaint() {
  if (!PNT.on) return;
  PNT.on = false; PNT.down = false; PNT.stroke = null; PNT.hover = -1;
  $('paint-bar').hidden = true;
  document.body.classList.remove('painting');
  UI.paused = !!PNT.wasPaused || !$('screen-pause').hidden;
  sfx('click');
}

function paintMsg(text) { const el = $('paint-msg'); if (el) el.textContent = text; }

function renderPaintBar() {
  const tools = paintTools(), terr = tools.filter((k) => !PAINT_RES[k] && k !== 'unres'), res = tools.filter((k) => PAINT_RES[k] || k === 'unres');
  const btn = (k) => `<button type="button" class="btn small${PNT.tool === k ? ' on' : ''}" data-tool="${k}" aria-pressed="${PNT.tool === k}" title="${PAINT_LABEL[k][1]}">${PAINT_LABEL[k][0]}</button>`;
  $('paint-tools').innerHTML = `<div class="paint-group">${terr.map(btn).join('')}</div><div class="paint-group">${res.map(btn).join('')}</div>` +
    `<div class="paint-group"><small>Brush</small>${PAINT.brushes.map((n) => `<button type="button" class="btn small${PNT.brush === n ? ' on' : ''}" data-brush="${n}" aria-pressed="${PNT.brush === n}" title="${n}×${n} tiles ([ and ] change it)">${n}</button>`).join('')}</div>`;
  for (const b of $('paint-tools').querySelectorAll('[data-tool]')) b.onclick = () => { PNT.tool = b.dataset.tool; renderPaintBar(); paintMsg(PAINT_LABEL[PNT.tool][1] + '.'); };
  for (const b of $('paint-tools').querySelectorAll('[data-brush]')) b.onclick = () => { PNT.brush = +b.dataset.brush; renderPaintBar(); };
}

/** The tiles the brush covers centred on tile (i, j). */
function paintBrush(i, j) {
  const r = (PNT.brush - 1) >> 1, out = [];
  for (let y = j - r; y <= j + r; y++) for (let x = i - r; x <= i + r; x++) if (inMap(x, y)) out.push(tIdx(x, y));
  return out;
}

/** The brush stamped on tile t (and on the tiles between it and the last stamp of this stroke): its new tiles, one order. */
function paintStamp(t) {
  if (t < 0 || !PNT.stroke) return;
  const pts = [];
  if (PNT.last >= 0 && PNT.last !== t) {
    const ax = PNT.last % S.W, ay = (PNT.last / S.W) | 0, bx = t % S.W, by = (t / S.W) | 0, n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 1; k <= n; k++) pts.push(tIdx(Math.round(ax + (bx - ax) * k / n), Math.round(ay + (by - ay) * k / n)));
  } else if (PNT.last !== t) pts.push(t);
  PNT.last = t;
  // (each tile once a stroke: a drag raises the ground one level, not one for every stamp over it)
  let tiles = [];
  for (const p of pts) for (const u of paintBrush(p % S.W, (p / S.W) | 0)) if (!PNT.stroke.has(u)) { PNT.stroke.add(u); tiles.push(u); }
  while (tiles.length) {
    const part = tiles.slice(0, PAINT.most);
    tiles = tiles.slice(PAINT.most);
    act('paint', [PNT.tool, part], (r) => {
      if (!r) return;
      PNT.strokeN += r.n;
      if (r.why && !r.n) paintMsg(r.why);
    });
  }
}

function paintTileAt(e) {
  const w = screenToWorld(e.clientX, e.clientY), i = Math.floor(w.x), j = Math.floor(w.y);
  return inMap(i, j) ? tIdx(i, j) : -1;
}

function paintLevelText(t) {
  if (t < 0) return '';
  const what = S.terrain[t] === T_ROCK ? 'Rock' : S.terrain[t] === T_WATER ? 'Water' : S.terrain[t] === T_CHASM ? 'Chasm' : S.ramp[t] ? 'Ramp' : 'Ground';
  return `${what}, level ${S.elev[t]}${S.res[t] && RES[S.res[t]] ? ' · ' + RES[S.res[t]].name : ''}`;
}

/* Over the map's own pointer handling (js/input.js), while painting: a left button paints; the rest moves the map. */
window.addEventListener('pointerdown', (e) => {
  if (!PNT.on || e.target !== R.canvas || e.button !== 0 || !UI.inGame) return;
  e.stopImmediatePropagation(); e.preventDefault();
  PNT.down = true; PNT.stroke = new Set(); PNT.last = -1; PNT.strokeN = 0;
  paintStamp(paintTileAt(e));
}, true);
window.addEventListener('pointermove', (e) => {
  if (!PNT.on) return;
  const t = PNT.down || e.target === R.canvas ? paintTileAt(e) : -1;
  if (t !== PNT.hover) { PNT.hover = t; R.dirty = true; if (!PNT.down) { const el = $('paint-where'); if (el) el.textContent = paintLevelText(t); } }
  if (!PNT.down) return;
  e.stopImmediatePropagation();
  paintStamp(t);
}, true);
const paintUp = (e) => {
  if (!PNT.on || !PNT.down) return;
  e.stopImmediatePropagation();
  PNT.down = false; PNT.stroke = null; PNT.last = -1;
  if (PNT.strokeN) { paintMsg(`${PAINT_LABEL[PNT.tool][0]}: ${PNT.strokeN} tile${PNT.strokeN === 1 ? '' : 's'}.`); sfx('place'); }
  const el = $('paint-where'); if (el) el.textContent = paintLevelText(PNT.hover);
};
window.addEventListener('pointerup', paintUp, true);
window.addEventListener('pointercancel', paintUp, true);
// Esc or ` leaves it; [ and ] change the brush; Space and Pause keep the game paused while it's open.
window.addEventListener('keydown', (e) => {
  if (!PNT.on) return;
  const k = e.key;
  if (k === 'Escape' || keyOf(e) === '`') { e.preventDefault(); e.stopImmediatePropagation(); closePaint(); return; }
  if (k === '[' || k === ']') {
    e.preventDefault(); e.stopImmediatePropagation();
    const L = PAINT.brushes, at = L.indexOf(PNT.brush);
    PNT.brush = L[clamp(at + (k === ']' ? 1 : -1), 0, L.length - 1)];
    renderPaintBar();
    return;
  }
  if (k === ' ' || k === 'Spacebar' || k === 'Pause') { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

/** On the map (js/render.js): the brush under the cursor, each tile outlined in the tool's colour, red where it can't go. */
function paintMarks(ctx, ox, oy, z) {
  if (!PNT.on) return;
  if (!UI.inGame || !S) { closePaint(); return; }
  if (PNT.hover < 0) return;
  const col = PAINT_COL[PNT.tool] || '#38d4ff';
  ctx.save();
  ctx.lineWidth = Math.max(1, z / 16);
  for (const t of paintBrush(PNT.hover % S.W, (PNT.hover / S.W) | 0)) {
    const bad = !!paintWhy(t, PNT.tool), x = ox + (t % S.W) * z, y = oy + ((t / S.W) | 0) * z;
    ctx.fillStyle = bad ? 'rgba(255, 70, 70, 0.22)' : col + '38';
    ctx.strokeStyle = bad ? '#ff4646' : col;
    ctx.fillRect(x, y, z, z);
    ctx.strokeRect(x + 0.5, y + 0.5, z - 1, z - 1);
  }
  ctx.restore();
}

$('bo-paint').onclick = () => openPaint();
$('paint-done').onclick = () => closePaint();

'use strict';
/*
 * Stormhold, what the player gives orders with (the rules: js/stormhold.js; how it looks: js/stormhold-ui.js): the Decks tab of the
 * build menu and picking where a deck, a sea wall or a leg repair goes; Shoot Legs for Destroyers, Pikes and Mortar Pits; the
 * card with the giant wave's countdown and Take Cover; a deck's panel; and what the pointer says. All through js/orders.js.
 */

/** The Decks tab: each card's key, name, picture, what it does. */
const STORM_CARDS = {
  low: { key: 'l', name: 'Low Deck', pic: 'low-3', says: 'Holds buildings, roads and robots. Waves wash over it.', where: 'open water beside one of your decks' },
  high: { key: 'r', name: 'Raised Deck', pic: 'raised-3', says: 'Stays dry in a wave. Also raises a low deck.', where: 'open water beside one of your decks, or your low deck' },
  wall: { key: 'e', name: 'Sea Wall', pic: 'wall-s', says: `Stops the wave on that side: this deck and the ${STILT.lee} behind it stay dry.`, where: 'the edge of your low deck that faces open water' },
  mend: { key: 'g', name: 'Repair Legs', pic: '', says: 'A Worker repairs a damaged or falling deck.', where: 'a damaged deck' },
};
const stormJobOf = (act, d) => (act === 'low' ? STILT_JOB.LOW : act === 'high' ? STILT_JOB.HIGH : act === 'mend' ? STILT_JOB.MEND : STILT_JOB.WALL + d);
const stormCostOf = (act) => stiltCost(stormJobOf(act, 0));

function stormTabButton() { return `<button data-g="decks"><kbd>${BUILD_TAB_KEYS.decks}</kbd>Decks<span class="n">${Object.keys(STORM_CARDS).length}</span></button>`; }
function stormCards() {
  const have = playerGoods(ME);
  return Object.keys(STORM_CARDS).map((k) => {
    const C = STORM_CARDS[k];
    return `<button class="bcard" data-deck="${k}" data-g="decks" title="${C.name}: ${C.says}"><kbd data-tab="${BUILD_TAB_KEYS.decks}" data-key="${C.key.toUpperCase()}">${C.key.toUpperCase()}</kbd>`
      + `${C.pic ? `<img src="${iconFor(`storm-${C.pic}`)}" alt="">` : STORM_MEND}<div class="bname">${C.name}</div><div class="bcost">${costHTML(stormCostOf(k), have)}</div><div class="bhave">${C.says}</div></button>`;
  }).join('') + '<p class="tf-note" data-g="decks">Workers build decks. Each is paid for from storage when you place it, and has to touch one of your decks.</p>';
}
const STORM_MEND = '<div class="tf-glyph" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 7h16M7 7v13M17 7v13M7 12l10 6M17 12L7 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div>';
function stormBindCards(body) { for (const el of body.querySelectorAll('.bcard[data-deck]')) el.onclick = () => startStormAim(el.dataset.deck, []); }
/** Picture `name` small, as an image's address, or '' till it's in. */
const _stormIcons = new Map();
function stormIcon(name, owner) {
  const id = name + (owner === undefined ? '' : '@' + owner); if (_stormIcons.has(id)) return _stormIcons.get(id);
  const e = stormPic(name); if (!e || (name === 'rod' && !stormPic('rod-team'))) return '';
  const g0 = saltCanvas(e.img.width, e.img.height).getContext('2d'); g0.drawImage(e.img, 0, 0);
  if (name === 'rod') { const t = stormTint(owner || 0); if (t) g0.drawImage(t, 0, 0, e.img.width, e.img.height); }
  const { width: W, height: H } = g0.canvas, px = g0.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (px[(y * W + x) * 4 + 3] > 90) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = Math.max(2, x1 - x0), h = Math.max(2, y1 - y0), c = saltCanvas(192, 192), g = c.getContext('2d'), k = 184 / Math.max(w, h); g.imageSmoothingQuality = 'high';
  g.drawImage(g0.canvas, x0, y0, w, h, 96 - w * k / 2, 96 - h * k / 2, w * k, h * k); const u = c.toDataURL('image/png'); _stormIcons.set(id, u); return u;
}

/* ------------------------------------------------------------------ picking on the map */

/** The pick under way: { kind: 'storm', act: 'low' | 'high' | 'wall' | 'mend' | 'legs', ids }, or null. */
function stormAim() { const A = S && S.stilt && R.mode === 'space' ? UI.spaceAct : null; return A && A.kind === 'storm' ? A : null; }
function startStormAim(act, ids) { sfx('click'); startSpaceMode('storm', ids[0] || 0, { act, ids: ids.slice() }); }
function stormBanner(err) {
  const A = UI.spaceAct, C = STORM_CARDS[A.act];
  showBanner(err + (C ? `<b>${C.name}</b> (${costText(stormCostOf(A.act))}). Tap ${C.where}.` : 'Tap an <b>enemy deck</b>. When its legs are gone, it falls with everything on it.'), null, C ? 'Done' : 'Cancel');
}
/** The cell and side at (x, y): for a sea wall, the nearest edge of the low deck there, or of the one beside that water. */
function sholdSpot(act, x, y) {
  if (x < 0 || y < 0 || x >= S.W || y >= S.H) return null;
  let c = stiltOf(x, y); const [i, j] = stiltAt(c), u = x - i, v = y - j, e = [v, 4 - u, 4 - v, u], d = e.indexOf(Math.min(...e));
  if (act !== 'wall' || S.stilt.k[c]) return [c, d];
  const q = stiltNext(c, d); return q >= 0 && S.stilt.k[q] ? [q, (d + 2) % 4] : [c, d];
}
const stormWhyAt = (act, c, d) => (act === 'legs' ? stiltLegWhy(ME, c) : stiltWhy(ME, c, stormJobOf(act, d)));
function stormAimTap(A, i, j, wx, wy) {
  A.at = [wx, wy]; const q = sholdSpot(A.act, wx, wy), no = (why) => { sfx('error'); showSpaceBanner(why); };
  if (!q) { no('That is outside the map.'); return; }
  if (A.act === 'legs') { stormLegsSend(A.ids, q[0], () => setMode('normal'), no); return; }
  stormBuild(A.act, q[0], q[1], () => { if (stormAim()) showSpaceBanner(); }, no);
}
/** Have Workers build `what` on cell c (its side d). */
function stormBuild(what, c, d, done, no) {
  act('deck', [c, stormJobOf(what, d)], (why) => {
    if (why) { if (no) no(why); else { sfx('error'); toast(why, 'warn'); } return; }
    sfx('place'); haptic('order'); const [x, y] = stiltMid(c); addFx('ring', x, y, { color: '#bfe8ff' }); if (done) done(); if (UI.sheetFor) refreshSheet();
  });
}
function stormLegsSend(ids, c, done, no) {
  act('deckLegs', [ids, c], (r) => {
    if (!r || !r.n) { const why = (r && r.why) || 'They are gone.'; if (no) no(why); else { sfx('error'); toast(why, 'warn'); } return; }
    sfx('order'); const [x, y] = stiltMid(c); addFx('ring', x, y, { color: '#ff5a6e' }); toast('Shooting at the deck\'s legs.', 'good'); if (done) done(); if (UI.sheetFor) refreshSheet();
  });
}
/** Over everything: the cell under the pointer, whether it can go there, and why not. */
function stormAimDraw(ctx, ox, oy, z) {
  const A = stormAim(), T = natStill() ? 0 : R.time, G = S.stilt; ctx.save();
  // The decks your ships and Mortar Pits are shooting at.
  const aims = new Set(); for (const u of S.bots) if (!u.dead && u.owner === ME && u.task && u.task.type === 'nlegs') aims.add(u.task.c);
  for (const b of S.buildings) if (!b.dead && b.owner === ME && b.iceT !== undefined) aims.add(stiltCell(b.iceT));
  for (const c of aims) { const [i, j] = stiltAt(c); stormFrameRect(ctx, ox + i * z, oy + j * z, z, '#ff8a6a', 0.75); }
  const M = S.mission && S.mission.deckMark; if (M) { const [i, j] = stiltAt(M[0]); stormFrameRect(ctx, ox + i * z, oy + j * z, z, '#38d4ff', 0.6 + 0.4 * Math.sin(T * 4)); stormText(ctx, M[1], ox + (i + 2) * z, oy + (j - 0.4) * z, '#c4f2ff', z * 1.2); } // (the mission's next one)
  if (!A) { ctx.restore(); return; }
  if (A.act !== 'legs') for (let c = 0; c < G.k.length; c++) { // where one can go, faintly
    const k = G.k[c], open = A.act === 'low' ? !k : A.act === 'high' ? k < 2 : A.act === 'mend' ? stiltLegs(c) && G.leg[c] < stiltLegs(c) : k === 1;
    if (!open || (!k && ![0, 1, 2, 3].some((d) => stiltFrom(ME, stiltNext(c, d)))) || (k && stiltOwn(c) !== ME)) continue;
    const [i, j] = stiltAt(c), X = ox + i * z, Y = oy + j * z; if (X > R.w || Y > R.h || X < -4 * z || Y < -4 * z) continue;
    if (A.act === 'wall') { ctx.lineCap = 'butt'; for (let d = 0; d < 4; d++) { const q = stiltNext(c, d); if ((q >= 0 && G.k[q]) || (G.wl[c] & (1 << d))) continue; stormEdge(ctx, X, Y, z, d, 'rgba(150,220,255,0.55)', 0.14); } } else { ctx.fillStyle = 'rgba(140,215,255,0.13)'; ctx.fillRect(X + 0.08 * z, Y + 0.08 * z, 3.84 * z, 3.84 * z); ctx.strokeStyle = 'rgba(160,225,255,0.45)'; ctx.lineWidth = 1.5; ctx.strokeRect(X + 0.08 * z, Y + 0.08 * z, 3.84 * z, 3.84 * z); }
  }
  const P = gemPointer(A), q = P && sholdSpot(A.act, P[0], P[1]);
  if (q) {
    const [c, d] = q, [i, j] = stiltAt(c), X = ox + i * z, Y = oy + j * z, key = `${c},${d},${A.act},${S.tick >> 3}`;
    if (A.key !== key) { A.key = key; A.why = stormWhyAt(A.act, c, d); } // (looked at afresh a few times a second)
    const bad = A.why, col = bad ? '#ff6b6b' : '#7dffa0';
    if (A.act === 'low' || A.act === 'high') if (!bad) { ctx.globalAlpha = 0.6; stormPut(ctx, (A.act === 'low' ? 'low-' : 'raised-') + 3, X, Y, z); ctx.globalAlpha = 1; }
    if (A.act === 'wall' && G.k[c]) { if (!bad) { ctx.globalAlpha = 0.75; stormPut(ctx, 'wall-' + 'nesw'[d], X, Y, z); ctx.globalAlpha = 1; } stormEdge(ctx, X, Y, z, d, col, 0.16); }
    else stormFrameRect(ctx, X, Y, z, col, 1, bad ? 'rgba(255,90,90,0.12)' : 'rgba(125,255,160,0.12)');
    const full = stiltLegs(c), says = bad ? bad.replace(/\.$/, '') : A.act === 'legs' ? `Legs ${Math.ceil(G.leg[c])} of ${full}` : STORM_CARDS[A.act].name;
    stormText(ctx, says, X + 2 * z, Y - 0.45 * z, bad ? '#ff9a9a' : '#d4ffe0', Math.max(34, z));
  }
  ctx.restore();
}
function stormEdge(ctx, X, Y, z, d, col, w) { const a = [[0, 0, 4, 0], [4, 0, 4, 4], [0, 4, 4, 4], [0, 0, 0, 4]][d]; ctx.strokeStyle = col; ctx.lineWidth = Math.max(2.5, w * z); ctx.beginPath(); ctx.moveTo(X + a[0] * z, Y + a[1] * z); ctx.lineTo(X + a[2] * z, Y + a[3] * z); ctx.stroke(); }

/* ------------------------------------------------------------------ the selection, and the guns' panels */

/** Those among `ids` of yours that can shoot at a deck's legs. */
function stormGuns(ids) { return ids.filter((id) => { const e = getE(id); return e && !e.dead && e.owner === ME && (e.ent === 'b' ? e.built && BDEFS[e.type].mortar : e.type === 'pike' || isWarship(e)); }); }
function refreshStormSel() {
  const el = $('sel-legs'); if (!el) return; const a = S.stilt && !UI.watch ? stormGuns(UI.sel) : [];
  el.hidden = !a.length; if (!a.length) return;
  el.title = `They shoot at the legs of an enemy deck from up to ${STILT.legs.range} tiles away, until it falls with everything on it`; el.onclick = () => startStormAim('legs', a);
}
/** The Decks part of a Destroyer's, Pike's or Mortar Pit's panel. */
function stormGunSection(e) { return stormGuns([e.id]).length ? '<div class="section-label">Enemy decks</div><div class="btn-row"><button class="btn" id="sh-legs">Shoot Legs</button><button class="btn ghost" id="sh-legs-stop">Stop</button></div><p class="hint" id="sh-legs-hint"></p>' : ''; }
function bindStormGun(e) {
  if (!$('sh-legs')) return; const pit = e.ent === 'b';
  $('sh-legs').onclick = () => { const l = pit ? [] : stormGuns(UI.sel); startStormAim('legs', l.includes(e.id) ? l : [e.id]); };
  $('sh-legs-stop').onclick = () => { sfx('click'); if (pit) act('focus', [[e.id], 0], () => refreshSheet()); else act('stand', [[e.id]], () => refreshSheet()); };
}
function refreshStormGun(e) {
  const el = $('sh-legs-hint'); if (!el) return; const pit = e.ent === 'b', on = pit ? e.iceT !== undefined : !!e.task && e.task.type === 'nlegs', L = STILT.legs;
  const says = on ? 'Shooting at a deck\'s legs until it falls.' : `Each ${pit ? 'shell' : e.type === 'pike' ? 'torpedo' : 'shell'} takes ${pit ? L.shell : e.type === 'pike' ? L.sub : L.ship} off a deck's legs. A low deck has ${STILT.low.legs}, a raised deck ${STILT.high.legs}.`;
  $('sh-legs-stop').disabled = !on; if (el.textContent !== says) el.textContent = says;
}

/* ------------------------------------------------------------------ the wave's card */

/** The card at the side of the screen: the giant wave on its way, with Take Cover, and the calm spells (updateStormCard). */
function stormCard(el) {
  const G = S.stilt, w = G.wv, q = G.calm, watch = typeof watching === 'function' && watching(), rows = [], calm = stiltCalm();
  if (w.said) rows.push(['wave' + w.n, `Giant wave from the ${STILT_FROM[w.dir]}`, S.time < w.at ? `in ${skyMmss(w.at - S.time)}` : 'here now', 'It washes robots off low decks and damages buildings there.', watch ? '' : '<button class="btn small primary" id="storm-cover">Take Cover</button>', '#dcebf2']);
  if (calm) rows.push(['calm' + q.n, 'Calm spell', `${skyMmss(q.at + STILT.calm.lasts - S.time)} left`, 'No lightning. Aircraft fly at full speed.', '', '#ffd98a']);
  else if (q.said) rows.push(['soon' + q.n, 'Calm spell coming', `in ${skyMmss(q.at - S.time)}`, 'Aircraft will fly at full speed.', '', '#ffd98a']);
  if (!rows.length) { if (!el.hidden) { el.hidden = true; el.dataset.key = ''; } return; }
  const key = 'stilt' + rows.map((r) => r[0]).join();
  if (el.dataset.key !== key && !pressIn(el)) {
    el.dataset.key = key;
    el.innerHTML = rows.map((r) => `<div class="st-row"><div class="ev-head"><span class="ev-dot" style="background:${r[5]};color:${r[5]}"></span><b>${r[1]}</b><span class="ev-time"></span></div><div class="ev-deal"><span class="ev-desc">${r[3]}</span>${r[4]}</div></div>`).join('');
    if ($('storm-cover')) $('storm-cover').onclick = stormTakeCover;
  }
  el.querySelectorAll('.ev-time').forEach((s, k) => { if (rows[k] && s.textContent !== rows[k][2]) s.textContent = rows[k][2]; });
  el.hidden = false;
}
function stormTakeCover() {
  act('takeCover', [], (r) => { if (r && r.n) { sfx('order'); toast(`${r.n} robot${r.n === 1 ? '' : 's'} going to dry decks.`, 'good'); } else { sfx('click'); toast((r && r.why) || 'No wave is coming.', 'info'); } });
}

/* ------------------------------------------------------------------ a deck's panel */

/** A tap on a deck with nothing on that spot, or on a buoy's field: its panel. True if it took the tap. */
function stormTapped(i, j) {
  if (!inMap(i, j)) return false; const c = stiltOf(i, j), t = tIdx(i, j);
  if (!S.stilt.k[c] || S.res[t] || S.road[t] || (S.rail && S.rail[t])) return false;
  sfx('click'); openDeckSheet(c); return true;
}
const stormName = (c) => ['Open water', 'Low Deck', 'Raised Deck', 'Home platform', 'Abandoned platform'][S.stilt.k[c]];
function openDeckSheet(c) {
  R.selected = 0; R.selTile = -1; UI.selBot = 0;
  const k = S.stilt.k[c], o = stiltOwn(c), mine = o === ME && k < 3, foe = o < 0 || foes(o, ME);
  openSheet('deck', c + 1, `<div class="sheet-title"><div><h3>${stormName(c)}</h3><div class="owner">${o >= 0 ? `<span class="dot" style="background:${PLAYER_COLORS[o]}"></span> ${ownerLabel(o)}` : 'Nobody\'s'}</div></div></div>
    <p class="desc">${k === 1 ? 'Waves wash over it: robots are swept off and buildings damaged, unless a sea wall or a raised deck shields it.' : k === 2 ? 'It stays dry in a wave.' : k === 3 ? 'It stays dry in a wave, and it never falls.' : `Hold it with your robots to build on from it and take its salvage. It stays dry in a wave, and it never falls.`}</p>
    <div class="status" id="sh-status"></div><div id="sh-dyn"></div>
    <div class="actions">${mine ? `${k === 1 ? '<button class="btn" id="dk-high">Raise Deck</button><button class="btn" id="dk-wall">Sea Wall</button>' : ''}<button class="btn" id="dk-mend">Repair Legs</button>` : foe && k < 3 && k ? '<button class="btn" id="dk-legs">Shoot Legs</button>' : ''}</div><p class="hint" id="dk-hint"></p>`);
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on('dk-high', () => stormBuild('high', c, 0)); on('dk-mend', () => stormBuild('mend', c, 0)); on('dk-wall', () => startStormAim('wall', [])); on('dk-legs', () => stormLegsSend(stormGunsFor(c), c));
  refreshSheet();
}
/** What an enemy deck's panel sends: the selected ships and Mortar Pits, else Mortar Pits in reach, else every Destroyer and Pike of yours that is out. */
function stormGunsFor(c) {
  const sel = stormGuns(UI.sel); if (sel.length) return sel; const [x, y] = stiltMid(c), t = tIdx(x, y);
  const pits = S.buildings.filter((b) => !b.dead && b.built && b.owner === ME && BDEFS[b.type].mortar && !saltPitWhy(b, t)).map((b) => b.id);
  return pits.length ? pits : stormGuns(S.bots.filter((u) => !u.dead && u.owner === ME).map((u) => u.id));
}
function refreshDeckSheet(id) {
  const G = S.stilt, c = id - 1; if (!G || !G.k[c]) { closeSheet(); return; }
  const full = stiltLegs(c), q = stiltTilt(c), b = stiltJob(c), w = G.wv, row = (x, y) => `<div class="kv"><span>${x}</span><span>${y}</span></div>`, off = (n, v) => { if ($(n)) $(n).disabled = v; };
  const says = q ? `Falling in ${Math.max(1, Math.ceil(q[1] - S.time))} seconds. Repair its legs to save it.` : b ? `${stiltJobName(b)}: ${Math.round((b.progress || 0) * 100)}%` : ''; if ($('sh-status').textContent !== says) $('sh-status').textContent = says;
  const walls = [0, 1, 2, 3].filter((d) => G.wl[c] & (1 << d)).map((d) => STILT_FROM[d]);
  liveHtml($('sh-dyn'), (full ? row('Legs', `${Math.ceil(G.leg[c])} / ${full}`) : '') + (G.k[c] === 1 ? row('Sea walls', walls.length ? walls.join(', ') : 'None') + (w.said ? row('In this wave', stiltDry(c, w.dir) ? 'Dry' : 'Washed over') : '') : ''));
  const no = { high: $('dk-high') && stiltWhy(ME, c, STILT_JOB.HIGH), mend: $('dk-mend') && stiltWhy(ME, c, STILT_JOB.MEND), legs: $('dk-legs') && (stiltLegWhy(ME, c) || (stormGunsFor(c).length ? '' : 'You need a Destroyer, a Pike or a Mortar Pit in reach.')) };
  off('dk-high', !!no.high); off('dk-mend', !!no.mend); off('dk-legs', !!no.legs);
  const h = no.legs || ($('dk-high') ? `Raising it costs ${costText(stiltPrice(c, STILT_JOB.HIGH))}. A sea wall costs ${costText(STILT.wall.cost)}.` : ''); if ($('dk-hint').textContent !== h) $('dk-hint').textContent = h;
}

/** What the pointer rests on, for the hover text: [key, name, a few words], or null. */
function stormTip(i, j) {
  const G = S.stilt, t = tIdx(i, j), c = stiltCell(t), k = G.k[c], b = stiltJob(c);
  if (!k) { if (G.bed[t]) { const r = { ore: 'Ore', crystal: 'Crystal', stone: 'Stone', oil: 'Oil' }[stormRes(G.bed[t][0])]; return ['bed' + t, `${r} under the water`, 'Build a deck over it to mine it']; } return b ? null : ['sea', 'Open water', stiltWhy(ME, c, STILT_JOB.LOW) ? 'Ships can cross it' : 'You can build a deck here']; }
  const q = stiltTilt(c), full = stiltLegs(c), o = stiltOwn(c), who = o === ME || o < 0 ? '' : foes(o, ME) ? 'Enemy ' : 'Ally\'s ', nm = stormName(c);
  return ['deck' + c, who ? who + nm.toLowerCase() : nm, q ? `Falling in ${Math.max(1, Math.ceil(q[1] - S.time))} seconds` : (k === 1 ? (stiltDry(c) ? 'Dry in this wave' : 'Waves wash over it') : 'Stays dry in a wave') + (full && G.leg[c] < full ? `. Legs ${Math.ceil(G.leg[c])} of ${full}` : '')];
}

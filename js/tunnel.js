'use strict';
/*
 * Terrafall — the Tunneler and its tunnels: the interface and the drawing. The rules are in js/sim.js (the TUNNEL block:
 * orderBore, boreStep, tunRide, tunCaveIn, tunHear, tunLayOrder...) and the numbers in TUNNEL (js/defs.js).
 *
 *  - The Tunneler's panel: Bore (B) and Stop, what it's doing (tunBotButtons, tunBotBind, tunActivity).
 *  - Planning a Bore (the mode 'bore', the Underground view on while it lasts): click the entrance, then each bend, the
 *    last click the exit; each run between two clicks is a straight line (diagonals too). Backspace or right-click
 *    takes the last point back; the banner's Bore sends it (ORDERS.bore). Clicking one of your portals first, on a
 *    tunnel not finished or caved in, sends it to go on with that one.
 *  - With caves under the map (js/caves.js) it is planned on either level, the same way: an exit on hollow ground you know
 *    of goes down into the cave, any other comes up on the surface (boreEnd), and the banner says which. Survey (V), on
 *    the Tunneler's panel, finds the hollow ground.
 *    There a tunnel is dug as floor (T.wk, js/caves.js): it is drawn with the caves, a click on it opens its own panel (openTunSheet), and it
 *    comes in two sizes (boreSize: Normal, or Extra large, two tiles wide).
 *  - A portal's panel: the tunnel's state, Lay road and Lay rail inside (ORDERS.tunLay; ORDERS.tunRun for one dug as floor).
 *  - The normal view (tunMarks, over the ground): a faint dashed line along each of your tunnels (fainter where it is
 *    still to be cut), small dots for your robots inside, the Tunneler's face; the marks of drilling you heard. Enemy
 *    tunnels are not drawn, only their portals (buildings) and spoil heaps.
 *  - The Underground view (U, or UNDER by the minimap: tunUnderView, over everything standing): the surface faded to a
 *    third and grey, building outlines kept; your tunnels bright with their road or rail, the traffic in them, the
 *    Tunneler's glowing face, the portals outlined; and the Bore being planned.
 *  - The art (ART_GUIDE, the Tunneler; renderer/b/tunneler.js `v=a`, portal.js, spoil.js): the Tunneler's four cutter
 *    frames for each team, the portal facing each way for each team and sealed, the spoil heap fresh and grown. Drawn in
 *    code the same way while the art isn't loaded.
 * Looks and orders only: nothing here changes the simulation.
 */

const TUN_COL = { lamp: '#ff9a3c', face: '#ffb347', bore: '#d9d4c8', road: '#8d939b', rail: '#5d4a3a', sleeper: '#3a2f27', line: '#ffd36b' };

/* ------------------------------------------------------------------ the Underground view */

/** Is the Underground view on (U, or the UNDER tag by the minimap; on by itself while a Bore is planned)? */
function tunView() { return !!(R.under || R.mode === 'bore'); }
/** Turn the Underground view on or off (U; no argument: the other way). */
function tunToggleView(on) {
  if (S && S.ug) { R.under = false; ugFlip(on); tunTag(); return; } // (a map with caves: the one switch between the levels)
  R.under = on === undefined ? !R.under : !!on;
  tunTag();
  if (typeof sfx === 'function') sfx('click');
}
/** The UNDER tag by the minimap: shown once you have a Tunneler or a tunnel; lit while the view is on. */
function tunTag() {
  const el = typeof document !== 'undefined' && document.getElementById('mm-under');
  if (!el) return;
  const mine = !!S && !!S.players && ((S.tunnels && S.tunnels.some((T) => T.o === ME)) || S.bots.some((u) => !u.dead && u.owner === ME && BOTS[u.type].tunneler));
  if (ugTag(el)) return;
  el.hidden = !(typeof UI !== 'undefined' && UI.inGame && (mine || R.under));
  el.classList.toggle('on', tunView());
  el.setAttribute('aria-pressed', tunView() ? 'true' : 'false');
  if (!el.onclick) el.onclick = (e) => { e.stopPropagation(); if (typeof ucxTagTap !== 'function' || !ucxTagTap(e)) tunToggleView(); }; // (three parts once you know the deep cavern: js/deep-ui.js)
}
if (typeof document !== 'undefined' && typeof setInterval === 'function') setInterval(() => { if (typeof S !== 'undefined' && S) tunTag(); }, 1000);

/* ------------------------------------------------------------------ the Tunneler's panel */

/** What the Tunneler is doing, for its panel's status line. */
function tunActivity(u) {
  const t = u.task;
  if (u.tnF) return u.bStat || 'Cutting at the face';
  if (typeof ucxDigging === 'function' && ucxDigging(u)) return u.bStat || `Digging down: ${ucDigOf(u.owner).pct}%`; // (to the deep cavern: js/deep-ui.js)
  if (t && t.type === 'bore') return t.ph === 1 ? 'Putting up the entrance portal' : 'Driving to the tunnel\'s entrance';
  if (u.tnI) return 'Driving through a tunnel';
  if (t && t.type === 'park') return 'Driving where you sent it';
  if (t && t.type === 'survey') return u.bStat || 'Surveying';
  return `Waiting: Bore (B)${S.ug ? ', Survey (V)' : ''}, or right-click ground to drive it`;
}
/** The Tunneler's buttons on its panel (yours). */
function tunBotButtons(u) {
  const T = u.tnF ? tunById(u.tnF) : null;
  const dug = T ? `<div class="kv"><span>Tunnel</span><span>${Math.min(T.d, T.p.length) - 1} of ${T.p.length - 1} tiles cut</span></div>` : '';
  const N = !u.tnF && !u.tnI ? tunNearest(ME, u) : null;
  return `${S.ug ? '<div id="sh-uc"></div>' : ''}<div class="section-label">Bore</div>${S.ug ? '<div id="sh-linkinfo"></div>' : ''}${dug}<div class="actions"><button class="btn primary" id="sh-bore">Bore</button><button class="btn" id="sh-bstop" hidden>Pause</button><button class="btn" id="sh-bcancel" hidden>Cancel dig</button>${brockBreachBtn()}<button class="btn" id="sh-bback"${N && !N.T.wk ? '' : ' hidden'} title="Drive back through the tunnel beside it, to stand by its other portal">Back through tunnel</button>${S.ug ? `<button class="btn" id="sh-survey"${u.tnF || u.tnI || (u.task && u.task.type === 'survey') ? ' disabled' : ''} title="Look for hollow ground: takes ${UG.survey} s where it stands, reaches ${ugReach()} tiles around it">Survey</button>` : ''}<button class="btn ghost" id="sh-bview">Underground view<kbd>U</kbd></button></div><div id="sh-digs"></div>
    <p class="hint"><b>Bore</b>: click the entrance (open ground of yours or no one's), then each bend, the last click the exit; <b>Enter</b> sends it. It digs ${S.brock ? `${BROCK.dig} s a tile, ` : `${TUNNEL.soil} s a tile through soil, ${TUNNEL.rock} s through rock or under water, `}${TUNNEL.fuel} Fuel a tile. <b>Pause</b> brings it up and keeps the shaft: <b>Resume</b> goes on with it. <b>Cancel dig</b> ${S.ug ? 'stops it and leaves what is dug open. Only a Grader\'s <b>Cave in</b> fills it' : 'collapses the shaft and removes its entrance'}. <b>Right-click</b> ground (with its panel open, or after clicking it to select it) to drive it there, through your tunnels if needed. After it breaks through on enemy land, it drives back to the entrance by itself.</p>${S.ug ? `<p class="hint"><b>Survey</b>: it stands still for ${UG.survey} s and finds hollow ground within ${ugReach()} tiles. Only you see it, as a rough patch. End a Bore on the patch to break into the cave. It works from inside a cave too, and there it also finds what is under that cave.</p>` : ''}`;
}
/** They follow what it does while the panel is open. */
function tunBotSync(u) {
  const s = $('sh-bstop'), v = $('sh-survey');
  const linked = !!S.ug && typeof linkBotInfo === 'function' && linkBotInfo(u);
  const deep = !!S.ug && typeof ucPanel === 'function' && ucPanel(u); // (the dig down to the deep cavern: js/deep-ui.js)
  const bore = !linked && !deep && u.task && u.task.type === 'bore', c = $('sh-bcancel'), T = bore && u.task.tn ? tunById(u.task.tn) : null; // (at work on a rail link: its row there has Pause and Call off)
  if (s) { s.hidden = !bore; const l = T && (T.d > 1 || tunPortal(T.a)) ? 'Pause' : 'Cancel'; if (s.textContent !== l) s.textContent = l; } // (nothing is dug yet: there is nothing to keep)
  if (c) { c.hidden = !T || T.op || !(T.d > 1 || tunPortal(T.a)); const l = T && tunArmed(T.id) ? 'Sure?' : 'Cancel dig'; if (c.textContent !== l) c.textContent = l; }
  if (S.brock) brockBreachSync(u, !!T && !T.op);
  const el = $('sh-digs');
  if (el && liveHtml(el, tunDigs(u))) tunDigsBind(el);
  if (v) v.disabled = !!(u.tnF || u.tnI || deep || (u.task && u.task.type === 'survey'));
}
/** Bind those buttons (openBotSheet). */
function tunBotBind(u) {
  const b = $('sh-bore'), s = $('sh-bstop'), v = $('sh-bview');
  if (b) b.onclick = () => boreStart(getE(u.id));
  if (s) s.onclick = () => {
    const v = getE(u.id), T = v && v.task && v.task.tn ? tunById(v.task.tn) : null, keep = T && (T.d > 1 || tunPortal(T.a));
    act('boreStop', [u.id], (r) => { sfx(r ? 'order' : 'error'); if (r) toast(keep ? 'Dig paused. Press Resume on the Tunneler or on the portal to go on.' : 'Dig canceled.', 'info'); refreshSheet(); });
  };
  const x = $('sh-bcancel');
  if (x) x.onclick = () => { const v = getE(u.id); if (v && v.task && v.task.tn) tunDrop(v.task.tn); };
  if (S.brock) brockBreachBind(u);
  const sv = $('sh-survey');
  if (sv) sv.onclick = () => act('survey', [u.id], (r) => {
    if (r && r.why) { sfx('error'); toast(r.why, 'warn'); return; }
    sfx('order'); toast(`Surveying: ${UG.survey} s, standing still. Any order cancels it.`, 'info'); refreshSheet();
  });
  const k = $('sh-bback');
  if (k) k.onclick = () => act('tunBack', [u.id], (r) => {
    if (r && r.why) { sfx('error'); toast(r.why, 'warn'); return; }
    sfx('order'); toast('The Tunneler drives back through the tunnel.', 'info'); refreshSheet();
  });
  if (v) v.onclick = () => tunToggleView();
}

/** Was the button that collapses tunnel `id` pressed once, a moment ago (it asks once more)? */
function tunArmed(id) { return UI.tunArm === id && performance.now() - UI.tunArmAt <= 4000; }
/** Cancel dig `id`: what is dug stays open. Where robots can't walk in tunnels (no caves), the tunnel collapses for good: asked once more first. */
function tunDrop(id) {
  const T = tunById(id);
  if (!T) return;
  if (T.wk) {
    const b = UI.sheetKind === 'building' ? getE(UI.sheetFor) : null, dug = T.d > 1;
    act('tunCancel', [id], (r) => {
      if (r && r.why) { sfx('error'); toast(r.why, 'warn'); } else { sfx('order'); toast(dug ? 'Dig canceled. The tunnel stays open. A Grader can fill it: Cave in.' : 'Dig canceled.', 'info'); }
      if (b && b.dead) closeSheet(); else refreshSheet();
    });
    return;
  }
  if (!tunArmed(id)) { UI.tunArm = id; UI.tunArmAt = performance.now(); sfx('click'); refreshSheet(); setTimeout(() => { if (UI.sheetKind) refreshSheet(); }, 4050); return; }
  UI.tunArm = 0;
  const half = !T.op, on = UI.sheetKind === 'building' ? getE(UI.sheetFor) : null;
  act('tunCancel', [id], (r) => {
    if (r && r.why) { sfx('error'); toast(r.why, 'warn'); refreshSheet(); return; }
    sfx('collapse'); toast(half ? 'Dig canceled. The shaft collapsed.' : 'The tunnel collapsed.', 'info');
    if (on && on.dead) closeSheet(); else refreshSheet();
  });
}
/** A Grader is sent to cave in your own tunnel T: at the tile clicked, or the first along it that one can get to. */
function tunFill(id) {
  const T = tunById(id); if (!T) return;
  const at = UI.sheetKind === 'tunnel' && UI.tunTile >= 0 ? [UI.tunTile] : []; for (let k = 1; k <= wkTop(T); k++) if (!wkCaved(T, k)) at.push(wkFloor(T, k));
  const t = at.find((q) => !tfJob(ME, 'cave', q).why);
  if (t === undefined) { sfx('error'); toast(at.length ? tfJob(ME, 'cave', at[0]).why : 'It is caved in already.', 'warn'); return; }
  act('terraform', ['cave', [t], 0], (r) => { const ok = r && r.placed; sfx(ok ? 'order' : 'error'); toast(ok ? (r.graders ? `A Grader goes to fill it, ${CAVE.len} tiles each way.` : 'Planned. You have no Grader: build one at a Bot Foundry.') : (r && r.why) || 'Not there.', ok && r.graders ? 'info' : 'warn'); refreshSheet(); });
}
/** Send a Tunneler (u, or the nearest free one that can get there) on with tunnel `id`. */
function tunResume(id, u) {
  const T = tunById(id), no = (t) => { sfx('error'); toast(t, 'warn'); };
  if (!T) return;
  if (T.wk) { tunResumeWk(T, u, no); return; }
  const ends = [T.p[0], T.p[T.p.length - 1]].filter((t) => boreResumable(ME, t));
  if (!ends.length) { no('Its entrance is lost. Build a Tunnel Portal there first (Build, Move).'); return; }
  if (S.ug && T.op) { const F = u && ends.some((t) => S.zone[t] === botZone(u)); if (u && !F) { no('This Tunneler can\'t drive to it.'); return; } }
  let best = null;
  for (const v of u ? [u] : S.bots) {
    if (v.dead || v.owner !== ME || !BOTS[v.type].tunneler || v.tnF || v.tnI || (v.task && v.task.type !== 'park')) continue;
    for (const t of ends) { const d = ugD(v.x, v.y, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); if (S.zone[t] === botZone(v) && (!best || d < best.d)) best = { v, t, d }; }
  }
  if (!best) { no(u ? 'This Tunneler can\'t drive to it.' : 'You have no free Tunneler that can drive to it.'); return; }
  act('bore', [best.v.id, [best.t]], (r) => { if (r && r.why) { no(r.why); return; } sfx('order'); toast('The Tunneler goes on with that tunnel.', 'info'); refreshSheet(); });
}
/** The same for a tunnel dug as floor (js/caves.js): a Tunneler can go to it from above or from inside. */
function tunResumeWk(T, u, no) {
  const t = [T.p[0], T.p[T.p.length - 1]].find((q) => boreResumable(ME, q)), r = t === undefined ? null : boreResumable(ME, t);
  if (!r) { no('A Tunneler is at it already.'); return; }
  let best = null;
  for (const v of u ? [u] : S.bots) {
    if (v.dead || v.owner !== ME || !BOTS[v.type].tunneler || v.tnF || v.tnI || (v.task && v.task.type !== 'park') || typeof wkSend(v, r) === 'string') continue;
    const d = ugD(v.x, v.y, (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); if (!best || d < best.d) best = { v, d };
  }
  if (!best) { no(u ? 'This Tunneler can\'t drive to it.' : 'You have no free Tunneler that can drive to it.'); return; }
  act('bore', [best.v.id, [t]], (q) => { if (q && q.why) { no(q.why); return; } sfx('order'); toast('The Tunneler goes on with that tunnel.', 'info'); refreshSheet(); });
}
/** How tunnel T of yours stands, in a few words. */
function tunSays(T) {
  const cut = `${Math.min(T.d, T.p.length) - 1} of ${T.p.length - 1} tiles`;
  return !T.op ? (!tunPaused(T) ? `Digging: ${cut}` : (T.wk ? !tunLost(T).length : tunEnd(T, 0)) ? `Paused: ${cut}` : `Paused: ${cut}. Its entrance is lost`) : T.cv && T.cv.length ? 'Caved in' : tunOpen(T) ? 'Open' : 'Closed: a portal is lost';
}
/** On the Tunneler's panel: your paused digs and shut tunnels, each with Go, Resume and Cancel. */
function tunDigs(u) {
  const busy = u.tnF || u.tnI || (u.task && u.task.type !== 'park'), l = tunShutOf(ME).filter((T) => !(S.hubs || []).some((H) => H.o === ME && H.tn === T.id));
  if (!l.length) return '';
  l.sort((a, b) => ugD(u.x, u.y, a.p[0] % S.W, (a.p[0] / S.W) | 0) - ugD(u.x, u.y, b.p[0] % S.W, (b.p[0] / S.W) | 0) || a.id - b.id);
  return `<div class="section-label">Paused digs and closed tunnels</div>${l.slice(0, 6).map((T) => `<div class="tun-dig"><span>${tunSays(T)}</span><button class="btn small" data-tungo="${T.id}">Go</button>${busy ? '' : `<button class="btn small" data-tunon="${T.id}">Resume</button>`}${T.wk && T.op ? '' : `<button class="btn small" data-tunoff="${T.id}">${tunArmed(T.id) ? 'Sure?' : T.op ? 'Collapse' : 'Cancel'}</button>`}</div>`).join('')}${l.length > 6 ? `<p class="hint">and ${l.length - 6} more</p>` : ''}`;
}
/** Bind those rows (and the same buttons on a portal's panel). */
function tunDigsBind(el) {
  const each = (k, f) => { for (const b of el.querySelectorAll(`[data-${k}]`)) b.onclick = () => f(+b.dataset[k]); };
  each('tungo', (id) => { const T = tunById(id); if (T) { sfx('click'); centerOn(...(S.ug ? linkXY(T.p[0], ugOn()) : [(T.p[0] % S.W) + 0.5, ((T.p[0] / S.W) | 0) + 0.5])); } });
  each('tunon', (id) => tunResume(id, UI.sheetKind === 'bot' ? getE(UI.sheetFor) : null));
  each('tunoff', (id) => tunDrop(id));
  each('tunfill', (id) => tunFill(id));
}

/* ------------------------------------------------------------------ planning a Bore (the mode 'bore') */

/** Start planning Tunneler u's Bore: click the entrance, the bends, the exit. */
function boreStart(u) {
  if (!u || u.dead || u.owner !== ME) return;
  if (u.tnF) { sfx('error'); toast('It is underground cutting a tunnel: Pause it first.', 'warn'); return; }
  sfx('click');
  closeSheet();
  setMode('bore');
  UI.bore = { u: u.id, pts: [], hover: -1, wide: 0 };
  boreBanner();
}
/** The tiles of a straight run from tile a to tile b, a tile at a time, diagonals too (a itself left out). */
function boreLine(a, b) {
  const W = S.W, out = [];
  let x = a % W, y = (a / W) | 0;
  const x1 = b % W, y1 = (b / W) | 0, dx = Math.abs(x1 - x), dy = Math.abs(y1 - y), sx = Math.sign(x1 - x), sy = Math.sign(y1 - y), n = Math.max(dx, dy);
  for (let k = 1; k <= n; k++) {
    const nx = (a % W) + Math.round((sx * dx * k) / n), ny = ((a / W) | 0) + Math.round((sy * dy * k) / n);
    if (nx === x && ny === y) continue;
    x = nx; y = ny;
    out.push(tIdx(x, y));
  }
  return out;
}
/**
 * The route of the Bore being planned: the clicked points joined by straight runs, and on to `extra` (a tile, or -1). It
 * runs in the plan (surface tiles), but for its ends, which may be down in a cave (boreEntry, boreEnd).
 */
function boreRoute(F, extra) {
  const pts = extra >= 0 && F.pts.length && ugFold(F.pts[F.pts.length - 1]) !== ugFold(extra) ? F.pts.concat([extra]) : F.pts, out = pts.length ? [boreEntry(pts[0])] : [];
  for (let k = 1; k < pts.length; k++) for (const t of boreLine(ugFold(pts[k - 1]), ugFold(pts[k]))) out.push(t);
  if (S.ug && out.length > 1) { const e = pts[pts.length - 1]; out[out.length - 1] = boreInside(e) ? e : boreEnd(out[out.length - 1], out[0]); }
  return out;
}
/** The tile an entrance clicked at t goes on: the floor of a cave you know, clicked in the view below, else the surface over it. */
function boreEntry(t) { const c = S.ug && ugCaveAt(t); return boreInside(t) || (c && ugKnows(ME, c) >= 2 && S.terrain[t] !== T_ROCK) ? t : ugFold(t); }
/** Is tile t the floor of a dug tunnel you know (js/caves.js)? A Bore can start or end there, clicked in the view below. */
function boreInside(t) { return wkOn(t) && ugKnownAt(t % S.W, (t / S.W) | 0); }
/** Where an exit at surface tile f goes, from entrance `from`: down into the cave there, if you know of one (or its rough patch) and it isn't the one it starts in; else up. */
function boreEnd(f, from) {
  const d = f + S.ug.k * S.W, c = ugCaveAt(d);
  if (c && ugKnows(ME, c) >= 2) return ugCaveAt(from) === c ? f : d;
  return ugBoreWhy(ME, d) === '' ? d : f;
}
/** A click while planning a Bore: the entrance, a bend, or (on a portal of yours, first) a tunnel to go on with. */
function boreTap(i, j) {
  const F = UI.bore, u = F && getE(F.u);
  if (!u || u.dead) { setMode('normal'); return; }
  if (!inMap(i, j)) return;
  if (S.uc && ucRow(j)) { sfx('error'); toast('Too deep for a Bore: dig down from a cave.', 'warn'); return; } // (the great cavern: js/deep.js)
  const t = tIdx(i, j), on = F.pts.length ? -1 : boreResumable(ME, t) ? t : boreResumable(ME, ugFold(t)) ? ugFold(t) : -1; // (a portal above, clicked through the rock)
  if (on >= 0) {
    act('bore', [u.id, [on]], (r) => {
      if (r && r.why) { sfx('error'); toast(r.why, 'warn'); return; }
      sfx('order'); toast('The Tunneler goes on with that tunnel.', 'info'); setMode('normal');
    });
    return;
  }
  if (F.pts.length && ugFold(F.pts[F.pts.length - 1]) === ugFold(t)) { boreConfirm(); return; } // (the last point clicked again: send it)
  F.pts.push(t);
  sfx('click');
  boreBanner();
}
/** Backspace or right-click while planning: the last point taken back (none left: the planning ends). */
function boreUndo() {
  const F = UI.bore;
  if (!F) return;
  if (!F.pts.length) { setMode('normal'); return; }
  F.pts.pop(); sfx('click'); boreBanner();
}
/** The pointer over the map while planning: the run to it, previewed. */
function boreHover(i, j) { if (UI.bore) UI.bore.hover = inMap(i, j) && !(S.uc && ucRow(j)) ? tIdx(i, j) : -1; }
/** How long route `list` takes to dig, and its Fuel: { secs, fuel }. */
function boreCost(list, wide) {
  let s = 0;
  for (let k = 1; k < list.length; k++) s += tunDigTime(list[k]);
  return { secs: s * (wide ? TUNNEL.wideTime : 1), fuel: Math.max(0, list.length - 1) * TUNNEL.fuel * (wide ? TUNNEL.wideFuel : 1) };
}
/** The banner while planning a Bore: what it is, how long, the Fuel, why not. */
function boreBanner() {
  const F = UI.bore, u = F && getE(F.u);
  if (!u) { setMode('normal'); return; }
  const list = boreRoute(F, -1), n = list.length, why = n >= 2 ? boreWhy(ME, u, list, F.wide) : '';
  const c = boreCost(list, F.wide);
  const deep = S.ug && n >= 3 && ugRow((list[n - 1] / S.W) | 0), k = deep ? ugCaveAt(list[n - 1]) : null;
  const sum = !n ? 'Click the <b>entrance</b>: open ground of yours or no one\'s (or one of your portals, to go on with that tunnel).'
    : n < 3 ? `Now click each <b>bend</b>, the last click the <b>exit</b> (open ground, anyone\'s${S.ug ? '; on hollow ground it goes down into the cave' : ''}).`
      : `<b>${n - 2}</b> tile${n === 3 ? '' : 's'} underground · about <b>${fmtClock(c.secs)}</b> to cut · <b>${c.fuel}</b> Fuel${!S.ug ? '' : ` · its exit: <b>${!deep ? 'up on the surface' : boreInside(list[n - 1]) ? 'in that tunnel' : k && ugKnows(ME, k) >= 2 ? 'down in the cave' : 'down in the hollow ground, where it finds the floor'}</b>`}`;
  showBanner(`<div class="tf-how"><b>Bore a tunnel</b>: straight runs between your clicks, under anything but a chasm or lava. <kbd>Backspace</kbd> or right-click takes a point back.</div>${S.ug ? boreSizeSeg(F) : ''}<div class="tf-sum">${sum}${why ? ` <span class="err">${why}</span>` : ''}</div>`, 'Bore', 'Cancel');
  for (const b of $('banner-text').querySelectorAll('#bore-size button')) b.onclick = (e) => { e.stopPropagation(); boreSize(b.dataset.v === '1' ? 1 : 0); };
  $('banner-ok').disabled = n < 3 || !!why;
  if (typeof bannerMissionHint === 'function') bannerMissionHint();
}
/** The banner's choice of size, on a map with caves: Normal, or Extra large (X). */
function boreSizeSeg(F) {
  return `<div class="bore-size"><span class="keep-all">Size <span class="seg" id="bore-size"><button data-v="0" class="${F.wide ? '' : 'on'}">Normal</button><button data-v="1" class="${F.wide ? 'on' : ''}">Extra large<kbd>X</kbd></button></span></span> <span class="hint">${F.wide ? `Two tiles wide: road and track fit side by side, and an Ironback fits through. So does a Harrow. ${TUNNEL.wideFuel}x the Fuel, ${TUNNEL.wideTime}x the time.` : 'One tile wide. An Ironback and a Harrow don\'t fit.'}</span></div>`;
}
/** Plan it that size (no argument: the other one). */
function boreSize(on) {
  const F = UI.bore;
  if (!F || !S.ug) return;
  F.wide = on === undefined ? (F.wide ? 0 : 1) : on;
  sfx('click'); boreBanner();
}
/** The banner's Bore (or Enter): the route goes to the Tunneler. */
function boreConfirm() {
  const F = UI.bore;
  if (!F) return;
  const list = boreRoute(F, -1);
  if (list.length < 3) { sfx('error'); return; }
  act('bore', F.wide ? [F.u, list, 1] : [F.u, list], (r) => {
    if (r && r.why) { sfx('error'); toast(r.why, 'warn'); return; }
    const c = boreCost(list, F.wide), deep = S.ug && ugRow((list[list.length - 1] / S.W) | 0);
    sfx('place'); if (typeof haptic === 'function') haptic('order');
    toast(`Bore ordered: ${list.length - 2} tiles underground, about ${fmtClock(c.secs)} to cut and ${c.fuel} Fuel. Only you can see it; anyone near it hears the drilling.${S.ug ? ' The tunnel is open floor once dug: build road and track in it from Paths.' : ''}${deep ? ' It opens the cave. Anyone who finds the way in can use it, so guard it.' : ''}`, 'info');
    setMode('normal');
  });
}

/* ------------------------------------------------------------------ a portal's panel */

/** A portal's lines on its panel: its tunnel's length and state, and (yours) Lay road and Lay rail. */
function tunPanel(b, mine) {
  const T = tunById(b.tun), out = [];
  if (T && !mine && foes(b.owner, ME) && !watchingOnly()) return tunFoePanel(b);
  if (!T || !mine) return out;
  if (T.wk) return tunWkPanel(T);
  const n = tunIn(T);
  const state = !T.op ? tunSays(T) : T.cv && T.cv.length ? 'Caved in: shut until a Tunneler bores it out' : tunOpen(T) ? 'Open' : 'Sealed: a portal is lost (build a Tunnel Portal on that end)';
  out.push(`<div class="kv"><span>Tunnel</span><span>${n} tile${n === 1 ? '' : 's'} underground</span></div>`);
  out.push(`<div class="kv"><span>State</span><span>${state}</span></div>`);
  out.push(`<div class="kv"><span>Inside</span><span>${tunRoad(T) ? 'Road' : T.rd ? `Road, ${T.rd} of ${n} tiles` : 'Bare'}${tunRail(T) ? ', track' : T.rl ? `, track ${T.rl} of ${n} tiles` : ''}</span></div>`);
  if (T.lay) out.push(`<div class="kv"><span>Laying ${T.lay === 'rail' ? 'track' : 'road'}</span><span>${T.lay === 'rail' ? T.rl : T.rd} of ${n} tiles · ${tunLayState(T)}</span></div>`);
  const link = (S.hubs || []).some((H) => H.o === ME && H.tn === T.id), rest = T.op ? !tunOpen(T) : tunPaused(T);
  if (!link) out.push(`<div class="actions">${rest && (tunEnd(T, 0) || tunEnd(T, 1)) ? `<button class="btn primary" data-tunon="${T.id}">Resume</button>` : ''}<button class="btn" data-tunoff="${T.id}">${tunArmed(T.id) ? 'Sure?' : T.op ? 'Collapse tunnel' : 'Cancel dig'}</button></div>`);
  if (T.op) {
    const why = (k) => ((k === 'road' ? tunRoad(T) : tunRail(T)) ? 'done' : T.lay === k ? 'being laid' : T.lay ? `${costText(tunLayCost(T, k))}, once the ${T.lay} is in` : costText(tunLayCost(T, k)));
    const lbl = (k) => (k === 'road' ? tunRoad(T) : tunRail(T)) || T.lay ? '' : ` <small>${costText(tunLayCost(T, k))}</small>`;
    out.push(`<div class="actions"><button class="btn" id="sh-tlroad"${T.lay || tunRoad(T) ? ' disabled' : ''}>Lay road${lbl('road')}</button><button class="btn" id="sh-tlrail"${T.lay || tunRail(T) ? ' disabled' : ''}>Lay rail${lbl('rail')}</button></div>`);
    out.push(`<p class="hint">Road (${why('road')}): Haulers and trucks drive through. Rail (${why('rail')}): with track up to both portals, trains run through. Paid now; a Worker comes to a portal and lays it, ${TUNNEL.lay} s a tile (the Underground view, U, shows it going in).</p>`);
  }
  return out;
}
/** A tunnel dug as floor (js/caves.js), on its portal's panel and on its own (openTunSheet): its state, what lies in it, and road or track all through. */
function tunWkPanel(T) {
  const kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, out = [], cut = Math.min(T.d, T.p.length) - 1, link = (S.hubs || []).some((H) => H.o === ME && H.tn === T.id);
  out.push(kv('Length', `${T.p.length - 1} tile${T.p.length === 2 ? '' : 's'}`), kv('Size', T.wide ? 'Extra large, two tiles wide' : 'Normal, one tile wide'));
  out.push(kv('State', !T.op ? tunSays(T) : T.cv && T.cv.length ? 'Caved in: Resume digs it out' : tunOpen(T) ? (T.st ? 'Open, a dead end' : 'Open') : 'Closed: a portal is lost. Resume puts it up again'));
  const lies = (kind) => { const l = kind === 'road' && T.wide ? wkLane(T) : wkLine(T), left = wkToLay(T, kind, true).length, plan = left - wkToLay(T, kind).length; return (kind === 'road' ? tunRoad(T) : tunRail(T)) ? 'all through' : left >= l.length && !plan ? 'none' : `${l.length - left} of ${l.length} tiles${plan ? `, ${plan} planned` : ''}`; };
  if (T.op) out.push(kv('Road', lies('road')), kv('Track', lies('rail')));
  const rest = T.op ? !tunOpen(T) : tunPaused(T);
  if (!link) out.push(`<div class="actions">${rest ? `<button class="btn primary" data-tunon="${T.id}">Resume</button>` : ''}${T.op ? `<button class="btn" data-tunfill="${T.id}">Collapse with a Grader</button>` : `<button class="btn" data-tunoff="${T.id}">Cancel dig</button>`}</div>`);
  if (T.op) {
    const btn = (id, k, name) => { const done = (k === 'road' ? tunRoad(T) : tunRail(T)) || !wkToLay(T, k).length; return `<button class="btn" id="${id}"${done || (T.cv && T.cv.length) ? ' disabled' : ''}>${name}${done ? '' : ` <small>${costText(tunLayCost(T, k))}</small>`}</button>`; };
    out.push(`<div class="actions">${btn('sh-tlroad', 'road', 'Lay road')}${btn('sh-tlrail', 'rail', 'Lay rail')}</div>`);
    out.push(`<p class="hint">These plan road or track from end to end. Or lay it yourself: open <b>Paths</b> and draw in the tunnel, like anywhere else. ${T.wide ? 'Road and track fit side by side.' : 'Track and road can share the tile.'} Workers lay it.</p>`);
  } else out.push('<p class="hint">Robots can already walk the part that is dug.</p>');
  return out;
}
/** A click on the floor of a dug tunnel (onMapTap, below ground): its panel. */
function openTunSheet(T, t) {
  R.selected = 0; R.selTile = -1; UI.selBot = 0; UI.tunTile = t;
  const mine = T.o === ME && !watchingOnly();
  openSheet('tunnel', T.id, `<div class="sheet-title"><div><h3>${T.wide ? 'Extra large tunnel' : 'Tunnel'}</h3><div class="sub">${mine ? 'Dug by your Tunneler' : T.o >= 0 ? `Dug by ${playerName(T.o)}` : 'No one\'s'}</div></div></div><div id="sh-tun"></div>`);
  refreshSheet();
}
function refreshTunSheet() {
  const T = tunById(UI.sheetFor), el = $('sh-tun');
  if (!T || !el) { closeSheet(); return; }
  const mine = T.o === ME && !watchingOnly();
  let h = mine ? tunWkPanel(T).join('') : `<div class="kv"><span>Size</span><span>${T.wide ? 'Extra large, two tiles wide' : 'Normal, one tile wide'}</span></div>${foes(T.o, ME) && !watchingOnly() ? `<div class="actions"><button class="btn primary" id="sh-tuncave">Collapse with a Grader</button></div><p class="hint">A Grader drives here and digs for ${CAVE.time} s. The tunnel falls in, and any ${playerName(T.o)} robot under it is lost.</p>` : ''}`;
  if (mine && UI.tunTile >= 0 && (S.road[UI.tunTile] || (S.rail && S.rail[UI.tunTile]))) h += '<p class="hint">Click the same spot again for its road or track.</p>';
  if (!liveHtml(el, h)) return;
  tunDigsBind(el); tunLayBind(T, null);
  const c = $('sh-tuncave');
  if (c) c.onclick = () => act('terraform', ['cave', [UI.tunTile], 0], (r) => { const ok = r && r.placed; sfx(ok ? 'order' : 'error'); toast(ok ? (r.graders ? 'A Grader goes to collapse it.' : 'Planned. You have no Grader: build one at a Bot Foundry.') : (r && r.why) || 'Not there.', ok && r.graders ? 'info' : 'warn'); refreshSheet(); });
}
/** On an enemy portal's panel: Collapse with a Grader, which plans a Cave in right beside it. */
function tunFoePanel(b) {
  const t = tunFoeSpot(b), there = S.buildings.some((q) => !q.dead && !q.built && q.owner === ME && q.tf && q.tf.k === 'cave' && Math.max(Math.abs(q.x - b.x), Math.abs(q.y - b.y)) <= 1);
  return [`<div class="actions"><button class="btn primary" id="sh-tuncave"${there || t < 0 ? ' disabled' : ''}>${there ? 'A Grader will collapse it' : 'Collapse with a Grader'}</button></div><p class="hint">${!there && t < 0 ? 'Not from here: no free ground beside it that a Grader may work on. Shoot the portal down instead.' : `A Grader digs beside the portal for ${CAVE.time} s. The portal comes down, the tunnel is shut and robots near it inside are lost.`}</p>`];
}
/** The tile beside enemy portal b where a Cave in can be planned (the nearest to your Command Base), or -1. */
function tunFoeSpot(b) {
  const L = getE(S.players[ME].lander) || b;
  let best = -1, bd = Infinity;
  for (let j = b.y - 1; j <= b.y + 1; j++) for (let i = b.x - 1; i <= b.x + 1; i++) {
    if (!inMap(i, j)) continue;
    const t = tIdx(i, j), d = ugD(i, j, L.x, L.y);
    if (d < bd && !tfJob(ME, 'cave', t).why) { bd = d; best = t; }
  }
  return best;
}
/** Who is laying tunnel T's road or rail, for its portal's panel: a Worker at it, on its way, or none yet (and why). */
function tunLayState(T) {
  const w = T.lw ? getE(T.lw) : null;
  if (w && !w.dead && w.task && w.task.type === 'tunlay' && w.task.tn === T.id) {
    const e = getE(w.task.at), at = e ? (e.end ? 'the exit' : 'the entrance') : 'a portal';
    return w.task.phase === 'work' ? `a Worker is laying it at ${at}` : `a Worker is on its way to ${at}`;
  }
  const ends = [tunEnd(T, 0), tunEnd(T, 1)].filter(Boolean);
  const workers = S.bots.filter((u) => !u.dead && u.owner === T.o && BOTS[u.type].build);
  if (!workers.some((u) => ends.some((e) => S.zone[tIdx(e.x, e.y)] === botZone(u)))) return '<span class="err">no Worker of yours can reach either portal</span>';
  return 'waiting for a free Worker (they take it like a building site)';
}
/** Bind a portal's buttons (buildingSheet, after it's drawn). */
function tunBind(b) {
  const box = $('sh-tun'), cave = $('sh-tuncave');
  if (box) tunDigsBind(box);
  if (cave) cave.onclick = () => {
    const t = tunFoeSpot(b);
    if (t < 0) { sfx('error'); return; }
    act('terraform', ['cave', [t], 0], (r) => { const ok = r && r.placed; sfx(ok ? 'order' : 'error'); toast(ok ? (r.graders ? 'A Grader goes to collapse it.' : 'Planned. You have no Grader: build one at a Bot Foundry.') : (r && r.why) || 'Not there.', ok && r.graders ? 'info' : 'warn'); refreshSheet(); });
  };
  tunLayBind(tunById(b.tun), b);
}
/** Bind Lay road and Lay rail for tunnel T (b: the portal whose panel it is, or null). */
function tunLayBind(T, b) {
  for (const [id, k] of T ? [['sh-tlroad', 'road'], ['sh-tlrail', 'rail']] : []) {
    const el = $(id);
    if (el) el.onclick = () => act(T.wk ? 'tunRun' : 'tunLay', [T.wk ? T.id : b.id, k], (r) => {
      if (r && r.why) { sfx('error'); toast(r.why, 'warn'); return; }
      const n = tunIn(T);
      if (T.wk) { sfx('order'); toast(`${k === 'road' ? 'Road' : 'Track'} planned all through the tunnel. Workers lay it.`, 'info'); refreshSheet(); return; }
      sfx('order'); toast(k === 'road' ? `Road paid for: a Worker comes to a portal and lays it through the tunnel, ${n} tiles at ${TUNNEL.lay} s a tile. Its panel shows how far it is.` : `Track paid for: a Worker comes to a portal and lays it through the tunnel, ${n} tiles at ${TUNNEL.lay} s a tile. Lay track up to both portals to join your line.`, 'info');
      refreshSheet();
    });
  }
}

/* ------------------------------------------------------------------ drawing */

/** The way tunnel T's portal at end k faces (its mouth): 's', 'n', 'e' or 'w', away from the bore. */
function tunFacing(T, k) {
  const a = k ? T.p[T.p.length - 1] : T.p[0], b = k ? T.p[T.p.length - 2] : T.p[1];
  const dx = (b % S.W) - (a % S.W), dy = ugFlat((b / S.W) | 0) - ugFlat((a / S.W) | 0); // (a cave's portal: its way in the plan)
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'w' : 'e';
  return dy > 0 ? 'n' : 's';
}
/** The screen point of tile t's centre. */
function tunPt(t, ox, oy, z) { return [ox + ((t % S.W) + 0.5) * z, oy + (tunRow((t / S.W) | 0) + 0.5) * z]; }
/** The row a tunnel's tile is drawn on in the view there is: a tunnel into a cave runs in the plan, whichever level is shown. */
function tunRow(y) { return !S.ug ? y : R.ug ? (y < S.H ? y + S.ug.k : y) : y >= S.H ? y - S.ug.k : y; }
/** Trace tunnel T's tiles from index a to b (inclusive) as one path on ctx. */
function tunTrace(ctx, T, a, b, ox, oy, z) {
  const o = T.wide ? z * 0.5 : 0; // (extra large: the middle of its two tiles)
  ctx.beginPath();
  for (let k = a; k <= b; k++) { const [x, y] = tunPt(T.p[k], ox, oy, z); if (k === a) ctx.moveTo(x + o, y + o); else ctx.lineTo(x + o, y + o); }
}
/** Is tunnel T's bounding box in view? */
function tunInView(T, v0, v1) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of T.p) { const i = t % S.W, j = tunRow((t / S.W) | 0); if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  return x1 >= v0.x - 2 && x0 <= v1.x + 2 && y1 >= v0.y - 2 && y0 <= v1.y + 2;
}
/** Where your robots and trains inside tunnel T are drawn: [x, y] in tiles, and the colour. */
function tunTraffic(T) {
  const out = []; let F = null;
  for (const u of S.bots) {
    if (u.dead || u.owner !== T.o) continue;
    if (T.wk) { if (!u.inside && u.y >= S.H && (F || (F = wkTiles(T))).has(tIdx(u.x | 0, u.y | 0))) out.push([u.x, tunRow(u.y | 0) + u.y % 1, BOTS[u.type].truck || BOTS[u.type].haul ? '#ffe9a6' : PLAYER_COLORS[u.owner]]); continue; } // (dug as floor: they are down there)
    if (u.tnI === T.id) { const p = tunPoint(T, tunRiderIdx(u)); out.push([p.x, tunRow(p.y), BOTS[u.type].truck || BOTS[u.type].haul ? '#ffe9a6' : PLAYER_COLORS[u.owner]]); }
    else if (u.tnR === T.id && u.path && u.pi > 0) {
      // (a train: as far along the tunnel as it is across the link's straight line)
      const a = u.path[u.pi - 1], b = u.path[u.pi], ax = (a % S.W) + 0.5, ay = ((a / S.W) | 0) + 0.5, bx = (b % S.W) + 0.5, by = ((b / S.W) | 0) + 0.5;
      const d = Math.max(0.01, Math.hypot(bx - ax, by - ay)), f = clamp(Math.hypot(u.x - ax, u.y - ay) / d, 0, 1);
      const p = tunPoint(T, tunIdxAt(T, f, T.p[0] === a ? 0 : 1));
      out.push([p.x, tunRow(p.y), '#ffffff', 1]);
    }
  }
  return out;
}
/** The Tunneler at work in tunnel T (yours), or null. */
function tunCutter(T) { const u = T.u ? getE(T.u) : null; return u && !u.dead && u.tnF === T.id && !T.wk ? u : null; } // (dug as floor: it is seen at its work, below)

/**
 * Over the graded ground in the normal view: a faint dashed line along each of your tunnels (fainter where still to be
 * cut, red where caved in), your robots inside as small dots moving along it, the Tunneler's face; the drilling you
 * heard (rings round the rough mark, for a while). Nothing of a rival's tunnels.
 */
function tunMarks(ctx, ox, oy, z, v0, v1) {
  if (tunView() || (typeof ugOn === 'function' && ugOn())) { tunDrills(ctx, ox, oy, z); return; } // (below ground: ugThrough draws them)
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const T of S.tunnels || []) {
    if (T.o !== ME || !tunInView(T, v0, v1)) continue;
    const cut = T.op ? T.p.length - 1 : Math.min(T.d, T.p.length) - 1;
    ctx.lineWidth = Math.max(1.2, z * 0.06);
    ctx.setLineDash([z * 0.22, z * 0.16]); ctx.lineDashOffset = 0;
    ctx.strokeStyle = 'rgba(240,236,226,0.55)';
    tunTrace(ctx, T, 0, cut, ox, oy, z); ctx.stroke();
    if (cut < T.p.length - 1) { ctx.strokeStyle = 'rgba(240,236,226,0.22)'; tunTrace(ctx, T, cut, T.p.length - 1, ox, oy, z); ctx.stroke(); }
    ctx.setLineDash([]);
    // road or track laid inside: solid from the entrance on, as far as it's laid (all through once done)
    const n = T.wk ? 1 : tunIn(T), all = (v) => (T.wk && v ? T.p.length : v);
    for (const [v, col, w] of [[all(T.rd), 'rgba(214,200,160,0.8)', 0.16], [all(T.rl), 'rgba(190,198,210,0.85)', 0.08]]) {
      if (!v) continue;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(2.5, z * (w + 0.06)); tunTrace(ctx, T, 0, Math.min(cut, v + (v >= n ? 1 : 0)), ox, oy, z); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, z * w); ctx.stroke();
    }
    // the Worker laying it: a pulsing mark where the lining has reached
    if (T.lay) {
      const v = T.lay === 'rail' ? T.rl : T.rd, t = T.p[Math.min(T.p.length - 1, v + 1)], [x, y] = tunPt(t, ox, oy, z), r = z * (0.14 + 0.04 * Math.sin((R.time || 0) * 5));
      ctx.fillStyle = 'rgba(255,214,120,0.9)'; ctx.beginPath(); ctx.arc(x, y, Math.max(2, r), 0, Math.PI * 2); ctx.fill();
    }
    for (const c of T.cv || []) { ctx.strokeStyle = 'rgba(255,90,90,0.75)'; ctx.lineWidth = Math.max(1.5, z * 0.08); tunTrace(ctx, T, Math.max(0, c[0] - 1), Math.min(T.p.length - 1, c[1] + 1), ox, oy, z); ctx.stroke(); }
    for (const [x, y, col] of tunTraffic(T)) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(ox + x * z, oy + y * z, Math.max(2.2, z * 0.11), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ox + x * z, oy + y * z, Math.max(1.5, z * 0.075), 0, Math.PI * 2); ctx.fill();
    }
    const c = tunCutter(T);
    if (c) {
      const r = z * (0.18 + 0.04 * Math.sin((R.time || 0) * 6));
      ctx.fillStyle = 'rgba(255,170,70,0.85)'; ctx.beginPath(); ctx.arc(ox + c.x * z, oy + c.y * z, Math.max(2, r), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  tunDrills(ctx, ox, oy, z);
}
/** The drilling you heard: rings spreading round the rough mark for a while, with a drill's glyph. */
function tunDrills(ctx, ox, oy, z) {
  if (!S.drills) return;
  ctx.save();
  for (const r of S.drills) {
    if (r.p !== ME) continue;
    const age = S.time - r.t;
    if (r.l) { if (age >= 0 && tunFoeShows(r)) tunFoeLine(ctx, r, age, ox, oy, z); continue; }
    if (age < 0 || age > 30) continue;
    const fade = 1 - age / 30, x = ox + r.x * z, y = oy + r.y * z;
    for (let k = 0; k < 3; k++) {
      const ph = ((R.time || 0) * 0.7 + k / 3) % 1, rr = z * (0.5 + ph * TUNNEL.fuzz * 1.2);
      ctx.strokeStyle = `rgba(255,170,70,${(1 - ph) * 0.75 * fade})`; ctx.lineWidth = Math.max(1.5, z * 0.06);
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = `rgba(255,214,150,${0.9 * fade})`; ctx.lineWidth = Math.max(1.5, z * 0.05);
    ctx.setLineDash([z * 0.12, z * 0.1]); ctx.beginPath(); ctx.arc(x, y, z * TUNNEL.fuzz, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}

/** Does enemy dig r (S.drills) still show: not faded, nor caved in or gone since? */
function tunFoeShows(r) { const T = tunById(r.tn); return S.time - r.t <= TUNNEL.markFor && !!T && !(T.cv && T.cv.length); }
/** An enemy dig you hear: its tiles heard so far as an orange line, and its face pulsing while it is at work (dim once it is quiet). */
function tunFoeLine(ctx, r, age, ox, oy, z) {
  const live = age <= TUNNEL.live, fade = live ? 1 : Math.max(0.25, 1 - (age - TUNNEL.live) / (TUNNEL.markFor - TUNNEL.live)), W = S.W;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  r.l.forEach((t, k) => { const [x, y] = tunPt(t, ox, oy, z), a = k ? r.l[k - 1] : -1; if (k && Math.max(Math.abs((t % W) - (a % W)), Math.abs(((t / W) | 0) - ((a / W) | 0))) <= 1) ctx.lineTo(x, y); else { ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y); } });
  ctx.strokeStyle = `rgba(20,8,0,${0.6 * fade})`; ctx.lineWidth = Math.max(5, z * 0.34); ctx.stroke();
  ctx.strokeStyle = `rgba(255,140,40,${0.95 * fade})`; ctx.lineWidth = Math.max(2.5, z * 0.18); ctx.stroke();
  const [x, y] = tunPt(r.l[r.l.length - 1], ox, oy, z);
  if (live) for (let k = 0; k < 2; k++) {
    const ph = ((R.time || 0) * 0.5 + k / 2) % 1;
    ctx.strokeStyle = `rgba(255,170,70,${(1 - ph) * 0.8})`; ctx.lineWidth = Math.max(1.5, z * 0.06);
    ctx.beginPath(); ctx.arc(x, y, Math.max(6, z * 0.35) + ph * z * 1.1, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = `rgba(20,8,0,${0.8 * fade})`; ctx.beginPath(); ctx.arc(x, y, Math.max(6, z * 0.32), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,170,70,${fade})`; ctx.beginPath(); ctx.arc(x, y, Math.max(4, z * 0.22), 0, Math.PI * 2); ctx.fill();
}
/** The words that go with tunMarks, over the buildings and robots: what Listening Posts hear, 'Enemy digging', and on the surface the caves' names. */
function tunWords(ctx, ox, oy, z, v0, v1) {
  if (S.brock) brockEars(ctx, ox, oy, z); // (js/blackrock-ui.js)
  if (S.ug && !R.ug) ugPatchNames(ctx, ox, oy, z, v0, v1); // (js/caves-ui.js)
  if (z >= 18) for (const r of S.drills || []) {
    if (r.p !== ME || !r.l || !tunFoeShows(r) || tunById(r.tn).op) continue;
    const age = S.time - r.t, live = age <= TUNNEL.live, fade = live ? 1 : Math.max(0.25, 1 - (age - TUNNEL.live) / (TUNNEL.markFor - TUNNEL.live)), [x, y] = tunPt(r.l[r.l.length - 1], ox, oy, z);
    if (age < 0) continue;
    ctx.save(); // (broken through: its portal says it)
    ctx.font = `700 ${Math.max(11, Math.min(15, z * 0.3))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.lineWidth = 3;
    const s = live ? 'Enemy digging' : 'Enemy dig, quiet now', ty = y - Math.max(9, z * 0.45);
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(s, x, ty); ctx.fillStyle = `rgba(255,205,140,${fade})`; ctx.fillText(s, x, ty);
    ctx.restore();
  }
}
/** Enemy digs you hear on the minimap: an orange dot each, blinking while at work. */
function tunMini(ctx, sx, sy) {
  for (const r of S.drills || []) {
    if (r.p !== ME || !r.l || !tunFoeShows(r)) continue;
    if (S.time - r.t <= TUNNEL.live && Math.sin((R.time || 0) * 5) < -0.5) continue;
    ctx.fillStyle = '#1a0a00'; ctx.fillRect(r.x * sx - 3.5, r.y * sy - 3.5, 7, 7); ctx.fillStyle = '#ff9a3c'; ctx.fillRect(r.x * sx - 2.5, r.y * sy - 2.5, 5, 5);
  }
}

/**
 * The Underground view, over everything standing (render): the surface faded to about a third and greyed, the
 * buildings' outlines kept; your tunnels bright (the round bore's lamp-lit edge, its concrete floor, road or track
 * through it, caved stretches as rubble), the traffic in them as dots, the Tunneler glowing at the face, your portals
 * outlined; the Bore being planned, and the drilling you heard.
 */
function tunUnderView(ctx, ox, oy, z, v0, v1) {
  if (S.ug && ugOn()) { ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; tunPlan(ctx, ox, oy, z); ctx.restore(); return; } // (planning below ground: the caves' own view, js/caves-ui.js, and the plan)
  ctx.save();
  ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, R.w, R.h);
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(10,11,14,0.64)'; ctx.fillRect(0, 0, R.w, R.h);
  // The buildings' outlines.
  ctx.strokeStyle = 'rgba(215,222,232,0.6)'; ctx.lineWidth = 1.5;
  for (const b of S.buildings) {
    if (b.dead || !BDEFS[b.type] || BDEFS[b.type].earthwork || b.tf) continue;
    const F = BDEFS[b.type].foot || 1, L = BDEFS[b.type].long ? (b.mdAxis === 'ns' ? [1, 2] : [2, 1]) : [F, F];
    if (b.x + L[0] < v0.x - 1 || b.x > v1.x + 1 || b.y + L[1] < v0.y - 1 || b.y > v1.y + 1) continue;
    ctx.strokeRect(ox + b.x * z + z * 0.1 + 0.5, oy + b.y * z + z * 0.1 + 0.5, L[0] * z - z * 0.2, L[1] * z - z * 0.2);
  }
  if (S.ug) ugUnderSurface(ctx, ox, oy, z, v0, v1);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const T of S.tunnels || []) {
    if (T.o !== ME || !tunInView(T, v0, v1)) continue;
    const cut = T.op ? T.p.length - 1 : Math.min(T.d, T.p.length) - 1;
    // the plan still to cut: a dashed outline
    if (cut < T.p.length - 1) {
      ctx.setLineDash([z * 0.2, z * 0.14]); ctx.strokeStyle = 'rgba(255,190,110,0.5)'; ctx.lineWidth = Math.max(1, z * 0.05);
      tunTrace(ctx, T, cut, T.p.length - 1, ox, oy, z); ctx.stroke(); ctx.setLineDash([]);
    }
    if (cut < 1) continue;
    // the bore: glow, lamp-lit edge, concrete floor
    const w = T.wide ? 2.2 : 1;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,140,40,0.22)'; ctx.lineWidth = z * 0.95 * w; tunTrace(ctx, T, 0, cut, ox, oy, z); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = TUN_COL.lamp; ctx.lineWidth = z * 0.5 * w + z * 0.12; tunTrace(ctx, T, 0, cut, ox, oy, z); ctx.stroke();
    ctx.strokeStyle = TUN_COL.bore; ctx.lineWidth = z * 0.5 * w; tunTrace(ctx, T, 0, cut, ox, oy, z); ctx.stroke();
    const n = T.wk ? 1 : tunIn(T), rd = T.wk && T.rd ? T.p.length : T.rd, rl = T.wk && T.rl ? T.p.length : T.rl;
    if (T.wk) { /* (its road and track are seen below, where they lie) */ } else if (rd > 0) { // road: grey asphalt with a dashed yellow centre line
      ctx.strokeStyle = TUN_COL.road; ctx.lineWidth = z * 0.34; tunTrace(ctx, T, 0, Math.min(cut, rd + (rd >= n ? 1 : 0)), ox, oy, z); ctx.stroke();
      ctx.setLineDash([z * 0.16, z * 0.14]); ctx.strokeStyle = TUN_COL.line; ctx.lineWidth = Math.max(1, z * 0.035); ctx.stroke(); ctx.setLineDash([]);
    } else {
      ctx.setLineDash([z * 0.16, z * 0.14]); ctx.strokeStyle = 'rgba(200,150,60,0.8)'; ctx.lineWidth = Math.max(1, z * 0.035); tunTrace(ctx, T, 0, cut, ox, oy, z); ctx.stroke(); ctx.setLineDash([]);
    }
    if (rl > 0 && !T.wk) { // track: sleepers and two rails
      const last = Math.min(cut, rl + (rl >= n ? 1 : 0));
      ctx.setLineDash([Math.max(1.5, z * 0.06), Math.max(2, z * 0.12)]); ctx.strokeStyle = TUN_COL.sleeper; ctx.lineWidth = z * 0.3; tunTrace(ctx, T, 0, last, ox, oy, z); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#c9ccd1'; ctx.lineWidth = Math.max(1, z * 0.03);
      for (const off of [-0.09, 0.09]) { ctx.save(); ctx.translate(off * z * 0.7, off * z * 0.7); tunTrace(ctx, T, 0, last, ox, oy, z); ctx.stroke(); ctx.restore(); }
    }
    for (const c of T.cv || []) { // caved in: rubble
      ctx.strokeStyle = '#6b4a36'; ctx.lineWidth = z * 0.56; tunTrace(ctx, T, c[0], Math.min(c[1], T.p.length - 1), ox, oy, z); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,90,90,0.9)'; ctx.lineWidth = Math.max(1.5, z * 0.05); ctx.setLineDash([z * 0.1, z * 0.1]); ctx.stroke(); ctx.setLineDash([]);
    }
    // the portals: outlined
    for (const k of [0, 1]) {
      if (k && !T.op) continue;
      const t = k ? T.p[T.p.length - 1] : T.p[0], e = tunPortal(k ? T.b : T.a);
      if (T.wk && !wkUp(T, k)) continue;
      ctx.strokeStyle = e ? TUN_COL.lamp : 'rgba(255,90,90,0.9)'; ctx.lineWidth = Math.max(1.5, z * 0.06);
      ctx.strokeRect(ox + (t % S.W) * z + z * 0.06, oy + tunRow((t / S.W) | 0) * z + z * 0.06, z * 0.88, z * 0.88);
    }
    // the traffic
    for (const [x, y, col, big] of tunTraffic(T)) {
      const r = Math.max(2.5, z * (big ? 0.16 : 0.12));
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(ox + x * z, oy + y * z, r + 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ox + x * z, oy + y * z, r, 0, Math.PI * 2); ctx.fill();
    }
    // the Tunneler at the face: its sprite and a glow ahead of the cutter
    const c = tunCutter(T);
    if (c) {
      const fx = ox + (c.x + Math.cos(c.face || 0) * 0.5) * z, fy = oy + (c.y + Math.sin(c.face || 0) * 0.5) * z, rr = z * (1.1 + 0.15 * Math.sin((R.time || 0) * 7));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, rr);
      g.addColorStop(0, 'rgba(255,220,140,0.95)'); g.addColorStop(0.35, 'rgba(255,150,50,0.55)'); g.addColorStop(1, 'rgba(255,100,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, rr, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      drawTunneler(ctx, c, ox + c.x * z, oy + c.y * z, z, true);
    }
  }
  tunPlan(ctx, ox, oy, z);
  ctx.restore();
  tunDrills(ctx, ox, oy, z);
}

/** The Bore being planned, over the view there is (tunUnderView, and below ground ugThrough's level). */
function tunPlan(ctx, ox, oy, z) {
  const F = typeof UI !== 'undefined' && R.mode === 'bore' ? UI.bore : null;
  if (F) {
    const u = getE(F.u), list = boreRoute(F, F.hover), fixed = boreRoute(F, -1).length;
    const why = list.length >= 3 && u ? boreWhy(ME, u, list, F.wide) : '', m = F.wide ? 2.4 : 1, o = F.wide ? z * 0.5 : 0;
    if (list.length) {
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = z * 0.5 * m; ctx.setLineDash([]);
      ctx.beginPath(); list.forEach((t, k) => { const [x, y] = tunPt(t, ox, oy, z); if (k) ctx.lineTo(x + o, y + o); else ctx.moveTo(x + o, y + o); }); ctx.stroke(); // (extra large: two tiles wide)
      ctx.strokeStyle = why ? 'rgba(255,107,107,0.95)' : 'rgba(255,214,120,0.95)'; ctx.lineWidth = z * 0.32 * m; ctx.setLineDash([z * 0.25, z * 0.12]); ctx.lineDashOffset = -(R.time || 0) * z * 0.5;
      ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
      if (fixed < list.length) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; for (let k = fixed; k < list.length; k++) { const t = list[k]; ctx.fillRect(ox + (t % S.W) * z + z * 0.3, oy + tunRow((t / S.W) | 0) * z + z * 0.3, z * 0.4, z * 0.4); } }
      for (const [k, t] of F.pts.entries()) {
        const [x, y] = tunPt(t, ox, oy, z);
        ctx.fillStyle = cbc(k === 0 ? '#9dffb8' : '#ffd36b'); ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, Math.max(4, z * 0.16), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      const e = list[list.length - 1], [ex, ey] = tunPt(e, ox, oy, z);
      if (list.length >= 3) { ctx.strokeStyle = cbc(why ? '#ff6b6b' : '#9dffb8'); ctx.lineWidth = 2.5; ctx.strokeRect(ex - z * 0.45, ey - z * 0.45, z * 0.9, z * 0.9); if (F.wide) for (const k of [0, 1]) if (list[k ? list.length - 1 : 0] < S.H * S.W) { const [x, y] = tunPt(wkPair(list, k), ox, oy, z); ctx.strokeRect(x - z * 0.45, y - z * 0.45, z * 0.9, z * 0.9); } }
    } else if (F.hover >= 0) {
      const [x, y] = tunPt(F.hover, ox, oy, z), h = boreEntry(F.hover), ok = u && !tunEndWhy(h) && (S.owner[h] < 0 || S.owner[h] === ME);
      ctx.strokeStyle = cbc(ok ? '#9dffb8' : '#ff6b6b'); ctx.lineWidth = 2.5; ctx.strokeRect(x - z * 0.45, y - z * 0.45, z * 0.9, z * 0.9);
    }
  }
}

/** A rendered art piece by key, or null (the game draws it in code meanwhile). */
function tunArt(key, owner) { return typeof artFor === 'function' ? artFor(key, owner) : null; }

/**
 * The Tunneler (drawBot, and at the face in the Underground view): its art (the cutter's four frames, turning while
 * it works or drives), else drawn in code: an armoured hull on wide treads pushing a conical auger.
 */
function drawTunneler(ctx, u, sx, sy, s, under) {
  const team = artTeam(u.owner), turning = u.tnF || u.moved || (u.task && u.task.type === 'bore' && u.task.ph === 1);
  const f = turning ? Math.floor((R.time || 0) * 10 + u.id) % 4 : 0;
  const art = ART[`tunneler@${team}-f${f}`] || ART[`tunneler@${team}-f0`];
  const a = u.face || 0;
  if (!under) drawBotShadow(ctx, u, sx, sy, s * 0.42, s * 0.3);
  if (art) { drawArt(ctx, art, sx, sy, s, a); tunLights(ctx, u, art, sx, sy, s, a); return; } // (2.17 tiles across: its manifest scale)
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(a);
  const L = s * 0.85, Wd = s * 0.5;
  ctx.fillStyle = '#1d1f22'; ctx.fillRect(-L * 0.5, -Wd * 0.55, L * 0.72, Wd * 0.24); ctx.fillRect(-L * 0.5, Wd * 0.31, L * 0.72, Wd * 0.24); // treads
  ctx.fillStyle = '#3a4046'; ctx.fillRect(-L * 0.48, -Wd * 0.36, L * 0.62, Wd * 0.72); // hull
  ctx.fillStyle = PLAYER_COLORS[u.owner] || '#38d4ff'; ctx.fillRect(-L * 0.44, -Wd * 0.42, L * 0.5, Math.max(1, Wd * 0.05)); ctx.fillRect(-L * 0.44, Wd * 0.37, L * 0.5, Math.max(1, Wd * 0.05));
  ctx.fillStyle = '#6e5a50'; ctx.fillRect(-L * 0.3, -Wd * 0.2, L * 0.24, Wd * 0.4); // spoil hopper
  ctx.fillStyle = '#5d5a52'; ctx.beginPath(); ctx.moveTo(L * 0.14, -Wd * 0.42); ctx.lineTo(L * 0.58, 0); ctx.lineTo(L * 0.14, Wd * 0.42); ctx.closePath(); ctx.fill(); // the auger
  ctx.strokeStyle = '#a89270'; ctx.lineWidth = Math.max(1, s * 0.03);
  for (let k = 0; k < 4; k++) { const x = L * (0.18 + ((k + f / 4) % 4) * 0.1); ctx.beginPath(); ctx.moveTo(x, -Wd * 0.38 * (1 - (x - L * 0.14) / (L * 0.44))); ctx.lineTo(x + L * 0.05, Wd * 0.38 * (1 - (x - L * 0.14) / (L * 0.44))); ctx.stroke(); }
  ctx.restore();
}

/**
 * The Tunneler's lights after dark and below ground: its work lamps on its own hull (the same picture added over itself),
 * a beam from each shoulder lamp, and the amber beacon on the cab, flashing while it digs. Its light on a cave's floor is
 * ugLamps' (js/caves-ui.js).
 */
function tunLights(ctx, u, art, x, y, s, a) {
  const n = TOD.active ? TOD.state.headlights : 0; if (n < 0.02 || (S.ocean && typeof ugRow === 'function' && !ugRow(u.y))) return;
  const c = Math.cos(a), sn = Math.sin(a), at = (f, r) => [x + (c * f - sn * r) * s, y + (sn * f + c * r) * s];
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.6 * n; drawArt(ctx, art, x, y, s, a);
  ctx.restore();
  if (typeof fxGlow !== 'function') return;
  if (typeof spLamps === 'function') spLamps(ctx, x, y, s * 2.17, a, { front: 0.226, wide: 0.0968 }, 0.85 * n); // (js/contingency-units-ui.js)
  const work = u.tnF || u.task && u.task.type === 'bore', [bx, by] = at(0.1, -0.15);
  fxGlow(ctx, bx, by, s * 0.3, '#ffa632', n * (work ? 0.35 + 0.5 * (0.5 + 0.5 * Math.sin((R.time || 0) * 5 + u.id)) : 0.3));
}

/**
 * A Tunnel Portal (drawBuilding): its art facing the way its mouth looks (away from the bore), the berm over the bore
 * behind it; a spoil heap beside an entrance with spoil heaped. Else drawn in code: a concrete headwall, the dark mouth
 * in a steel ring, the team's strip and sodium lamps. True if drawn.
 */
function tunDrawPortal(ctx, cx, cy, s, owner, b) {
  const T = b && b.tun ? tunById(b.tun) : null, k = b && b.end ? 1 : 0, d = T ? tunFacing(T, k) : 's';
  if (T && !k && (T.sp || 0) > 0 && T.a === b.id) tunDrawSpoil(ctx, T, cx, cy, s);
  const art = tunArt(`portal-${d}`, owner);
  if (art && (!b || b.built)) { drawArt(ctx, art, cx, cy, s, 0); return true; }
  // (in code) the headwall across the mouth's side of the tile, the bore's berm behind it
  const ang = { s: 0, n: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 }[d];
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
  ctx.fillStyle = '#8a6e5c'; ctx.beginPath(); ctx.ellipse(0, -s * 0.32, s * 0.42, s * 0.3, 0, 0, Math.PI * 2); ctx.fill(); // berm
  ctx.fillStyle = '#9a9285'; ctx.fillRect(-s * 0.46, -s * 0.12, s * 0.92, s * 0.3); // headwall
  ctx.fillStyle = '#5a6066'; ctx.beginPath(); ctx.arc(0, s * 0.1, s * 0.27, Math.PI, 0); ctx.fill(); // ring
  ctx.fillStyle = '#060507'; ctx.beginPath(); ctx.arc(0, s * 0.12, s * 0.2, Math.PI, 0); ctx.fill(); // the mouth
  ctx.fillStyle = '#b9bec5'; ctx.fillRect(-s * 0.16, s * 0.12, s * 0.32, s * 0.36); // the road in
  ctx.fillStyle = b && b.built ? (PLAYER_COLORS[owner] || '#38d4ff') : '#555'; ctx.fillRect(-s * 0.4, -s * 0.1, s * 0.8, Math.max(1, s * 0.04));
  if (!b || b.built) { ctx.fillStyle = '#ff9234'; for (const x of [-0.34, 0.34]) { ctx.beginPath(); ctx.arc(x * s, -s * 0.02, Math.max(1.2, s * 0.045), 0, Math.PI * 2); ctx.fill(); } }
  ctx.restore();
  return true;
}
/** A tunnel's sealed end (its portal lost): the mouth choked with rubble, the headwall broken, its lights dead. */
function tunDrawSealed(ctx, T, k, ox, oy, z) {
  const t = k ? T.p[T.p.length - 1] : T.p[0], d = tunFacing(T, k), cx = ox + ((t % S.W) + 0.5) * z, cy = oy + (((t / S.W) | 0) + 0.5) * z;
  const art = tunArt(`portal-${d}-sealed`, T.o);
  if (art) { drawArt(ctx, art, cx, cy, z, 0); return; }
  const ang = { s: 0, n: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 }[d];
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
  ctx.fillStyle = '#7d766b'; ctx.fillRect(-z * 0.42, -z * 0.1, z * 0.3, z * 0.24); ctx.fillRect(z * 0.14, -z * 0.06, z * 0.28, z * 0.2);
  ctx.fillStyle = '#6b5446'; ctx.beginPath(); ctx.ellipse(0, z * 0.08, z * 0.3, z * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
/** The spoil heap beside tunnel T's entrance (at (cx, cy), its portal's centre): fresh, then grown. */
function tunDrawSpoil(ctx, T, cx, cy, s) {
  const d = tunFacing(T, 0), w = T.wide ? 1 : 0, side = d === 's' || d === 'n' ? [0.95 + w, 0.15] : [0.15, 0.95 + w], x = cx + side[0] * s, y = cy + side[1] * s;
  const big = (T.sp || 0) >= 8, art = tunArt(big ? 'spoil-2' : 'spoil-1', T.o);
  if (art) { drawArt(ctx, art, x, y, s, 0); return; }
  ctx.fillStyle = '#5e4a40'; ctx.beginPath(); ctx.ellipse(x, y, s * (big ? 0.42 : 0.28), s * (big ? 0.3 : 0.2), 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a6052'; ctx.beginPath(); ctx.ellipse(x - s * 0.05, y - s * 0.05, s * (big ? 0.26 : 0.17), s * (big ? 0.17 : 0.11), 0, 0, Math.PI * 2); ctx.fill();
}
/** The sealed ends of the tunnels in view (anyone's: a portal's ruin stands on the surface for all to see). */
function tunSealedEnds(ctx, ox, oy, z, v0, v1) {
  for (const T of S.tunnels || []) for (const k of [0, 1]) {
    if (T.nat) continue; // (a natural opening into a cave: js/caves-ui.js)
    if ((k && !T.op) || (!k && !T.op && T.d <= 1) || (T.wk ? !tunLost(T).includes(k) : tunPortal(k ? T.b : T.a))) continue; // (an entrance still going up isn't sealed)
    const t = k ? T.p[T.p.length - 1] : T.p[0], i = t % S.W, j = (t / S.W) | 0;
    if (i < v0.x - 1 || i > v1.x + 1 || j < v0.y - 1 || j > v1.y + 1 || S.bAt[t]) continue;
    tunDrawSealed(ctx, T, k, ox, oy, z);
  }
}

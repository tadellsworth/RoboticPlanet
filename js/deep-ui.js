'use strict';
/*
 * The deep cavern on the screen (its rules: js/deep.js, its look: js/deep-look.js): how it is found, dug down to, watched and quietened. It is part of the
 * view below ground: the caves lie at the top of that, the cavern under them. Everything here only reads the game (ucView, ucDigPlan, ucDigOf); what a player
 * does goes through ORDERS (survey, ucDig, boreStop, ucHush).
 *
 *   ucCard()       the card at the top left (#uc-card), one at a time: a Survey has heard it, with the dig's price and a Dig down button; the dig, how far it
 *                  is; you are through; and then the hum: how many drills are at work, how long until they wake, Stop drills; the silence; they are here; they are gone.
 *   ucPanel(u)     on a Tunneler's panel (#sh-uc): what it may do about it, there. True while it is digging down.
 *   ucxSheet(c)     the cavern's own panel (a click on its name; js/hubs-ui.js opens it).
 *   ucMinimap(ctx) the minimap while the view is over the cavern; ucxMini(), ucxMiniAt(x, y): its scale, and the place under a click on it.
 *   ucxTag(el)      the third part of the SURFACE / CAVES switch by the minimap, once you know the cavern.
 *   ucxGo(x, y)     look at it.
 *
 * With no js/deep.js, or on a map where nobody has heard it, none of this shows.
 */

const UCX_NAME = () => (typeof UC !== 'undefined' ? UC.name : 'The Underway');
/** Its name inside a sentence: 'the Underway'. */
function ucxName() { return UCX_NAME().replace(/^The /, 'the '); }
// (Names here that aren't in the list above begin with ucx, so none is one of js/deep.js.)
// How to play (index.html, #hs-deep) and its contents name it too: from the one constant, as everything else does.
if (typeof document !== 'undefined' && document.querySelectorAll) for (const e of document.querySelectorAll('[data-ucname]')) e.textContent = e.dataset.ucname ? ucxName() : UCX_NAME();
/** Is cave `id` the deep cavern? Is grid tile t in its rows? */
function ucxIsDeep(id) { const c = S && S.ug && S.ug.c[id - 1]; return !!(c && c.deep); }
function ucxDeepRow(t) { const y = S && S.uc && S.uc.open && typeof dlTop === 'function' ? dlTop() : 0; return y > 0 && t >= y * S.W; }
/** The cavern as you know it (ucView), looked at once a step of the game. */
function ucxNow() {
  if (!S || !S.uc || typeof ucView !== 'function') return { known: 0 };
  const Q = UI.ucQ; if (Q && Q.of === S && Q.at === S.time && Q.me === ME && Q.n === S.buildings.length) return Q.v;
  const v = ucView(ME) || { known: 0 }; if (v.known && typeof ucDrills === 'function' && typeof ucWorks === 'function') v.busy = ucDrills(ME).filter(ucWorks).length; /* (v.mine: yours, at work or not) */ UI.ucQ = { of: S, at: S.time, me: ME, n: S.buildings.length, v }; return v;
}
/** Have you a way of your own down to it? (Each colony may dig one.) */
function ucxWay() { return !!(S && S.tunnels && S.tunnels.some((T) => T.deep && T.by === ME)); }
/** Have you heard it (a Survey of yours), and not dug down to it yourself? */
function ucxHeard() { return !!(S && S.uc && S.uc.heard && S.uc.heard[ME] && typeof ucDigPlan === 'function' && !ucxWay()); }
/** Your Tunneler for the dig: the one whose panel is open, else one already down in a cave, else any. */
function ucxTunneler() {
  const l = S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].tunneler), low = (u) => (ugRow(u.y) && !u.tnF && !u.tnI ? 1 : 0);
  return l.find((u) => UI.sheetKind === 'bot' && UI.sheetFor === u.id && low(u)) || l.sort((a, b) => low(b) - low(a) || (a.task ? 1 : 0) - (b.task ? 1 : 0) || a.id - b.id)[0] || null;
}
/** Is Tunneler u (yours) at the dig down, not stopped? */
function ucxDigging(u) { const q = S.uc && S.uc.digs && typeof ucDigOf === 'function' && u.owner === ME ? S.uc.digs.find((e) => e.o === ME && e.u === u.id) : null; return !!q && q.st !== 'stop'; }
/** Minutes in words: 'about a minute', '9 minutes', 'over an hour'. */
function ucxMins(s) { const m = Math.round(s / 60); return s < 90 ? 'about a minute' : m > 60 ? 'over an hour' : `${m} minutes`; }
/** A dig's price and time, item by item (what storage lacks of it in red). */
function ucxPrice(P) { return `<div class="lk-price">${GOODS.filter((g) => P.cost && P.cost[g]).map((g) => `<span class="lk-g${P.short && P.short[g] ? ' short' : ''}"><i class="gi ${g}"></i>${P.cost[g]} ${GOOD[g].name}</span>`).join('')}<span class="lk-time">about <b>${fmtClock(P.secs)}</b></span></div>`; }

/* ------------------------------------------------------------------ looking at it */

/** Is there a view of the cavern to turn to? */
function ucxSeen() { return typeof dlKnown === 'function' && dlKnown(); }
/** Look at the cavern: at tile (x, y) of the grid, else where you looked last, else what you have down there, else the foot of a way down and the ground before it. */
function ucxGo(x, y) {
  if (!ucxSeen()) return;
  if (x === undefined) {
    // (the way in lies at the cavern's edge: seen a quarter of the view in from the side, or half of what shows is rock)
    const inward = (a, b) => { const m = DL.D.mound, u = (R.w / R.cam.z) * 0.26, v = (R.h / R.cam.z) * 0.22; return [a + clamp(DL.D.x0 + m.cx - a, -u, u), b + clamp(DL.D.y0 + m.cy - b, -v, v)]; };
    const D = DL.D, B = UI.ucAt && UI.ucAt.of === S.ug ? UI.ucAt : null, b = S.buildings.find((q) => !q.dead && q.owner === ME && ucAt(tIdx(q.x, q.y))), T = dlWays()[0], t = T ? dlEnds(T).b : -1;
    [x, y] = B ? [B.x, B.y] : b ? [b.x + 0.5, b.y + 0.5] : t >= 0 ? inward((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5) : [D.x0 + D.w / 2, D.y0 + D.h / 2];
  }
  sfx('click'); if (!R.ug) ugFlip(true); DL.back = null; centerOn(x, y); tunTag();
}
/** The middle of the root they come along, or null. */
function ucxRootAt(v) { const D = DL.D, q = D && v.root >= 0 && D.veins[v.root]; if (!q) return null; const p = q.p[Math.floor(q.p.length * 0.6)] || q.p[0]; return [D.x0 + p[0], D.y0 + p[1]]; }

/* ------------------------------------------------------------------ the hum, in words */

/** What the hum (with no Murmur: the strain on the roof) is doing and what to make of it: { tone: '' | 'amber' | 'red' | 'calm', head, text, time, go }. */
function ucxWords(v) {
  const n = v.drills || 0, own = v.busy ?? v.mine ?? n, idle = !n && v.mine > 0 && v.busy === 0, ds = `${n} drill${n === 1 ? '' : 's'} at work${n && own < n ? own ? `, ${own} of them yours` : ', none of them yours' : ''}.`, free = v.free ?? 2, few = ['None', 'One', 'Two', 'Three', 'Four'][free] || free, mine = !(v.foe >= 0) || v.foe === ME, way = v.dir ? `along the ${v.dir} root` : 'along a root', left = v.left > 0 ? fmtClock(v.left) : '';
  if (v.off) {
    if (v.ph === 'hush' || v.ph === 'wake') return { tone: 'red', head: 'The roof groans', text: 'Rock falls where the rings are: move your robots out of them. Stop drills halves the harm.', time: left };
    if (v.ph === 'rest') return { tone: 'calm', head: UCX_NAME(), text: `The rock has settled.${left ? ' Nothing falls for a while.' : ''}`, time: left };
  } else {
    if (v.ph === 'hush') return { tone: 'red', head: 'The hum has stopped', text: `${mine ? 'Your drilling woke them: they come' : 'They are awake: they come'} ${way}.`, time: left, go: ucxRootAt(v) };
    if (v.ph === 'wake') return { tone: 'red', head: 'They are awake', text: mine ? `They came ${way} and make for what is yours down there.` : `They came ${way}. It is not you they are after.`, time: '', go: ucxRootAt(v) };
    if (v.ph === 'rest') return { tone: 'calm', head: UCX_NAME(), text: 'They are gone. The hum is back, low.', time: left };
  }
  const end = v.off ? 'the roof gives way' : 'they wake', sinks = v.stir > 3 ? (v.off ? ' The strain eases.' : ' The hum sinks.') : '', tone = v.ph === 'loud' || v.stir >= (typeof UC !== 'undefined' ? UC.loud : 75) ? 'amber' : '';
  if (v.stopped && !v.drills) return { tone, head: UCX_NAME(), text: `Your drills stand still.${sinks}`, time: '' };
  if (v.eta > 0 && isFinite(v.eta)) return { tone, head: UCX_NAME(), text: `${ds} At this pace ${end} in ${ucxMins(v.eta)}. ${few} can work in peace.`, time: '' };
  return { tone, head: UCX_NAME(), text: n ? `${ds} That few can work in peace.${sinks}` : idle ? `${v.mine === 1 ? 'Your drill there is' : `Your ${v.mine} drills there are`} not at work just now.${sinks}` : `No drills at work.${sinks || ` ${few} can work in peace.`}`, time: '' };
}
/** The meter, 0 to 100: the hum, or the strain. In the silence it is empty and dark. */
function ucxMeter(v) {
  const dead = !v.off && (v.ph === 'hush' || v.ph === 'wake'), w = dead ? 0 : clamp(Math.round(v.stir || 0), 0, 100), loud = typeof UC !== 'undefined' ? UC.loud : 75;
  return `<div class="uc-hum${dead ? ' dead' : w >= loud ? ' loud' : ''}" title="${v.off ? 'How hard the roof is strained: at the end of the bar rock falls' : 'How loud the hum is: at the end of the bar they wake'}"><small>${v.off ? 'Strain' : 'Hum'}</small><div class="uc-bar"><i style="width:${w}%"></i><u style="left:${loud}%"></u></div></div>`;
}
/** Stop drills / Start drills, if you have any there. */
function ucxDrillBtn(v) { return ((v.mine ?? v.drills) > 0 || v.stopped) && !watchingOnly() ? `<button class="btn small${v.stopped ? ' primary' : ''}" data-uchush="${v.stopped ? 0 : 1}" title="${v.stopped ? 'All your Crystal Taps, Ore Mines and Quarries down there go back to work' : 'All your Crystal Taps, Ore Mines and Quarries down there stand still until you start them again'}">${v.stopped ? 'Start drills' : 'Stop drills'}</button>` : ''; }

/* ------------------------------------------------------------------ the card at the top left */

/** What the card has to say now: a list of 'hum', 'dig', 'open' and 'find' (none: no card). */
function ucxCardFor() {
  if (!S || !S.ug || !S.uc || watchingOnly() || typeof ucView !== 'function') return [];
  if (typeof dlAt === 'function' && dlAt()) { UI.ucBeen = S.ug; UI.ucAt = { of: S.ug, x: R.cam.x, y: R.cam.y }; }
  const v = ucxNow(), own = v.mine ?? v.drills, free = v.free ?? 2, l = [], panel = UI.sheetKind === 'bot' && $('sh-uc') && $('sh-uc').querySelector('.lk-foot'); // (a Tunneler's panel that says the same)
  const near = v.known && (own > 0 || v.foe === ME || dlAt()), up = v.ph === 'hush' || v.ph === 'wake' || v.ph === 'loud';
  if (near && (up || v.stopped || v.drills > free || (v.ph === 'rest' && v.left > 0) || (dlAt() && (v.drills || v.stir > 0))) && !(UI.sheetKind === 'cave' && ucxIsDeep(UI.sheetFor))) l.push('hum');
  if (ucDigOf(ME)) { UI.ucDug = S.ug; if (!panel) l.push('dig'); }
  else if (UI.ucDug === S.ug && ucxWay()) { if (UI.ucBeen !== S.ug) l.push('open'); }
  else if (ucxHeard() && !v.known && UI.ucLater !== S.ug && !panel) l.push('find');
  return l;
}
function ucCard() {
  const el = $('uc-card'); if (!el) return;
  const l = ucxCardFor();
  if (!l.length) { if (!el.hidden && !pressIn(el)) { el.hidden = true; el.dataset.html = ''; } return; }
  let tone = '';
  const h = l.map((k) => {
    if (k === 'find') return ucxFindHtml(ucxTunneler(), true);
    if (k === 'dig') return ucxDigHtml(true);
    if (k === 'open') return `<div class="ev-head"><b>You are through</b></div><div class="lk-foot"><span class="ev-desc">${esc(UCX_NAME())} lies open below. The way down can't be shut again, and anyone can use it: guard it.</span><button class="btn small primary" data-ucgo="1">Go</button></div>`;
    const v = ucxNow(), w = ucxWords(v); tone = w.tone;
    return `<div class="ev-head"><b>${esc(w.head)}</b>${w.time ? `<span class="ev-time">${w.time}</span>` : ''}</div>${ucxMeter(v)}<div class="lk-foot"><span class="ev-desc">${esc(w.text)}</span>${ucxDrillBtn(v)}<button class="btn small" data-ucgo="${w.go ? w.go.map((q) => q.toFixed(1)).join(',') : 1}">Go</button></div>`;
  }).map((q) => `<div class="lk-live">${q}</div>`).join('');
  if (liveHtml(el, h)) ucxBind(el);
  el.classList.toggle('amber', tone === 'amber'); el.classList.toggle('red', tone === 'red');
  el.hidden = false;
}
/** A Survey has heard it: what that means, the price of the dig and its time, and Dig down with Tunneler u. */
function ucxFindHtml(u, card) {
  const P = u && ucDigPlan(ME, u.id), why = !u ? 'It takes a Tunneler, down in a cave of yours.' : P.why && P.fix ? `${P.why} ${P.fix}.` : P.why;
  return `${card ? '<div class="ev-head"><b>Something vast lies under your caves</b></div>' : '<div class="section-label">Dig down</div>'}
    <div class="ev-desc uc-say">${card ? 'The Survey heard it: hollow, far below, and larger than any cave.' : 'Something vast lies under this cave.'} Once open it can't be shut again.</div>
    ${P ? ucxPrice(P) : ''}${P && !why && P.short && Object.keys(P.short).length ? `<div class="ev-desc uc-say">Short of ${esc(costText(P.short))}: it starts with what there is and waits for the rest.</div>` : ''}
    <div class="lk-foot"><span class="ev-desc">${why ? esc(why) : 'Fuel and Cement are used bit by bit as it digs.'}</span>${why && u && card ? '<button class="btn small" data-ucbot="1">Tunneler</button>' : ''}<button class="btn small primary" ${card ? '' : 'id="sh-ucdig" '}data-ucdig="${u ? u.id : 0}"${why ? ' disabled' : ''}>Dig down</button>${card ? '<button class="btn small" data-uclater="1" title="Put this away. Your Tunneler\'s panel offers the dig whenever it stands in a cave">Later</button>' : ''}</div>`;
}
/** The dig under way: how far, how long yet, what it waits for. */
function ucxDigHtml(card) {
  const d = ucDigOf(ME), q = S.uc.digs.find((e) => e.o === ME), id = q ? q.u : 0, u = id && getE(id), wait = d.st === 'wait', off = d.st === 'stop' || !u || u.dead;
  const text = off ? `Stopped at ${d.pct}%. What is dug stays dug: any Tunneler of yours in that cave can go on.` : wait ? `<span class="lk-wait">It waits: ${esc(d.why || 'it is short of goods')}.</span>` : `About ${fmtClock(d.left)} to go.`;
  const next = off && ucxTunneler(), P = next && ucDigPlan(ME, next.id);
  return `<div class="ev-head"><b>${off ? 'The dig down is stopped' : 'Digging down'}</b><span class="ev-time">${d.pct}%</span></div><div class="uc-bar dig"><i style="width:${d.pct}%"></i></div>
    <div class="lk-foot"><span class="ev-desc">${text}</span>${off ? (next ? `<button class="btn small primary" data-ucdig="${next.id}"${P && P.why ? ' disabled' : ''}>Dig on</button>` : '') : `<button class="btn small" data-ucstop="${id}">Stop</button>`}${card && u && !u.dead ? '<button class="btn small" data-ucbot="1">Go</button>' : ''}</div>`;
}
/** Bind those buttons inside el. */
function ucxBind(el) {
  const on = (sel, f) => { for (const b of el.querySelectorAll(sel)) b.onclick = (e) => { e.stopPropagation(); f(b); }; }, no = (r) => { sfx('error'); toast(r.why, 'warn'); };
  const after = () => { UI.ucQ = null; ucCard(); refreshSheet(); };
  on('[data-ucdig]', (b) => act('ucDig', [+b.dataset.ucdig], (r) => { if (r && r.why) { no(r); return; } sfx('order'); toast(`Digging down: ${fmtClock(typeof UC !== 'undefined' ? UC.digSecs : 720)} in all.`, 'info'); after(); }));
  on('[data-ucstop]', (b) => act('boreStop', [+b.dataset.ucstop], () => { sfx('order'); after(); }));
  on('[data-uchush]', (b) => { const stop = +b.dataset.uchush; act('ucHush', [stop], (r) => { if (r && r.why) { no(r); return; } sfx('order'); toast(stop ? 'Your drills down there stand still.' : 'Your drills down there are at work again.', 'info'); after(); }); });
  on('[data-uclater]', () => { sfx('click'); UI.ucLater = S.ug; ucCard(); });
  on('[data-ucbot]', () => { const q = S.uc.digs && S.uc.digs.find((e) => e.o === ME), u = (q && getE(q.u)) || ucxTunneler(); if (!u || u.dead) return; sfx('click'); centerOn(u.x, u.y); if (selectable(ME, [u.id]).length) selectBots([u.id], false); openBotSheet(u); });
  on('[data-ucgo]', (b) => { const p = b.dataset.ucgo.split(',').map(Number); if (p.length === 2) ucxGo(p[0], p[1]); else { UI.ucAt = null; ucxGo(); } });
}

/* ------------------------------------------------------------------ on a Tunneler's panel */

/** Keep #sh-uc on Tunneler u's panel up to date (tunBotSync). True while it digs down (its Stop is there). */
function ucPanel(u) {
  const el = $('sh-uc'); if (!el) return false;
  const low = ugRow(u.y) && !u.tnF && !u.tnI, c = low && ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y))), d = S.uc && typeof ucDigOf === 'function' ? ucDigOf(ME) : null, mine = ucxDigging(u);
  let h = '';
  if (typeof ucDigPlan !== 'function' || !S.ug || u.owner !== ME) h = '';
  else if (d && (mine || low)) h = '<div class="section-label">Dig down</div>' + ucxDigHtml(false);
  else if (ucxHeard() && c && !c.deep) h = ucxFindHtml(u, false);
  else if (ucxHeard() && !low) h = '<p class="hint"><b>Dig down</b>: something vast lies under your caves. Drive it into one of them and it can dig there.</p>';
  else if (c && !c.deep && !ucxWay()) h = `<p class="hint">${typeof wildOn === 'function' && wildOn() ? 'A low hum comes up through the floor.' : 'The floor rings hollow.'} <b>Survey</b> (V) listens to what lies under this cave.</p>`;
  if (liveHtml(el, h)) { ucxBind(el); if (typeof markSheetKeys === 'function') markSheetKeys(); }
  return mine;
}

/* ------------------------------------------------------------------ the cavern's own panel */

/** Its live part (refreshCaveSheet, for the cave with c.deep). */
function ucxSheet(c) {
  const v = ucxNow(), kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, k = ugView(c), res = {}, mine = {}; let h = '';
  if (v.known) { const w = ucxWords(v); h += `<div class="uc-box ${w.tone}">${w.head !== UCX_NAME() ? `<b>${esc(w.head)}</b>` : ''}${ucxMeter(v)}<div class="lk-foot"><span class="ev-desc">${esc(w.text)}</span>${ucxDrillBtn(v)}</div></div>`; }
  if (k >= 3) { for (const t of ugTiles(c)) if (S.res[t]) { const g = RES[S.res[t]].good; res[g] = (res[g] || 0) + S.amt[t]; } h += kv('Deposits', Object.keys(res).map((g) => `${Math.round(res[g])} ${GOOD[g].name}`).join(', ') || 'nothing left to mine'); }
  else h += kv('Known', 'its outline: no robot of yours has been in yet');
  const n = v.ways ?? dlWays().length; h += kv('Ways down', n ? `${n === 1 ? 'one' : n}, open to anyone` : 'none');
  if (!S.watch) {
    for (const b of S.buildings) if (!b.dead && b.owner === ME && b.y >= S.H && !BDEFS[b.type].portal && ucAt(tIdx(b.x, b.y))) mine[b.type] = (mine[b.type] || 0) + 1;
    const l = Object.keys(mine).map((y) => (mine[y] > 1 ? `${mine[y]} ${BDEFS[y].name}s` : BDEFS[y].name)); h += kv('Yours there', l.length ? esc(l.slice(0, 4).join(', ')) + (l.length > 4 ? ' and more' : '') : 'nothing yet');
    const Q = linkNet().c[c.id]; if (Q) h += kv('By rail', Q.to.length ? `<span class="lk-ok">linked with ${esc(linkNames(Q.to.map((q) => linkName(q[0], q[1]))))}</span>` : Q.cut ? `<span class="err">cut off: ${esc(Q.cut)}</span>` : 'not linked');
  }
  const el = $('sh-cave'); if (liveHtml(el, h)) ucxBind(el);
}
/** The panel's lasting hint. */
function ucxHint() {
  return typeof wildOn === 'function' && wildOn()
    ? 'Crystal Taps, Ore Mines and Quarries down here feed the hum: two can work in peace, each one more wakes them sooner. When the hum stops dead, they are on their way.'
    : 'Crystal Taps, Ore Mines and Quarries down here strain the roof: two can work in peace, each one more brings rock down sooner. Rings on the floor show where it will fall.';
}

/* ------------------------------------------------------------------ the minimap over it */

/** The minimap's scale over the cavern, and the grid tile at its top left corner: { s, x, y }. */
function ucxMini() { const D = DL.D, top = MM.h * 0.25, s = Math.min(MM.w / (D.w + 3), (MM.h - top) / (D.h + 3)); return { s, x: D.x0 + D.w / 2 - MM.w / s / 2, y: D.y0 + D.h / 2 - (top + MM.h) / 2 / s }; } // (below the switch between the levels, which is two rows high here)
/** The place under (fx, fy) of the minimap (0 to 1 across and down). */
function ucxMiniAt(fx, fy) { const M = ucxMini(), D = DL.D; return { x: clamp(M.x + (fx * MM.w) / M.s, D.x0, D.x0 + D.w), y: clamp(M.y + (fy * MM.h) / M.s, D.y0, D.y0 + D.h) }; }
function ucMinimap(ctx) {
  const D = DL.D, M = ucxMini(), v = ucxNow(), u = 1 / M.s;
  ctx.fillStyle = '#040308'; ctx.fillRect(0, 0, MM.w, MM.h);
  ctx.save(); ctx.scale(M.s, M.s); ctx.translate(-M.x, -M.y);
  const P = ucxPlan(); if (P) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.globalAlpha = 1; ctx.drawImage(P, D.x0, D.y0, D.w, D.h); }
  const dead = !v.off && (v.ph === 'hush' || v.ph === 'wake'), line = (q, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); q.p.forEach((p, k) => (k ? ctx.lineTo(D.x0 + p[0], D.y0 + p[1]) : ctx.moveTo(D.x0 + p[0], D.y0 + p[1]))); ctx.stroke(); };
  ctx.lineCap = ctx.lineJoin = 'round';
  D.veins.forEach((q, n) => { const hot = dead && n === v.root; ctx.globalAlpha = dead && !hot ? 0.22 : 1; const w = q.of == null ? 1 : 0.6; line(q, hot ? 'rgba(196,130,255,0.55)' : 'rgba(110,52,210,0.4)', Math.max(w * 1.6, u * (hot ? 5 : 2.6))); line(q, hot ? '#f0dcff' : '#a56bff', Math.max(w * 0.5, u * (hot ? 1.9 : 0.9))); });
  ctx.globalAlpha = 1; const m = D.mound; ctx.fillStyle = '#6f6184'; ctx.strokeStyle = '#1a1426'; ctx.lineWidth = u; ctx.beginPath(); ctx.ellipse(D.x0 + m.cx, D.y0 + m.cy, m.w / 2, m.h / 2, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#948ba6'; for (const p of D.pillars) { ctx.beginPath(); ctx.arc(D.x0 + p.x, D.y0 + p.y, Math.max(0.42, u * 1.1), 0, 7); ctx.fill(); }
  if (ugView(D.c) >= 3) for (const f of D.fields) for (const [x, y] of f.tiles) { const t = (y + D.y0) * S.W + x + D.x0; if (S.res[t]) { const c = MM_COLORS[S.res[t]]; if (c) { ctx.fillStyle = `rgb(${c.join(',')})`; ctx.fillRect(x + D.x0 + 0.08, y + D.y0 + 0.08, 0.84, 0.84); } } }
  ctx.fillStyle = 'rgba(214,206,190,0.8)'; for (let y = D.y0; y < D.y0 + D.h; y++) for (let x = D.x0; x < D.x0 + D.w; x++) { const t = y * S.W + x; if (S.road[t] && S.cave[t] === 1) ctx.fillRect(x + 0.2, y + 0.2, 0.6, 0.6); }
  for (const T of S.tunnels || []) if (T.deep) { const e = dlEnds(T).b; ctx.fillStyle = '#ffca7a'; ctx.strokeStyle = '#1a1206'; ctx.lineWidth = u; ctx.beginPath(); ctx.arc((e % S.W) + 0.5, ((e / S.W) | 0) + 0.5, Math.max(0.9, u * 2.6), 0, 7); ctx.fill(); ctx.stroke(); }
  const b0 = Math.max(1.3, u * 3); for (const b of S.buildings) if (!b.dead && b.y >= D.y0 && ugKnownAt(b.x, b.y)) { ctx.fillStyle = '#0a0d12'; ctx.fillRect(b.x + 0.5 - b0 / 2 - u * 0.6, b.y + 0.5 - b0 / 2 - u * 0.6, b0 + u * 1.2, b0 + u * 1.2); ctx.fillStyle = PLAYER_COLORS[b.owner] || '#fff'; ctx.fillRect(b.x + 0.5 - b0 / 2, b.y + 0.5 - b0 / 2, b0, b0); }
  const r0 = Math.max(1, u * 2.2); for (const q of S.bots) if (!q.dead && !q.inside && q.y >= D.y0 && ugKnownAt(q.x | 0, q.y | 0) && (isArmy(q) || isWildBot(q))) { ctx.fillStyle = isWildBot(q) ? '#ff5fd0' : MM_WARBOT[q.owner] || '#fff'; ctx.fillRect(q.x - r0 / 2, q.y - r0 / 2, r0, r0); }
  for (const q of (S.uc && S.uc.rocks) || []) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = u * 1.4; ctx.beginPath(); ctx.arc(q.x + 0.5, q.y + 0.5, Math.max(1.6, u * 3), 0, 7); ctx.stroke(); }
  ctx.restore();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
/** Its floor, lakes and chasms as a small sharp picture (12 pixels a tile), made once a cavern. */
function ucxPlan() {
  const D = DL.D; if (D.plan) return D.plan; if (!D.floor) return null; const k = 12, c = (D.plan = document.createElement('canvas')); c.width = D.w * k; c.height = D.h * k; const x = c.getContext('2d'); x.scale(k, k);
  x.fillStyle = '#2c2438'; x.fill(D.floor.path, 'evenodd'); x.save(); x.clip(D.floor.path, 'evenodd');
  for (const [l, f, e] of [[D.lakes, '#0d1238', '#4a58b8'], [D.chasms, '#050309', '#7a6a9a']]) for (const q of l) { x.fillStyle = f; x.fill(q.path, 'evenodd'); x.strokeStyle = e; x.lineWidth = 0.32; x.stroke(q.path); }
  x.restore(); x.strokeStyle = '#8a78b0'; x.lineWidth = 0.4; x.lineJoin = 'round'; x.stroke(D.floor.path); return c;
}
/** The switch by the minimap (ugTag): its third part, once you know the cavern: SURFACE, CAVES, UNDERWAY. */
function ucxTag(el) {
  const on = ucxSeen(), at = on && dlAt();
  if (on !== el.classList.contains('three')) {
    el.classList.toggle('three', on); let s = el.querySelector('.uc-t');
    if (on && !s) { s = document.createElement('span'); s.className = 'uc-t'; s.textContent = UCX_NAME().replace(/^The /, '').toUpperCase(); el.appendChild(s); } else if (!on && s) s.remove();
  }
  el.classList.toggle('deep', at);
}
/** A click on the switch's part (el, its event e): true if it was dealt with here. */
function ucxTagTap(e) {
  if (!ucxSeen()) return false; const s = e.target && e.target.closest ? e.target.closest('span') : null, l = s && [...s.parentNode.children], k = l ? l.indexOf(s) : -1; if (k < 0) return false;
  if (k === 2) { if (!dlAt()) ucxGo(); } else if (k === 0) { if (R.ug) tunToggleView(false); } else if (!R.ug) { DL.back = null; tunToggleView(true); } else if (dlAt()) { const T = dlWays()[0], a = T ? dlEnds(T).a : -1; sfx('click'); if (a >= 0) centerOn((a % S.W) + 0.5, ((a / S.W) | 0) + 0.5); }
  tunTag(); return true;
}

'use strict';
/*
 * The deep cavern on the screen (its rules: js/deep.js, its look: js/deep-look.js): how it is found, dug down to, watched and quietened. It is part of the
 * view below ground: the caves lie at the top of that, the cavern under them. Everything here only reads the game (ucView, ucDigPlan, ucDigOf); what a player
 * does goes through ORDERS (survey, ucDig, boreStop, ucHush, ucMend, ucRoad).
 *
 *   ucCard()       the card at the top left (#uc-card), one at a time: a Survey has heard it, with the dig's price and a Dig down button; the dig, how far it
 *                  is; you are through; and then the hum: how many drills are at work, how long until they wake, Stop drills; the silence; they are here; they are gone, and what they
 *                  broke, with Mend all; and, once you have been in and have nothing there yet, what to do next.
 *   ucPanel(u)     on a Tunneler's panel (#sh-uc): what it may do about it, there. True while it is digging down.
 *   ucxSheet(c)     the cavern's own panel (a click on its name; js/hubs-ui.js opens it).
 *   ucMinimap(ctx) the minimap while the view is over the cavern: the ground you and your allies have seen (ucxSaw), and who else is on that; seen or not, what is
 *                  yours or an ally's, your armies' orders and the root the Murmur take; ucxMini(), ucxMiniAt(x, y): its scale, and the place under a click on it.
 *   ucxTag(el)      the row under the SURFACE / CAVES switch by the minimap, below ground, once you know the cavern: down to it, up to the caves.
 *   ucxWaySheet(T)  the panel of a way down (a click on either end of it, or on its name): where it leads, the road through it, Lay road.
 *   ucxGo(x, y)     look at it.
 *
 * On a map where nobody has heard it none of this shows.
 */

const UCX_NAME = () => UC.name;
/** Its name inside a sentence: 'the Underway'. */
function ucxName() { return UCX_NAME().replace(/^The /, 'the '); }
// (Names here that aren't in the list above begin with ucx, so none is one of js/deep.js.)
// How to play (index.html, #hs-deep) and its contents name it too: from the one constant, as everything else does.
if (typeof document !== 'undefined' && document.querySelectorAll) for (const e of document.querySelectorAll('[data-ucname]')) e.textContent = e.dataset.ucname ? ucxName() : UCX_NAME();
/** Is cave `id` the deep cavern? Is grid tile t in its rows? */
function ucxIsDeep(id) { const c = S && S.ug && S.ug.c[id - 1]; return !!(c && c.deep); }
function ucxDeepRow(t) { const y = S && S.uc && S.uc.open ? dlTop() : 0; return y > 0 && t >= y * S.W; }
/** The cavern as you know it (ucView), looked at once a step of the game. */
function ucxNow() {
  if (!S || !S.uc) return { known: 0 };
  const Q = UI.ucQ; if (Q && Q.of === S && Q.at === S.time && Q.me === ME && Q.n === S.buildings.length && performance.now() - Q.on < 300) return Q.v; // (paused, the time stands still, but drills are stopped and started all the same)
  const v = ucView(ME) || { known: 0 }; if (v.known) v.busy = ucDrills(ME).filter(ucWorks).length; /* (v.mine: yours, at work or not) */ UI.ucQ = { of: S, at: S.time, on: performance.now(), me: ME, n: S.buildings.length, v }; return v;
}
/** Have you, or an ally, seen tile t of the cavern (ucSaw)? Someone who only watches, and everyone once the game is over, sees all of it. */
function ucxSaw(t) { return !!UI.watch || S.winner >= 0 || ucSaw(ME, t); }
/** How much of its floor you and your allies have seen, in hundredths (never all of it while a block is dark). */
function ucxSeenPart() {
  const Q = UI.ucPart; if (Q && Q.of === S.uc && S.tick - Q.at < 30 && S.tick >= Q.at) return Q.f;
  const c = ucCave(); let n = 0, s = 0; if (c) for (const t of ugTiles(c)) { n++; if (ucSaw(ME, t)) s++; }
  UI.ucPart = { of: S.uc, at: S.tick, f: n ? Math.floor((s * 100) / n) : 0 }; return UI.ucPart.f;
}
/** Have you a way of your own down to it? (Each colony may dig one.) */
function ucxWay() { return !!(S && S.tunnels && S.tunnels.some((T) => T.deep && T.by === ME)); }
/** Have you heard it (a Survey of yours), and not dug down to it yourself? */
function ucxHeard() { return !!(S && S.uc && S.uc.heard && S.uc.heard[ME] && !ucxWay()); }
/** Your Tunneler for the dig: the one whose panel is open, else one already down in a cave, else any. */
function ucxTunneler() {
  const l = S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].tunneler), low = (u) => (ugRow(u.y) && !u.tnF && !u.tnI ? 1 : 0);
  return l.find((u) => UI.sheetKind === 'bot' && UI.sheetFor === u.id && low(u)) || l.sort((a, b) => low(b) - low(a) || (a.task ? 1 : 0) - (b.task ? 1 : 0) || a.id - b.id)[0] || null;
}
/** Is Tunneler u (yours) at the dig down, not stopped? */
function ucxDigging(u) { const q = S.uc && S.uc.digs && u.owner === ME ? S.uc.digs.find((e) => e.o === ME && e.u === u.id) : null; return !!q && q.st !== 'stop'; }
/** The Tunneler that can go on with the dig: one in the cave it was begun in, else ucxTunneler. */
function ucxDigger() {
  const q = S.uc.digs.find((e) => e.o === ME), c = q && q.f >= 0 ? ugCaveAt(q.f) : null;
  return (c && S.bots.find((u) => !u.dead && u.owner === ME && BOTS[u.type].tunneler && !u.tnF && !u.tnI && ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y))) === c)) || ucxTunneler();
}
/** Minutes in words: 'about a minute', '9 minutes', 'over an hour'. */
function ucxMins(s) { const m = Math.round(s / 60); return s < 90 ? 'about a minute' : m > 60 ? 'over an hour' : `${m} minutes`; }
/** A dig's price and time, item by item (what storage lacks of it in red). */
function ucxPrice(P) { return `<div class="lk-price">${GOODS.filter((g) => P.cost && P.cost[g]).map((g) => `<span class="lk-g${P.short && P.short[g] ? ' short' : ''}"><i class="gi ${g}"></i>${P.cost[g]} ${GOOD[g].name}</span>`).join('')}<span class="lk-time">about <b>${fmtClock(P.secs)}</b></span></div>`; }

/* ------------------------------------------------------------------ looking at it */

/** Is there a view of the cavern to turn to? */
function ucxSeen() { return dlKnown(); }
/** Look at the cavern: at tile (x, y) of the grid, else where you looked last, else what you have down there, else the foot of a way down and the ground before it. */
function ucxGo(x, y) {
  if (S && S.ug && !ucxSeen()) dlLaid(); // (it has only just opened, or the game has only just been loaded: no frame has laid it out yet)
  if (!ucxSeen()) return;
  if (x === undefined) {
    const D = DL.D, B = UI.ucAt && UI.ucAt.of === S.ug ? UI.ucAt : null, b = S.buildings.find((q) => !q.dead && q.owner === ME && ucAt(tIdx(q.x, q.y))), T = dlWays()[0], t = T ? dlEnds(T).b : -1;
    [x, y] = B ? [B.x, B.y] : b ? [b.x + 0.5, b.y + 0.5] : t >= 0 ? dlInward((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5) : [D.x0 + D.w / 2, D.y0 + D.h / 2];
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
    if (v.ph === 'hush' || v.ph === 'wake') return { tone: 'red', head: 'Rockfall coming', text: `Rock will fall in ${ucxName()} inside the rings. Move your robots out of them. Stop drills halves the damage.`, time: left };
    if (v.ph === 'rest') return ucxHurt(v, { tone: 'calm', head: UCX_NAME(), text: `The rockfall is over.${left ? ' No more rock will fall for now.' : ''}`, time: left });
  } else {
    if (v.ph === 'hush') return { tone: 'red', head: 'Murmur attack coming', text: `${mine ? 'Your drilling woke the Murmur' : 'The Murmur are awake'}. The ground is shaking. They will attack in ${ucxName()}, ${way}.`, time: left, go: ucxRootAt(v) };
    if (v.ph === 'wake') return { tone: 'red', head: `Murmur attack in ${ucxName()}`, text: mine ? `They came ${way} and are attacking what you have there.` : v.held ? `They came ${way}. They attack another colony first, and anything in their way.` : `They came ${way}. They are attacking another colony, not yours.`, time: '', go: ucxRootAt(v) };
    const h = ucHarrow(); // (too big for the tunnels: it stays until it is killed)
    if (h && !v.broken) return { tone: 'red', head: `A Harrow in ${ucxName()}`, text: 'It is too big for the tunnels, so it stays there until you kill it. Railgunners and Torches hurt it most.', time: '', go: ucSaw(ME, tIdx(Math.floor(h.x), Math.floor(h.y))) ? [h.x, h.y] : null };
    if (v.ph === 'rest') return ucxHurt(v, { tone: 'calm', head: UCX_NAME(), text: h ? 'The Harrow is still there, until you kill it.' : 'The Murmur are gone. The hum is low again.', time: left });
  }
  const end = v.off ? 'rock falls' : 'the Murmur attack', sinks = v.stir > 3 ? (v.off ? ' The strain is going down.' : ' The hum is going down.') : '', tone = v.ph === 'loud' || v.stir >= UC.loud ? 'amber' : '';
  if (v.broken) return ucxHurt(v, { tone, head: UCX_NAME(), text: '', time: '' });
  if (v.stopped && !v.drills) return { tone, head: UCX_NAME(), text: `Your drills are stopped.${sinks}`, time: '' };
  if (v.eta > 0 && isFinite(v.eta)) return { tone, head: UCX_NAME(), text: `${ds} At this pace ${end} in ${ucxMins(v.eta)}. ${few} can work without risk.`, time: '' };
  return { tone, head: UCX_NAME(), text: n ? `${ds} That is few enough to be safe.${sinks}` : idle ? `${v.mine === 1 ? 'Your drill there is' : `Your ${v.mine} drills there are`} not at work just now.${sinks}` : `No drills at work.${sinks || ` ${few} can work without risk.`}`, time: '' };
}
/** The same (w) when something of yours down there is broken: that first, and what it takes. */
function ucxHurt(v, w) {
  if (!v.broken) return w;
  const n = v.still, m = v.broken - n, head = n ? `${n} of your drills ${n === 1 ? 'is' : 'are'} broken` : `${m} of your buildings ${m === 1 ? 'is' : 'are'} broken`;
  const over = !v.off && ucHarrow() ? 'The Harrow is still there, until you kill it. ' : v.ph === 'rest' ? (v.off ? 'The rockfall is over. ' : 'The attack is over. ') : '';
  return { ...w, tone: 'amber', head, text: `${over}${n ? `Broken drills don't work until they are repaired${v.mend ? '' : ': Workers are on it'}.${m ? ` ${m} more building${m === 1 ? ' is' : 's are'} badly damaged too, but still ${m === 1 ? 'stands' : 'stand'}.` : ''}` : `Broken guns don't fire until they are repaired${v.mend ? '.' : ': Workers are on it.'}`}` };
}
/** The meter, 0 to 100: the hum, or the strain. In the silence it is empty and dark. */
function ucxMeter(v) {
  const dead = !v.off && (v.ph === 'hush' || v.ph === 'wake'), w = dead ? 0 : clamp(Math.round(v.stir || 0), 0, 100), loud = UC.loud;
  return `<div class="uc-hum${dead ? ' dead' : w >= loud ? ' loud' : ''}" title="${v.off ? 'The strain on the roof. When the bar is full, rock falls' : 'How loud the hum is. When the bar is full, the Murmur attack'}"><small>${v.off ? 'Strain' : 'Hum'}</small><div class="uc-bar"><i style="width:${w}%"></i><u style="left:${loud}%"></u></div></div>`;
}
/** Stop drills while any runs, Start drills while any is stopped (Start all, with both), and what is broken mended. */
function ucxDrillBtn(v) {
  if (watchingOnly()) return '';
  const any = (v.mine ?? v.drills) > 0 || v.stopped, run = any && !v.stopped, off = v.stopped || v.rest, awake = v.ph === 'wake' || v.ph === 'hush';
  const mend = v.mend > 0 && v.ph !== 'wake', have = mend ? playerGoods(ME).cement || 0 : 0;
  const btn = (on, text, main, tip) => `<button class="btn small${main ? ' primary' : ''}" data-uchush="${on}" title="${tip}">${text}</button>`;
  return (mend ? `<button class="btn small${v.broken ? ' primary' : ''}" data-ucmend="1"${have < 1 ? ' disabled' : ''} title="Workers repair all your damaged buildings down there, drills first${have < v.mend ? `. You have ${Math.floor(have)} Cement, not enough for all of them` : ''}">Repair: ${v.mend} Cement</button>` : '')
    + (run ? btn(1, 'Stop drills', false, 'Stops all your Crystal Taps, Ore Mines and Quarries down there until you start them again') : '')
    + (off && !(run && awake) ? btn(0, run ? 'Start all' : 'Start drills', !v.broken && !run, 'Starts all your Crystal Taps, Ore Mines and Quarries down there again') : '');
}

/* ------------------------------------------------------------------ the card at the top left */

/** What the card has to say now: a list of 'hum', 'dig', 'open', 'next' and 'find' (none: no card). */
function ucxCardFor() {
  if (!S || !S.ug || !S.uc || watchingOnly()) return [];
  if (dlAt()) { if (UI.ucBeen !== S.ug) ucxLooked(true); UI.ucBeen = S.ug; UI.ucAt = { of: S.ug, x: R.cam.x, y: R.cam.y }; }
  const v = ucxNow(), own = v.mine ?? v.drills, free = v.free ?? 2, l = [], panel = UI.sheetKind === 'bot' && $('sh-uc') && $('sh-uc').querySelector('.lk-foot'); // (a Tunneler's panel that says the same)
  const near = v.known && (own > 0 || v.there || v.foe === ME || dlAt()), up = v.ph === 'hush' || v.ph === 'wake' || v.ph === 'loud';
  if (near && (up || v.stopped || v.broken || v.drills > free || (v.ph === 'rest' && v.left > 0) || (dlAt() && (v.drills || v.stir > 0))) && !(UI.sheetKind === 'cave' && ucxIsDeep(UI.sheetFor))) l.push('hum');
  if (ucDigOf(ME)) { UI.ucDug = S.ug; if (!panel) l.push('dig'); }
  else if (ucxWay() && !ucxBeen()) l.push('open');
  else if (ucxWay()) { const N = !up && ucxNext(); if (N && (N.rail || !ucxPutAway())) l.push('next'); }
  else if (ucxHeard() && !v.known && UI.ucLater !== S.ug && !panel) l.push('find');
  return l;
}
/** Was the view down your way in this game before, on this device (kept for the last such game: a save made before a robot of yours has gone in doesn't show it)? `put`: now it is. */
function ucxLooked(put) {
  const T = (S.tunnels || []).find((o) => o.deep && o.by === ME), k = T ? [S.seed, S.W, ...T.p].join(':') : ''; if (!k) return false;
  try { if (put) localStorage.setItem('terrafall.underway', k); return localStorage.getItem('terrafall.underway') === k; } catch (e) { return false; } // (storage blocked)
}
/** Have you been in? Once the view has been down there; in a game loaded since, or joined again, as this device or the game itself shows it (ucxLooked, ucBeenIn). */
function ucxBeen() {
  if (UI.ucBeen !== S.ug && UI.ucDug !== S.ug) { if (ucBeenIn(ME) || ucxLooked()) UI.ucBeen = S.ug; else UI.ucDug = S.ug; } // (looked at once)
  return UI.ucBeen === S.ug;
}
function ucCard() {
  const el = $('uc-card'); if (!el) return;
  const l = ucxCardFor();
  if (!l.length) { if (!el.hidden && !pressIn(el)) { el.hidden = true; el.dataset.html = ''; } return; }
  let tone = '';
  const h = l.map((k) => {
    if (k === 'find') return ucxFindHtml(ucxTunneler(), true);
    if (k === 'dig') return ucxDigHtml(true);
    if (k === 'next') return ucxNextHtml(ucxNext());
    if (k === 'open') return `<div class="ev-head"><b>The way down is open</b></div><div class="lk-foot"><span class="ev-desc">You have reached ${esc(ucxName())}. The way down can't be closed again and anyone can use it, so guard it. Keep guards at your base too: it is a long way back up.</span><button class="btn small primary" data-ucgo="1">Go</button></div>`;
    const v = ucxNow(), w = ucxWords(v), B = ucxDrillBtn(v); tone = w.tone;
    return `<div class="ev-head"><b>${esc(w.head)}</b>${w.time ? `<span class="ev-time">${w.time}</span>` : ''}</div>${ucxMeter(v)}<div class="lk-foot${B.split('<button').length > 2 ? ' uc-many' : ''}"><span class="ev-desc">${esc(w.text)}</span>${B}${w.go || !dlAt() ? `<button class="btn small" data-ucgo="${w.go ? w.go.map((q) => q.toFixed(1)).join(',') : 1}">Go</button>` : ''}</div>`; // (with the view there already it would do nothing)
  }).map((q) => `<div class="lk-live">${q}</div>`).join('');
  if (liveHtml(el, h)) ucxBind(el);
  el.classList.toggle('amber', tone === 'amber'); el.classList.toggle('red', tone === 'red');
  el.hidden = false;
}
/** Your way down, and what is still to do there: { T, P: the road (ucxRoad), held: you have a building there } while that is a road (the way's own, or one to an Outpost there) or a first building; else null. */
function ucxNext() {
  const T = S.tunnels && S.tunnels.find((o) => o.deep && o.by === ME); if (!T) return null;
  const held = ucxNow().held > 0, P = ucxRoad(T), rail = held && UI.ucNextRail !== S.ug ? ucxRailOn() : 0;
  if (rail) return { T, P, held, rail };
  return held && !P.list.length && !P.why ? null : { T, P, held };
}
/** Your Outposts down there (their ids), and: is the next step put away (Later)? Until an Outpost stands there that didn't then: its road is a new question. */
function ucxPosts() { return ucHeld(ME).filter((b) => b.type === 'outpost').map((b) => b.id); }
function ucxPutAway() { const N = UI.ucNext; return !!N && N.of === S.ug && ucxPosts().every((id) => N.posts.includes(id)); }
/** The cave above that your rail from down there ends in, while no track goes on from it to your base or anywhere else (its number; 0: none, or that link is under way). */
function ucxRailOn() {
  if (S.watch || !S.hubs && !S.rail) return 0;
  const C = ucCave(), N = C && linkNet().c, q = N && N[C.id] && N[C.id].to.find((e) => e[0] && N[e[0]]); if (!q) return 0;
  return N[q[0]].to.some((e) => !ucxIsDeep(e[0])) || linkLive().some((h) => h.ends.some((e) => e.cave === q[0]) && !h.ends.some((e) => ucxIsDeep(e.cave))) ? 0 : q[0];
}
/** The road from way T's foot to your own, and to your Outposts there (ucRoadPlan), looked at again when roads, tunnels or buildings change, and every few seconds. */
function ucxRoad(T) {
  const Q = UI.ucRoad, k = `${T.id}:${S.roadVer || 0}:${S.planVer || 0}:${S.tunnels.length}:${S.territoryVer || 0}:${ucxPosts()}`;
  if (Q && Q.of === S && Q.k === k && Math.abs(S.time - Q.at) < 6) return Q.P;
  const P = ucRoadPlan(ME, T.id); UI.ucRoad = { of: S, k, at: S.time, P }; return P;
}
/** The Lay road button for way T, with its price; '' when there is nothing to lay. */
function ucxRoadBtn(T, P, main) {
  if (!P.list.length || watchingOnly()) return '';
  const can = canAffordRoad(ME, P.goods), n = P.list.length;
  return `<button class="btn small${main ? ' primary' : ''}" data-ucroad="${T.id}"${can ? '' : ' disabled'} title="${P.posts ? `Road to your Outpost${P.posts === 1 ? '' : 's'} down there${P.up ? '' : ', and through the way down to your roads on the surface'}` : 'Road from the bottom of the way down, through it, to your roads on the surface'}. Free Workers pave it">Lay road: ${n} tile${n === 1 ? '' : 's'}, ${costText(P.goods)}</button>`;
}
/** You have been in, and have nothing there yet, or no road to it: what to do next. */
function ucxNextHtml(N) {
  const { T, P, held } = N, post = `your Outpost${P.posts > 1 ? 's' : ''}`, last = P.up && P.posts > 0, gap = !P.up && T.p.some((t) => S.road[t] && wayOwner(t) === ME); // (last: the way has its road, an Outpost there has none yet; gap: there is road of yours at the way, but it doesn't get to your own: a tile was torn up, or it was never finished)
  const road = P.why ? P.why : P.list.length ? `Haulers only drive on roads: lay ${gap && !P.posts ? 'what is missing.' : last ? `the rest, to ${post}.` : P.posts ? `one from ${post} up to your own.` : 'one up to your own.'}` : P.pending ? `Workers are paving the road down: ${P.pending} tile${P.pending === 1 ? '' : 's'} to go.` : 'Your road runs all the way down.';
  const foot = (b) => `<div class="lk-foot uc-many">${b}<button class="btn small" data-ucnext="${N.rail ? 'rail' : 1}" title="Put this away">Later</button></div>`; // (as many buttons as there are: they go on to a second line)
  if (N.rail) { const c = linkName(N.rail); return `<div class="ev-head"><b>Next: rail on to your base</b></div><div class="ev-desc uc-say">Your track from down here ends in ${esc(c)}. Link that cave with your base too, or the goods from down here stay in the station.</div>${foot(`<button class="btn small primary" data-uclink="${N.rail}">Link ${esc(c)} by rail</button>`)}`; }
  return `<div class="ev-head"><b>${held ? (last ? `No road to ${post} yet` : gap ? 'Your road down has a gap' : 'No road down yet') : 'Next: build an Outpost'}</b></div><div class="ev-desc uc-say">${held ? '' : 'Build an Outpost beside the way up: it claims the land around it and garrisons warbots. '}${esc(road)}</div>
    ${foot(`${held ? '' : '<button class="btn small primary" data-ucplace="outpost">Outpost</button>'}${ucxRoadBtn(T, P, held)}`)}`;
}
/** A Survey has heard it: what that means, the price of the dig and its time, and Dig down with Tunneler u. */
function ucxFindHtml(u, card) {
  // (With no Tunneler, and before one can start, the price and the time stand there all the same.)
  const P = ucDigPlan(ME, u ? u.id : 0), nest = card && !(u && u.task) && ucxNest(u), why = !u ? 'You need a Tunneler down in one of your caves.' : P.why && P.fix ? `${P.why} ${P.fix}.` : P.why;
  return `${card ? '<div class="ev-head"><b>A huge cavern is under your caves</b></div>' : '<div class="section-label">Dig down</div>'}
    <div class="ev-desc uc-say">${card ? 'Your Survey found it far below. It is larger than any cave.' : 'A huge cavern is under this cave.'} Once open, the way down can't be closed again.${nest ? ' <b>There is a Murmur nest in that cave.</b> Clear it with warbots first, or your Tunneler may be destroyed.' : ''}</div>
    ${ucxPrice(P)}${!why && P.short && Object.keys(P.short).length ? `<div class="ev-desc uc-say">Short of ${esc(costText(P.short))}: it starts with what you have and waits for the rest.</div>` : ''}
    <div class="lk-foot"><span class="ev-desc">${why ? esc(why) : 'Fuel and Cement are used bit by bit as it digs.'}</span>${why && u && card ? '<button class="btn small" data-ucbot="1">Tunneler</button>' : ''}<button class="btn small primary" ${card ? '' : 'id="sh-ucdig" '}data-ucdig="${u ? u.id : 0}"${why ? ' disabled' : ''}>Dig down</button>${card ? '<button class="btn small" data-uclater="1" title="Put this away. Your Tunneler\'s panel offers the dig whenever it stands in a cave">Later</button>' : ''}</div>`;
}
/** Does a Murmur nest live in the cave Tunneler u is in (or, with none down there, in any cave of yours)? */
function ucxNest(u) {
  if (typeof wildOn !== 'function' || !wildOn()) return false;
  const c = u && ugRow(u.y) ? ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y))) : null;
  return S.buildings.some((b) => { if (b.dead || !isWild(b.owner) || !ugRow(b.y)) return false; const q = ugCaveAt(tIdx(b.x, b.y)); return !!q && !q.deep && (c ? q === c : ugView(q) >= 3 && ugKnownAt(b.x, b.y)); });
}
/** The dig under way: how far, how long yet, what it waits for. */
function ucxDigHtml(card) {
  const d = ucDigOf(ME), q = S.uc.digs.find((e) => e.o === ME), id = q ? q.u : 0, u = id && getE(id), wait = d.st === 'wait', off = d.st === 'stop' || !u || u.dead;
  const next = off && ucxDigger(), P = next && ucDigPlan(ME, next.id), anew = !!(P && P.anew);
  const text = off ? `Stopped at ${d.pct}%. Your progress is kept: ${anew ? `a Tunneler in that cave can go on. In the cave yours is in now it would start from the beginning${P.why ? '' : `: ${costText(P.cost)}, ${fmtClock(P.secs)}`}.` : 'any Tunneler of yours in that cave can go on.'}` : wait ? `<span class="lk-wait">It waits: ${esc(d.why || 'it is short of goods')}.</span>` : `About ${fmtClock(d.left)} to go.`;
  return `<div class="ev-head"><b>${off ? 'The dig down is stopped' : 'Digging down'}</b><span class="ev-time">${d.pct}%</span></div><div class="uc-bar dig"><i style="width:${d.pct}%"></i></div>
    <div class="lk-foot"><span class="ev-desc">${text}</span>${off ? (next ? `<button class="btn small primary" data-ucdig="${next.id}"${P && P.why ? ` disabled title="${esc(P.why)}"` : ''}>${anew ? 'Start again here' : 'Dig on'}</button>` : '') : `<button class="btn small" data-ucstop="${id}">Stop</button>`}${card && u && !u.dead ? '<button class="btn small" data-ucbot="1">Go</button>' : ''}</div>`;
}
/** Bind those buttons inside el. */
function ucxBind(el) {
  const on = (sel, f) => { for (const b of el.querySelectorAll(sel)) b.onclick = (e) => { e.stopPropagation(); f(b); }; }, no = (r) => { sfx('error'); toast(r.why, 'warn'); };
  const after = () => { UI.ucQ = null; ucCard(); refreshSheet(); };
  on('[data-ucdig]', (b) => { const P = ucDigPlan(ME, +b.dataset.ucdig); act('ucDig', [+b.dataset.ucdig], (r) => { if (r && r.why) { no(r); return; } sfx('order'); toast(`Digging down: ${fmtClock(P.secs)} ${P.secs < ucDigSecs() ? 'to go' : 'in all'}.`, 'info'); after(); }); });
  on('[data-ucmend]', () => act('ucMend', [], (r) => { if (r && r.why) { no(r); return; } sfx('order'); toast(`Workers repair ${r.n} building${r.n === 1 ? '' : 's'} there: ${r.cost} Cement.${r.left ? ` ${r.left} more need Cement.` : ''}`, 'info'); after(); }));
  on('[data-ucroad]', (b) => act('ucRoad', [+b.dataset.ucroad], ({ laid, why }) => { UI.ucRoad = null; if (why) { no({ why }); return; } sfx('place'); toast(`Planned ${laid} road tile${laid === 1 ? '' : 's'}: free Workers pave them.`, 'info'); after(); }));
  on('[data-ucplace]', (b) => { sfx('click'); const T = S.tunnels.find((o) => o.deep && o.by === ME); if (T && !dlAt()) { const t = dlEnds(T).b; ucxGo((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); } enterPlaceMode(b.dataset.ucplace); });
  on('[data-ucnext]', (b) => { sfx('click'); if (b.dataset.ucnext === 'rail') UI.ucNextRail = S.ug; else UI.ucNext = { of: S.ug, posts: ucxPosts() }; ucCard(); });
  on('[data-uclink]', (b) => linkStart(linkCaveTile(S.ug.c[+b.dataset.uclink - 1], -1)));
  on('[data-ucstop]', (b) => act('boreStop', [+b.dataset.ucstop], () => { sfx('order'); after(); }));
  on('[data-uchush]', (b) => { const stop = +b.dataset.uchush; act('ucHush', [stop], (r) => { if (r && r.why) { no(r); return; } sfx('order'); toast(stop ? 'Your drills down there are stopped.' : 'Your drills down there are at work again.', 'info'); after(); }); });
  on('[data-uclater]', () => { sfx('click'); UI.ucLater = S.ug; ucCard(); });
  on('[data-ucbot]', () => { const q = S.uc.digs && S.uc.digs.find((e) => e.o === ME), u = (q && getE(q.u)) || ucxTunneler(); if (!u || u.dead) return; sfx('click'); centerOn(u.x, u.y); if (selectable(ME, [u.id]).length) selectBots([u.id], false); openBotSheet(u); });
  on('[data-ucgo]', (b) => { const p = b.dataset.ucgo.split(',').map(Number); if (p.length === 2) ucxGo(p[0], p[1]); else { UI.ucAt = null; ucxGo(); } });
}

/* ------------------------------------------------------------------ on a Tunneler's panel */

/** Keep #sh-uc on Tunneler u's panel up to date (tunBotSync). True while it digs down (its Stop is there). */
function ucPanel(u) {
  const el = $('sh-uc'); if (!el) return false;
  const low = ugRow(u.y) && !u.tnF && !u.tnI, c = low && ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y))), d = S.uc ? ucDigOf(ME) : null, mine = ucxDigging(u);
  let h = '';
  if (!S.ug || u.owner !== ME) h = '';
  else if (d && (mine || low)) h = '<div class="section-label">Dig down</div>' + ucxDigHtml(false);
  else if (ucxHeard() && c && !c.deep) h = ucxFindHtml(u, false);
  else if (ucxHeard() && !low) h = '<p class="hint"><b>Dig down</b>: a huge cavern is under your caves. Drive the Tunneler into one of them and it can dig there.</p>';
  else if (c && !c.deep && !ucxWay()) h = `<p class="hint">${typeof wildOn === 'function' && wildOn() ? 'There is a hum from below this cave.' : 'There is a hollow space below this cave.'} <b>Survey</b> (V) to find out what is there.</p>`;
  if (liveHtml(el, h)) { ucxBind(el); if (typeof markSheetKeys === 'function') markSheetKeys(); }
  return mine;
}

/* ------------------------------------------------------------------ the cavern's own panel */

/** Its live part (refreshCaveSheet, for the cave with c.deep). */
function ucxSheet(c) {
  const v = ucxNow(), kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, k = ugView(c), res = {}, mine = {}; let h = '';
  if (v.known) { const w = ucxWords(v), B = ucxDrillBtn(v); h += `<div class="uc-box ${w.tone}">${w.head !== UCX_NAME() ? `<b>${esc(w.head)}</b>` : ''}${ucxMeter(v)}<div class="lk-foot${B.split('<button').length > 2 ? ' uc-many' : ''}"><span class="ev-desc">${esc(w.text)}</span>${B}</div></div>`; }
  if (k >= 3) { for (const t of ugTiles(c)) if (S.res[t] && ucxSaw(t)) { const g = RES[S.res[t]].good; res[g] = (res[g] || 0) + S.amt[t]; } h += kv('Deposits seen', Object.keys(res).map((g) => `${Math.round(res[g])} ${GOOD[g].name}`).join(', ') || 'none so far'); }
  else h += kv('Known', 'only its outline: no robot of yours has been in yet');
  if (k >= 3 && !watchingOnly()) { const f = ucxSeenPart(); if (f < 100) h += kv('Seen', `${f}%. Black on the small map: no robot of yours has been there yet`); }
  const n = v.ways ?? dlWays().length; h += kv('Ways down', n ? `${n === 1 ? 'one' : n}, open to anyone` : 'none');
  if (!S.watch) {
    for (const b of S.buildings) if (!b.dead && b.owner === ME && b.y >= S.H && !BDEFS[b.type].portal && ucAt(tIdx(b.x, b.y))) mine[b.type] = (mine[b.type] || 0) + 1;
    const l = Object.keys(mine).map((y) => (mine[y] > 1 ? `${mine[y]} ${BDEFS[y].name}s` : BDEFS[y].name)); h += kv('Yours there', l.length ? esc(l.slice(0, 4).join(', ')) + (l.length > 4 ? ' and more' : '') : 'nothing yet');
    if (S.terr) h += kv('Territories', 'none down here: only the surface counts');
    const Q = linkNet().c[c.id]; if (Q) h += kv('By rail', Q.to.length ? `<span class="lk-ok">linked with ${esc(linkNames(Q.to.map((q) => linkName(q[0], q[1]))))}</span>${ucxRailOn() ? `, but no farther: ${esc(linkName(ucxRailOn()))} has no rail link to your base yet` : ''}` : Q.cut ? `<span class="err">cut off: ${esc(Q.cut)}</span>` : 'not linked');
  }
  const el = $('sh-cave'); if (liveHtml(el, h)) ucxBind(el);
}
/** The panel's lasting hint. */
function ucxHint() {
  return typeof wildOn === 'function' && wildOn()
    ? 'Crystal Taps, Ore Mines and Quarries down here raise the hum. Two can work without risk. Each one more makes the Murmur attack sooner. When the hum stops, they are about to attack.'
    : 'Crystal Taps, Ore Mines and Quarries down here strain the roof. Two can work without risk. Each one more makes rock fall sooner. Rings on the floor show where it will fall.';
}

/* ------------------------------------------------------------------ the way down itself */

/** The way down at grid tile t, either end of it, that you can see: { T, up: t is its foot, down in the cavern }, or null. */
function ucxWayAt(t) {
  if (!S || !S.uc || !S.uc.open || !R.ug) return null;
  const T = (S.tunnels || []).find((o) => o.deep && (o.p[0] === t || o.p[1] === t)); return T && ugKnownAt(t % S.W, (t / S.W) | 0) ? { T, up: T.p[1] === t } : null;
}
/** What it is called at that end: 'Way up to Cave 3', 'Way down to the Underway'. */
function ucxWayName(T, up) { const c = ugCaveAt(T.p[0]); return up ? `Way up to ${c ? linkName(c.id) : 'the caves'}` : `Way down to ${ucxName()}`; }
/** Its panel. */
function ucxWaySheet(T, up) {
  R.selected = 0; R.selTile = -1; UI.selBot = 0; UI.ucWay = { id: T.id, up };
  openSheet('ucway', T.id, `<div class="sheet-title"><div class="lk-tt"><h3>${esc(ucxWayName(T, up))}</h3><div class="sub">${T.by === ME ? 'You dug it' : `${esc(playerName(T.by))} dug it`}: open to everyone</div></div></div>
    <div id="sh-ucway"></div><p class="hint">Robots use it by themselves when you send them through. Haulers and trains need road or track over both its ends. You can't build on it or close it, so guard it from beside it.</p>`);
  refreshSheet();
}
/** Its live part (refreshSheet). */
function ucxWayRefresh() {
  const T = (S.tunnels || []).find((o) => o.deep && o.id === UI.sheetFor), el = $('sh-ucway'); if (!T || !el) { closeSheet(); return; }
  const kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, up = !!(UI.ucWay && UI.ucWay.up), P = S.watch ? null : ucxRoad(T);
  let h = kv('Road', tunRoad(T) ? '<span class="ok">runs through it</span>' : P && P.pending ? `being paved: ${P.pending} tile${P.pending === 1 ? '' : 's'} to go` : 'none through it yet') + kv('Track', tunRail(T) ? '<span class="ok">runs through it</span>' : 'none through it yet');
  if (P && P.why && !tunRoad(T)) h += `<p class="hint">${esc(P.why)}</p>`;
  h += `<div class="btn-row uc-waybtn">${P ? ucxRoadBtn(T, P, true) : ''}<button class="btn small" data-ucend="${up ? T.p[0] : T.p[1]}">${up ? 'Look at its top' : 'Look down there'}</button></div>`;
  if (liveHtml(el, h)) { ucxBind(el); for (const b of el.querySelectorAll('[data-ucend]')) b.onclick = () => { const t = +b.dataset.ucend; sfx('click'); if (up) centerOn((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); else ucxGo((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5); ucxWaySheet(T, !up); }; }
}
/** Their names over the map, below ground (linkTags): on each end you can see, near enough to read. */
function ucxWayTags(ctx, z, v0, v1) {
  if (!S.uc || !S.uc.open || z < 13) return;
  for (const T of S.tunnels || []) if (T.deep) for (const t of T.p) {
    const x = (t % S.W) + 0.5, y = ((t / S.W) | 0) + 0.5; if (x < v0.x - 2 || x > v1.x + 2 || y < v0.y - 2 || y > v1.y + 2 || !ugKnownAt(x | 0, y | 0)) continue;
    const p = worldToScreen(x, y), f = clamp(z * 0.3, 10, 13), up = t === T.p[1], name = ucxWayName(T, up), w = linkPillWide(ctx, name.toUpperCase(), f).w / 2, dy = z * 0.9 + f, dx = z * 0.9 + w;
    // (under it, over it or beside it: where it lies on the fewest buildings and names, or the portal of a tunnel right by it couldn't be clicked)
    const over = ([a, b]) => { const u = Math.floor; let n = 2 * R.linkHit.filter((h) => h.x < p.x + a + w && h.x + h.w > p.x + a - w && h.y < p.y + b + f && h.y + h.h > p.y + b - f).length; for (let j = u(y + (b - f) / z); j <= u(y + (b + f) / z); j++) for (let i = u(x + (a - w) / z); i <= u(x + (a + w) / z); i++) if (inMap(i, j) && S.bAt[tIdx(i, j)]) n++; return n; };
    const [a, b] = [[0, dy], [0, -dy], [dx, 0], [-dx, 0]].map((q) => [over(q), q]).reduce((m, q) => (q[0] < m[0] ? q : m))[1]; linkPill(ctx, { way: T, up, name }, p.x + a, p.y + b, f, '', '', UI.sheetKind === 'ucway' && UI.sheetFor === T.id);
  }
}

/* ------------------------------------------------------------------ the minimap over it */

/** The minimap's scale over the cavern, and the grid tile at its top left corner: { s, x, y }. */
function ucxMini() { const D = DL.D, tall = MM.h > 200 && MM.w < 200, top = tall ? 64 : MM.h * 0.25, end = MM.h - (tall ? 42 : 0), s = Math.min(MM.w / (D.w + 3), (end - top) / (D.h + 3)); return { s, x: D.x0 + D.w / 2 - MM.w / s / 2, y: D.y0 + D.h / 2 - (top + end) / 2 / s }; } // (below the switch between the levels, which is two rows high here; and, with the height for it, above FIND and the view buttons: the first bit you see of it is often in that corner)
/** The place under (fx, fy) of the minimap (0 to 1 across and down). */
function ucxMiniAt(fx, fy) { const M = ucxMini(), D = DL.D; return { x: clamp(M.x + (fx * MM.w) / M.s, D.x0, D.x0 + D.w), y: clamp(M.y + (fy * MM.h) / M.s, D.y0, D.y0 + D.h) }; }
function ucMinimap(ctx) {
  const D = DL.D, M = ucxMini(), v = ucxNow(), u = 1 / M.s, all = !!UI.watch || S.winner >= 0, col = (o) => PLAYER_COLORS[o] || '#fff';
  const see = (o, x, y) => all || !foes(o, ME) || ucxSaw(Math.floor(y) * S.W + Math.floor(x)); // (what is a foe's, or the Murmur's, or nobody's: only on ground that has been seen)
  ctx.fillStyle = '#040308'; ctx.fillRect(0, 0, MM.w, MM.h);
  const G = ucxGround(M, v, all, MM.canvas.width / MM.w); if (G) ctx.drawImage(G, 0, 0, MM.w, MM.h);
  ctx.save(); ctx.scale(M.s, M.s); ctx.translate(-M.x, -M.y);
  ctx.lineCap = ctx.lineJoin = 'round';
  if (ucxDead(v) && D.veins[v.root]) ucxVein(ctx, D.veins[v.root], u, true); // (the root they come along, over ground nobody has seen too: the warning names it)
  for (const [o, p] of ucxLand()) if (all || !foes(o, ME)) { ctx.strokeStyle = col(o); ctx.lineWidth = u * 1.1; ctx.stroke(p); } // (your border, and your allies')
  const ways = dlWays(); for (const T of S.tunnels || []) if (T.deep) { const e = dlEnds(T).b; if (!ways.includes(T) && !see(-1, e % S.W, (e / S.W) | 0)) continue; ctx.fillStyle = '#ffca7a'; ctx.strokeStyle = '#1a1206'; ctx.lineWidth = u; ctx.beginPath(); ctx.arc((e % S.W) + 0.5, ((e / S.W) | 0) + 0.5, Math.max(0.9, u * 2.6), 0, 7); ctx.fill(); ctx.stroke(); }
  const b0 = Math.max(1.3, u * 3); for (const b of S.buildings) if (!b.dead && b.y >= D.y0 && ugKnownAt(b.x, b.y) && see(b.owner, b.x, b.y)) { ctx.fillStyle = '#0a0d12'; ctx.fillRect(b.x + 0.5 - b0 / 2 - u * 0.6, b.y + 0.5 - b0 / 2 - u * 0.6, b0 + u * 1.2, b0 + u * 1.2); ctx.fillStyle = col(b.owner); ctx.fillRect(b.x + 0.5 - b0 / 2, b.y + 0.5 - b0 / 2, b0, b0); }
  const r0 = Math.max(1, u * 2.2); for (const q of S.bots) if (!q.dead && !q.inside && q.y >= D.y0 && ugKnownAt(q.x | 0, q.y | 0) && (isArmy(q) || isWildBot(q)) && see(q.owner, q.x, q.y)) { ctx.fillStyle = isWildBot(q) ? '#ff5fd0' : MM_WARBOT[q.owner] || '#fff'; ctx.fillRect(q.x - r0 / 2, q.y - r0 / 2, r0, r0); }
  for (const q of (S.uc && S.uc.rocks) || []) if (see(-1, q.x, q.y)) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = u * 1.4; ctx.beginPath(); ctx.arc(q.x + 0.5, q.y + 0.5, Math.max(1.6, u * 3), 0, 7); ctx.stroke(); }
  ctx.restore();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  if (typeof drawCmdMinimap === 'function') { ctx.save(); ctx.translate(-M.x * M.s, -M.y * M.s); ctx.beginPath(); ctx.rect((D.x0 - 1.5) * M.s, (D.y0 - 1.5) * M.s, (D.w + 3) * M.s, (D.h + 3) * M.s); ctx.clip(); drawCmdMinimap(ctx, M.s); if ((S.crew || (typeof COOP !== 'undefined' && COOP.pings.length)) && typeof drawCoopMini === 'function') drawCoopMini(ctx, M.s, M.s); ctx.restore(); } // (your commanders' orders down here, over ground nobody has seen too, and what your partner points at; what of them is up in the caves is left out: it would lie on the black above)
  if (typeof RHL !== 'undefined' && RHL.on) rhlMini(ctx, M.s, M.s);
}
/** Are the Murmur roused (v: ucxNow): the roots dark but the one they take? */
function ucxDead(v) { return !v.off && (v.ph === 'hush' || v.ph === 'wake'); }
/** Vein q on the small map (u: tiles a pixel), a soft line and a bright one in it; `hot`: the root they come along. */
function ucxVein(ctx, q, u, hot) {
  const D = DL.D, w = q.of == null ? 1 : 0.6, line = (c, l) => { ctx.strokeStyle = c; ctx.lineWidth = l; ctx.beginPath(); q.p.forEach((p, k) => (k ? ctx.lineTo(D.x0 + p[0], D.y0 + p[1]) : ctx.moveTo(D.x0 + p[0], D.y0 + p[1]))); ctx.stroke(); };
  line(hot ? 'rgba(196,130,255,0.55)' : 'rgba(110,52,210,0.4)', Math.max(w * 1.6, u * (hot ? 5 : 2.6))); line(hot ? '#f0dcff' : '#a56bff', Math.max(w * 0.5, u * (hot ? 1.9 : 0.9)));
}
/**
 * The ground on the small map, cut to what has been seen (`all`: all of it): floor, lakes, chasms, roots, the mound, pillars, deposits, roads. As big as the
 * minimap in the screen's own pixels (k to each of its units), and drawn again only when something in it has changed.
 */
function ucxGround(M, v, all, k) {
  const D = DL.D, P = ucxPlan(), dead = ucxDead(v), W = S.W, know = ugView(D.c) >= 3, w = Math.round(MM.w * k), h = Math.round(MM.h * k); if (!P) return null;
  const F = all ? null : ucxFog(), res = []; if (know) for (const f of D.fields) for (const [x, y] of f.tiles) { const t = (y + D.y0) * W + x + D.x0; if (S.res[t] && (all || ucSaw(ME, t))) res.push(t); }
  if (know) for (const t of [...(S.uc.ti || []), ...(S.uc.or || [])]) if (S.res[t] && (all || ucSaw(ME, t))) res.push(t); // (the Titanium and the Ore: ucTitan, ucOre)
  const key = [w, h, M.s, dead, know, F ? F.key : 'all', S.roadVer, res.length].join(), Q = D.mini || (D.mini = { c: document.createElement('canvas'), key: '' }); if (Q.key === key) return Q.c;
  Q.key = key; Q.c.width = w; Q.c.height = h; const ctx = Q.c.getContext('2d'), u = 1 / M.s;
  ctx.setTransform(k * M.s, 0, 0, k * M.s, -k * M.s * M.x, -k * M.s * M.y); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(P, D.x0, D.y0, D.w, D.h);
  ctx.lineCap = ctx.lineJoin = 'round'; ctx.globalAlpha = dead ? 0.22 : 1; for (const q of D.veins) ucxVein(ctx, q, u, false); ctx.globalAlpha = 1;
  const m = D.mound; ctx.fillStyle = '#6f6184'; ctx.strokeStyle = '#1a1426'; ctx.lineWidth = u; ctx.beginPath(); ctx.ellipse(D.x0 + m.cx, D.y0 + m.cy, m.w / 2, m.h / 2, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#948ba6'; for (const p of D.pillars) { ctx.beginPath(); ctx.arc(D.x0 + p.x, D.y0 + p.y, Math.max(0.42, u * 1.1), 0, 7); ctx.fill(); }
  for (const r of new Set(res.map((t) => S.res[t]))) if (MM_COLORS[r]) { ctx.fillStyle = `rgb(${MM_COLORS[r].join(',')})`; ctx.fill(ugPathOf(ugTrace(new Set(res.filter((t) => S.res[t] === r)), W, 0))); } // (each field one patch, with no steps to its edge)
  ctx.strokeStyle = 'rgba(214,206,190,0.8)'; ctx.lineWidth = 0.6; ctx.beginPath(); const road = (t) => S.road[t] && S.cave[t] === 1;
  for (let y = D.y0; y < D.y0 + D.h; y++) for (let x = D.x0; x < D.x0 + D.w; x++) { const t = y * W + x; if (road(t)) for (const d of [0, 1, W]) if (road(t + d)) { ctx.moveTo(x + 0.5, y + 0.5); ctx.lineTo(((t + d) % W) + (d ? 0.5 : 0.51), (((t + d) / W) | 0) + 0.5); } }
  ctx.stroke();
  if (F) { ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(F.c, F.x, F.y, F.w, F.h); }
  return Q.c;
}
/**
 * What you and your allies have seen as a soft mask, and the ground tiles it lies on: { c, x, y, w, h, key }. The blocks (UC.block tiles) are spread into
 * each other, so that its edge runs in a curve and fades over some three tiles, with none of their corners.
 */
function ucxFog() {
  const D = DL.D, n = 4, K = ucBlocks(S.W, S.H), at = []; for (let b = 0; b < K.h; b++) for (let a = 0; a < K.w; a++) at.push(ucSaw(ME, (D.y0 + b * UC.block) * S.W + D.x0 + a * UC.block) ? 1 : 0);
  const key = at.join(''), Q = D.fog; if (Q && Q.key === key) return Q;
  const w = K.w * n, h = K.h * n, c = Q ? Q.c : document.createElement('canvas'), r = 2.6 * n, g = [], x = c.getContext('2d'); let sum = 0; c.width = w; c.height = h;
  for (let d = -Math.floor(r); d <= r; d++) { const f = Math.exp(-0.5 * sq(d / (0.95 * n))); g.push([d, f]); sum += f; }
  const pass = (from, W, H, dx, dy) => { const out = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (const [d, f] of g) s += f * from[clamp(j + d * dy, 0, H - 1) * W + clamp(i + d * dx, 0, W - 1)]; out[j * W + i] = s / sum; } return out; };
  const raw = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) raw[j * w + i] = at[Math.floor(j / n) * K.w + Math.floor(i / n)];
  const soft = pass(pass(raw, w, h, 1, 0), w, h, 0, 1), I = x.createImageData(w, h); for (let t = 0; t < soft.length; t++) I.data[t * 4 + 3] = 255 * smoothstep01(clamp((soft[t] - 0.14) / 0.66, 0, 1));
  x.putImageData(I, 0, 0); return (D.fog = { c, key, x: D.x0, y: D.y0, w: K.w * UC.block, h: K.h * UC.block });
}
/** The borders of the land colonies hold down there: [colony, its line], the tiles' steps worn off it. */
function ucxLand() {
  const D = DL.D, Q = D.land; if (Q && Q.at === S.territoryVer) return Q.l; const by = new Map();
  for (let t = D.y0 * S.W; t < S.W * S.ug.rows; t++) if (S.owner[t] >= 0 && S.cave[t] === 1) { const s = by.get(S.owner[t]); if (s) s.add(t); else by.set(S.owner[t], new Set([t])); }
  D.land = { at: S.territoryVer, l: [...by].map(([o, s]) => [o, ugPathOf(ugTrace(s, S.W, 0))]) }; return D.land.l;
}
/** Its floor, lakes and chasms as a small sharp picture (12 pixels a tile), made once a cavern. */
function ucxPlan() {
  const D = DL.D; if (D.plan) return D.plan; if (!D.floor) return null; const k = 12, c = (D.plan = document.createElement('canvas')); c.width = D.w * k; c.height = D.h * k; const x = c.getContext('2d'); x.scale(k, k);
  x.fillStyle = '#2c2438'; x.fill(D.floor.path, 'evenodd'); x.save(); x.clip(D.floor.path, 'evenodd');
  for (const [l, f, e] of [[D.lakes, '#0d1238', '#4a58b8'], [D.chasms, '#050309', '#7a6a9a']]) for (const q of l) { x.fillStyle = f; x.fill(q.path, 'evenodd'); x.strokeStyle = e; x.lineWidth = 0.32; x.stroke(q.path); }
  x.restore(); x.strokeStyle = '#8a78b0'; x.lineWidth = 0.4; x.lineJoin = 'round'; x.stroke(D.floor.path); return c;
}
/** The switch by the minimap (ugTag): SURFACE or CAVES, as ever; below ground, once you know the cavern, a row under it: down to it, or up to the caves. */
function ucxTag(el) {
  const on = ucxSeen() && !!R.ug && !S.brock, at = on && dlAt(), text = at ? '\u25B2 UP TO THE CAVES' : `\u25BC DOWN TO ${ucxName().toUpperCase()}`;
  let s = el.querySelector('.uc-t');
  if (on !== el.classList.contains('three')) { el.classList.toggle('three', on); if (!on && s) { s.remove(); s = null; } }
  if (on && !s) { s = document.createElement('span'); s.className = 'uc-t'; el.appendChild(s); }
  if (s && s.textContent !== text) s.textContent = text;
  if (on !== !!el._ucx) { el._ucx = on; el.title = on ? 'Look at the surface, the caves or what lies under them (U: the surface and back). The small map shows only what your robots have seen down there: black is not seen yet' : 'Look at the surface or below ground: the caves you know, your tunnels (U)'; el.setAttribute('aria-label', el.title); }
  el.classList.toggle('deep', at);
}
/** Blackrock's two levels (U, and the switch by the minimap): from the caves down to the Underway, and back up to where you looked in the caves. */
function ucxSwap() {
  if (!ucxSeen()) { toast(`You have no way down to ${ucxName()} yet.`, 'info'); return; }
  if (typeof followStop === 'function') followStop();
  if (UI.watch && UI.watch.follow) watchFollow(false);
  if (!dlAt()) { UI.ugUp = { of: S.ug, x: R.cam.x, y: R.cam.y }; ucxGo(); return; }
  const B = UI.ugUp && UI.ugUp.of === S.ug ? UI.ugUp : null, T = dlWays()[0], a = T ? dlEnds(T).a : -1; sfx('click');
  if (B) centerOn(B.x, B.y); else if (a >= 0) centerOn((a % S.W) + 0.5, ((a / S.W) | 0) + 0.5);
  tunTag();
}
/** A click on the switch (its event e): true if it was dealt with here. */
function ucxTagTap(e) {
  if (S && S.brock && S.ug) { const q = e.target.closest('span'), up = !!q && !q.previousElementSibling; if (!q || up === dlAt()) ucxSwap(); return true; }
  const el = ucxSeen() && R.ug && e.target && e.target.closest ? e.target.closest('.mm-under') : null, s = el && e.target.closest('span'); if (!s) return false;
  if (!s.classList.contains('uc-t')) { // (three rows: each part goes where it says. CAVES from the cavern is up to them, from the caves nowhere; SURFACE as ever)
    if (s !== el.children[1]) return false; if (!dlAt()) return true;
  }
  if (!dlAt()) ucxGo(); else { const T = S.tunnels.find((o) => o.deep && o.by === ME) || dlWays()[0], a = T ? dlEnds(T).a : -1; sfx('click'); if (a >= 0) centerOn((a % S.W) + 0.5, ((a / S.W) | 0) + 0.5); }
  tunTag(); return true;
}

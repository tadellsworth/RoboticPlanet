'use strict';
/*
 * Terrafall — cave hubs on the screen: caves linked by rail, chosen, planned, built and seen. The rules are in js/hubs.js (hubPlan, hubsOf).
 *
 *  - "Link by rail" (L) on a Rail Station's panel, and on a cave's own: a click on a cave's name below ground opens it (openCaveSheet).
 *  - Choosing the other end (the mode 'hublink', linkStart): the nearest place not linked yet is planned at once; a click on another cave, on
 *    land or a Rail Station of yours (named below ground too: linkLands), or on a name in the banner plans that instead. A broken link comes first, then
 *    in Territories land of yours out of supply. The plan is drawn on both levels (linkPlanDraw), its price
 *    and time stand in the banner, and Enter, Link or a second click on the same place agrees.
 *  - While it is built: a card at the top left (updateHubCard), a tag by the tunnel, and the same line on the panels; each can call it off.
 *  - Once built: every cave you know has its name over it, with a mark for linked or cut off (linkNet, linkTags), and on the caves' minimap the
 *    tunnels with track are solid lines, those shut by a cave-in or a lost portal amber with a break in them (linkMini).
 *  - Territories: supply lines through the caves, drawn below ground as they are above (supDraw).
 * Looks and clicks only: nothing here changes the simulation but by its orders (hubLink, hubOff).
 */

const LINK = { gold: '#ffd36b', go: '#9dffb8', cut: '#ffb347', ok: '#8ff0a0', bad: '#ff6b6b' };

/* ------------------------------------------------------------------ names, and how the caves are joined */

/** What a place is called: a cave by its number, the surface by what of yours is there ('your base', a territory, 'your station to the north'). */
function linkName(cave, t) {
  if (cave) return ucxIsDeep(cave) ? UCX_NAME() : `Cave ${cave}`; // (the deep cavern by its name: js/deep-ui.js)
  const L = S.players[ME] ? getE(S.players[ME].lander) : null, x = t % S.W, y = (t / S.W) | 0;
  if (!L || t < 0 || dist2(x, y, L.x, L.y) <= 14 * 14) return 'your base';
  const m = S.terr ? ttyOf(t) : null;
  if (m) return m === ttyOf(tIdx(L.x, L.y)) ? 'your base' : ttyName(m, true);
  const d = dirWords(x - L.x, y - L.y);
  return d ? `your ${d} station` : 'your station';
}
/** A cave tile's or a surface tile's place on level `ug` (1 below, 0 above): [x, y] in tiles, its middle. */
function linkXY(t, ug) { if (ucxDeepRow(t)) return [(t % S.W) + 0.5, ((t / S.W) | 0) + 0.5]; const f = ugFold(t); return [(f % S.W) + 0.5, ((f / S.W) | 0) + (ug ? S.ug.k : 0) + 0.5]; }
/** The tile a cave you know is asked for by: a Rail Station of yours in it (the nearest to `by`), else its middle, or its rough patch's. */
function linkCaveTile(c, by) {
  let best = -1, bd = Infinity;
  const f = by >= 0 ? ugFold(by) : -1;
  for (const b of S.buildings) if (hubStationOf(ME, b) && b.y >= S.H && ugCaveAt(tIdx(b.x, b.y)) === c) { const d = f < 0 ? 0 : dist2(b.x, b.y - S.ug.k, f % S.W, (f / S.W) | 0); if (d < bd) { bd = d; best = tIdx(b.x, b.y); } }
  if (best >= 0) return best;
  if (c.deep) { const T = dlWays()[0]; return T ? dlEnds(T).b : (c.y + S.ug.k) * S.W + c.x; } // (the foot of the way down: its middle is far across)
  const p = ugKnows(ME, c) === 1 ? ugPatch(c) : c;
  return (clamp(Math.floor(p.y), 1, S.H - 2) + S.ug.k) * S.W + clamp(Math.floor(p.x), 1, S.W - 2);
}
/**
 * How your caves are joined (looked at twice a second): { c: for each cave id { st: your Rail Stations there, to: the levels it is linked with (cave
 * ids, 0 the surface: [level, a station's tile there]), cuts: its links that are broken [{ lv: the level the other end is on, name, t: the tile to link
 * it to again (-1: none of yours left there), why }], cut: the first one's why when nothing joins it to anything any more ('' else) }, cut: the tunnels
 * of yours with track through them that are shut }.
 */
function linkNet() {
  const N = R.linkN;
  if (N && N.of === S.ug && S.tick - N.at < 15 && S.tick >= N.at) return N;
  const out = R.linkN = { of: S.ug, at: S.tick, c: [], cut: new Set() }, me = S.watch ? -1 : ME;
  for (const c of S.ug.c) out.c[c.id] = { st: [], to: [], cuts: [], cut: '' };
  const all = me < 0 || !S.rail ? [] : S.buildings.filter((b) => hubStationOf(me, b) && b.built).map((b) => { const t = tIdx(b.x, b.y); return { b, t, v: hubLevel(t), n: railComps(b) }; });
  for (const s of all) if (s.v > 0) out.c[s.v].st.push(s);
  for (const s of all) if (s.v > 0) for (const o of all) if (o.v !== s.v && o.v >= 0 && s.n.some((k) => o.n.includes(k)) && !out.c[s.v].to.some((q) => q[0] === o.v && (o.v || linkName(0, q[1]) === linkName(0, o.t)))) out.c[s.v].to.push([o.v, o.t]);
  for (const T of S.tunnels || []) {
    if (T.sh) continue; // (a dug tunnel's way up to its portal: the tunnel itself counts)
    const ends = [T.p[0], T.p[T.p.length - 1]].map(hubLevel), railed = T.nat ? S.rail && ends.some((v, k) => S.rail[k ? T.p[T.p.length - 1] : T.p[0]] && v >= 0) : T.o === me && T.op && (T.wk ? tunRail(T) || (!tunOpen(T) && wkLine(T).some((t) => S.rail[t])) : T.rl > 0 && T.rl >= tunIn(T));
    if (me < 0 || !railed || !ends.some((v) => v > 0)) continue;
    const open = tunOpen(T);
    if (!open) out.cut.add(T.id);
    ends.forEach((v, k) => {
      if (!(v > 0) || !out.c[v].st.length) return;
      // (the place it went to: a cave, or up here the Rail Station by its mouth, or your land there; joined to it another way, nothing is cut)
      const w = ends[1 - k], m = T.p[k ? 0 : T.p.length - 1], x = m % S.W, y = (m / S.W) | 0, far = (q) => dist2(q.t % S.W, (q.t / S.W) | 0, x, y), near = w ? null : all.filter((q) => q.v === 0 && far(q) <= HUB.far * HUB.far).sort((a, b) => far(a) - far(b) || a.t - b.t)[0];
      const t = w > 0 ? linkCaveTile(S.ug.c[w - 1], m) : near ? near.t : S.owner[m] === me ? m : -1, name = linkName(Math.max(0, w), t < 0 ? m : t), Q = out.c[v];
      if (open && Q.to.length && !(w > 0 ? out.c[w].st.length : near)) return; // (track that ends at a tunnel: nothing was joined there)
      if (Q.to.some((q) => (w > 0 ? q[0] === w : !q[0] && linkName(0, q[1]) === name)) || Q.cuts.some((q) => q.lv === w && q.name === name)) return;
      Q.cuts.push({ lv: w, name, t, why: open ? 'a gap in its track' : T.cv && T.cv.length ? 'a cave-in in its tunnel' : 'a lost Tunnel Portal' });
    });
  }
  for (const q of out.c) if (q) { q.to.sort((a, b) => a[0] - b[0]); if (!q.to.length && q.cuts.length) q.cut = q.cuts[0].why; }
  return out;
}
/** Your links under way (hubsOf), looked at three times a second. */
function linkLive() {
  if (!S.ug || !S.hubs || S.watch) return [];
  const N = R.linkL;
  if (N && N.of === S.hubs && S.tick - N.at < 10 && S.tick >= N.at) return N.l;
  R.linkL = { of: S.hubs, at: S.tick, l: hubsOf(ME) };
  return R.linkL.l;
}
/** Names in a list: 'your base, Cave 2 and Cave 5'. */
function linkNames(l) { return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || ''; }
/** Where link h goes, in words: 'Cave 3 to your base'. */
function linkWay(h) { const [a, b] = h.ends.map((e) => linkName(e.cave, e.st)); return `${cap1(a)} to ${b}`; }

/* ------------------------------------------------------------------ choosing the other end (the mode 'hublink') */

/** Start a link at tile t: a Rail Station or land of yours, or a cave. A cave you hold nothing in is where it goes; the start is then what is chosen. */
function linkStart(t) {
  if (!S || !S.ug || S.watch || watchingOnly()) return;
  const A = hubEnd(ME, t, true);
  sfx('click');
  closeSheet();
  setMode('hublink');
  const c = ugRow((t / S.W) | 0) ? hubEnd(ME, t, false).c : null;
  delete $('banner-text').dataset.link;
  UI.link = { fix: t, cave: c ? c.id : 0, to: !!A.why && !!c, pick: -1, at: 0, P: null, mine: false, key: '' };
  R.linkLow = true;
  if (!ugOn()) ugFlip(true);
  const l = linkPlaces().filter((q) => !q.linked && !q.live);
  // (the nearest one a link can be planned to, so the plan is there to look at; three tries at most, each takes a moment)
  for (const q of l.slice(0, 3)) { linkPick(q.t, true); if (UI.link.P.via) break; }
  if (UI.link.P && !UI.link.P.via && l.length) linkPick(l[0].t, true);
  linkFit();
  linkBanner();
}
/** Nobody plays from this seat (Observer mode, a recording). */
function watchingOnly() { return !!UI.watch || (typeof RP !== 'undefined' && RP.on); }
/** Your land on the surface a link can come up at, a place each: your base, a Rail Station of each name, and in Territories each territory you hold: [[tile, territory or null]]. */
function linkLands() {
  const N = R.linkLd;
  if (N && N.of === S.ug && S.tick >= N.at && S.tick - N.at < 30 && N.n === S.buildings.length) return N.l;
  const L = S.players[ME] ? getE(S.players[ME].lander) : null, l = [], seen = new Set(), put = (t, m) => { const n = linkName(0, t); if (!seen.has(n)) { seen.add(n); l.push([t, m]); } };
  for (const b of S.buildings) if (hubStationOf(ME, b) && b.y < S.H) { const t = tIdx(b.x, b.y); put(t, ttyOf(t)); }
  if (L && !L.dead) put(tIdx(L.x, L.y), null);
  if (S.terr) { // (land of yours nearest the middle of each)
    const best = new Map(), map = ttyMap();
    for (let t = 0; t < S.W * S.H; t++) {
      if (S.owner[t] !== ME) continue;
      const m = S.terr.m[map[t]], d = m ? dist2(t % S.W, (t / S.W) | 0, m.x, m.y) : 0, q = m && best.get(m);
      if (m && m.o === ME && (!q || d < q[0]) && hubBare(ME, t)) best.set(m, [d, t]);
    }
    for (const m of S.terr.m) if (best.has(m)) put(best.get(m)[1], m);
  }
  R.linkLd = { of: S.ug, at: S.tick, n: S.buildings.length, l };
  return l;
}
/**
 * The places the link being planned could go: [{ t, name, cave, far (tiles), linked, live, cut: what broke a link to it, need: a territory of yours out
 * of supply that this cave could supply }]. A broken one first, then a territory in need, then the nearest.
 */
function linkPlaces() {
  const F = UI.link, N = linkNet(), out = [], f = ugFold(F.fix), x = f % S.W, y = (f / S.W) | 0, far = (t) => { const g = ugFold(t); return Math.round(dist(g % S.W, (g / S.W) | 0, x, y)); };
  const mine = F.cave ? N.c[F.cave] : null, live = linkLive();
  const same = (name, t) => linkName(0, t) === name, here = linkName(0, F.fix);
  const add = (cave, t, m) => {
    const name = linkName(cave, t), linked = F.cave ? !!mine && mine.to.some((q) => q[0] === cave && (cave || same(name, q[1]))) : !!N.c[cave] && N.c[cave].to.some((q) => !q[0] && dist2(q[1] % S.W, (q[1] / S.W) | 0, x, y) <= HUB.near * HUB.near);
    const l = live.some((h) => h.ends.some((e) => e.cave === cave && (cave || same(name, e.st))) && h.ends.some((e) => e.cave === F.cave));
    const cut = linked ? null : F.cave ? mine && mine.cuts.find((q) => q.lv === cave && q.name === name) : N.c[cave] && N.c[cave].cuts.find((q) => !q.lv && q.name === here);
    out.push({ t: cut && F.cave && cut.t >= 0 ? cut.t : t, cave, name: cap1(name), far: far(t), linked, live: l, cut: cut ? cut.why : '', need: !!m && !linked && supOn() && supState(m) > 0 && !!mine && mine.to.length > 0 });
  };
  // (What lies far under the caves is reached from the cave its way down starts in, and from nowhere else: only what can be linked is offered.)
  const deep = ucxIsDeep(F.cave), joins = (a, b) => (S.tunnels || []).some((T) => T.deep && ugCaveAt(T.p[0]) === a && ugCaveAt(T.p[1]) === b);
  for (const c of S.ug.c) if (c.id !== F.cave && ugKnows(ME, c) && (!F.to || ugHolds(ME, c)) && (deep ? joins(c, S.ug.c[F.cave - 1]) : !c.deep || (F.cave && joins(S.ug.c[F.cave - 1], c)))) add(c.id, linkCaveTile(c, F.fix));
  if (F.cave && !deep) for (const [t, m] of linkLands()) add(0, t, m);
  if (mine) for (const q of mine.cuts) if (!q.lv && q.t >= 0 && !out.some((o) => !o.cave && o.name === cap1(q.name))) add(0, q.t, ttyOf(q.t));
  const rank = (q) => (q.cut ? 0 : q.need ? 1 : 2);
  return (F.l = out.sort((a, b) => rank(a) - rank(b) || a.far - b.far || a.cave - b.cave));
}
/** Plan the link to (or from) tile t. */
function linkPick(t, quiet) {
  const F = UI.link;
  F.pick = t; F.at = performance.now(); F.key = linkKey();
  F.P = F.to ? hubPlan(ME, t, F.fix) : hubPlan(ME, F.fix, t);
  if (!quiet) { sfx(F.P.via ? 'click' : 'error'); linkBanner(); }
}
/** What a plan hangs on besides the goods: when it changes, the plan on the screen is worked out again. */
function linkKey() {
  let k = `${S.railVer || 0}:${S.buildings.length}:`;
  for (const u of S.bots) if (u.owner === ME && !u.dead && BOTS[u.type].tunneler) k += `${u.id}${u.tnF || u.tnI || (u.task && u.task.type !== 'park') ? 'b' : 'f'},`;
  return k + ':' + (S.hubs ? S.hubs.length : 0);
}
/** The tile a click at tile t means: a cave or its rough patch, land or a Rail Station of yours (seen through the rock from below), else the tile itself. */
function linkMeant(t) {
  const F = UI.link, W = S.W, d = S.ug.k * W;
  if (ugRow((t / W) | 0)) {
    const c = ugCaveAt(t), f = ugFold(t);
    if ((c && ugKnows(ME, c)) || S.ug.c.some((q) => ugKnows(ME, q) === 1 && linkOnPatch(q, f))) return t;
    return S.owner[f] === ME ? f : t;
  }
  const b = S.bAt[t] ? getE(S.bAt[t]) : null;
  if (F.cave && hubStationOf(ME, b)) return t;
  const c = ugCaveAt(t + d), q = c && ugKnows(ME, c) >= 2 ? c : S.ug.c.find((o) => ugKnows(ME, o) === 1 && linkOnPatch(o, t));
  return q && q.id !== F.cave ? t + d : t;
}
function linkOnPatch(c, f) { const P = ugPatch(c); return dist2((f % S.W) + 0.5, ((f / S.W) | 0) + 0.5, P.x, P.y) <= P.r * P.r; }
/** A click on the map while choosing. The place already planned, clicked again: agreed. */
function linkTap(i, j, wx, wy) {
  const F = UI.link;
  if (!F) { setMode('normal'); return; }
  const hit = linkHitAt(wx, wy), t = hit ? (hit.c ? linkCaveTile(hit.c, F.fix) : hit.t) : inMap(i, j) ? linkMeant(tIdx(i, j)) : -1;
  if (t < 0) return;
  linkChoose(t);
}
/** Place t clicked: planned, or on a second click on the same place agreed. (The one planned for you at the start counts from your first click.) */
function linkChoose(t) {
  const F = UI.link;
  if (!F.P || !linkSame(t, F.pick)) { linkPick(t); F.mine = true; return; }
  if (F.mine && !F.P.why && performance.now() - F.at > 350) { linkConfirm(); return; }
  F.mine = true; F.at = performance.now(); sfx(F.P.why ? 'error' : 'click');
}
/** The choosing over (agreed, called off or another tool taken): the map goes back inside its usual edges. */
function linkDone() {
  UI.link = null;
  if (!R.linkLow) return;
  const x = R.cam.x, y = R.cam.y;
  R.linkLow = false;
  if (!S || !UI.inGame) return;
  clampCam();
  if (Math.abs(R.cam.y - y) * R.cam.z < 1) return;
  UI.glide = { x: R.cam.x, y: R.cam.y, t: 0.6, low: true }; R.cam.x = x; R.cam.y = y; R.linkLow = true;
}
/** Do two tiles mean the same place: one cave, or on the surface the same spot, give or take a tile. */
function linkSame(a, b) {
  if (a < 0 || b < 0) return false;
  const c = (t) => (ugRow((t / S.W) | 0) ? hubEnd(ME, t, false).c || t : 0), p = c(a), q = c(b);
  return p === q && (p !== 0 || dist2(a % S.W, (a / S.W) | 0, b % S.W, (b / S.W) | 0) <= 2);
}
/** Right-click or Backspace: the plan taken back, then the choosing ends. */
function linkBack() {
  const F = UI.link;
  if (!F || !F.P) { setMode('normal'); return; }
  F.P = null; F.pick = -1; F.mine = false; sfx('click'); linkBanner();
}
/** The view brought to show both ends of the plan, further out if it must be. It stays where it is when they show already. */
function linkFit() {
  const F = UI.link, P = F && F.P;
  if (!P) return;
  const l = [F.fix, F.pick, ...P.bore, ...P.ends, ...P.stations].filter((t) => t >= 0).map((t) => linkXY(t, R.ug)), dy = R.ug ? 0 : S.ug.k;
  for (const q of ugShapes().own) if ([P.from, P.to].some((E) => E && E.cave === q.c.id)) l.push([q.x0, q.y0 - dy - 1], [q.x1, q.y1 - dy]); // (all of a cave it joins, its name above it)
  for (const E of [P.from, P.to]) if (E && E.rough && E.cave) { const p = ugPatch(S.ug.c[E.cave - 1]), y = p.y + (R.ug ? S.ug.k : 0); l.push([p.x - p.r, y - p.r], [p.x + p.r, y + p.r]); }
  const x0 = Math.min(...l.map((p) => p[0])) - 1.5, x1 = Math.max(...l.map((p) => p[0])) + 1.5, y0 = Math.min(...l.map((p) => p[1])) - 1.5, y1 = Math.max(...l.map((p) => p[1])) + 1.5;
  const top = 150, bot = isWide() ? 285 : 200, side = isWide() ? 70 : 20, w = Math.max(200, R.w - side * 2), h = Math.max(160, R.h - top - bot), z = R.cam.z;
  const a = worldToScreen(x0, y0), b = worldToScreen(x1, y1);
  if (a.x >= side && b.x <= R.w - side && a.y >= top && b.y <= R.h - bot) return;
  R.cam.z = clamp(Math.min(z, w / (x1 - x0), h / (y1 - y0)), minZoom(), maxZoom());
  centerOn((x0 + x1) / 2, (y0 + y1) / 2 - (top - bot) / 2 / R.cam.z);
}
/** A fix button's work: the building or robot it names, or the building to place. */
function linkFix(f) {
  if (!f) return;
  if (R.mode === 'hublink') setMode('normal');
  if (f.to === 'build') { enterPlaceMode(f.type); return; }
  const e = getE(f.id);
  if (!e || e.dead) { sfx('error'); return; }
  sfx('click');
  if (f.to === 'bot') { centerOn(e.x, e.y); if (selectable(ME, [e.id]).length) selectBots([e.id], false); openBotSheet(e); } else { centerOn(e.x + 0.5, e.y + 0.5); openBuildingSheet(e); }
}
/** What plan P builds, in words. */
function linkDoes(P) {
  const n = (w) => (P.parts.find((q) => q.what === w) || { n: 0 }).n, dig = n('Bore'), track = n('Track in the tunnel') + n('Track'), st = n('Rail Station'), out = [];
  if (P.via === 'bore') out.push(`a new tunnel of <b>${dig} tile${dig > 1 ? 's' : ''}</b>`);
  else if (P.via === 'opening') out.push('down the <b>natural opening</b>');
  else if (P.via === 'tunnel') out.push(dig ? `your tunnel there, <b>${dig} tile${dig > 1 ? 's' : ''}</b> of it still to bore` : 'through <b>your tunnel</b> there');
  if (n('Tunnel Portal')) out.push(n('Tunnel Portal') > 1 ? 'both portals put up again' : 'a portal put up again');
  if (track) out.push(`${track} tile${track > 1 ? 's' : ''} of track`);
  if (n('Ramp')) out.push(n('Ramp') > 1 ? `${n('Ramp')} Ramps` : 'a Ramp');
  if (st) out.push(st > 1 ? `${st} Rail Stations` : 'a Rail Station');
  if (n('Road')) out.push(`${n('Road')} tile${n('Road') > 1 ? 's' : ''} of road`);
  if (n('Freight Train')) out.push('a Freight Train');
  return linkNames(out).replace(/^./, (c) => c.toUpperCase());
}
/** The banner while choosing: the places to link to, the plan in a line, its price and time, and what is missing with the button for it. */
function linkBanner() {
  const F = UI.link;
  if (!F) return;
  const P = F.P, l = linkPlaces(), have = playerGoods(ME), fixes = [], open = l.filter((q) => !q.linked && !q.live), at = F.pick >= 0 ? hubLevel(F.pick) : -1;
  const btn = (f) => (f ? ` <button class="btn small lk-fix" data-fx="${fixes.push(f) - 1}">${esc(f.label)}</button>` : '');
  const pn = at === 0 ? cap1(linkName(0, F.pick)) : '', on = (q) => F.pick >= 0 && (q.cave ? linkSame(q.t, F.pick) : q.name === pn), shown = open.slice(0, 5); // (what is linked already shows on the map)
  const picked = l.find(on) || (pn && F.cave ? { t: F.pick, cave: 0, name: pn, far: Math.round(ugD(F.pick % S.W, (F.pick / S.W) | 0, F.fix % S.W, (F.fix / S.W) | 0)) } : null);
  if (picked && !shown.includes(picked)) shown.splice(Math.min(4, shown.length), 1, picked);
  const chips = shown.map((q) => `<button class="lk-chip${on(q) ? ' on' : ''}${q.cut || q.need ? ' ask' : ''}" data-t="${q.t}">${esc(q.name)}<small>${q.linked ? 'linked' : q.live ? 'being built' : q.cut ? 'cut off, repair it' : q.need ? 'out of supply' : `${q.far} tile${q.far === 1 ? '' : 's'}`}</small></button>`).join('');
  const fix = linkName(F.cave, F.fix);
  let h = `<div class="lk-row"><b>Link ${esc(fix)} by rail${chips ? (F.to ? ' from' : ' to') : ''}</b>${chips}</div>`;
  const none = !l.length ? `<div class="lk-why"><span class="err">You know no ${F.cave ? 'other ' : ''}cave${F.to ? ' of yours, and have no base to start from' : ' yet'}. A Survey with a Tunneler finds them.</span>${btn(hubFix(ME, true))}</div>` : '';
  if (none) h += none;
  else if (!P) h += open.length ? `<div class="lk-does">${ucxIsDeep(F.cave) ? 'Click the cave its way down starts in.' : 'Click a cave you know, or a Rail Station or land of yours.'}</div>`
    : `<div class="lk-does">It is linked by rail with every place you know: ${esc(linkNames(l.filter((q) => q.linked || q.live).map((q) => q.name.replace(/^Your/, 'your'))))}.</div>${ucxIsDeep(F.cave) ? '' : `<div class="lk-why"><span>For more: ${F.cave ? 'click land of yours somewhere else to come up there, or ' : ''}Survey with a Tunneler from the surface to find another cave.</span>${btn(hubFix(ME, true))}</div>`}`;
  else {
    // (named, whether a button is lit for it or not)
    const to = at >= 0 && P.via ? `${F.to ? 'From' : 'To'} <b>${esc(linkName(at, F.pick))}</b>: ` : '', low = (t) => t.replace(/^./, (c) => c.toLowerCase());
    if (P.via && P.via !== 'none') h += `<div class="lk-does">${to}${low(linkDoes(P))}.</div>`;
    else if (P.via === 'none') h += `<div class="lk-does">${to}joined by track already. Still missing: ${low(linkDoes(P))}.</div>`;
    if (P.via) h += `<div class="lk-price">${GOODS.filter((g) => P.cost[g]).map((g) => `<span class="lk-g${have[g] < P.cost[g] ? ' short' : ''}"><i class="gi ${g}"></i>${P.cost[g]} ${GOOD[g].name}</span>`).join('')}<span class="lk-time">about <b>${fmtClock(P.secs)}</b></span></div>`;
    if (P.why) h += `<div class="lk-why"><span class="err">${esc(P.why)}</span>${btn(P.fix)}</div>`;
    else {
      if (P.about) h += '<div class="lk-why"><span>This is an estimate. That cave is only roughly known, so what is built inside it is not in the price yet.</span></div>';
      const no = linkNoLand(P);
      if (no) h += `<div class="lk-why"><span>${esc(no)}</span></div>`;
      for (const m of linkMiss(P)) h += `<div class="lk-why"><span>${esc(m.text)}</span>${btn(m.fix)}</div>`;
    }
    if (F.cave && !F.mine && !ucxIsDeep(F.cave)) h += '<div class="lk-hint">For another place, click its name, a cave, or any land of yours: the link comes up there.</div>'; // (the deep cavern has just the one place to go: js/deep-ui.js)
  }
  const text = $('banner-text');
  if ($('banner').hidden || text.dataset.link !== h) {
    showBanner(`<div class="lk">${h}</div>`, 'Link', 'Cancel');
    text.dataset.link = h;
    for (const b of text.querySelectorAll('[data-t]')) b.onclick = () => { linkChoose(+b.dataset.t); if (UI.link) linkFit(); };
    for (const b of text.querySelectorAll('[data-fx]')) b.onclick = () => linkFix(fixes[+b.dataset.fx]);
  }
  $('banner-ok').disabled = !P || !!P.why;
  if (typeof bannerMissionHint === 'function') bannerMissionHint();
}
/** Supply lines (Territories): does plan P's tunnel come out in a territory you don't hold? Then no supplies pass that way, and it says so. */
function linkNoLand(P) {
  if (!S.terr || !supOn()) return '';
  const T = P.tun ? tunById(P.tun) : null, l = P.bore.length ? [P.bore[0], P.bore[P.bore.length - 1]] : T ? [T.p[0], T.p[T.p.length - 1]] : [];
  for (const t of l) { const m = ugRow((t / S.W) | 0) ? null : ttyOf(t); if (m && !(m.o >= 0 && teamOf(m.o) === teamOf(ME))) return `Its tunnel comes out in ${ttyName(m)}, which you don't hold: goods run, but supply lines pass there only once you hold it.`; }
  return '';
}
/** What plan P will have to wait for, the goods as they are in storage now. */
function linkMiss(P) {
  const have = spendable(ME), short = {};
  for (const g in P.cost) { const n = P.cost[g] - (have[g] || 0); if (n > 0) short[g] = Math.ceil(n); }
  const out = P.miss.filter((m) => m.k !== 'goods');
  if (Object.keys(short).length) out.unshift({ k: 'goods', text: `Short of ${costText(short)}. It starts with what there is and goes on as more comes in.`, fix: null });
  return out;
}
/** Every so often while choosing (updateHUD): planned again when something it hangs on has changed, and the goods in the banner kept true. */
function linkTick() {
  const F = UI.link;
  if (R.mode !== 'hublink' || !F || pressIn($('banner'))) return;
  if (F.P && F.key !== linkKey()) { const t = F.pick, at = F.at; linkPick(t, true); F.at = at; }
  linkBanner();
}
/** Agreed (Link, Enter, or the place clicked again): the order goes. */
function linkConfirm() {
  const F = UI.link, P = F && F.P;
  if (!P || P.why) { sfx('error'); return; }
  const say = `${linkName(F.to ? P.from.cave : F.cave, F.to ? F.pick : F.fix)} to ${linkName(F.to ? F.cave : P.to.cave, F.to ? F.fix : F.pick)}`;
  act('hubLink', F.to ? [F.pick, F.fix] : [F.fix, F.pick], (r) => {
    if (!r || r.why) { sfx('error'); if (r) toast(r.why, 'warn'); return; }
    sfx('place'); if (typeof haptic === 'function') haptic('order');
    UI.linkUndo = { of: S, id: r.id, at: S.time };
    toast(`Rail link ordered: ${say}, about ${fmtClock(P.secs)}. The card at the top left follows it.`, 'good');
    setMode('normal'); UI.hudT = 0;
  });
}
/** The link you ordered last, while Undo (the chip, Ctrl+Z) can take it back: { link: its id, left: seconds }, or null. For SITE_UNDO seconds, as with a building. */
function linkUndoNow() {
  const U = UI.linkUndo;
  if (!U || U.of !== S || !(S.hubs || []).some((H) => H.id === U.id && H.o === ME)) return null;
  const left = SITE_UNDO - siteUndoLead() - (S.time - U.at);
  return left > 0 ? { link: U.id, left } : null;
}
/** Take it back: called off, everything spent on it back in storage. */
function linkUndo(id) {
  UI.linkUndo = null;
  act('hubOff', [id], (r) => { if (r && r.why) { sfx('error'); toast(r.why, 'warn'); } else sfx('click'); UI.hudT = 0; }); // (the rules' own notice says that it is off)
}
/** Ctrl+Z when it is too late for that, with the link still being built: it says what does stop it. True if it said so. */
function linkUndoLate() {
  const U = UI.linkUndo;
  if (!U || U.of !== S || S.time - U.at > 120 || linkUndoNow() || !(S.hubs || []).some((H) => H.id === U.id && H.o === ME)) return false;
  sfx('error'); toast('Too late to undo the rail link: Call off, on its card at the top left, stops it and returns the goods not used yet.', 'warn');
  return true;
}
/** Call link `id` off: asked once more first. */
function linkOff(id, el) {
  if (UI.linkArm !== id || performance.now() - UI.linkArmAt > 4000) { UI.linkArm = id; UI.linkArmAt = performance.now(); sfx('click'); if (el) el.textContent = 'Sure?'; setTimeout(() => { UI.hudT = 0; if (UI.sheetKind) refreshSheet(); }, 4050); return; }
  UI.linkArm = 0;
  act('hubOff', [id], (r) => { if (r && r.why) { sfx('error'); toast(r.why, 'warn'); } else sfx('order'); UI.hudT = 0; refreshSheet(); });
}

/* ------------------------------------------------------------------ how it is getting on: the card, the panels */

/** A link's rows, on the card and on the panels: what is done now, a bar, what it waits for. */
function linkRow(h, go) {
  const arm = UI.linkArm === h.id && performance.now() - UI.linkArmAt <= 4000;
  return `<div class="lk-live"><div class="ev-head"><b>Linking ${esc(linkWay(h).replace(/^Your/, 'your'))}</b></div>
    <div class="lk-bar"><i style="width:${Math.round(h.frac * 100)}%"></i></div>
    <div class="lk-foot"><span class="ev-desc">${esc(h.text)}${h.wait ? `. <span class="lk-wait">It waits: ${esc(h.wait)}.</span>` : ''}</span>${h.wait && h.fix ? `<button class="btn small" data-lkfix="${h.id}">${esc(h.fix.label)}</button>` : go ? `<button class="btn small" data-lkgo="${h.id}">Go</button>` : ''}<button class="btn small" data-lkpause="${h.id}">${h.pz ? 'Resume' : 'Pause'}</button><button class="btn small" data-lkoff="${h.id}">${arm ? 'Sure?' : 'Call off'}</button></div></div>`;
}
/** On a Tunneler's panel (tunBotSync): the link it is at work on, with Call off (its Stop, there). True if there is one. */
function linkBotInfo(u) {
  const el = $('sh-linkinfo'), H = S.hubs ? hubOfBot(u) : null, h = H && linkLive().find((q) => q.id === H.id);
  if (el && liveHtml(el, h ? linkRow(h, false) : '')) linkBind(el);
  return !!H;
}
/** Bind those rows' buttons inside el. */
function linkBind(el) {
  const of = (id) => hubsOf(ME).find((h) => h.id === id);
  for (const b of el.querySelectorAll('[data-lkoff]')) b.onclick = (e) => { e.stopPropagation(); linkOff(+b.dataset.lkoff, b); };
  for (const b of el.querySelectorAll('[data-lkpause]')) b.onclick = (e) => { e.stopPropagation(); const h = of(+b.dataset.lkpause); if (h) act('hubPause', [h.id, !h.pz], (r) => { if (r && r.why) { sfx('error'); toast(r.why, 'warn'); } else sfx('order'); UI.hudT = 0; refreshSheet(); }); };
  for (const b of el.querySelectorAll('[data-lkfix]')) b.onclick = () => { const h = of(+b.dataset.lkfix); if (h) linkFix(h.fix); };
  for (const b of el.querySelectorAll('[data-lkgo]')) b.onclick = () => { const h = of(+b.dataset.lkgo); if (h) { const [x, y] = linkXY(linkMid(h), 1); sfx('click'); centerOn(x, y); } };
}
/** Link h's tunnel, as it is or is to be: its tiles. */
function linkTiles(h) { const T = h.tun ? tunById(h.tun) : null, H = (S.hubs || []).find((q) => q.id === h.id), l = T ? T.p : H && H.r; return l && l.length ? l : [h.at]; }
function linkMid(h) { const l = linkTiles(h); return l[l.length >> 1]; }
function linkEnds(h) { const l = linkTiles(h); return [l[0], l[l.length - 1]]; }
/** The card at the top left while links are being built. */
function updateHubCard() {
  const el = $('hub-card');
  if (!el) return;
  linkTick();
  const l = S.ug ? linkLive() : [];
  if (!l.length || watchingOnly()) { if (!el.hidden) { el.hidden = true; el.dataset.html = ''; } return; }
  if (liveHtml(el, l.slice(0, 3).map((h) => linkRow(h, true)).join('') + (l.length > 3 ? `<div class="ev-desc">and ${l.length - 3} more</div>` : ''))) linkBind(el);
  el.hidden = false;
}
/** On a Rail Station's panel (refreshBuildingSheet): what it is joined to through the caves, and its links under way. */
function linkStationInfo(b) {
  const el = $('sh-linkinfo');
  if (!el) return;
  const t = tIdx(b.x, b.y), v = hubLevel(t), live = linkLive().filter((h) => h.ends.some((e) => e.id === b.id || e.st === t));
  let h = live.map((q) => linkRow(q, true)).join('');
  if (b.built && !live.length) {
    const N = linkNet(), n = railComps(b), to = v > 0 ? N.c[v].to.map((q) => linkName(q[0], q[1])) : S.ug.c.filter((c) => N.c[c.id].st.some((s) => s.n.some((k) => n.includes(k)))).map((c) => linkName(c.id));
    const cuts = v > 0 ? N.c[v].cuts.map((q) => [q.name, q.why]) : S.ug.c.flatMap((c) => N.c[c.id].cuts.filter((q) => q.t === t).map((q) => [linkName(c.id), q.why]));
    if (to.length) h = `<div class="lk-to"><i class="lk-dot"></i>Linked by rail with ${esc(linkNames(to))}</div>`;
    for (const [n, why] of cuts) h += `<div class="lk-to cut"><i class="lk-dot"></i>Cut off from ${esc(n)}: ${esc(why)}. Link by rail repairs it.</div>`;
  }
  if (liveHtml(el, h)) linkBind(el);
}

/* ------------------------------------------------------------------ a cave's panel */

/** Cave c's panel: what is known of it, how it is joined, and Link by rail. */
function openCaveSheet(c) {
  R.selected = 0; R.selTile = -1; UI.selBot = 0;
  const L = S.players[ME] ? getE(S.players[ME].lander) : null, w = watchingOnly() || S.watch;
  openSheet('cave', c.id, `<div class="sheet-title"><div class="lk-tt"><h3>${cap1(linkName(c.id))}</h3><div class="sub">${c.deep ? 'Far below the caves' : L && !w ? `${dirText(L, c)} of your Command Base` : 'Under the map'}</div></div></div>
    <div id="sh-cave"></div><div id="sh-linkinfo"></div>${w ? '' : `<div class="actions"><button class="btn primary" id="sh-linkrail" title="Then click another cave, or a Rail Station or land of yours: the tunnel, the track and what else it takes are planned and built for you (L)">Link by rail</button></div>
    <p class="hint">${c.deep ? ucxHint() : 'Trains carry Ore, Crystal and supplies between linked caves, safe from bombs. Click to plan the whole link and see its price.'}</p>`}`);
  if ($('sh-linkrail')) $('sh-linkrail').onclick = () => linkStart(linkCaveTile(c, -1));
  refreshSheet();
  // (on a computer the panel stands over the right of the map: a cave that lies under it is brought out beside it)
  const r = $('sheet').getBoundingClientRect(), p = worldToScreen(c.x + 0.5, c.y + (ugOn() ? S.ug.k : 0) + 0.5), half = (c.r + 1) * R.cam.z;
  if (isWide() && !c.deep && p.x + half > r.left && p.y - half < r.bottom) UI.glide = { x: R.cam.x + (p.x - r.left / 2) / R.cam.z, y: R.cam.y, t: 0.5 };
}
/** The panel's live part (refreshSheet). */
function refreshCaveSheet() {
  const c = S.ug && S.ug.c[UI.sheetFor - 1], k = c ? ugView(c) : 0;
  if (!k) { closeSheet(); return; }
  if (c.deep) { ucxSheet(c); return; } // (the deep cavern's: js/deep-ui.js)
  const kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, Q = linkNet().c[c.id], res = {}, mine = {};
  let h = '';
  if (k >= 3) { for (const t of ugTiles(c)) if (S.res[t]) { const g = RES[S.res[t]].good; res[g] = (res[g] || 0) + S.amt[t]; } h += kv('Deposits', Object.keys(res).length ? ['ore', 'crystal', 'stone', 'uranium', ...Object.keys(res)].filter((g, i, a) => res[g] && a.indexOf(g) === i).map((g) => `${Math.round(res[g])} ${GOOD[g].name}`).join(', ') : 'nothing to mine'); }
  else h += kv('Known', k === 2 ? 'its outline: no robot of yours has been in yet' : 'roughly, from a Survey');
  const ways = (S.tunnels || []).filter((T) => T.op && [T.p[0], T.p[T.p.length - 1]].some((t) => ugCaveAt(t) === c)), nat = ways.filter((T) => T.nat).length, shut = ways.filter((T) => T.nat && T.plug).length, own = ways.filter((T) => !T.nat && T.o === ME && !S.watch), n = own.length;
  h += kv('Ways in', nat || n ? linkNames([nat ? (nat > 1 ? `${nat} natural openings` : 'a natural opening') + (shut ? (nat > 1 ? `, ${shut} filled with rock` : ', filled with rock') : '') : '', n ? `${n} tunnel${n > 1 ? 's' : ''} of yours${own.every(tunOpen) ? '' : n > 1 ? `, ${own.filter((T) => !tunOpen(T)).length} shut` : ', shut'}` : ''].filter(Boolean)) : 'none you know of');
  if (!S.watch) {
    for (const b of S.buildings) if (!b.dead && b.owner === ME && b.y >= S.H && !BDEFS[b.type].portal && ugCaveAt(tIdx(b.x, b.y)) === c) mine[b.type] = (mine[b.type] || 0) + 1;
    const l = Object.keys(mine).map((y) => (mine[y] > 1 ? `${mine[y]} ${BDEFS[y].name}s` : BDEFS[y].name));
    h += kv('Yours there', l.length ? esc(l.slice(0, 4).join(', ')) + (l.length > 4 ? ' and more' : '') : 'nothing yet');
    h += kv('By rail', Q.to.length ? `<span class="lk-ok">linked with ${esc(linkNames(Q.to.map((q) => linkName(q[0], q[1]))))}</span>` : Q.cut ? `<span class="err">cut off: ${esc(Q.cut)}</span>` : 'not linked');
    if (Q.to.length) for (const q of Q.cuts) h += kv('Cut off', `<span class="err">from ${esc(q.name)}: ${esc(q.why)}</span>`);
    h += linkGoods(c, Q, kv);
  }
  liveHtml($('sh-cave'), h);
  const live = linkLive().filter((q) => q.ends.some((e) => e.cave === c.id)), el = $('sh-linkinfo');
  if (liveHtml(el, live.map((q) => linkRow(q, true)).join('') || (Q.cuts.length ? '<p class="hint"><b>Link by rail</b> shows the repair first, with its price.</p>' : linkSlow(c, Q)))) linkBind(el);
}

/** The goods of cave c that wait at its Rail Station for a train, and how many make a load. */
function linkGoods(c, Q, kv) {
  if (!Q.to.length || !hubMakers(ME, c).length) return '';
  const g = {}; for (const m of hubMakers(ME, c)) for (const k of Object.keys(BDEFS[m.type].out)) if (!isLiquid(k)) g[k] = Math.floor(Q.st.reduce((n, s) => n + (s.b.stock[k] || 0), 0));
  const some = Object.keys(g).filter((k) => g[k]);
  return kv('Goods to go up', `${some.length ? some.map((k) => `${g[k]} ${GOOD[k].name}`).join(', ') : 'none yet'}; a train takes ${RAIL_MIN_LOAD} or more`);
}
/** What would speed a linked cave up, in a hint: a Fuel Station down there, when its Workers have to come up to charge. */
function linkSlow(c, Q) {
  if (!Q.to.length || !hubMakers(ME, c).length || S.buildings.some((b) => !b.dead && b.owner === ME && b.y >= S.H && BDEFS[b.type].charger && ugCaveAt(tIdx(b.x, b.y)) === c)) return '';
  return `<p class="hint">Its Workers go up to the surface to charge, and work stops until they return. Build a <b>${BDEFS.charger.name}</b> down there so they don't have to leave.</p>`;
}

/* ------------------------------------------------------------------ on the map */

/** A line through screen points. */
function linkLine(ctx, P) { ctx.beginPath(); P.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); }
/** The way of a link, dashes that run along it: gold on the level it is on, faint on the other. */
function linkDash(ctx, P, z, w, col, a, still) {
  if (P.length < 2) return;
  ctx.save(); ctx.lineJoin = 'round'; linkLine(ctx, P);
  ctx.globalAlpha = a * 0.7; ctx.strokeStyle = 'rgba(8,8,10,0.95)'; ctx.lineWidth = Math.max(4, z * (w + 0.12)); ctx.stroke();
  ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, z * w); ctx.setLineDash([Math.max(6, z * 0.34), Math.max(4, z * 0.2)]); ctx.lineDashOffset = still ? 0 : -(R.time || 0) * Math.max(10, z * 0.6); ctx.stroke();
  ctx.restore();
}
/** A building of the plan as it will stand, its tile outlined in green (as when one is placed); `far`: it is on the other level, so its tile alone, faint. */
function linkGhost(ctx, t, type, ox, oy, z, far) {
  const [x, y] = tunPt(t, ox, oy, z);
  ctx.save();
  if (!far && z >= 12) { ctx.globalAlpha = 0.72; drawBuilding(ctx, type, x, y, z, ME, { built: true, garrison: [], stock: {} }); }
  ctx.globalAlpha = far ? 0.55 : 1; ctx.strokeStyle = cbc(LINK.go); ctx.lineWidth = Math.max(1.5, Math.min(2.5, z * 0.07)); ctx.beginPath(); ctx.roundRect(x - z * 0.46, y - z * 0.46, z * 0.92, z * 0.92, z * 0.1);
  if (far) { ctx.fillStyle = 'rgba(8,12,10,0.45)'; ctx.fill(); }
  ctx.stroke(); ctx.restore();
}
/** Over the map (render, once a frame): the caves to choose from and the plan while choosing; what links under way still have to bore. */
function linkPlanDraw(ctx, ox, oy, z, v0, v1) {
  if (S.watch || (typeof UI !== 'undefined' && !UI.inGame)) return;
  const F = R.mode === 'hublink' ? UI.link : null, below = ugOn();
  if (F) {
    // The caves you know: on the surface a faint outline of each, and everywhere the two ends lit.
    const pick = F.P && (F.to ? F.P.from : F.P.to), over = linkHover();
    ctx.save(); ctx.translate(ox, oy - (below ? 0 : S.ug.k * z)); ctx.scale(z, z); ctx.lineJoin = 'round';
    for (const q of ugShapes().own) {
      const lit = q.c.id === F.cave || (pick && q.c.id === pick.cave), hot = q.c === over;
      if (below && !lit && !hot) continue;
      if (!below) { ctx.fillStyle = lit ? 'rgba(10,8,4,0.34)' : 'rgba(10,8,4,0.2)'; ctx.fill(q.path, 'evenodd'); }
      ctx.strokeStyle = lit ? `rgba(255,211,107,${below ? 0.95 : 0.7})` : hot ? 'rgba(255,255,255,0.85)' : 'rgba(255,220,160,0.5)'; ctx.lineWidth = (hot || (lit && below) ? 2.2 : 1.5) / z; if (!below && !lit) ctx.setLineDash([6 / z, 5 / z]); ctx.stroke(q.rim); ctx.setLineDash([]);
    }
    ctx.restore();
    if (F.P && F.P.via) linkPlanWay(ctx, F.P, ox, oy, z, v0, v1, below);
  }
  // Links under way: the stretch still to bore, faint and still, on both levels.
  for (const H of S.hubs || []) {
    if (H.o !== ME) continue;
    const T = H.tn ? tunById(H.tn) : null, l = T ? (T.op ? [] : T.p.slice(Math.max(0, Math.min(T.d, T.p.length) - 1))) : H.r || [];
    linkDash(ctx, l.map((t) => tunPt(t, ox, oy, z)), z, below ? 0.16 : 0.1, LINK.gold, below ? 0.75 : 0.45, true);
  }
}
/** The plan's ways: the tunnel, the track to it, what is built at its ends. What lies on the other level is faint. */
function linkPlanWay(ctx, P, ox, oy, z, v0, v1, below) {
  const W = S.W, deep = (t) => ugRow((t / W) | 0), here = (t) => deep(t) === below, col = P.why ? '#ff9a7a' : LINK.gold, view = (i, j, m) => i > v0.x - m - 1 && i < v1.x + m && j > v0.y - m - 1 && j < v1.y + m;
  // The track: new pieces as they will lie on the level you look at, a faint line on the other.
  for (const w of P.ways) {
    if (!w.length) continue;
    const add = w.filter((t) => P.track.includes(t)), on = add.filter(here);
    if (on.length && !(z >= 12 && drawWaySketch(ctx, ox, oy, z, view, { set: new Set(on), rail: true, ramps: new Set(P.ramps) }, on, '#ffaa5a', 0.75, 0.95))) linkDash(ctx, on.map((t) => tunPt(t, ox, oy, z)), z, 0.1, '#ffaa5a', 0.95, true);
    if (add.length && !on.length) { ctx.save(); ctx.globalAlpha = 0.42; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#ffc98a'; ctx.lineWidth = Math.max(1.5, z * 0.07); linkLine(ctx, w.map((t) => tunPt(t, ox, oy, z))); ctx.stroke(); ctx.restore(); }
  }
  if (P.road.length) { const on = P.road.filter(here); if (on.length && z >= 12) drawWaySketch(ctx, ox, oy, z, view, { set: new Set(on) }, on, '#7ae8ff', 0.6, 0.6); }
  // The tunnel: bright below, a faint line from above.
  const T = P.tun ? tunById(P.tun) : null, rough = P.from && P.to ? [P.from, P.to].map((E) => E.rough) : [0, 0];
  let way = P.bore.length ? P.bore : T && !T.nat ? T.p : [];
  if (P.via === 'bore' && way.length > 4) way = way.slice(rough[0] ? 1 : 0, way.length - (rough[1] ? 1 : 0)); // (into a cave only roughly known: up to its name)
  linkDash(ctx, way.map((t) => tunPt(t, ox, oy, z)), z, below ? 0.24 : 0.14, col, below ? 1 : 0.8);
  const mouths = P.via === 'bore' ? P.ends : P.mend;
  mouths.forEach((t) => { if (!(P.via === 'bore' && rough[P.ends.indexOf(t)])) linkGhost(ctx, t, 'portal', ox, oy, z, !here(t)); });
  for (const t of P.stations) linkGhost(ctx, t, 'station', ox, oy, z, !here(t));
}
/** The cave under the mouse while choosing, or null. */
function linkHover() {
  const m = R.mouse;
  if (!m || !INPUT.mouse) return null;
  const w = screenToWorld(m.x, m.y), hit = linkHitAt(w.x, w.y);
  if (hit) return hit.c || null;
  const i = Math.floor(w.x), j = Math.floor(w.y), t = inMap(i, j) ? tIdx(i, j) : -1, c = t >= 0 ? ugCaveAt(ugRow(j) ? t : t + S.ug.k * S.W) : null;
  return c && ugKnows(ME, c) >= 2 && c.id !== UI.link.cave ? c : null;
}

/** A small mark for a cave's state, r its half size: 'ok' a chain's two links joined, 'cut' pulled apart (supMark). */
function linkMark(ctx, x, y, r, kind) {
  if (kind === 'cut') { supMark(ctx, x, y, r, 'cut'); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.7); ctx.strokeStyle = cbc(LINK.ok); ctx.lineWidth = Math.max(1.3, r * 0.26);
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s * r * 0.42 - r * 0.62, -r * 0.36, r * 1.24, r * 0.72, r * 0.36); ctx.stroke(); }
  ctx.restore();
}
/** Names over the map (render, over everything standing): each cave you know, with its state; the links under way; the breaks in your tunnels; supply lines below. */
function linkTags(ctx, ox, oy, z, v0, v1) {
  R.linkHit = [];
  if (R.clean >= 2 || (typeof UI !== 'undefined' && !UI.inGame)) return;
  const below = ugOn(), F = R.mode === 'hublink' ? UI.link : null;
  if (below && S.terr && supOn() && ttyWide()) linkSupply(ctx, z, F && F.l);
  if (R.clean) return; // (Observer mode: the supply lines only)
  const k = S.ug.k, N = linkNet(), live = linkLive(), msgs = document.getElementById('toasts'), msg = msgs && msgs.lastElementChild, body = document.body.className; // (the messages: a new one, or the last one gone, is looked at right away, and so is where they stand: higher as a pause ends, body.plan-paused)
  if (performance.now() - (R.linkTopAt || 0) > 1000 || R.linkMsg !== msg || R.linkBody !== body) { // (what lies over the map at the top: no name half under it)
    R.linkTopAt = performance.now(); R.linkMsg = msg; R.linkBody = body;
    const box = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((q) => q.width && q.height);
    R.linkTop = [...box('#topbar .toprow, #topbar .goods').map((q) => ({ left: 0, right: R.w, top: 0, bottom: q.bottom + 4 })), ...box('#objective, #btn-goals, #btn-msgs, .event-card, #plan-banner, #toasts')].sort((a, b) => a.top - b.top); // (the bar itself: as high as its buttons, or its goods in two rows)
    R.linkEnd = Math.min(R.w, ...box('#minimap, #agcards').filter((q) => q.left > R.w / 2).map((q) => q.left)); // (and at the right: the minimap, your armies' cards)
  }
  if (below && !S.watch) linkBreaks(ctx, ox, oy, z, v0, v1, N);
  const ways = below ? (S.tunnels || []).filter((T) => T.nat || (T.o === ME && !S.watch)).map((T) => T.p) : [];
  for (const c of S.ug.c) {
    const v = ugView(c);
    if (!below && !F && !(v === 1 && z >= 16)) continue; // (on the surface: only hollow ground's own tag)
    if (!v || z < 7) continue;
    if (v === 1) { const p = ugPatch(c), q = worldToScreen(p.x, p.y + (below ? k : 0)), f = clamp(z * 0.34, 11, 17); if (z >= 16) R.linkHit.push({ c, x: q.x - f * 9, y: q.y - f, w: f * 18, h: f * 2 }); else linkPill(ctx, { c }, q.x, q.y, 11, '', ''); continue; }
    const s = ugShapes().own.find((q) => q.c === c);
    if (!s || s.x1 < v0.x - 2 || s.x0 > v1.x + 2 || s.y1 + (below ? 0 : -k) < v0.y - 2 || s.y0 + (below ? 0 : -k) > v1.y + 3) continue;
    const pick = !!F && !!F.P && c.id === (F.to ? F.P.from : F.P.to)?.cave, Q = N.c[c.id], mark = Q.cuts.length ? 'cut' : Q.to.length ? 'ok' : '', f = clamp(z * 0.4, 11, 15);
    const word = pick && F.mine && !F.P.why && F.P.via ? 'click again to link' : mark === 'cut' ? (Q.to.length ? `cut off from ${Q.cuts[0].name}` : 'cut off') : '', half = linkPillWide(ctx, linkPillName({ c }), f, mark, word).w / 2;
    // Over the cave, or under it where a tunnel of yours comes in at the top (far out, the name would lie on it).
    let at = worldToScreen((s.x0 + s.x1) / 2, below ? s.y0 - 0.55 : s.y0 - k - 0.2), py = at.y - f * 1.25;
    if (below && z < 24 && ways.some((l) => l.some((t) => { const [x, y] = linkXY(t, 1); return y < s.y0 + 0.5 && Math.abs((x - (s.x0 + s.x1) / 2) * z) < f * 5 && (s.y0 - y) * z < f * 3; }))) { at = worldToScreen((s.x0 + s.x1) / 2, s.y1 + 0.4); py = at.y + f * 1.25; }
    if (c.deep && below) { const a = Math.max(0, worldToScreen(s.x0, 0).x), b = Math.min(R.w, worldToScreen(s.x1, 0).x), e = Math.min(b, R.linkEnd || R.w), w = Math.max(f * 5, half) + 6; at = { x: e - a > w ? Math.min((a + e) / 2, (R.linkEnd || R.w) - w) : (a + b) / 2, y: at.y }; } // (so wide that its middle is often out of the picture: over the middle of what shows, clear of the cards at the right)
    const foot = worldToScreen(0, s.y1 + (below ? 0 : -k)).y, clear = () => { // (moved down on its cave, while enough of that shows)
      let low = Math.max(py, f + 4); for (const q of R.linkTop || []) if (low + f > q.top && low - f < q.bottom && at.x + half > q.left && at.x - half < q.right) low = q.bottom + f + 4;
      if (foot > low + f * 2) py = low;
    };
    clear();
    // (and beside the mound, never on it: something else at the top may lie over it there)
    if (c.deep && below && DL.D) { const m = DL.D.mound, a = worldToScreen(DL.D.x0 + m.x - 1, DL.D.y0 + m.y - 3), b = worldToScreen(DL.D.x0 + m.x + m.w + 1, DL.D.y0 + m.y + m.h + 1), w = Math.max(f * 5, half); if (py + f > a.y && py - f < b.y && at.x + w > a.x && at.x - w < b.x) { at.x = a.x > R.w - b.x ? a.x - w : b.x + w; clear(); } }
    linkPill(ctx, { c }, at.x, py, f, mark, word, !!F && (c.id === F.cave || pick));
  }
  if (!F && typeof coreTags === 'function') coreTags(ctx, z, v0, v1); // (Harrows' cores: js/shaker-ui.js)
  if (below && !F) ucxWayTags(ctx, z, v0, v1); // (the ways down to the deep cavern: js/deep-ui.js)
  // Where on the surface it can come up: your base, your stations, your territories, each with its name to click.
  if (F && F.cave) for (const q of F.l || []) {
    if (q.cave) continue;
    const [x, y] = linkXY(q.t, below ? 1 : 0), p = worldToScreen(x, y), f = clamp(z * 0.38, 11, 14), r = clamp(z * 0.3, 5, 9), on = F.pick >= 0 && !ugRow((F.pick / S.W) | 0) && cap1(linkName(0, F.pick)) === q.name;
    if (p.x < -80 || p.x > R.w + 80 || p.y < 0 || p.y > R.h + 40) continue;
    ctx.save(); ctx.fillStyle = PLAYER_COLORS[ME] || '#7ae8ff'; ctx.strokeStyle = 'rgba(6,10,16,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    linkPill(ctx, { t: q.t, name: q.name }, p.x, p.y + r + f * 1.2, f, q.linked ? 'ok' : q.cut ? 'cut' : '', on && F.mine && F.P && !F.P.why && linkSame(q.t, F.pick) ? 'click again to link' : q.cut ? 'cut off' : q.need ? 'out of supply' : '', on);
  }
  // A link under way: what it is at, by the middle of its tunnel.
  if (!F && z >= 9) for (const h of live) {
    const [x, y] = linkXY(linkMid(h), below ? 1 : 0), q = worldToScreen(x, y);
    if (q.x < -90 || q.x > R.w + 90 || q.y < -20 || q.y > R.h + 20) continue;
    const px = clamp(z * 0.36, 11, 14), txt = h.text, [ax, ay] = linkXY(linkEnds(h)[0], 0), [bx, by] = linkXY(linkEnds(h)[1], 0), up = Math.abs(bx - ax) < Math.abs(by - ay) * 1.6;
    ctx.save(); ctx.font = `600 ${px}px 'Chakra Petch', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(txt).width + px * 1.5, H = px * 2, sx = w / 2 + Math.max(16, z * 0.6), sy = Math.max(22, z * 0.9);
    // (beside a tunnel that runs up the map, over one that runs across; and clear of the caves' names)
    const free = ([x, y]) => !R.linkHit.some((g) => Math.abs(g.x + g.w / 2 - q.x - x) < (g.w + w) / 2 + 4 && Math.abs(g.y + g.h / 2 - q.y - y) < (g.h + H) / 2 + 3);
    const side = [[sx, 0], [-sx, 0]], over = [[0, -sy], [0, sy]], [dx, dy] = (up ? side.concat(over) : over.concat(side)).find(free) || (up ? side[0] : over[0]), at = q.y + dy;
    q.x += dx;
    ctx.fillStyle = 'rgba(14,10,6,0.88)'; ctx.beginPath(); ctx.roundRect(q.x - w / 2, at - H / 2, w, H, px * 0.4); ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = h.wait ? LINK.cut : LINK.gold; ctx.fillRect(q.x - w / 2, at + H / 2 - 2.5, w * h.frac, 2.5); ctx.restore();
    ctx.strokeStyle = 'rgba(255,202,122,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffe9c4'; ctx.fillText(txt, q.x, at); ctx.restore();
  }
}
/** What stands on that tag (linkPill). */
function linkPillName(at) { return at.way || !at.c ? at.name.toUpperCase() : at.c.deep ? UCX_NAME().toUpperCase() : `CAVE ${at.c.id}`; }
/** How wide a tag with this name, mark and word is, letters f high: { a: its name alone, lead: the room for the mark, w: all of it }. */
function linkPillWide(ctx, txt, f, mark, word) {
  ctx.save(); ctx.font = `700 ${f}px 'Chakra Petch', system-ui, sans-serif`;
  const a = ctx.measureText(txt).width, b = word ? ctx.measureText(word).width * 0.92 + f * 0.7 : 0, lead = mark ? f * 1.79 : 0; ctx.restore();
  return { a, lead, w: a + b + lead + f * 1.3 };
}
/** The name of `at` (a cave: { c }, or a place of yours on the surface: { t, name }) on a dark tag, its state's mark before it; a click finds it (linkHitAt). */
function linkPill(ctx, at, x, y, f, mark, word, lit) {
  const c = at.c || at.way, txt = linkPillName(at), m = R.mouse, r = f * 0.62, { a, lead, w } = linkPillWide(ctx, txt, f, mark, word), h = f * 1.9, X = x - w / 2, Y = y - h / 2;
  ctx.save(); ctx.font = `700 ${f}px 'Chakra Petch', system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const hot = m && INPUT.mouse && m.x >= X && m.x <= X + w && m.y >= Y && m.y <= Y + h, open = typeof UI !== 'undefined' && !!c && UI.sheetKind === (at.way ? 'ucway' : 'cave') && UI.sheetFor === c.id;
  ctx.fillStyle = c ? 'rgba(14,10,6,0.88)' : 'rgba(8,14,22,0.9)'; ctx.beginPath(); ctx.roundRect(X, Y, w, h, f * 0.4); ctx.fill();
  ctx.strokeStyle = lit || open ? LINK.gold : hot ? '#fff1d0' : c ? 'rgba(255,202,122,0.55)' : 'rgba(150,190,220,0.6)'; ctx.lineWidth = lit || open || hot ? 1.8 : 1; ctx.stroke();
  if (mark) linkMark(ctx, X + f * 0.65 + r, y, r, mark);
  ctx.fillStyle = hot || lit || open ? '#fff4dc' : c ? '#ffd99a' : '#dcebf7'; ctx.fillText(txt, X + f * 0.65 + lead, y + 1);
  if (word) { ctx.font = `600 ${f * 0.92}px 'Chakra Petch', system-ui, sans-serif`; ctx.fillStyle = mark === 'cut' ? LINK.cut : '#c9bda6'; ctx.fillText(word, X + f * 0.65 + lead + a + f * 0.6, y + 1); }
  ctx.restore();
  R.linkHit.push({ c: at.c, core: at.core, way: at.way, up: at.up, t: at.t, name: at.name, x: X, y: Y, w, h });
}
/** The tag (a cave's name: { c }, or a place of yours up here: { t }) at world point (wx, wy) on the screen, or null. */
function linkHitAt(wx, wy) {
  if (!R.linkHit || !R.linkHit.length || !S.ug) return null;
  const p = worldToScreen(wx, wy);
  for (const h of R.linkHit) if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h;
  return null;
}
/** A click on a cave's name, or below ground anywhere on one nobody of yours has been in (onMapTap): its panel. True if there was one. */
function linkNameTap(i, j, wx, wy) {
  const core = typeof coreAt === 'function' && !(UI.sel && UI.sel.length) ? coreAt(wx, wy) : null; if (core && !core.on) { sfx('click'); coreSheet(core); return true; } // (js/shaker-ui.js)
  const hit = linkHitAt(wx, wy), t = ugOn() && inMap(i, j) ? tIdx(i, j) : -1;
  const way = hit ? hit.way && { T: hit.way, up: hit.up } : t >= 0 && !(UI.sel && UI.sel.length) && !S.bots.some((u) => !u.dead && !u.inside && dist2(u.x, u.y, wx, wy) < 0.16) ? ucxWayAt(t) : null;
  if (way) { sfx('click'); ucxWaySheet(way.T, way.up); return true; }
  if (!hit && t >= 0 && wkOn(t) && !S.bAt[t] && ugKnownAt(i, j) && !(UI.sel && UI.sel.length) && !(UI.sheetKind === 'tunnel' && UI.tunTile === t && (S.road[t] || (S.rail && S.rail[t]))) && !S.bots.some((u) => !u.dead && !u.inside && dist2(u.x, u.y, wx, wy) < 0.36)) { // (the floor of a dug tunnel: js/tunnel.js; clicked again, its road or track)
    const l = wkAt(t), T = l.find((q) => q.o === ME) || l[0];
    if (T) { sfx('click'); openTunSheet(T, t); return true; }
  }
  let c = hit && hit.c;
  if (!c && t >= 0 && ugRow(j)) { const q = ugCaveAt(t); c = q && ugView(q) === 2 ? q : !(q && ugView(q) === 3) && S.ug.c.find((o) => ugView(o) === 1 && linkOnPatch(o, ugFold(t))); }
  if (!c || (!ugOn() && inMap(i, j) && S.bAt[tIdx(i, j)])) return false;
  sfx('click'); openCaveSheet(c);
  return true;
}
/** Where a tunnel of yours is broken: each cave-in and lost portal marked, below ground. */
function linkBreaks(ctx, ox, oy, z, v0, v1, N) {
  if (z < 7) return;
  for (const T of S.tunnels || []) {
    if (T.nat || T.o !== ME || !T.op || !tunInView(T, v0, v1)) continue;
    const at = (T.cv || []).map((c) => T.p[(c[0] + c[1]) >> 1]);
    if (T.wk) for (const k of tunLost(T)) at.push(T.p[k ? T.p.length - 1 : 0]);
    else for (const [e, t] of [[T.a, T.p[0]], [T.b, T.p[T.p.length - 1]]]) if (!tunPortal(e)) at.push(t);
    for (const t of at) { const [x, y] = tunPt(t, ox, oy, z); supMark(ctx, x, y, clamp(z * 0.34, 8, 15), N.cut.has(T.id) ? 'cut' : 'block'); }
  }
}
/** Territories, seen wide: the supply lines that run through the caves, on the caves' level, with the names of the places they join. */
function linkSupply(ctx, z, not) { // (`not`: places named already)
  const l = supLinesNow().out.filter((q) => q.how === 4), k = S.ug.k;
  if (!l.length) return;
  supDraw(ctx, (p) => { const q = worldToScreen(p[0], p[1] + k); return [q.x, q.y]; }, clamp(z * 0.24, 2, 4.5), false, 4);
  const seen = new Set();
  for (const q of l) for (const m of [q.m, q.q]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    const p = worldToScreen(m.x + 0.5, m.y + k + 0.5), r = clamp(z * 0.42, 5, 8);
    ctx.save(); ctx.fillStyle = ttyCol(m.o); ctx.strokeStyle = 'rgba(6,10,16,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (!not || !not.some((o) => !o.cave && (o.name === cap1(ttyName(m, true)) || ttyOf(o.t) === m))) ttyLabel(ctx, ttyName(m), p.x, p.y + r + 3, z < 8 ? 10 : 12);
    ctx.restore();
  }
}
/** On the caves' minimap (ugMinimap; its units are tiles of the plan's rows below): your tunnels, those with track solid, those shut broken and amber, a dot for each Rail Station. */
function linkMini(ctx, sx) {
  const N = linkNet(), W = S.W, k = S.ug.k, u = clamp(1.7 / sx, 0.8, 3), y = (t) => { const j = (t / W) | 0; return (j < S.H ? j + k : j) + 0.5; }, path = (T) => { ctx.beginPath(); T.p.forEach((t, q) => (q ? ctx.lineTo((t % W) + 0.5, y(t)) : ctx.moveTo((t % W) + 0.5, y(t)))); };
  ctx.lineJoin = 'round';
  for (const T of S.tunnels || []) {
    if (T.nat || (T.o !== ME && !UI.watch)) continue;
    const rail = T.op && T.rl > 0 && tunRail(T), cut = N.cut.has(T.id);
    path(T); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(5,6,9,0.85)'; ctx.lineWidth = rail ? u * 1.9 : u * 1.2; ctx.stroke();
    ctx.lineCap = 'butt'; ctx.strokeStyle = cut ? LINK.cut : rail ? '#ffe6b8' : '#c98a45'; ctx.lineWidth = rail ? u : u * 0.6; if (cut || !T.op) ctx.setLineDash([u * 1.3, u * 1.1]); ctx.stroke(); ctx.setLineDash([]);
  }
  // Track over a cave's floor, and thinner, the track up on the surface from a station to its tunnel.
  if (!S.rail || UI.watch) return;
  if (!R.linkR || R.linkR.of !== S.ug || R.linkR.ver !== (S.railVer || 0)) { const up = [], low = []; for (let t = 0; t < S.rail.length; t++) if (S.rail[t]) (ugRow((t / W) | 0) ? low : up).push(t); R.linkR = { of: S.ug, ver: S.railVer || 0, up, low }; }
  ctx.lineCap = 'round';
  for (const [l, col, w] of [[R.linkR.up, 'rgba(255,230,184,0.45)', u * 0.55], [R.linkR.low, '#ffe6b8', u * 0.8]]) {
    ctx.beginPath();
    for (const t of l) { const x = (t % W) + 0.5, Y = y(t); if (ugRow((t / W) | 0) && !ugKnownAt(t % W, (t / W) | 0)) continue; for (const [d, a, b] of [[1, 1, 0], [W, 0, 1]]) if (S.rail[t + d]) { ctx.moveTo(x, Y); ctx.lineTo(x + a, Y + b); } }
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
  }
}
/** After the buildings on the caves' minimap: the breaks. */
function linkMiniMarks(ctx, sx, sy) {
  const N = linkNet();
  for (const T of S.tunnels || []) if (N.cut.has(T.id)) { const [x, y] = linkXY(T.p[T.p.length >> 1], 0); supMark(ctx, x * sx, y * sy, 4.6, 'cut'); }
}

/* ---------------------------------- a train in a tunnel, on the caves' level ---------------------------------- */

const LINK_TRAIN = 12; // (pixels a tile: from here on a train in a tunnel is drawn as it is; smaller, as a dot, like the robots in there)
/**
 * The trains inside your tunnels (all of them, when watching), among the things to draw: running along the bore, wagons, load and all. At an end
 * in a cave the wagons follow the locomotive in from the cave's floor and out onto it again (R.linkTr keeps the way each came, R.trails is laid
 * along the tunnel for when it is out); at an end on the surface they are cut off.
 */
function linkTrains(items, z, v0, v1) {
  if (z < LINK_TRAIN || !S.tunnels) return;
  if (!R.trails || R.trailsOf !== S) { R.trails = new Map(); R.trailsOf = S; }
  if (!R.linkTr || R.linkTr.of !== S) R.linkTr = Object.assign(new Map(), { of: S });
  const W = S.W;
  for (const u of S.bots) {
    const T = u.tnR && !u.dead && (u.owner === ME || UI.watch) && u.path && u.pi > 0 ? tunById(u.tnR) : null;
    if (!T || T.nat) continue;
    const a = u.path[u.pi - 1], b = u.path[u.pi], end = T.p[0] === a ? 0 : 1, L = Math.max(0.01, tunLen(T));
    const len = Math.max(0.01, Math.hypot((b % W) - (a % W), ((b / W) | 0) - ((a / W) | 0))), run = clamp(Math.hypot(u.x - (a % W) - 0.5, u.y - ((a / W) | 0) - 0.5) / len, 0, 1) * L;
    const spot = (s) => { const p = tunPoint(T, tunIdxAt(T, clamp(s / L, 0, 1), end)); return { x: p.x, y: tunRow(p.y) }; }, e0 = spot(0), at = spot(run);
    let q = R.linkTr.get(u.id);
    if (!q || q.path !== u.path || q.pi !== u.pi) { const tr = R.trails.get(u.id); R.linkTr.set(u.id, q = { path: u.path, pi: u.pi, tail: tr && dist2(tr[0].x, tr[0].y, e0.x, e0.y) < 2.3 ? tr.slice() : null }); }
    const on = (s, o, i) => ({ x: o.x + ((o.x - i.x) * s) / 0.5, y: o.y + ((o.y - i.y) * s) / 0.5 }); // (s tiles straight on past an end)
    const way = (d) => { // where d tiles behind the locomotive is
      const s = run - d;
      if (s >= 0 && s <= L) return spot(s);
      if (s > L) return on(s - L, spot(L), spot(L - 0.5));
      if (!q.tail) return on(-s, e0, spot(0.5));
      let p = e0, left = -s;
      for (const v of q.tail) { const l = Math.hypot(v.x - p.x, v.y - p.y); if (l >= left && l > 0) return { x: p.x + ((v.x - p.x) * left) / l, y: p.y + ((v.y - p.y) * left) / l }; left -= l; p = v; }
      return { x: p.x, y: p.y };
    };
    if (at.x > v0.x - 6 && at.x < v1.x + 6 && at.y > v0.y - 6 && at.y < v1.y + 6) {
      const hole = q.tail ? q.tail.map((v) => [v.x - at.x, v.y - at.y]) : []; // (seen in the bore, up to the mark at an end on the surface, and on the floor it came from)
      for (let s = ((a / W) | 0) < S.H ? 0.95 : 0; s <= (((b / W) | 0) < S.H ? L - 0.95 : L + 0.6); s += 0.25) { const p = way(run - s); hole.push([p.x - at.x, p.y - at.y]); }
      const f = way(-0.2), g = way(0.2), face = Math.atan2(f.y - g.y, f.x - g.x);
      items.push({ ...u, x: at.x, y: at.y, face, rface: face, path: null, way, hole });
    }
    if (((b / W) | 0) >= S.H) { const tr = []; for (let k = 0; k <= 24; k++) tr.push(run - k * 0.3 < 0 && !q.tail ? { x: e0.x, y: e0.y } : way(k * 0.3)); R.trails.set(u.id, tr); }
  }
}
/** The bore a train's wagons are seen in (u.hole: points along it, from the locomotive), as a path to clip to, with the locomotive drawn at (sx, sy). */
function linkHole(u, sx, sy, s) {
  const P = new Path2D();
  for (const [i, j] of u.hole) { const x = sx + i * s, y = sy + j * s; P.moveTo(x + s * 0.45, y); P.arc(x, y, s * 0.45, 0, 7); }
  return P;
}

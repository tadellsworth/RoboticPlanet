/*
 * ARMIES: the column at the top right (#agcards), giving an army a commander, and picking its goal on the map. (An army
 * is an Army Group: the rules are in js/sim.js "Army Groups" and "Commanders", an army's panel in js/ui.js openAgSheet.)
 *
 *  - A card an army, in the order of their numbers: its badge, its name, the place it is at (a front of js/fronts.js, or
 *    home), how many robots; then who runs it: the commander's face, its goal and what it is doing, and Goal to change it,
 *    or, with none, a button to give it one; along the foot its health. A robot is on one card at most. The whole card
 *    selects the army; only what looks like a button does something else.
 *  - Robots in no army stand apart at the bottom, a line a place (armyLoose), with buttons to make them an army, to make
 *    them one under a commander, or to give them to the army beside them. One robot stays in each building (cmdFrontTakes).
 *  - With robots selected every card has "Add 12", and the head of the column makes a new army of them.
 *  - Click a card: the army selected; again (or twice): the camera there. Right-click or a long press: its panel. Drag it
 *    onto the map or the minimap: it goes there. F: the next army, selected and the camera on it (armyKeyF); F then 1–6 that
 *    one; Alt+1–6 too. More cards than there is room for: they get smaller, then the column scrolls (the wheel), to the army
 *    selected by itself, and says when there is more below.
 *  - A goal is one click on the card, one in the little menu (openCmdMenu), then the map (cmdStartPick): the front under
 *    the mouse lights up, a click and Done take it, more clicks draw a line of your own. What the ground there is like comes
 *    from cmdFit and cmdFrontAt (js/sim.js), and is kept on UI.agPick (front, fit, next) for whoever draws it.
 *
 * All of it is this device's: orders go through act().
 */
const AGK = { tapN: 0, tapAt: 0, press: null, noClick: 0, at: 0, chordAt: 0, flash: 0, flashN: 0, room: 570, tight: false, lit: 0 }; // (room: how tall the column may be, armyColumnPlace; tight: small cards; lit: the card last scrolled to)
const ARMY_CHORD = 1.2; // (s after F in which a number picks an army)
/** How tall a card is with the gap under it, whole and small, and what a request adds (px). */
const AG_TALL = [71, 60, 88];
/** A line is long for its robots with more than this many tiles to each. */
const CMD_THIN = 2.5;

/* ------------------------------------------------------------------ pictures: the commanders' faces, the goals */

/** What each commander wears, and its eyes: one of each a badge number (c: the army's colour). */
const CMD_HATS = [
  (c) => `<path d="M8.6 13.4 9.4 7.6Q20 1.6 30.6 7.6l.8 5.8z" fill="#2b3654"/><path d="M9 10.6h22v3H9z" fill="${c}"/><path d="M8.4 13.6h23.2l1 2.2Q20 19.4 7.4 15.8z" fill="#0d1324"/><circle cx="20" cy="7.7" r="1.7" fill="#ffe2a0"/>`,
  (c) => `<path d="M8 15.4Q7.6 4.4 20 4.4t12 11z" fill="#4a5875"/><path d="M8 15.4Q7.8 12.6 8.6 10.6h22.8q.8 2 .6 4.8z" fill="#34405c"/><path d="M17.8 1.2h4.4v12.4h-4.4z" fill="${c}"/>`,
  (c) => `<path d="M8.6 13.6Q6.4 4.4 20.4 4.2q14.4-.2 12.8 6-.6 2.6-2.8 3.4z" fill="${c}"/><path d="M8.6 13.6Q6.4 4.4 20.4 4.2 14 6.4 13.6 13.6z" fill="#fff" opacity=".18"/><path d="M8.8 12h22v2.4h-22z" fill="#151c30"/><path d="m13.4 6.8 1.1 1.5 1.8.3-1.2 1.4.2 1.8-1.9-.7-1.7.7.1-1.8-1.1-1.4 1.8-.3z" fill="#ffe2a0"/>`,
  (c) => `<path d="M9.6 13.8Q10 6.6 20 6.6t10.4 7.2z" fill="#3d4964"/><path d="M8.2 9.4Q20-1 31.8 9.4" fill="none" stroke="${c}" stroke-width="2.4"/><path d="M5.6 12.4h4.6v9.4H5.6zM29.8 12.4h4.6v9.4h-4.6z" fill="${c}"/><path d="M33 12.4V3.4" stroke="#cfd8e6" stroke-width="1.4"/><circle cx="33" cy="3" r="1.5" fill="#fff"/>`,
  (c) => `<path d="M10 14 12.2 5.2h15.6L30 14z" fill="#2b3654"/><path d="m14 5.2-1.4 8.8h2.6l1-8.8zM19 5.2V14h2.4V5.2zM25 5.2l1 8.8h2.6L27 5.2z" fill="${c}"/><path d="M8.6 13h22.8v2.6H8.6z" fill="#0d1324"/>`,
  (c) => `<path d="M6.6 26Q4.4 3.4 20 3.4T33.4 26L30 14.6Q20 9.4 10 14.6z" fill="#37435f"/><path d="M10 14.6Q20 9.4 30 14.6" fill="none" stroke="${c}" stroke-width="2"/><path d="M20 3.4v7.4" stroke="${c}" stroke-width="1.6"/>`,
];
const CMD_EYES = [
  (c) => `<path d="M13 18.2h5.4v2.4H13zM21.6 18.2H27v2.4h-5.4z" fill="${c}"/>`,
  (c) => `<path d="M12.6 18.4h14.8v2H12.6z" fill="${c}"/>`,
  (c) => `<circle cx="15.8" cy="19.4" r="1.7" fill="${c}"/><circle cx="24.2" cy="19.4" r="1.7" fill="${c}"/>`,
  (c) => `<circle cx="20" cy="19.4" r="2.3" fill="${c}"/><circle cx="20" cy="19.4" r=".9" fill="#fff"/>`,
  (c) => `<path d="m12.8 18 5.6 1v1.9l-5.6-.6zM27.2 18l-5.6 1v1.9l5.6-.6z" fill="${c}"/>`,
  (c) => `<path d="M12.6 18.6h14.8v1.4H12.6zM19.2 18.6h1.6v5h-1.6z" fill="${c}"/>`,
];
/** The face of the commander of the army with badge n, in its colour. */
function cmdFace(n, c) {
  const k = (n - 1) % 6;
  return `<svg class="ag-face" viewBox="0 0 40 40" aria-hidden="true"><path d="M0 0h40v40H0z" fill="${c}" opacity=".2"/><path d="M2.6 40Q4 30.4 14 29.6h12Q36 30.4 37.4 40z" fill="#222b45"/><path d="M3 36.4q1.2-4.2 6.4-5.6l1.4 3.4-6.2 5.8H2.6zM37 36.4q-1.2-4.2-6.4-5.6l-1.4 3.4 6.2 5.8h2z" fill="${c}"/><path d="M16 26h8v5.4l-4 2.6-4-2.6z" fill="#56627b"/>` +
    `<path d="M10.4 12.6h19.2l1 9.2-4.4 7.4H13.8l-4.4-7.4z" fill="#b9c4d6"/><path d="M20 12.6h9.6l1 9.2-4.4 7.4H20z" fill="#0b1020" opacity=".2"/><path d="M10.6 16.4h18.8v5.8H10.6z" fill="#0b1020"/>${CMD_EYES[k](c)}<path d="M15.4 25.2h9.2M16.6 27.2h6.8" stroke="#5c6982" stroke-width="1"/>${CMD_HATS[k](c)}</svg>`;
}
/** The goals in the menu, in order: what each is called and does, its key goal and its picture. */
const CMD_MENU = [
  { k: 'front', id: 'cmd-front', name: 'Defend a front', how: 'Holds your border, or a line you draw.', d: 'M12 2.8l7.8 2.7v5.7c0 4.7-3.1 8-7.8 10-4.7-2-7.8-5.3-7.8-10V5.5z' },
  { k: 'adv', id: 'cmd-adv', name: 'Push to a line', how: 'Moves the army up to a line you draw.', d: 'M3 4.6h18M7.4 21v-9.4M3.8 14.8l3.6-3.6 3.6 3.6M16.6 21v-9.4M13 14.8l3.6-3.6 3.6 3.6' },
  { k: 'push', id: 'cmd-push', name: 'Push at a target', how: 'Takes an enemy building or a spot.', d: 'M12 5.4a6.6 6.6 0 1 0 0 13.2 6.6 6.6 0 0 0 0-13.2M12 2v6M12 16v6M2 12h6M16 12h6' },
  { k: 'harass', id: 'cmd-harass', name: 'Harass', how: 'Quick raids on weakly guarded targets.', d: 'M13.4 2.6L5.2 13.6h5.6l-1.4 7.8 8.8-11.6h-5.8z' },
  { k: 'fall', id: 'cmd-fall', name: 'Fall back to a line', how: 'Goes back to a line you draw, and holds it.', d: 'M3 19.4h18M7.4 3v9.4M3.8 9.2l3.6 3.6L11 9.2M16.6 3v9.4M13 9.2l3.6 3.6 3.6-3.6' },
  { k: 'escort', id: 'cmd-escort', name: 'Escort', how: 'Guards a road, a track or a convoy\'s route.', d: 'M8.6 21.4L10.6 2.6M15.4 21.4L13.4 2.6M12 5v2.6M12 10.6v2.8M12 16.6v3M2.8 8.4v7.2M21.2 8.4v7.2' },
  { k: 'area', id: 'cmd-area', name: 'Defend an area', how: 'Guards a circle, or a shape you draw.', d: 'M12 3.2c5 0 8.8 3.4 8.8 8.4 0 5.6-4.4 9.2-9.4 9.2-4.6 0-8.2-3-8.2-7.8C3.2 7.4 7 3.2 12 3.2M12 8.2l3.6 1.3v2.7c0 2-1.5 3.4-3.6 4.3-2.1-.9-3.6-2.3-3.6-4.3V9.5z' },
  { k: 'terr', id: 'cmd-terr', name: 'Take and keep territory', how: 'Takes the ones you pick, and guards them.', d: 'M6 21.4V3.4M6 4.4l12.4 3.4L6 12.6M3.4 21.4h5.2', when: () => !!S.terr },
];
function cmdGoalIcon(k) { const G = CMD_MENU.find((q) => q.k === (k === 'line' ? 'front' : k)) || CMD_MENU[2]; return `<svg class="cmd-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${G.d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`; }

/* ------------------------------------------------------------------ the words */

/** Where front fid is, short: "North front", or home. */
function armyPlace(fid) { const f = fid ? frontById(fid) : null; return f ? f.custom || frontWord(f) : 'At home'; }
/** The front most of group g's robots are on (0: home; -1: it has none). */
function armyFront(g) {
  const tally = new Map(); let best = -1, bk = 0;
  for (const u of agMembers(g)) { const w = FR.of.get(u.id); if (w === undefined) continue; const k = (tally.get(w) || 0) + 1; tally.set(w, k); if (k > bk) { bk = k; best = w; } }
  return best;
}
const robotsWord = (n) => `${n} robot${n === 1 ? '' : 's'}`;
/** How long a fitted line is and what it is like, in words (F: what cmdFit or cmdFrontAt gave, or an order's fit). */
function cmdFitWords(F) {
  const len = (P) => P.reduce((a, p, k) => (k ? a + Math.hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1]) : 0), 0);
  let all = F.all, open = F.open;
  if (all === undefined) { all = open = 0; for (const q of F.parts || []) { const l = len(q.pts); all += l; if (q.open) open += l; } }
  const n = (F.gates || []).length, shut = Math.round(all - open), t = (k) => `${k} tile${k === 1 ? '' : 's'}`;
  return `${t(Math.round(all))}${shut >= 3 ? `, ${shut} of them blocked by terrain` : ''}${n ? `, ${n} way${n > 1 ? 's' : ''} in` : ''}`;
}
/** What there is to hold on a fitted line, short enough for a card: what the ground closes is left out. "40 tiles", "12 open tiles", or only narrow places: "2 ways in". */
function cmdHoldWords(F) {
  let open = 0, shut = 0; for (const q of F.parts || []) { let l = 0; for (let k = 1; k < q.pts.length; k++) l += Math.hypot(q.pts[k][0] - q.pts[k - 1][0], q.pts[k][1] - q.pts[k - 1][1]); if (q.open) open += l; else shut += l; }
  if (!open && shut) return 'blocked by terrain';
  const G = F.gates || [], n = G.length, t = Math.max(1, Math.round(open)), s = t === 1 ? '' : 's';
  if (n && open - G.reduce((a, g) => a + g[2], 0) < 1.5) return `${n} way${n > 1 ? 's' : ''} in`;
  return shut >= 3 ? `${t} open tile${s}` : `${t} tile${s}`;
}
/** What a route (its tiles) is: a road or a track. */
function cmdRouteWord(rt) { return rt && rt.length && rt.filter((p) => S.rail && S.rail[tIdx(p[0], p[1])] && !S.road[tIdx(p[0], p[1])]).length * 2 > rt.length ? 'track' : 'road'; }
/** An area to defend, in words: "16 tiles across", or "about 120 tiles" for one drawn. */
function cmdAreaWords(pts) { const A = cmdAreaOf(pts); return A.circle ? `${Math.round(A.rad * 2)} tiles across` : `about ${A.T.length < 20 ? A.T.length : Math.round(A.T.length / 10) * 10} tiles`; }
/** The goal of a commander's order o, short: "Push: Outpost". */
function cmdGoalShort(o) {
  const b = o.tb ? getE(o.tb) : null;
  if (o.goal === 'push') return b && !b.dead ? (b.type === 'lander' ? 'Push: their base' : `Push: ${BDEFS[b.type].name}`) : 'Push: a spot';
  if (o.goal === 'harass') return o.co >= 0 ? `Harass ${playerName(o.co)}` : 'Harass an area';
  if (o.goal === 'terr') return o.pts.length > 1 ? `Keep ${o.pts.length} territories` : 'Keep a territory';
  if (o.goal === 'escort') return `Escort: ${cmdRouteWord(o.rt)}`;
  if (o.goal === 'area') return 'Defend an area';
  if (o.goal === 'line' && o.ph === 'fall') return 'Fall back to a line';
  return o.goal === 'line' ? 'Defend your line' : o.goal === 'adv' ? 'Push to a line' : 'Defend a front';
}
/** The commander's words, short enough for a card (about 24 letters fit on it; the whole of them: agDoing, in its tip and its panel). */
const CMD_BRIEF = { // (its label on the map says the same: js/warmap.js wmWords)
  gather: (o) => `Gathering: ${o.sa} of ${o.sb} here`, mend: (o) => `Repairing: ${o.sa} of ${o.sb} ready`, more: (o) => `Needs more: ${o.sa} against ${o.sb}`,
  gun: (o) => { const n = cmdGunMore(o); return n < 0 ? 'Far too few to attack' : n ? `Too few: needs ${n} more` : 'Repairing before attack'; },
  terr: (o) => (o.sb === 1 ? 'Holding it' : `Holding ${o.sa >= o.sb ? 'all' : `${o.sa} of`} ${o.sb}`), taking: (o) => { const m = S.terr && S.terr.m[o.sb - 1]; return `${fmtSecs(o.sa)} left: ${m ? ttyName(m) : 'the territory'}`; }, storm: () => 'Waiting for storm to end', round: (o) => (CMD_DIRS[o.sa] ? `Going around: ${CMD_DIRS[o.sa]}` : 'Going around the far side'),
  guns: (o) => `Knocking out guns: ${o.sa} left`, siege: () => 'Shelling the guns', back: (o) => `Falling back: ${o.sb} to ${o.sa}`, hurt: () => 'Falling back: losing there',
  dry: () => 'Falling back to reload', meet: (o) => `Attacked: ${o.sa} against ${o.sb}`, none: () => 'Waits for new robots', quiet: () => 'Targets guarded: waiting', gone: () => 'No targets left there', seek: () => 'Looking for a way in',
  nohold: () => 'No enemy can come there', noway: () => 'No ground route there', keep: () => 'Taken: holding it',
  fall: (o) => `Falling back: ${o.sa} of ${o.sb} there`, post: (o) => (o.goal === 'area' ? 'Guarding the area' : 'Guarding the route'), noroad: () => 'No road or track left',
  path: () => 'Following your path', prowl: (o) => cmdPackWords(o), raid: (o) => cmdPackWords(o), home: () => 'Going home to repair',
  line: (o) => (o.goal === 'adv' ? 'Line reached: holding it' : o.fit ? `Holding ${cmdHoldWords(o.fit)}` : 'Holding the line'),
  step: (o) => (o.sa > 0 ? `Going forward: ${Math.round(o.sa)} tile${Math.round(o.sa) === 1 ? '' : 's'} left` : 'Taking the line'), form: () => 'Grouping up to attack', level: () => 'Waiting for the others', yield: () => 'Falling back: too strong',
};
/** How many packs of a Harass are out, in words. */
function cmdPackWords(o) { const n = (o.pk || []).filter((p) => p.ph !== 'home').length; return n ? `${n} pack${n > 1 ? 's' : ''} out raiding` : 'Going home to repair'; }
/**
 * Is army g still on its way to the line it is to hold? It is there once most of its robots are and every way in has one of them by it (or they stand
 * at the places they were given: a commander may leave a way alone), till fewer than three in ten are. Its card, its panel and the map all ask here, so that they say the same.
 */
function armyAway(g) {
  const o = g.ord, F = o.fit; if (!cmdOn(g) || !cmdHolds(o) || o.ph === 'back' || !F || !F.parts || !F.parts.length) return false;
  if (AGK.awayOf !== S) { AGK.awayOf = S; AGK.away = new Map(); }
  const K = AGK.away.get(g.id); if (K && K.F === F && K.t === S.tick) return K.v;
  let n = 0, k = 0, set = 0; const ways = F.gates || [], held = new Set();
  for (const u of agMembers(g)) {
    if (!armyOut(u) || u.grpNew) continue; n++; if (cmdAtPlace(u, 2.5)) set++;
    const p = agWhere(u), x = p[0] - 0.5, y = p[1] - 0.5; ways.forEach((q, e) => { if (dist2(x, y, q[0], q[1]) < 30) held.add(e); }); if (F.parts.some((p) => p.pts.some((q, e) => e && cmdSegDist2(x, y, p.pts[e - 1][0], p.pts[e - 1][1], q[0], q[1]) < 30))) k++;
  }
  const f = n ? k / n : 1, v = K && K.g === g.ord && !K.v ? f < 0.3 : !(f >= 0.6 && (held.size >= Math.min(ways.length, n) || set >= n * 0.75));
  AGK.away.set(g.id, { F, g: g.ord, t: S.tick, v }); return v;
}
/** What army g is doing, in full (its panel, its card's tip). */
function armyDoing(g) { return !g.paused && cmdOn(g) && g.ord.say === 'line' && agDoing(g) === CMD_SAYS.line(g.ord) && armyAway(g) ? `On its way to ${g.ord.goal === 'front' ? 'the front' : 'the line'}` : agDoing(g); }
/** What army g is doing, short, for its card. */
function armySay(g, s) {
  if (g.paused) return cmdOn(g) ? 'Commander paused' : 'Its order is paused';
  const doing = armyDoing(g);
  if (cmdOn(g)) { const B = CMD_BRIEF[g.ord.say], full = CMD_SAYS[g.ord.say]; return B && full && full(g.ord) === doing ? B(g.ord) : doing; }
  if (!s.n) return g.reinf ? 'All new robots join it' : g.size ? `Waits for ${robotsWord(g.size).replace(/ (robots?)$/, ' new $1')}` : 'No robots in it';
  if (g.ord.k !== 'hold') return doing.replace(/ \(point.*\)$/, '');
  const b = agHomeB(g), at = b ? (b.type === 'lander' ? 'the base' : `the ${BDEFS[b.type].name}`) : 'its flag';
  return `${at.length > 11 ? 'At' : 'Holding at'} ${at}`; // (two short lines beside the button)
}

/* ------------------------------------------------------------------ robots in no army */

/**
 * Your army robots in no army, by place: { rows: [{ fid (0: home), ids (those the buttons take), x, y }], stay (how many stay
 * on guard in buildings) }, the most first.
 */
function armyLoose() {
  const all = new Map(), rows = []; let stay = 0;
  for (const u of S.bots) if (!u.dead && u.owner === ME && !u.grp && isArmy(u)) { const w = FR.of.get(u.id); if (w !== undefined) all.set(w, (all.get(w) || 0) + 1); }
  for (const [fid, n] of all) {
    const ids = cmdFrontTakes(ME, fid).ids; stay += n - ids.length;
    if (!ids.length) continue;
    const m = cmdMiddle(ids.map(getE)); rows.push({ fid, ids, x: m.x, y: m.y });
  }
  rows.sort((a, b) => b.ids.length - a.ids.length || a.fid - b.fid);
  return { rows, stay };
}
/** Is army robot u out on the map: not in a building (one riding a Troop Carrier or a train is out, where that is: agWhere)? */
function armyOut(u) { return !u.inside || !!(u.ferryWait && u.ferryWait.ferry); }
/** Where army g is: the middle of its robots out on the map (where the most of them are, if some are down in a cave: cmdMiddle), else its flag. */
function armyAt(g) {
  const us = agMembers(g).filter(armyOut); if (us.length) { const m = cmdMiddle(us); return [m.x, m.y]; }
  const r = rallyById(g.flag); return r ? [r.x, r.y] : null;
}
/** The army nearest (x, y). */
function armyBeside(x, y) { let best = null, bd = Infinity; for (const g of armyList()) { const p = armyAt(g), d = p ? ugD2(p[0], p[1], x, y) : Infinity; if (d < bd) { bd = d; best = g; } } return best; }

/* ------------------------------------------------------------------ the column */

/** Your armies in the order of their numbers, as the cards and F have them. */
function armyList() { return agMine().slice().sort((a, b) => a.n - b.n); }
/** The robots selected that can be put in an army: ids. */
function armyPicked() { return UI.sel && UI.sel.length ? agOrderable(ME, UI.sel).map((u) => u.id) : []; }
/** The army the selection is, exactly, or null. */
function armyWhole(ids) {
  const u = ids.length ? getE(ids[0]) : null, g = u && u.grp ? agById(u.grp) : null;
  if (!g || g.owner !== ME) return null;
  const all = selectable(ME, agMembers(g).map((q) => q.id));
  return all.length === ids.length && all.every((q) => UI.selSet && UI.selSet.has(q.id)) ? g : null;
}

const AG_BOT = '<svg class="ag-bot" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 3.6h8v4.6H2zM5.3 1h1.4v2.6H5.3zM2.8 9h2.4v2.2H2.8zM6.8 9h2.4v2.2H6.8z" fill="currentColor"/></svg>';
/** An army's card. sel: the robots selected that it could take (none: no Add button). */
function armyCardHtml(g, sel, whole) {
  const s = agStats(g), c = agColor(g), on = cmdOn(g), hpc = s.hp >= 66 ? 'ok' : s.hp >= 33 ? 'mid' : 'bad', name = esc(g.name), fid = armyFront(g), doing = esc(armyDoing(g));
  const asked = (UI.agPick && UI.agPick.g === g.id) || (CMDM && CMDM.T.gid === g.id); // (its menu open, or its place being picked on the map)
  const away = agOuts(g).length;
  const lit = whole === g || (!s.n && AGK.at === g.n && !UI.sel.length), add = whole ? 0 : sel.filter((id) => getE(id).grp !== g.id).length;
  // (Ammo only when it is the army's trouble: a robot or two short of it go and get some by themselves)
  const ammo = s.empty * 4 >= s.n && s.empty ? `<span class="ag-warn bad" title="${robotsWord(s.empty)} out of Ammo">${s.empty} no Ammo</span>` : (s.empty + s.low) * 2 >= s.n && s.low ? `<span class="ag-warn" title="${robotsWord(s.empty + s.low)} low on Ammo">${s.empty + s.low} low Ammo</span>` : '';
  // (Robots of it away on an order of yours: sent back by a button in its first row, the second with an Ammo warning; with robots selected, Add does it)
  const bring = away && !add && !g.paused ? `<button class="ag-back" data-a="callin" title="${robotsWord(away)} left the ${name} for an order of yours. This sends ${away === 1 ? 'it' : 'them'} back.">Bring ${away} back</button>` : '';
  const plate = advOn() && !add && !bring ? advArmyLine(g, !!(ammo || g.paused)) : ''; // (beside it the row is closer set, and with a warning or Your orders too, Rally is its arrow alone: no room for more)
  const tight = !!bring || (!!plate && !!(ammo || g.paused));
  const tip = `${name}: ${robotsWord(s.n)}${s.n ? `, health ${s.hp}%, ${agAmmoText(s)}` : ''}. ${doing}. Click to select it, again to go there (F steps through your armies, F then ${g.n} or Alt+${g.n} picks this one); right-click for all its settings; drag it onto the map to send it.`, at = fid > 0 ? esc(frontOn(frontById(fid))) : 'at your Command Base';
  const cmdTip = on ? `${esc(cmdGoalShort(g.ord))} (${CMD_STYLES[g.ord.st]}): ${doing}. Click to change its goal.` : `The ${name} has no commander. Assign one: pick what it should do, then where.`;
  return `<div class="agcard army${lit ? ' on' : ''}${asked ? ' ask' : ''}${g.paused ? ' paused' : ''}${on ? ' cmdr' : ''}${s.n ? '' : ' empty'}${AGK.flashN === g.n && performance.now() < AGK.flash ? ' flash' : ''}" data-g="${g.n}" style="--agc:${c}" title="${tip}">` +
    `<div class="ag-r1${plate ? ' plated' : ''}${tight ? ' full' : ''}"><button class="ag-sel" data-a="sel" aria-label="${name}, ${robotsWord(s.n)}, ${doing}"><span class="ag-badge">${g.n}</span><b class="ag-name">${name}</b></button>` +
    `${add ? '' : ammo}${g.paused && (add || !ammo) ? '<span class="ag-yours" title="You gave some of its robots a different order, so the army\'s own order is paused. Resume puts them all back on it.">Your orders</span>' : bring && !ammo ? bring : add || fid < 0 || ammo ? '' : `<span class="ag-place" title="Most of its robots are ${at}">${esc(armyPlace(fid))}</span>`}${plate}<i class="ag-gap"></i>` +
    `${add ? '' : armyNewBtn(g, tight)}${add ? `<button class="ag-add" data-a="add" title="Put the ${robotsWord(add)} you have selected into the ${name}">Add ${add}</button>` : ''}<span class="ag-count" title="${robotsWord(s.n)}">${s.n}${AG_BOT}</span></div>` +
    `<div class="ag-r2">${on ? cmdFace(g.n, c) : ''}<span class="ag-lines">${on && !g.paused ? `<b class="ag-goal">${cmdGoalIcon(g.ord.goal)}<span>${esc(cmdGoalShort(g.ord).replace(/^Push: (?=.{15})/, ''))}</span></b>` : ''}${g.paused && !on ? '' : `<span class="ag-doing">${esc(armySay(g, s))}</span>`}</span>` +
    `${g.paused ? '<button class="ag-back" data-a="back" title="You gave some of its robots a different order. This puts them all back on the army\'s order.">Resume</button>' : ammo ? bring : ''}` +
    `<button class="ag-cmdr" data-a="cmd" title="${cmdTip}" aria-label="${on ? 'Change its goal' : 'Assign a commander'}: the ${name}">${on ? 'Goal' : '<i aria-hidden="true">+</i>Assign a commander'}</button></div>` +
    `<span class="ag-hp ${hpc}"><i style="width:${s.n ? s.hp : 0}%"></i></span>${on ? cmdCardExtra(g) : ''}</div>`;
}
/** The switch on army g's card for new robots: all of them join it, or not (one army at a time: ORDERS.agReinf). `short`: its arrow, without the word. */
function armyNewBtn(g, short) {
  const on = !!g.reinf, t = on ? `Rally point is on: every new army robot joins the ${g.name} and goes to where it is. Click to turn it off.` : `Rally point: send all new army robots to the ${g.name}, wherever it is (one army at a time).`;
  return `<button class="ag-newb${on ? ' on' : ''}" data-a="newb" aria-pressed="${on}" aria-label="All new robots join the ${esc(g.name)}" title="${esc(t)}"><svg viewBox="0 0 16 12" aria-hidden="true"><path d="M1 6h7M5.4 2.6 8.8 6 5.4 9.4M11 1h3.4v10H11" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>${short ? '' : 'Rally'}</button>`;
}
/** That switch pressed, on the card or in the panel. */
function armyNewSet(g, on) {
  const was = agMine().find((q) => q.reinf && q !== g);
  sfx('click');
  act('agReinf', [g.id, on ? 1 : 0], () => {
    toast(on ? `All new army robots join the ${g.name} now and go to where it is.${was ? ` The ${was.name} no longer gets them.` : ''}` : `New robots no longer all go to the ${g.name}.`, on ? 'good' : 'info');
    refreshAgCards(); refreshAgSheet();
  });
}
/** Nobody among these robots with a gun: a callsign's special unit alone (js/contingency-units.js), which leaves a commander's army it would be the whole of. */
function armyNoGun(ids) { return ids.length > 0 && ids.every((id) => { const u = getE(id); return !u || !!BOTS[u.type].special; }); }
/** The head of the column: its name, the F key and a new army; with robots selected, what to do with them. */
function armyHeadHtml(gs, sel, whole) {
  const full = gs.length >= AGROUP.max;
  if (sel.length && !whole) {
    return `<div class="ar-head pick"><b>${sel.length} selected</b>${full ? `<span class="ar-keys">${AGROUP.max} armies at most</span>` : `<button data-a="selnew" class="hot" title="Make an army of the ${robotsWord(sel.length)} you have selected">New army</button>${armyNoGun(sel) ? '' : '<button data-a="selcmd" title="Make an army of them under a commander: pick what it should do, then where">Assign a commander</button>'}`}</div>`;
  }
  return `<div class="ar-head"><b>Armies</b>${gs.length ? '<span class="ar-keys"><kbd>F</kbd> next</span>' : ''}<i class="ag-gap"></i>${full ? '' : '<button data-a="new" title="A new, empty army: new robots from your Bot Foundry join it. (Select robots first to make the army from them.)">New army</button>'}</div>`;
}
/** Robots in no army: a line a place (as many as there is room for, one at least), the rest in words. */
function armyLooseHtml(gs, L) {
  const asks = gs.filter((g) => cmdOn(g) && g.ord.rq).length, most = clamp(Math.floor((AGK.room - 60 - gs.length * AG_TALL[AGK.tight ? 1 : 0] - asks * AG_TALL[2]) / 50), 1, 3), rows = L.rows.slice(0, most), rest = L.rows.slice(most).reduce((a, r) => a + r.ids.length, 0);
  if (!rows.length && !L.stay) return '';
  let h = '<div class="ar-loose">';
  for (const r of rows) {
    const n = r.ids.length, by = armyBeside(r.x, r.y), sel = UI.sel.length === n && r.ids.every((id) => UI.selSet && UI.selSet.has(id)), full = gs.length >= AGROUP.max, at = esc(armyPlace(r.fid));
    h += `<div class="ar-row${sel ? ' on' : ''}" data-f="${r.fid}"><button class="ar-where" data-a="lsel" title="${robotsWord(n)} in no army, ${r.fid ? esc(frontName(frontById(r.fid))) : 'at your Command Base'}. Click to select ${n === 1 ? 'it' : 'them'} and go there."><b>${n}</b><span>in no army<i>${r.fid ? at : 'at home'}</i></span></button>` +
      (r.fid ? `<button class="ar-dots" data-a="place" data-f="${r.fid}" aria-label="${at}: rename it, or where new robots go" title="${at}: rename it, or say where new robots go"><svg viewBox="0 0 14 4" aria-hidden="true"><path d="M1 .8h2.4v2.4H1zM5.8.8h2.4v2.4H5.8zM10.6.8H13v2.4h-2.4z" fill="currentColor"/></svg></button>` : '') +
      `<span class="ar-btns">${full ? '' : `<button data-a="lnew" title="Make ${n === 1 ? 'it' : `these ${n}`} an army">New army</button><button data-a="lcmd" title="Make ${n === 1 ? 'it' : `these ${n}`} an army under a commander: pick what it should do, then where">Assign a commander</button>`}` +
      `${by ? `<button data-a="lgive" data-to="${by.n}" title="Put ${n === 1 ? 'it' : `these ${n}`} into the ${esc(by.name)}, the army nearest ${n === 1 ? 'it' : 'them'}">To<i class="ar-chip" style="--agc:${agColor(by)}">${by.n}</i></button>` : ''}</span></div>`;
  }
  const tail = rest ? `${rest} more elsewhere${L.stay ? ` · ${L.stay} on guard` : ''}` : L.stay ? `${L.stay}${rows.length ? ' more' : ''} on guard in buildings, in no army` : '';
  return h + (tail ? `<div class="ar-tail" title="The last robot in each building stays there. To have it out all the same, select it by its building.">${tail}</div>` : '') + '</div>';
}

/** Element a made the same as b without taking it out of the page: a card keeps the mouse and the keyboard on it while its numbers change. */
function armyMorph(a, b) {
  for (const n of a.getAttributeNames()) if (!b.hasAttribute(n)) a.removeAttribute(n);
  for (const n of b.getAttributeNames()) if (a.getAttribute(n) !== b.getAttribute(n)) a.setAttribute(n, b.getAttribute(n));
  const A = [...a.childNodes], B = [...b.childNodes];
  B.forEach((q, k) => {
    const p = A[k];
    if (!p) a.appendChild(q);
    else if (p.nodeName !== q.nodeName || (p.dataset && q.dataset && p.dataset.a !== q.dataset.a)) p.replaceWith(q);
    else if (p.nodeType === 1) armyMorph(p, q);
    else if (p.data !== q.data) p.data = q.data;
  });
  for (const p of A.slice(B.length)) p.remove();
}

/** The column again (4 times a second, and after an order): only the parts that changed, never under a press (its click would be lost). */
function refreshAgCards() {
  let el = $('agcards');
  if (!el) {
    el = document.createElement('div'); el.id = 'agcards'; el.className = 'agcards'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Armies');
    document.body.appendChild(el);
    initAgCards(el);
  }
  const war = UI.inGame && S && warOn() && !UI.watch, gs = war ? armyList() : [];
  cmdAskTick(); // (requests that no longer stand: their messages go)
  frontsTick(); // (the places, worked out every few seconds: js/fronts.js)
  const sel = war ? armyPicked() : [], staff = war ? staffKinds() : [], shown = war && (gs.length > 0 || frontsOn() || sel.length > 0 || staff.length > 0);
  el.hidden = !shown;
  const mc = $('mm-cmd'), tv = UI.inGame && S && !!S.terr && !UI.watch, fo = frontsOn(); // (Territories: the command view shows them, armies or not)
  if (mc) { mc.hidden = !gs.length && !fo && !tv; mc.classList.toggle('on', !!UI.cmdView); mc.setAttribute('aria-pressed', UI.cmdView ? 'true' : 'false'); }
  if (!gs.length && !fo && !tv && UI.cmdView) UI.cmdView = false;
  if (!shown) { el.innerHTML = ''; cmdMenuClose(); return; }
  if (!pressIn(el)) {
    const whole = armyWhole(sel), parts = [['head', armyHeadHtml(gs, sel, whole)]], L = armyLoose();
    AGK.tight = 32 + gs.length * AG_TALL[0] + gs.filter((g) => cmdOn(g) && g.ord.rq).length * AG_TALL[2] + (L.rows.length ? 72 : L.stay ? 24 : 0) + staff.length * 40 > AGK.room; // (not enough room for them all: small cards)
    el.classList.toggle('tight', AGK.tight);
    for (const g of gs) parts.push(['g' + g.id, armyCardHtml(g, sel, whole)]);
    const loose = armyLooseHtml(gs, L); if (loose) parts.push(['loose', loose]);
    if (staff.length) parts.push(['staff', staffCardHtml(staff)]); // (the Missile, Air and Sea commanders: js/staff-ui.js)
    parts.push(['below', '<button class="ar-below" data-a="below" tabindex="-1" title="More below: click, or turn the mouse wheel over the cards">More below<svg viewBox="0 0 12 8" aria-hidden="true"><path d="m1.5 1.5 4.5 4.5 4.5-4.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg></button>']);
    const old = new Map([...el.children].map((q) => [q.dataset.k, q]));
    let at = el.firstElementChild;
    for (const [k, h] of parts) {
      let q = old.get(k); old.delete(k);
      if (!q || q.agHtml !== h) { const t = document.createElement('template'); t.innerHTML = h; const nw = t.content.firstElementChild; nw.dataset.k = k; nw.agHtml = h; if (q) { armyMorph(q, nw); q.agHtml = h; } else q = nw; }
      if (q !== at) el.insertBefore(q, at); else at = at.nextElementSibling;
    }
    for (const q of old.values()) q.remove();
  }
  armyColumnPlace(el);
  armyColumnSee(el);
}
/** The card of the army selected in view (once, when it is another than before), and the sign that there is more below. */
function armyColumnSee(el) {
  const c = el.querySelector('.agcard.on'), n = c ? +c.dataset.g : 0;
  if (n !== AGK.lit) { AGK.lit = n; if (c && el.scrollHeight > el.clientHeight + 2) { const top = c.offsetTop, end = top + c.offsetHeight + 24; if (top < el.scrollTop) el.scrollTop = n === armyList()[0].n ? 0 : top - 4; else if (end > el.scrollTop + el.clientHeight) el.scrollTop = end - el.clientHeight; } }
  el.classList.toggle('below', el.scrollHeight - el.scrollTop - el.clientHeight > 12);
}

/** The lowest edge of what the top bar has between x0 and x1 (its goals and event cards, on the left, come and go: a column they aren't over stays put). */
function armyTopOver(x0, x1) {
  let b = 0;
  for (const q of document.querySelectorAll('#topbar > *, #mm-show')) { const r = q.getBoundingClientRect(); if (r.width && r.height && r.right > x0 && r.left < x1) b = Math.max(b, r.bottom); }
  return b || $('topbar').getBoundingClientRect().bottom;
}
/**
 * Under the minimap (or the top bar), down the right; above a bottom panel. A panel docked on the right covers that place:
 * the cards stand beside it, at the height they had, or wait unseen where there is no room for them (a wide panel on a small screen).
 */
function armyColumnPlace(el) {
  const mm = $('minimap'), sh = $('sheet');
  const mr = mm && !mm.hidden ? mm.getBoundingClientRect() : null, sr = sh && !sh.hidden ? sh.getBoundingClientRect() : null;
  const top = barBottom() + 8;
  const tab = mr && $('mm-hide') ? $('mm-hide').getBoundingClientRect() : null; // (on a touch screen its hide tab hangs under it)
  let t = mr && mr.height ? Math.max(mr.bottom, tab && tab.height ? tab.bottom : 0) + 8 : 0, right = mr && mr.width ? window.innerWidth - mr.right : 12, bottom = window.innerHeight - 6;
  if (!t) t = armyTopOver(window.innerWidth - right - 264, window.innerWidth - right) + 8;
  let under = false; // (covered by a panel, with no room beside it)
  if (sr && sr.width) {
    if (isWide()) { // (offsetLeft: where the panel comes to rest, not where its slide in has got to)
      const x = window.innerWidth - sh.offsetLeft + 10, left = window.innerWidth - x - 264;
      under = left < 640 && sh.offsetWidth > 540;
      if (!under) { right = x; if (!mr || !mr.height) t = Math.max(t, armyTopOver(left, left + 264) + 8); }
    } else bottom = Math.min(bottom, sr.top - 8);
  }
  const bb = $('bottombar'), br = bb && bb.getClientRects().length ? bb.getBoundingClientRect() : null;
  if (br && br.right > window.innerWidth - right - 264 && br.top > t) bottom = Math.min(bottom, br.top - 8);
  // An upright phone in the Command Deck look: a row of small cards (badge and count) across the top left, under the
  // goal card and beside the minimap; out of sight while a panel reaches up over it.
  const row = document.body.classList.contains('deck') && matchMedia('(max-width: 699px) and (min-height: 520px)').matches;
  el.classList.toggle('row', row);
  AGK.room = Math.max(52, Math.round(bottom - t));
  if (row) {
    const rt = Math.round(top - 2), rr = mr && mr.width && mr.bottom > rt ? Math.round(window.innerWidth - mr.left + 6) : 6;
    el.style.top = rt + 'px'; el.style.right = rr + 'px'; el.style.maxHeight = '';
    el.style.visibility = sr && sr.width && sr.top < rt + 52 ? 'hidden' : '';
    return;
  }
  el.style.visibility = under ? 'hidden' : '';
  const at = Math.round(right) + 'px', moved = el.style.right !== at;
  el.style.top = Math.round(t) + 'px';
  el.style.right = at;
  el.style.maxHeight = AGK.room + 'px';
  if (moved) placeToasts(); // (the messages keep clear of the cards)
}

/** The column's pointer handling (made once). */
function initAgCards(el) {
  const cardAt = (e) => e.target && e.target.closest && e.target.closest('.agcard');
  el.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.cmd-ask button')) { cmdAskTap(e); return; } // (a commander's request: Send, Ignore)
    if (AGK.noClick > performance.now()) return;
    const b = e.target.closest && e.target.closest('button[data-a]'), c = cardAt(e);
    if (b && b.dataset.a !== 'sel') { armyColumnAct(b, c); return; }
    if (c) agCardTap(+c.dataset.g);
  });
  el.addEventListener('contextmenu', (e) => { const c = cardAt(e); if (!c) return; e.preventDefault(); agCardPanel(+c.dataset.g); });
  el.addEventListener('scroll', () => armyColumnSee(el), { passive: true });
  // (A panel or the minimap opens, closes or changes its width: to its new place in the same picture, not at the next quarter second.)
  if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(() => { if (UI.inGame && !el.hidden) armyColumnPlace(el); }); for (const id of ['sheet', 'minimap']) if ($(id)) ro.observe($(id)); }
  el.addEventListener('pointerdown', (e) => {
    const c = cardAt(e); if (!c || (e.button !== undefined && e.button > 0) || e.target.closest('.cmd-ask')) return;
    const n = +c.dataset.g;
    if (AGK.press) { clearTimeout(AGK.press.timer); if (AGK.press.ghost) AGK.press.ghost.remove(); } // (one whose release never came)
    AGK.press = { n, x: e.clientX, y: e.clientY, id: e.pointerId, drag: false, long: false, ghost: null };
    AGK.press.timer = setTimeout(() => { const p = AGK.press; if (p && !p.drag) { p.long = true; AGK.noClick = performance.now() + 600; haptic('order'); agCardPanel(p.n); } }, 550);
  });
  el.addEventListener('pointermove', (e) => {
    const p = AGK.press; if (!p || p.id !== e.pointerId) return;
    if (!e.buttons) { end({ type: 'pointercancel', pointerId: p.id }); return; } // (let go somewhere the column never heard of)
    if (!p.drag && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12 && !p.long) {
      p.drag = true; clearTimeout(p.timer); cmdMenuClose();
      // (The column follows the drag, not the card: the cards can change meanwhile, however long it takes.)
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* (the pointer's gone) */ }
      el.classList.add('drag'); pressEnd();
      const g = agByN(p.n);
      p.ghost = document.createElement('div'); p.ghost.className = 'ag-ghost'; p.ghost.style.setProperty('--agc', g ? agColor(g) : '#fff');
      p.ghost.textContent = g ? `The ${g.name}: drop it where it should ${cmdOn(g) ? 'push to' : 'attack'}` : '';
      document.body.appendChild(p.ghost);
    }
    if (p.drag && p.ghost) { p.ghost.style.left = e.clientX + 'px'; p.ghost.style.top = e.clientY + 'px'; }
  });
  const end = (e) => {
    const p = AGK.press; if (!p || p.id !== e.pointerId) return;
    clearTimeout(p.timer); AGK.press = null;
    if (!p.drag) return;
    el.classList.remove('drag');
    AGK.noClick = performance.now() + 400;
    if (p.ghost) p.ghost.remove();
    if (e.type === 'pointercancel') return;
    const at = document.elementFromPoint(e.clientX, e.clientY), g = agByN(p.n);
    if (!g || !at) return;
    let w = null;
    if (at.id === 'mm-canvas') w = mmPoint(e);
    else if (at.id === 'game') w = screenToWorld(e.clientX, e.clientY);
    if (w) agSendTo(g, Math.floor(w.x), Math.floor(w.y));
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

/** A button in the column pressed (b; c: its card, if it is on one). */
function armyColumnAct(b, c) {
  const a = b.dataset.a, g = c ? agByN(+c.dataset.g) : null, row = b.closest('.ar-row'), fid = row ? +row.dataset.f : 0, r = b.getBoundingClientRect();
  if (staffAct(b)) return;
  if (a === 'place') { sfx('click'); frontMenu(+b.dataset.f, r.left, r.bottom); return; }
  if (a === 'cmd' && g) { cmdMenuToggle({ gid: g.id }, c); return; }
  if (a === 'back' && g) { sfx('order'); act('agResume', [g.id], () => { toast(`The ${g.name} is back on its order.`, 'info'); refreshAgCards(); }); return; }
  if (a === 'callin' && g) { sfx('order'); act('agBack', [g.id], (n) => { if (n) toast(`${robotsWord(n)} on the way back to the ${g.name}.`, 'good'); refreshAgCards(); }); return; }
  if (a === 'newb' && g) { armyNewSet(g, !g.reinf); return; }
  if (a === 'add' && g) { armyAdd(g, armyPicked().filter((id) => getE(id).grp !== g.id)); return; }
  if (a === 'new') { agNewGroup([]); return; }
  if (a === 'below') { const el = $('agcards'); el.scrollTop += Math.max(60, el.clientHeight - 60); return; }
  if (a === 'selnew') { agNewGroup(armyPicked()); return; }
  if (a === 'selcmd') { cmdMenuToggle({ ids: armyPicked() }, b.closest('.ar-head')); return; }
  if (!row) return;
  const L = armyLoose().rows.find((q) => q.fid === fid); if (!L) { refreshAgCards(); return; }
  if (a === 'lsel') { sfx('click'); selectBots(L.ids, false); frontMark(); centerOn(L.x, L.y); refreshAgCards(); }
  else if (a === 'lnew') agNewGroup(L.ids);
  else if (a === 'lcmd') cmdMenuToggle({ fid, place: true }, row);
  else if (a === 'lgive') { const to = agByN(+b.dataset.to); if (to) armyAdd(to, L.ids); }
}

/** Robots `ids` into army g, in one go; then the army is what is selected. An army with nobody in it yet, waiting at the Command Base, has its home where they are (they stay there; they don't march home). */
function armyAdd(g, ids) {
  if (!ids.length) return;
  const first = !agMembers(g).length && g.ord.k === 'hold' && !g.paused && g.home.b === S.players[ME].lander ? armyHomeFor(ids) : null;
  act('agAdd', [g.id, ids], (n) => {
    if (!n) { sfx('error'); toast('They could not join.', 'warn'); return; }
    if (first) act('agHome', [g.id, ...first], () => refreshAgCards());
    sfx('order'); haptic('order'); armyFlash(g.n);
    toast(`${robotsWord(n)} joined the ${g.name}${g.paused ? ' (the army\'s order is paused: Resume restarts it)' : ''}.`, 'good');
    AGK.at = g.n; selectBots(agMembers(g).map((u) => u.id), false); frontMark(); refreshAgCards();
  });
}
/** The home for an army of robots `ids`, as agHome takes it: the Outpost, Keep or Barracks they stand by, else their spot; null: the Command Base will do. */
function armyHomeFor(ids) {
  const { x, y } = cmdMiddle(ids.map(getE));
  let best = null, bd = 36;
  for (const b of S.buildings) if (!b.dead && b.owner === ME && b.built && ['outpost', 'keep', 'barracks', 'lander'].includes(b.type)) { const d = dist2(b.x + 0.5, b.y + 0.5, x, y); if (d < bd) { bd = d; best = b; } }
  if (best) return best.type === 'lander' ? null : [best.id, 0, 0];
  const s = agSpot(Math.floor(x), Math.floor(y)); return s ? [0, s[0], s[1]] : null;
}
/** Army n's card lights up for a moment. */
function armyFlash(n) { AGK.flashN = n; AGK.flash = performance.now() + 900; }

/** A card clicked: its army selected, or (already selected, or a quick second click) the camera to it. */
function agCardTap(n) {
  const g = agByN(n); if (!g) return;
  const ids = selectable(ME, agMembers(g).map((u) => u.id)).map((u) => u.id);
  const now = performance.now(), twice = AGK.tapN === n && now - AGK.tapAt < 450;
  const same = ids.length && UI.sel.length === ids.length && ids.every((id) => UI.selSet && UI.selSet.has(id));
  AGK.tapN = n; AGK.tapAt = now; AGK.at = n;
  sfx('click');
  if (same || twice || !ids.length) agCenter(g);
  if (!ids.length) { selectBots([], false); toast(`The ${g.name} has no robots yet: the next ${g.size} from your Bot Foundry join it. Or select some and press Add on its card.`, 'info'); refreshAgCards(); return; }
  if (same) return;
  selectBots(ids, false); frontMark(); refreshAgCards();
  if (g.paused) toast(`The ${g.name} has its own order paused: press Resume on its card to restart it.`, 'info');
}

/** F: the next army, selected and the camera on it; pressed again, the one after. Then 1–6 picks one (armyGo). */
function armyKeyF(now) {
  if (now === undefined) now = performance.now() / 1000;
  const gs = armyList(), cur = armyWhole(armyPicked()), at = cur ? cur.n : AGK.at;
  if (!gs.length) return;
  const had = armyChordOpen(now) && AGK.had ? AGK.had : UI.sel.slice();
  armyGo((gs.find((g) => g.n > at) || gs[0]).n, false);
  AGK.chordAt = now; AGK.had = had; // (what was selected before F: Shift and a number add to that)
}
/** Is a number now an army's (just after F)? */
function armyChordOpen(now) { if (now === undefined) now = performance.now() / 1000; return AGK.chordAt > 0 && now - AGK.chordAt < ARMY_CHORD && agMine().length > 0; }
/** Army n: selected (or added to the selection), the camera on it. */
function armyGo(n, add) {
  AGK.chordAt = 0;
  const g = agByN(n);
  if (!g) { sfx('error'); toast(`No army ${n}: yours are ${armyList().map((q) => q.n).join(', ')}.`, 'info'); return false; }
  AGK.at = n; AGK.lit = 0; sfx('click'); // (lit: its card in view again)
  if (add && AGK.had) selectBots(AGK.had, false);
  AGK.had = null;
  selectBots(agMembers(g).map((u) => u.id), !!add); if (UI.sel.length) frontMark();
  agCenter(g); refreshAgCards();
  if (!agMembers(g).length) toast(`The ${g.name} has no robots yet: it waits for ${g.size} new ones from your Bot Foundry.`, 'info');
  return true;
}

/* ------------------------------------------------------------------ giving an army a commander: the little menu */

/** The open menu's target: { gid } an army, { ids } the robots selected, { fid, place, also } those of a place in no army. */
let CMDM = null;
function cmdMenuToggle(T, from) { sfx('click'); if (CMDM && CMDM.key === JSON.stringify([T.gid || 0, T.fid, T.ids])) { cmdMenuClose(); return; } if (armyNoGun(T.gid ? agMembers(agById(T.gid)).map((u) => u.id) : T.ids || [])) { toast('It has no gun. Put some warbots in with it first, then they can have a commander.', 'info'); return; } openCmdMenu(T, from); }
/** The menu for a place's robots or a group, as the rest of the game asks for it. */
function openCmdSheet(fid, gid, also) { openCmdMenu(gid ? { gid } : { fid, place: true, also }, null); }

/** The menu beside a card (from): what the commander should do, its style small below. One click, then the map. */
function openCmdMenu(T, from) {
  const g = T.gid ? agById(T.gid) : null, P = T.place ? cmdFrontTakes(ME, T.fid, T.also) : null, ids = P ? P.ids : T.ids || [], kinds = P ? Object.keys(P.posts) : [], on = cmdOn(g);
  if (T.gid && !g) return;
  if (P && !ids.length && !kinds.length) { sfx('error'); toast('No robots to spare there: the last one in each building stays.', 'info'); return; }
  const keep = CMDM && CMDM.el, at = from ? from.getBoundingClientRect() : keep ? { left: CMDM.x, top: CMDM.y } : $('sheet') && !$('sheet').hidden ? $('sheet').getBoundingClientRect() : { left: window.innerWidth - 260, top: 320 };
  cmdMenuClose();
  UI.cmdStyle = UI.cmdStyle ?? 1;
  const n = g ? agMembers(g).length : ids.length, full = !g && agMine().length >= AGROUP.max, st = on ? g.ord.st : UI.cmdStyle, goals = CMD_MENU.filter((q) => !q.when || q.when());
  const m = document.createElement('div');
  m.id = 'cmdmenu'; m.className = 'cmdmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', on ? 'Change its goal' : 'Assign a commander');
  m.style.setProperty('--agc', g ? agColor(g) : '#ff6b4a');
  const who = g ? `the ${esc(g.name)}` : 'a new army', what = `${robotsWord(n)}${P ? `, ${esc(armyPlace(T.fid).replace('At home', 'at home'))}` : ''}`;
  m.innerHTML = `<div class="cm-h"><span class="cm-face">${g && on ? cmdFace(g.n, agColor(g)) : cmdFace(g ? g.n : [1, 2, 3, 4, 5, 6].find((k) => !agByN(k)) || 1, g ? agColor(g) : AGROUP.colors[([1, 2, 3, 4, 5, 6].find((k) => !agByN(k)) || 1) - 1])}</span><span class="cm-t"><b id="cmd-for">${on ? `New goal for ${who}` : `A commander for ${who}`}</b><span>${n ? what : g ? 'No robots yet: new ones join it' : 'No robots yet: pick some below'}</span></span><button class="cm-x" data-c="x" aria-label="Close">✕</button></div>` +
    (kinds.length ? `<div class="cm-posts" id="cmd-posts"><span>On guard there:</span>${kinds.map((t) => `<button data-c="post" data-t="${t}" class="${P.also.includes(t) ? 'on' : ''}" aria-pressed="${P.also.includes(t)}" title="Take them too, or leave them. One always stays in each building.">${P.posts[t].n} in ${cmdPostWord(t, P.posts[t].at)}</button>`).join('')}</div>` : '') +
    (full ? `<p class="cm-full">You have ${AGROUP.max} armies already: give these robots to one of them, or disband one first.</p>` : `<div class="cm-goals">${goals.map((q, k) => `<button id="${q.id}" data-c="goal" data-k="${q.k}"${n || g ? '' : ' disabled'}${on && (g.ord.goal === q.k || (q.k === 'front' && g.ord.goal === 'line')) ? ' class="now"' : ''}>${cmdGoalIcon(q.k)}<span><b>${q.name}</b><i>${q.how}</i></span><kbd>${k + 1}</kbd></button>`).join('')}</div>`) +
    `<div class="cm-foot"><span class="cm-st" id="cmd-styles" role="group" aria-label="Style">${CMD_STYLES.map((t, k) => `<button id="cmd-st-${k}" data-c="style" data-v="${k}" class="${k === st ? 'on' : ''}" title="${CMD_STYLE_HOW[k]}">${t}</button>`).join('')}</span>${g ? `<i class="ag-gap"></i>${on ? '<button class="cm-q" id="cmd-off" data-c="off" title="The army stays, on Hold at its home">Dismiss</button>' : ''}<button class="cm-q" id="cmd-more" data-c="more" title="Patrol, Raid and the other orders, its size, its name">More</button>` : ''}</div>`;
  document.body.appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight, x = Math.round(clamp(at.left - w - 8, 8, window.innerWidth - w - 8)), y = Math.round(clamp(at.top - 2, 8, window.innerHeight - h - 8));
  m.style.left = x + 'px'; m.style.top = y + 'px';
  CMDM = { el: m, key: JSON.stringify([T.gid || 0, T.fid, T.ids]), T, x: at.left, y: at.top, st, ids };
  m.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && !b.disabled) cmdMenuAct(b); });
  document.addEventListener('pointerdown', cmdMenuOutside, true);
  window.addEventListener('keydown', cmdMenuKey, true);
}
function cmdMenuAct(b) {
  const M = CMDM, T = M.T, g = T.gid ? agById(T.gid) : null, c = b.dataset.c;
  if (c === 'x') { sfx('click'); cmdMenuClose(); return; }
  if (c === 'style') {
    const v = +b.dataset.v; sfx('click'); M.st = v; if (!cmdOn(g)) UI.cmdStyle = v; else act('cmdStyle', [g.id, v], () => { refreshAgCards(); if (UI.sheetKind === 'agroup') refreshAgSheet(); });
    for (const q of b.parentElement.children) q.classList.toggle('on', q === b);
    return;
  }
  if (c === 'post') { sfx('click'); const t = b.dataset.t, P = cmdFrontTakes(ME, T.fid, T.also); openCmdMenu({ ...T, also: P.also.includes(t) ? P.also.filter((q) => q !== t) : [...P.also, t] }, null); return; }
  cmdMenuClose();
  if (c === 'goal') cmdStartPick(T.gid || 0, M.ids, b.dataset.k, M.st);
  else if (c === 'more' && g) { sfx('click'); openAgSheet(g); }
  else if (c === 'off' && g) act('cmdDismiss', [g.id], () => { sfx('order'); toast(`The ${g.name}'s commander is dismissed: the army stays, on Hold at its home.`, 'info'); refreshAgCards(); if (UI.sheetKind === 'agroup') refreshAgSheet(); });
}
function cmdMenuOutside(e) { if (CMDM && !CMDM.el.contains(e.target) && !(e.target.closest && e.target.closest('[data-a="cmd"], [data-a="lcmd"], [data-a="selcmd"], [data-a="staff"], [data-a="staffon"]'))) cmdMenuClose(); }
function cmdMenuKey(e) {
  if (!CMDM || e.ctrlKey || e.metaKey || e.altKey) return;
  const d = /^Digit([1-9])$/.exec(e.code || ''), goals = CMDM.el.querySelectorAll('[data-c="goal"]');
  if (e.key === 'Escape') cmdMenuClose(); else if (d && goals[+d[1] - 1]) { if (!e.repeat && !goals[+d[1] - 1].disabled) cmdMenuAct(goals[+d[1] - 1]); } else return;
  e.preventDefault(); e.stopImmediatePropagation();
}
function cmdMenuClose() { if (!CMDM) return; CMDM.el.remove(); CMDM = null; document.removeEventListener('pointerdown', cmdMenuOutside, true); window.removeEventListener('keydown', cmdMenuKey, true); }

/** Shift+Z: the menu for the army selected, or for the robots selected. */
function cmdMenuForSel() {
  const ids = armyPicked(), g = armyWhole(ids) || (!ids.length ? agByN(AGK.at) : null);
  if (!g && !ids.length) { sfx('error'); toast('Select an army (F) or some robots first, then Shift+Z gives them a commander.', 'info'); return; }
  const el = $('agcards'); cmdMenuToggle(g ? { gid: g.id } : { ids }, el && el.querySelector(g ? `.agcard[data-g="${g.n}"]` : '.ar-head'));
}

/* ------------------------------------------------------------------ picking the goal on the map */
/*
 * UI.agPick while a commander's goal is picked: { cmd (the goal: 'front' stands for a front or a line of your own till Done),
 * g (the army, 0 a new one), ids, st, n (how many robots), pts (the tiles clicked), front (the front at the first click, or
 * null), fit (the clicked line fitted to the ground, 2 points on), next (the same with the tile under the mouse added),
 * near (before the first click: the front under the mouse), at (the tile under the mouse) }. Each is what the order would
 * really take (cmdFit, cmdFrontAt), shared with another army where one is there already (`with`).
 * path: while the way of a push is being drawn (the mouse held: cmdPathGrab), the tiles it has been over so far.
 */
function cmdStartPick(gid, ids, goal, st) {
  sfx('click');
  if (goal === 'line') goal = 'front';
  setMode('agpick');
  UI.agPick = { cmd: goal, g: gid, ids: ids || [], st, k: 'cmd', pts: [], r: 0, n: gid ? cmdMen(agById(gid)) : (ids || []).map(getE).filter((u) => u && !u.dead && !BOTS[u.type].gunship && !BOTS[u.type].special).length, front: null, fit: null, next: null, near: null, at: null };
  closeSheet();
  cmdPickBanner();
}
/** Does this goal take a line (2 to 5 points)? */
function cmdPickLine(P) { return P.cmd === 'front' || P.cmd === 'adv' || P.cmd === 'fall' || P.cmd === 'escort'; }
/** Can it be given as it stands? */
function cmdPickReady(P) { return P.cmd === 'terr' ? P.pts.length > 0 : cmdPickLine(P) && (P.pts.length > 1 || (P.cmd === 'escort' && P.pts.length) ? !!P.fit && !P.fit.why : P.cmd === 'front' && P.pts.length === 1 && !!P.front && !P.front.why); }
/** What was found there, in words: how long, how many ways in, and whether it is long for so few robots. */
function cmdPickWords(P, F) {
  if (F.why) return `<span class="err">${esc(F.why)}</span> Right-click removes the last point.`;
  const w = F.with ? agById(F.with) : null, n = P.n + (w ? cmdMates(w, true).reduce((a, q) => a + (q.id === P.g ? 0 : cmdMen(q)), 0) : 0), each = P.n ? F.open / n : 0;
  return `${cmdFitWords(F)}.` + (w ? ` The ${esc(w.name)} is already on it: the two armies divide it between them.` : '') + (P.n && each > CMD_THIN ? ` <span class="err">Long for ${robotsWord(n)}: ${n === 1 ? 'all of it' : `${Math.round(each)} tiles each`}.</span>` : '');
}
function cmdPickBanner(note) {
  const P = UI.agPick; if (!P) return;
  if (P.cmd === 'terr') { cmdTerrBanner(P, note); return; } // (js/territories-ui.js)
  if (P.cmd === 'escort') { cmdRouteBanner(P, note); return; }
  if (P.cmd === 'area') { cmdAreaBanner(P, note); return; }
  const n = P.pts.length, line = cmdPickLine(P), F = n > 1 ? P.fit : P.front, more = F && F.why ? '' : ` <b>Done</b> (or Enter)${n < 5 ? `, or more points (${n} of 5)` : ''}.`;
  const text = P.cmd === 'push' ? (P.path ? '<b>Your path</b>: let go on the enemy building to take, or on a spot. The army goes this way.' : `Click the enemy building to take, or a spot on open ground.${onTouch() ? '' : ' Or hold and drag from the army to it to draw the way there.'}`)
    : P.cmd === 'harass' ? `Click any building of the enemy colony to harass, or open ground to raid only what is within ${CMD.harass.rad} tiles of it.`
    : P.cmd === 'adv' ? (n > 1 ? `<b>The line to reach</b>: ${cmdPickWords(P, F)}${more}` : n ? 'Now the next point of the line it should reach.' : 'Draw the line it should push to: click 2 to 5 points across the ground ahead.')
    : P.cmd === 'fall' ? (n > 1 ? `<b>The line to fall back to</b>: ${cmdPickWords(P, F)}${more}` : n ? 'Now the next point of the line to fall back to.' : 'Draw the line it should fall back to and hold: click 2 to 5 points behind the army.')
    : n > 1 ? `<b>Your line</b>: ${cmdPickWords(P, F)}${more}`
    : n ? (P.front ? `<b>The front here</b>: ${cmdPickWords(P, F)} <b>Done</b> (Enter, or the same spot again), or click more points to draw your own line.` : 'First point of your line. Click the next one.')
    : P.near ? `<b>The front here</b>: ${cmdPickWords(P, P.near)} Click it, then <b>Done</b> (or Enter).` : 'Point at your border where it faces the enemy: the front there is highlighted. Or click 2 to 5 points to draw your own line.';
  showBanner((note ? `<span class="err">${note}</span> ` : '') + text, line ? 'Done' : null, 'Cancel');
  $('banner').classList.add('picking');
  if (line) $('banner-ok').disabled = !cmdPickReady(P);
}
/** The banner while an area to defend is picked. */
function cmdAreaBanner(P, note) {
  const tap = onTouch() ? 'Tap' : 'Click', text = P.path ? '<b>Your area</b>: draw all the way around it, then let go.' : P.pts.length ? `Now ${tap.toLowerCase()} where the edge of the circle should be.` : `${tap} the middle of a circle.${onTouch() ? '' : ' Or hold and drag to draw around the area.'}`;
  showBanner((note ? `<span class="err">${note}</span> ` : '') + text, null, 'Cancel'); $('banner').classList.add('picking');
}
/** The circle round tile c with its edge at (i, j), as an order takes it: [its middle, a tile straight beside it on the edge]; no smaller and no bigger than one can be. */
function cmdAreaRing(c, i, j) { const K = CMD.area.rad, r = Math.round(clamp(Math.hypot(i - c[0], j - c[1]), K[0], K[1])); return [c, [c[0] + r < S.W ? c[0] + r : c[0] - r, c[1]]]; }
/** The outline drawn (the tiles the mouse went over) as an order takes it: as few corners as keep its shape. */
function cmdAreaDrawn(L) {
  const P = L.filter((p) => inMap(p[0], p[1])); let q = P;
  for (let tol = 0.6; tol < 99; tol *= 1.25) { q = cmdThin(P, tol); if (q.length <= CMD.area.pts) break; }
  if (q.length > 3) { const a = q[0], b = q[q.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5) q = q.slice(0, -1); }
  return q;
}
/** An area picked: given if it can be, else the banner says why not. */
function cmdAreaSend(pts) {
  const why = pts.length < 2 ? 'Draw around the area, or click its middle.' : cmdAreaFit(ME, pts).why;
  if (why) { sfx('error'); cmdPickBanner(esc(why)); R.dirty = true; return; }
  cmdPickSend(pts, 0);
}
/** The banner while a route to guard is picked. */
function cmdRouteBanner(P, note) {
  const n = P.pts.length, F = P.fit, big = CMD.escort.apart, thin = F && !F.why && P.n && F.len / P.n > big / 3;
  const text = !n ? 'Click a road or a track to guard, or a truck or a train to guard its route.' : F.why ? `<span class="err">${esc(F.why)}</span> Right-click removes the last point.`
    : `<b>The ${cmdRouteWord(F.pts)} to guard</b>: ${F.len} tiles.${thin ? ` <span class="err">Long for ${robotsWord(P.n)}.</span>` : ''} <b>Done</b> (or Enter)${n < 5 ? ', or click further along it to guard up to there' : ''}.`;
  showBanner((note ? `<span class="err">${note}</span> ` : '') + text, 'Done', 'Cancel');
  $('banner').classList.add('picking'); $('banner-ok').disabled = !cmdPickReady(P);
}
/** The two ends of the route of the vehicle of ours clicked at (wx, wy), or null: a truck's or convoy's (from the building it loads at to the one it goes to), a train's (the track by it alone). */
function cmdConvoyAt(wx, wy) {
  let u = null, bd = 1; for (const v of S.bots) { if (v.dead || v.inside || v.owner !== ME || isArmy(v)) continue; const d = dist2(v.x, v.y, wx, wy); if (d < bd) { bd = d; u = v; } }
  if (!u) return null; const t = u.task || {}, b = getE(u.trade || t.dst || 0), a = getE(t.src || 0), here = [Math.floor(u.x), Math.floor(u.y)], q = (e) => (e && !e.dead && e.ent === 'b' ? [e.x, e.y] : null);
  const L = [q(a) || here, q(b)].filter(Boolean), one = [here], F = cmdRoad(L); return L.length > 1 && !F.why ? L : cmdRoad(one).why ? null : one;
}
/** The mouse on another tile while picking (onMapHover): the front there, or the line with that tile added. */
function cmdPickHover(i, j) {
  const P = UI.agPick; if (!P || !cmdPickLine(P)) return;
  P.at = inMap(i, j) ? [i, j] : null; P.next = null;
  if (P.cmd === 'escort') { const q = P.at && P.pts.length < 5 ? cmdRoad(P.pts.concat([P.at])) : null; P.next = q && !q.why ? q : null; R.dirty = true; return; }
  const t = P.at ? cmdPickTile(i, j) : null;
  if (P.pts.length) { if (t && P.pts.length < 5 && !P.pts.some((p) => p[0] === t[0] && p[1] === t[1])) P.next = cmdFit(ME, P.pts.concat([t]), P.n, P.cmd === 'adv' ? 'adv' : 'line', P.g); R.dirty = true; return; }
  if (P.cmd !== 'front') return;
  P.near = t ? cmdFrontAt(ME, i, j, P.n, P.g) : null;
  cmdPickBanner(); R.dirty = true;
}
/** The tile a click at (i, j) means for a line: that one, on water or rock too (the line is fitted to the ground round it: js/sim.js cmdFitLine); null where cmdPickNot says why. */
function cmdPickTile(i, j) { return cmdPickNot(i, j) ? null : [i, j]; }
/** Why no point of a line can be at (i, j), or ''. (With caves under the map a line is all on the surface or all in a cave you know.) */
function cmdPickNot(i, j) {
  if (!inMap(i, j) || (cmdRock(j) && ugTier(j) < 2)) return 'That is off the map.';
  const p = UI.agPick.pts[0]; if (!S.ug) return '';
  if (cmdNowhere(i, j)) return cmdBlack();
  return p && !ugSame(p[1], j) ? `Your line starts ${ugTier(p[1]) === 2 ? `in ${ucThe()}: the rest of it must be there too` : ugRow(p[1]) ? 'in a cave: the rest of it must be in that cave too' : 'on the surface: the rest of it must be on the surface too'}.` : ugHides(ME, tIdx(i, j)) ? 'You have not found that cave yet.' : '';
}
/** What the points clicked so far come to. */
function cmdPickFit(P) { const n = P.pts.length; P.next = null; if (P.cmd === 'escort') { P.fit = n ? cmdRoad(P.pts) : null; R.dirty = true; return; } P.fit = n > 1 ? cmdFit(ME, P.pts, P.n, P.cmd === 'adv' ? 'adv' : 'line', P.g) : null; if (n === 1 && P.cmd === 'front') P.front = cmdFrontAt(ME, P.hit[0], P.hit[1], P.n, P.g); if (!n) P.front = null; R.dirty = true; }
/** A click on the map while picking a commander's goal (agPickTap). The same spot again: Done. path: the way drawn there, for a push (cmdPathGrab). */
function cmdPickTap(i, j, wx, wy, path) {
  const P = UI.agPick, b = buildingAtTap(i, j, wx, wy);
  if (P.cmd === 'terr') { cmdTerrTap(P, i, j); return; }
  if (P.cmd === 'area') {
    if (P.pts.length) { cmdAreaSend(cmdAreaRing(P.pts[0], i, j)); return; }
    const no = cmdPickNot(i, j); if (no) { sfx('error'); cmdPickBanner(no); return; }
    P.pts.push([i, j]); sfx('click'); cmdPickBanner(); R.dirty = true; return;
  }
  if (!cmdPickLine(P)) {
    if (b && b.owner >= 0 && !foes(b.owner, ME)) { sfx('error'); cmdPickBanner('That building is not an enemy\'s.'); return; }
    let t = [i, j];
    if (!b && (!inMap(i, j) || !walkable(tIdx(i, j)))) { t = agSpot(i, j); if (!t) { sfx('error'); cmdPickBanner(S.ug && inMap(i, j) && cmdNowhere(i, j) && !(cmdRock(j) && ugTier(j) < 2) ? cmdBlack() : 'Pick ground your robots can walk to.'); return; } }
    cmdPickSend([b ? [b.x, b.y] : t], b ? b.id : 0, path);
    return;
  }
  const car = P.cmd === 'escort' && !P.pts.length ? cmdConvoyAt(wx, wy) : null; if (car) { P.pts = car; sfx('click'); cmdPickFit(P); cmdPickBanner(); return; }
  const last = P.pts[P.pts.length - 1];
  if (last && Math.max(Math.abs(last[0] - i), Math.abs(last[1] - j)) <= 1 && cmdPickReady(P)) { cmdPickDone(); return; }
  if (P.pts.length >= 5) { sfx('error'); cmdPickBanner('A line has 5 points at most.'); return; }
  const t = cmdPickTile(i, j);
  if (!t) { sfx('error'); cmdPickBanner(cmdPickNot(i, j)); return; }
  if (P.cmd === 'escort') { const why = cmdRoad(P.pts.concat([t])).why; if (why) { sfx('error'); cmdPickBanner(why); return; } }
  if (!P.pts.length) P.hit = t;
  P.pts.push(t); P.near = null; sfx('click');
  cmdPickFit(P); cmdPickBanner();
}
/**
 * The mouse held on the map while a push's target is picked: a drag draws the way there (or the outline of an area to defend, closed when it is let go), a plain click picks the target alone (js/input.js onGrab, through mapGrab).
 * It is the screen's alone till the button is let go: then it goes with the order, as few points as show its shape. A finger moves the map, as ever.
 * At the edge of the window the map moves on under it (edge: js/ui.js keyPan); the right button drops the drawing, and the picking goes on (drop: js/input.js).
 */
function cmdPathGrab(x, y, mouse) {
  const P = R.mode === 'agpick' ? UI.agPick : null;
  if (!mouse || !P || (P.cmd !== 'push' && P.cmd !== 'area') || uiFrozen() || rtPointingNow()) return null;
  const at = (mx, my) => { const w = screenToWorld(mx, my); return [Math.floor(w.x), Math.floor(w.y), w.x, w.y]; }, s = at(x, y), mine = () => UI.agPick === P && R.mode === 'agpick'; // (Esc in the middle of it: the picking is off, and so is this)
  const add = (t) => { const l = P.path[P.path.length - 1]; if (!l || l[0] !== t[0] || l[1] !== t[1]) P.path.push([t[0], t[1]]); };
  let dead = false;
  const off = (note) => { if (!mine() || !P.path) return; P.path = null; if (note) sfx('error'); cmdPickBanner(note); R.dirty = true; };
  const f = (mx, my) => { if (dead || !mine()) return; if (!P.path) { P.path = []; if (P.cmd === 'area') P.pts = []; add(s); cmdPickBanner(); } add(at(mx, my)); R.dirty = true; };
  f.edge = true;
  f.drop = () => { if (!dead) { dead = true; off(); } };
  f.tap = () => { if (!dead && mine()) onMapTap(s[0], s[1], s[2], s[3]); };
  f.cancel = () => off();
  f.end = (mx, my) => {
    if (dead || !mine()) return;
    const L = P.path || [], t = at(mx, my), far = L.reduce((a, p) => Math.max(a, Math.hypot(p[0] - s[0], p[1] - s[1])), 0), el = document.elementFromPoint(mx, my);
    if (!el || el.id !== 'game') { off(`Let go on the map itself, not over a panel or outside the window. Draw the ${P.cmd === 'area' ? 'area' : 'path'} again.`); return; }
    if (P.cmd === 'area' && far >= CMD.drawn.least) { P.path = null; if (uiFrozen()) { off(); return; } const A = cmdAreaDrawn(L); cmdAreaSend(A.length > 2 ? A : []); return; }
    const way = far < CMD.drawn.least ? null : cmdPathPts(L); // (a hand that slipped: a click)
    P.path = null; if (uiFrozen()) { off(); return; }
    cmdPickTap(t[0], t[1], t[2], t[3], way);
    if (mine() && !$('banner-text').querySelector('.err')) cmdPickBanner(); R.dirty = true;
  };
  return f;
}
/** The tiles the mouse went over as a path to give in an order: those of the map and of caves you know, as few as keep its shape (CMD.drawn.most at most); null: none. */
function cmdPathPts(L) {
  const P = L.filter((p) => inMap(p[0], p[1]) && !cmdNowhere(p[0], p[1]) && !(S.ug && ugHides(ME, tIdx(p[0], p[1])))); if (!P.length) return null;
  let q = P; for (let tol = 0.7; tol < 99; tol *= 1.3) { q = cmdThin(P, tol); if (q.length <= CMD.drawn.most) break; }
  return q;
}
/** How many enemy guns reach the way of order o, and whether it is a long one, in words for its message, or ''. */
function cmdPathGuns(o) {
  const W = o.way || [], on = new Set(); W.forEach((p, k) => { const q = W[k + 1]; for (const f of q && ugSame(p[1], q[1]) ? [0, 0.5] : [0]) for (const b of cmdGunsAt(ME, p[0] + 0.5 + (q ? (q[0] - p[0]) * f : 0), p[1] + 0.5 + (q ? (q[1] - p[1]) * f : 0))) on.add(b.id); });
  let far = 0; W.forEach((p, k) => { const q = k ? W[k - 1] : o.m; if (q && ugSame(q[1], p[1])) far += dist(q[0], q[1], p[0], p[1]); else if (q && (ugTier(q[1]) === 2 || ugTier(p[1]) === 2)) far += cmdAway(q[0], q[1], p[0], p[1]); }); // (the long climb between the caves and the great cavern counts)
  return (on.size ? ` The path passes ${on.size === 1 ? 'an enemy gun' : `${on.size} enemy guns`}.` : '') + (far > CMD.drawn.tired ? ` The path is long, about ${Math.round(far / 10) * 10} tiles: the robots will be low on charge when they arrive.` : '');
}
/** Right-click while picking: the last point back; with none, the picking is off. */
function cmdPickBack() { const P = UI.agPick; sfx('click'); if (!P.pts.length) { setMode('normal'); return; } P.pts.pop(); if (P.cmd !== 'terr') cmdPickFit(P); cmdPickBanner(); }
/** Done: a front where the one click was, or the line (or the territories). */
function cmdPickDone() { const P = UI.agPick; if (P && cmdPickReady(P)) cmdPickSend(P.cmd === 'front' && P.pts.length === 1 ? [P.hit] : P.pts, 0); }
/** The goal picked: the order given (path: the way drawn for a push, or none). The card and the map show the rest. */
function cmdPickSend(pts, tb, path) {
  const P = UI.agPick; if (!P) return;
  const goal = P.cmd === 'front' && pts.length > 1 ? 'line' : P.cmd, was = P.g ? cmdOn(agById(P.g)) : false, line = cmdPickLine(P);
  let words = goal === 'area' ? cmdAreaWords(pts) : goal === 'escort' ? `${P.fit.len} tiles of ${cmdRouteWord(P.fit.pts)}` : line ? cmdFitWords(pts.length > 1 ? P.fit : P.front) : '';
  act('cmdSet', [P.g, P.ids, goal, pts.map((p) => p.slice()), tb, P.st].concat(path ? [path] : []), (r) => {
    if (typeof r !== 'number') { sfx('error'); if (UI.agPick) cmdPickBanner(esc(r || 'That did not work.')); else toast(r || 'That did not work.', 'warn'); return; }
    const g = agById(r), b = tb ? getE(tb) : null, who = `The ${g.name}${was ? '' : ' has a commander: it'}`, F = g.ord.goal === 'adv' ? g.ord.to : g.ord.fit;
    const has = line && goal !== 'escort' && F && F.parts && F.parts.length, part = has && g.ord.rr && g.ord.rr[1] - g.ord.rr[0] < 0.999 ? 'its part of ' : ''; if (has) words = cmdFitWords(F); // (what it really took: shared with another army, a stretch of it)
    sfx('order'); haptic('order');
    toast(goal === 'terr' ? `${who} takes ${pts.length > 1 ? `those ${pts.length} territories, one by one,` : 'that territory'} and guards what it holds.` : goal === 'front' ? `${who} defends ${part}the front there: ${words}.` : goal === 'line' ? `${who} defends ${part}your line: ${words}.` : goal === 'adv' ? `${who} pushes to that line: ${words}.` : goal === 'fall' ? `${who} falls back to that line and holds it: ${words}.` : goal === 'escort' ? `${who} guards ${words}.` : goal === 'area' ? `${who} defends that area, ${words}.`
      : goal === 'harass' ? `${who} raids ${b ? `${playerName(b.owner)}'s colony` : 'that area'}, picking its own targets.` : `${who} attacks ${b ? `the ${BDEFS[b.type].name}` : 'that spot'} ${g.ord.dr && g.ord.dw !== 2 ? 'along your path ' : ''}when it is ready.${g.ord.dr && g.ord.dw !== 2 ? cmdPathGuns(g.ord) : ''}`, 'good');
    setMode('normal');
    if (P.ids.length) selectBots([], false); // (they are its robots now: a stray right-click would take them off it)
    AGK.at = g.n; armyFlash(g.n); refreshAgCards();
  });
}

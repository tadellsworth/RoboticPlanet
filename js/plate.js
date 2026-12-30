'use strict';
/*
 * Plate: the armor of the Titanium switch (advOn in js/world.js; a game setting, off unless it was turned on). A Plate
 * Mill makes it (BDEFS.platemill), Haulers carry it as any good, warbots put it on by themselves. Numbers: PLATE in
 * js/defs.js. Part of the simulation, but for the words at the end: they read the game and never change it.
 *
 * On a robot it is u.pl, the points of it left (none: no such field); u.plT, when a rival last sent it for some (aiPlateUp). A robot puts one on where Plate is kept (PLATE.at)
 * whenever it reloads there (plateOn, from reloadArmy), or as it is sent out of a building that keeps some (plateGo); an
 * army at rest sends its bare ones for it (plateStep), on the trip that takes a Torch to its Fuel (task refill, with plate: 1). It takes damage in damageBot (plateHit): after a
 * Bulwark's shield, cover and the rest, before health and before anyone learns from it (VET). It is never mended.
 *
 * What the game calls (from js/world.js, js/ui.js and js/render.js; each only with the switch on, but for plateCheckSave):
 *   plateStep(dt)            each step, before the robots are given work (advStep)
 *   plateNeeds(b, out)       what a finished building wants brought for it: out.push(['plate', n]) (advNeeds, at the end of needsOf)
 *   plateHash(int, num, str) its state in the game's fingerprint: a robot's or building's new fields
 *   plateCheckSave(o, bad)   its fields in a save: bad() refuses it. Asked of every save, the switch on or off.
 *   platePanel(b, mine)      rows for a building's panel ([html], advPanel); plateButtons(b) html made once as it opens, plateBind(b) its clicks
 *   plateBotLine(u)          a row in a robot's panel (html)
 *   plateArmyLine(g)         a few words on an army's card (html); plateArmyRow(g) a row in its own panel
 *   plateDraw(ctx, u, x, y, size, z)  the armor on a robot, over its picture, its middle at screen point x, y (drawBot)
 *   plateBar(ctx, u, x, y, z)  its piece of the robot's health bar (botBars)
 *   millDraw(ctx, b, owner, x, y, z)  a Plate Mill's press at work, over its picture (at the end of this file)
 * and from js/sim.js: plateHit (damageBot), plateOn (reloadArmy), plateFetch (warbotAct, task refill), plateGo (suitUp: an army, a flag, an attack,
 * a landing), cmdOff there for the commanders; js/ai.js sends its raids and marches out by suitUp too.
 */

/** The points of Plate a robot of this type puts on (0: it wears none). */
function plateFull(type) { return PLATE.who.includes(type) ? PLATE.hpOf[type] || PLATE.hp : 0; }
/** Robot u has none on, and could. */
function plateBare(u) { return !(u.pl > 0) && plateFull(u.type) > 0; }

/** Robot u is hit for `dmg`: what its Plate leaves of it. */
function plateHit(u, dmg) {
  const took = Math.min(u.pl, dmg);
  u.pl -= took;
  if (u.pl <= 0.01) u.pl = undefined; // (gone; not deleted: that slows every use of the robot)
  return dmg - took;
}

/** Is an enemy robot (or creature) able to fight within PLATE.foe tiles of (x, y)? */
function plateFoe(owner, x, y) {
  const U = S.bots, r = PLATE.foe * PLATE.foe;
  for (let k = 0; k < U.length; k++) { const v = U[k]; if (v.owner !== owner && dist2(v.x, v.y, x, y) <= r && cmdFoe(owner, v)) return true; } // (how far first: hundreds are asked for each robot, and few are near)
  return false;
}
/** Is (x, y) on ground of owner's side that is out of supply (Territories with Supply lines)? */
function plateCut(owner, x, y) {
  if (!S.terr || !S.terr.sup) return false;
  const m = ttyOf(tIdx(Math.floor(x), Math.floor(y)));
  return !!m && m.o >= 0 && teamOf(m.o) === teamOf(owner) && supState(m) >= 2;
}
/** Has robot u been let be for PLATE.calm seconds? */
function plateCalm(u) { return S.time - (u.hurtT ?? -99) >= PLATE.calm; }

/**
 * Robot u, at building b (or in it) to reload, puts on Plate if it has none and b holds some. In a building only a Barracks,
 * or as it is sent out (`go`: plateGo): those on guard in a Command Base get none. Not near an enemy, just after a hit, or on
 * ground out of supply.
 */
function plateOn(u, b, go) {
  if (!plateBare(u) || !((b.stock.plate || 0) - (b.res.plate || 0) >= 1) || !PLATE.at.includes(b.type) || b.owner !== u.owner || !b.built) return;
  if (u.inside && !go && (b.type !== 'barracks' || S.tick % 10 !== u.id % 10)) return; // (asked every step: a third of a second apart is enough)
  if (!plateCalm(u) || plateCut(u.owner, u.x, u.y) || plateFoe(u.owner, u.x, u.y)) return;
  bump(b.stock, 'plate', -1);
  usedGood(u.owner, 'plate', 1);
  u.pl = plateFull(u.type);
  if (u.plT !== undefined) u.plT = undefined; // (a rival's trip for it that came to something: aiPlateUp)
}
/** Robot u, still in building u.inside, is sent out of it (to an army, a flag, an attack or a landing, not to guard another building): it puts on Plate as it leaves, if some is kept there. */
function plateGo(u) {
  const b = u.inside ? getE(u.inside) : null;
  if (b && !b.dead && b.stock) plateOn(u, b, true);
}

/* ------------------------------------------------------------------ an army's trips for it */

/** Which share of army g may be off for Plate now: at rest, PLATE.away; holding a line or a place taken, a third; on the way or in a fight nobody. */
function plateShare(g) {
  const o = g.ord;
  if (o.k === 'attack') return o.done ? PLATE.away : 0;
  if (o.k === 'raid') return o.at === 2 ? PLATE.away : 0; // (between two raids)
  if (o.k !== 'cmd') return PLATE.away;
  if (o.goal === 'harass') return PLATE.away; // (those at home: plateReady)
  if (o.ph === 'line' || o.ph === 'keep') return Math.min(PLATE.away, 1 / 3);
  // At the muster only once its commander has looked and stays (it could set off after 2 s): so no attack is torn in two as
  // it starts. While it waits for the last to come up they are few, for they may well be left behind.
  if ((o.ph !== 'gather' && o.ph !== 'back') || S.time - o.t < 4) return 0;
  return o.say === 'gather' ? PLATE.away / 2 : PLATE.away;
}

/**
 * Can robot u, on flag r, go for Plate now: bare, standing at its place, nothing to fight, not on an attack? One still walking is
 * asked only every eighth time (once in 12 s): by then it stands, but for one that never does, its place out of reach over a ledge.
 */
function plateReady(u, r, stay) {
  const t = u.task, x = t.cx ?? r.x, y = t.cy ?? r.y;
  return plateBare(u) && !u.inside && (!u.moved || (u.id + Math.floor(S.tick / 45)) % 8 === 0) && !u.fight && !t.target && !(u.march > S.time) && !(u.ride >= 0) && (!t.go || stay) && plateCalm(u) &&
    dist2(u.x, u.y, x, y) <= 36 && !plateFoe(u.owner, u.x, u.y);
}

/** The buildings of owner's that hold Plate to spare for robots who come for it: [{ b, n, z }]. (Those on their way count.) */
function plateStores(owner) {
  const out = [];
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner !== owner || !PLATE.at.includes(b.type)) continue;
    const n = Math.floor((b.stock.plate || 0) - (b.res.plate || 0));
    if (n >= 1 && !plateCut(owner, b.x + 0.5, b.y + 0.5) && !plateFoe(owner, b.x + 0.5, b.y + 0.5)) out.push({ b, n, z: S.zone[tIdx(b.x, b.y)] });
  }
  if (out.length) for (const u of S.bots) if (!u.dead && u.task && u.task.plate) for (const s of out) if (s.b.id === u.task.bld) s.n--;
  return out;
}

/** Of robots us, all of flag r, up to `cap` away at once: the bare ones nearest to Plate go for it. stay: those a commander has at the place it took too. */
function plateSend(owner, r, us, cap, stay) {
  const on = agOnFlag(us, r);
  let left = cap - (us.length - on.length); // (away already: for Plate, mending, reloading)
  if (left < 1) return;
  const go = on.filter((u) => plateReady(u, r, stay));
  if (!go.length) return;
  const at = plateStores(owner);
  if (!at.length) return;
  const far = (u) => { let d = PLATE.far * PLATE.far, s = null; const z = S.zone[tIdx(Math.floor(u.x), Math.floor(u.y))]; for (const q of at) { if (q.n < 1 || q.z !== z) continue; const e = dist2(u.x, u.y, q.b.x + 0.5, q.b.y + 0.5); if (e <= d) { d = e; s = q; } } return { u, d, s }; };
  for (const { u } of go.map(far).filter((e) => e.s).sort((a, b) => a.d - b.d || a.u.id - b.u.id)) {
    if (left < 1) return;
    const s = far(u).s; // (the nearest may have run out)
    if (!s) continue;
    s.n--; left--;
    u.resume = { type: 'hold', rally: r.id, slot: u.task.slot };
    u.task = { type: 'refill', bld: s.b.id, plate: 1 };
    u.path = null; u.fight = 0;
  }
}

/** Armies at rest send their bare robots for Plate, each army twice in three seconds; so do a person's robots round a flag that is no army's. */
function plateStep(dt) {
  if (!warOn()) return;
  const k = S.tick % 45, of = (id) => id % 45 === k;
  for (const g of S.agroups || []) {
    if (!of(g.id) || g.paused || !S.players[g.owner] || S.players[g.owner].out) continue;
    const share = plateShare(g), r = share && rallyById(g.flag);
    if (!r || S.time - (g.hitT ?? -99) < PLATE.calm) continue;
    const us = agMembers(g).filter((u) => !u.grpNew && !BOTS[u.type].gunship), stay = cmdOn(g) && (g.ord.ph === 'keep' || g.ord.ph === 'line');
    plateSend(g.owner, r, us, us.length === 1 && !cmdOn(g) ? 1 : Math.floor(us.length * share), stay);
  }
  for (const r of S.rallies) {
    if (r.grp || !of(r.id) || !S.players[r.owner] || S.players[r.owner].ai) continue; // (a computer colony's flags are its marches)
    const us = S.bots.filter((u) => !u.dead && u.owner === r.owner && ((u.task && u.task.type === 'hold' && u.task.rally === r.id) || (u.resume && u.resume.type === 'hold' && u.resume.rally === r.id)));
    if (us.length && us.every(plateCalm)) plateSend(r.owner, r, us, us.length === 1 ? 1 : Math.floor(us.length * PLATE.away), false);
  }
}

/** Robot u on its way for Plate (task refill, plate: 1): there it puts it on and reloads, then back to its flag. Back at once if there is none left, an enemy is near, or it was hit. */
function plateFetch(u, t, dt) {
  const c = getE(t.bld), there = c && dist2(u.x, u.y, c.x + 0.5, c.y + 0.5) <= 2.2;
  let back = !c || c.dead || c.owner !== u.owner || !((c.stock.plate || 0) >= 1) || !plateBare(u) || !plateCalm(u) || (S.tick % 10 === u.id % 10 && plateFoe(u.owner, u.x, u.y));
  if (!back && there) { u.path = null; while (reloadArmy(u, c)) { /* (and what else it is short of) */ } back = true; }
  if (!back && travel(u, c.x, c.y, dt) === null) back = true;
  if (!back) return;
  u.path = null; u.task = null;
  if (u.resume && (u.resume.type !== 'hold' || rallyById(u.resume.rally))) { u.task = u.resume; u.resume = null; } else { u.resume = null; goGarrison(u); }
}

/* ------------------------------------------------------------------ what buildings ask for, the fingerprint, saves */

/** How much Plate Barracks b wants to hold: one for each bare robot in it or on its way there (PLATE.barracks at most) once the colony has any, or what its supply order says. */
function plateWant(b) {
  const ask = garKeep(b, 'plate');
  if (!(tickTotal(b.owner, 'plate') > 0)) return ask;
  let n = 0;
  for (const u of S.bots) if (!u.dead && u.owner === b.owner && (u.inside === b.id || (u.task && u.task.type === 'garrison' && u.task.bld === b.id)) && plateBare(u)) n++;
  return Math.max(ask, Math.min(PLATE.barracks, n));
}
function plateNeeds(b, out) {
  if (b.type !== 'barracks' || !warOn()) return;
  const n = plateWant(b) - (b.stock.plate || 0) - (b.inc.plate || 0);
  if (n > 0) out.push(['plate', n]);
}

function plateHash(int, num, str) {
  for (const u of S.bots) {
    const trip = u.task && u.task.plate;
    if (u.pl === undefined && !trip && u.plT === undefined) continue;
    int(-151); int(u.id); num(u.pl); int(trip || 0); num(u.plT ?? -1);
    if (trip) int((u.resume && u.resume.rally) || 0); // (what it goes back to)
  }
}

function plateCheckSave(o, bad) {
  const on = o.mission ? !!o.mission.advanced : !!o.settings && o.settings.advanced === true;
  for (const u of o.bots) {
    if (u.pl != null && !(on && PLATE.who.includes(u.type) && Number.isFinite(u.pl) && u.pl > 0 && u.pl <= 2 * plateFull(u.type))) bad(); // (twice: the number may be lowered one day, and saves still open)
    if (u.plT != null && !(on && Number.isFinite(u.plT) && u.plT >= 0)) bad();
    if (u.task && u.task.plate != null && !(on && u.task.plate === 1 && u.task.type === 'refill')) bad();
  }
}

/* ------------------------------------------------------------------ what the player sees (reads only) */

/** Has owner any Plate, in store or on a robot? (Its words are left out until then.) */
function plateAny(owner) { return goodTotal(owner, 'plate') > 0 || S.bots.some((u) => !u.dead && u.owner === owner && u.pl > 0); }
/** How many of robots us could wear Plate, and how many do: [on, of]. */
function plateCount(us) { let on = 0, of = 0; for (const u of us) if (plateFull(u.type)) { of++; if (u.pl > 0) on++; } return [on, of]; }

/** Rows in a building's panel: what the Mill waits for and who wears its Plate, what a Barracks holds of it, who comes for it at a Depot or the Command Base. */
function platePanel(b, mine) {
  if (!mine || !b.built || !warOn()) return [];
  const have = Math.floor(b.stock.plate || 0);
  if (b.type === 'platemill') {
    const us = S.bots.filter((u) => !u.dead && u.owner === b.owner && plateFull(u.type)), [on, of] = plateCount(us), out = [];
    if ((b.stock.titanium || 0) < BDEFS.platemill.inp.titanium && !(b.inc.titanium > 0) && b.staff && !b.paused) out.push('<p class="hint">Waiting for Titanium: an Ore Mine beside a Titanium spot digs it.</p>');
    out.push(`<div class="kv"><span>Warbots in Plate</span><span>${of ? `${on} of ${of}` : 'no warbots yet'}</span></div>`);
    const why = plateWhy(us);
    if (why) out.push(`<p class="hint">${why}</p>`);
    return out;
  }
  if (b.type === 'barracks') {
    const want = plateWant(b);
    if (!have && !want && !plateAny(b.owner)) return [];
    const none = !b.garrison.some((id) => { const u = getE(id); return u && plateFull(u.type); });
    return [`<div class="kv"><span>Plate for warbots</span><span>${want ? goodTag('plate', `${have}/${want}`, have < 1) : have ? goodTag('plate', `${have}`) : none ? 'no warbots in here' : 'all here have theirs'}</span></div>`];
  }
  if (have >= 1 && PLATE.at.includes(b.type)) return [`<p class="hint">Plate: armies resting within ${PLATE.far} tiles come and put it on.${b.type === 'lander' ? ' Those waiting in here put it on as you send them out.' : ''}</p>`];
  return [];
}
/** Why the bare ones of warbots us stay bare inside a building, for the Mill's panel: they wait in the Command Base, or stand guard where none is kept. */
function plateWhy(us) {
  let home = 0, post = 0;
  for (const u of us) {
    const h = plateBare(u) && u.inside ? getE(u.inside) : null;
    if (!h || h.dead || !BDEFS[h.type].mil) continue;
    if (h.type === 'lander') home++; else if (!PLATE.at.includes(h.type)) post++;
  }
  return [home ? `${home} wait${home === 1 ? 's' : ''} in the Command Base: ${home === 1 ? 'it puts' : 'they put'} Plate on as you send ${home === 1 ? 'it' : 'them'} out.` : '',
    post ? `${post} stand${post === 1 ? 's' : ''} guard where none is kept (an Outpost, a Keep, a Bunker): ${post === 1 ? 'it gets' : 'they get'} none.` : ''].filter(Boolean).join(' ');
}
function plateButtons(b) { return ''; }
function plateBind(b) {}

/** Its row in robot u's panel. */
function plateBotLine(u) {
  if (!plateFull(u.type)) return '';
  if (u.pl > 0) return `<div class="kv"><span>Plate</span><span>takes the next ${Math.ceil(u.pl)} damage</span></div>`;
  return u.owner === ME && plateAny(ME) ? '<div class="kv"><span>Plate</span><span>none on</span></div>' : '';
}

/** On an army's card: how many of it wear Plate, once there is any. `short`: the number alone, beside "Your orders" or a warning about Ammo (there is no room for both in full). */
function plateArmyLine(g, short) {
  const [on, of] = plateCount(agMembers(g));
  if (!of || (!on && !(goodTotal(g.owner, 'plate') > 0))) return '';
  return `<span class="ag-plate${on < of ? '' : ' all'}${short ? ' short' : ''}" title="${on} of its ${of} warbots wear Plate. The others put it on while the army rests within ${PLATE.far} tiles of a Command Base, Depot or Barracks that holds some.">Plate ${on}${short ? '' : ` of ${of}`}</span>`;
}

/** The same as a row in army g's own panel ('' until there is any). */
function plateArmyRow(g) {
  const [on, of] = plateCount(agMembers(g));
  return of && (on || goodTotal(g.owner, 'plate') > 0) ? `<div class="kv"><span>Plate</span><span><b>${on}</b> of ${of} wear it</span></div>` : '';
}

const PLATE_LOOK = { from: 24, full: 32, blue: '#4fa3ff' }; // (tile sizes in px: below the first a robot is too small to show it, from the second it's whole; its piece of the health bar)
/*
 * The look (ART_GUIDE Batch 77, look B): a chest plate over the front deck, in the side's color with a pale edge. Where it lies
 * on each robot, in parts of its picture (1 = the frame's width) from its middle, x forwards; the near half only (y above the
 * middle), the other is its mirror. Where the two don't meet in the middle, the gun lies in the slot between them.
 */
const PLATE_AT = {
  warbot: [[0.065, -0.042], [0.04, -0.187], [0.18, -0.187], [0.315, -0.055], [0.315, -0.042]],
  bulwark: [[0.055, -0.055], [0.03, -0.205], [0.2, -0.205], [0.26, -0.15], [0.26, -0.055]],
  torch: [[0.035, -0.045], [0.01, -0.168], [0.2, -0.168], [0.305, -0.055], [0.305, -0.045]],
  skirmisher: [[-0.15, 0], [-0.12, -0.1], [0.08, -0.115], [0.24, -0.09], [0.115, -0.045], [0.115, 0]],
  arccaster: [[0.165, 0], [0.135, -0.1], [0.085, -0.168], [0.24, -0.168], [0.32, -0.095], [0.32, 0]],
  railgunner: [[-0.055, -0.05], [-0.08, -0.168], [0.13, -0.168], [0.205, -0.06], [0.205, -0.05]],
};

/** On robot u, over its picture (its middle at x, y, `size` px wide) and under its lamps, z px a tile: the chest plate, once zoomed in. */
function plateDraw(ctx, u, x, y, size, z) {
  if (!(u.pl > 0) || z < PLATE_LOOK.from || !PLATE_AT[u.type]) return;
  const w = size * 1.5, a = u.face || 0, art = plateArt(u.type, PLAYER_COLORS[u.owner] || '#8fd8ff', a, w);
  ctx.save();
  ctx.globalAlpha *= clamp((z - PLATE_LOOK.from) / (PLATE_LOOK.full - PLATE_LOOK.from), 0, 1);
  ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(art, -w / 2, -w / 2, w, w);
  ctx.restore();
}
/** The health bar's blue piece (botBars, hpBar in js/render.js): with the bar whenever that shows, and an enemy's always (you see when to strike). */
function plateBar(ctx, u, x, y, z) {
  if (R.clean >= 2) return;
  const sel = (UI.selSet && UI.selSet.has(u.id)) || R.selected === u.id || UI.selBot === u.id, hurt = u.hp / u.maxHp < 0.999, bar = sel || (hurt && R.hpBars);
  if (!bar && !(R.hpBars && (u.pl < plateFull(u.type) || foes(u.owner, ME)))) return;
  const w = z * 0.4, x0 = x - z * 0.2, y0 = y - z * 0.36, n = (w * Math.min(u.pl, u.maxHp)) / u.maxHp;
  ctx.save();
  if (!bar) { // (its health is full, so the bar itself isn't there: a faint one, for the blue to follow)
    ctx.globalAlpha *= 0.45; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x0, y0, w, 3); ctx.fillStyle = cbc('#7bea6b'); ctx.fillRect(x0, y0, w, 3); ctx.globalAlpha /= 0.45;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x0 + w, y0 - 0.5, n + 1.5, 4);
  ctx.fillStyle = PLATE_LOOK.blue; ctx.fillRect(x0 + w + 1, y0, n, 3);
  ctx.restore();
}
/** A color of the armor in the light now: graded like the ground, but keeping `keep` of itself at night (polished metal catches every lamp). */
function plateInk(hex, keep) {
  if (!TOD.active) return hex;
  const st = TOD.state, n = fxNight() * keep;
  return `rgb(${[1, 3, 5].map((i, j) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return Math.round(clamp(lerp(v * st.mul[j] + st.add[j], v, n), 0, 1) * 255); }).join(',')})`;
}
const PLATE_HOURS = new WeakMap(); // (the light (TOD.state) -> its name in plateArt)
/** The light now, in a word: the same as long as the armor looks the same in it. */
function plateHour() {
  if (!TOD.active) return '';
  const st = TOD.state;
  let h = PLATE_HOURS.get(st);
  if (!h) PLATE_HOURS.set(st, (h = [...st.mul, ...st.add, fxNight()].map((v) => Math.round(v * 24)).join()));
  return h;
}
const PLATE_PICS = { most: 6e6, frame: 4, keep: 2 }; // (pixels before the older half of the pictures goes: 48 MB in all at most; new ones a frame; for how many seconds a robot may show the one before)
/**
 * The chest plate's picture, facing right, for a robot whose picture with room round it is w px wide: drawn once for each robot,
 * side, size, hour and way the light falls (24 of them: it comes from the top left whichever way the robot faces), then kept. The
 * sizes go up in steps of an eighth, so zooming in doesn't draw it anew at every step. When the light or the zoom moves on, a whole
 * army's change at once: a few a frame are drawn, and the others show the one before until it is their turn.
 */
function plateArt(type, col, a, w) {
  const n = 24, k = ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n, dpr = R.dpr || 1, now = R.time || 0;
  let px = 24;
  while (px < w * dpr) px = Math.ceil(px * 1.125);
  const way = `${type} ${col} ${k}`, key = `${way} ${px} ${plateHour()}`, M = R.plateArts || (R.plateArts = { now: new Map(), old: new Map(), last: new Map(), px: 0, at: -1, n: 0 });
  let c = M.now.get(key), l = M.last.get(way);
  if (!l) M.last.set(way, (l = { c: null, at: -9 }));
  const was = now - l.at < PLATE_PICS.keep ? l.c : null; // (the one before, if it isn't from another hour altogether)
  l.at = now;
  if (c) return (l.c = c);
  c = M.old.get(key);
  if (!c) {
    if (M.at !== now) { M.at = now; M.n = 0; }
    if (was && M.n >= PLATE_PICS.frame) return was;
    M.n++; c = platePic(type, col, k / n, px, dpr);
  }
  if ((M.px += px * px) > PLATE_PICS.most) { M.old = M.now; M.now = new Map(); M.px = px * px; for (const [q, v] of M.last) if (now - v.at > PLATE_PICS.keep) M.last.delete(q); }
  M.now.set(key, c);
  return (l.c = c);
}
/** That picture drawn anew, px pixels wide, for a robot turned by `turn` (of a whole turn). */
function platePic(type, col, turn, px, dpr) {
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'), q = -turn * Math.PI * 2, L = [-0.6 * dcos(q) + 0.8 * dsin(q), -0.6 * dsin(q) - 0.8 * dcos(q)];
  g.scale(dpr, dpr); g.translate(px / dpr / 2, px / dpr / 2); g.lineJoin = 'round'; g.lineCap = 'butt';
  for (const sd of [1, -1]) plateChest(g, PLATE_AT[type], px / dpr / 1.5, sd, L, col);
  return c;
}
/**
 * One half of the chest plate: its shadow on the hull, its face in the side's color (darker away from the light), a pale line inside its
 * edge, white where the light falls on it, and a dark outline. sd: 1 the near half, -1 its mirror; L: the way the light comes, in the
 * robot's frame.
 */
function plateChest(ctx, D, size, sd, L, col) {
  const P = D.map(([px, py]) => [px * size, py * size * sd]), n = P.length, d = Math.max(0.6, size * 0.024);
  const path = (dx, dy) => { ctx.beginPath(); P.forEach(([px, py], i) => { if (i) ctx.lineTo(px + dx, py + dy); else ctx.moveTo(px + dx, py + dy); }); ctx.closePath(); };
  path(-L[0] * d, -L[1] * d); ctx.fillStyle = 'rgba(6,9,14,0.7)'; ctx.fill();
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const r = (Math.abs(L[0]) * (x1 - x0) + Math.abs(L[1]) * (y1 - y0)) / 2, f = ctx.createLinearGradient(mx + L[0] * r, my + L[1] * r, mx - L[0] * r, my - L[1] * r), hi = plateInk(col, 0.9);
  f.addColorStop(0, hi); f.addColorStop(0.35, hi); f.addColorStop(1, plateInk(mixColor(col, '#0b1018', 0.42), 0.85));
  path(0, 0); ctx.fillStyle = f; ctx.fill();
  ctx.save(); ctx.clip(); ctx.lineWidth = Math.max(2, size * 0.058);
  for (const [lit, ink] of [[false, plateInk('#a7b3c4', 0.9)], [true, plateInk('#ffffff', 1)]]) {
    ctx.beginPath(); ctx.strokeStyle = ink;
    for (let i = 0; i < n; i++) {
      const A = P[i], B = P[(i + 1) % n], ex = B[0] - A[0], ey = B[1] - A[1], l = Math.sqrt(ex * ex + ey * ey) || 1, out = (ey / l) * ((A[0] + B[0]) / 2 - mx) - (ex / l) * ((A[1] + B[1]) / 2 - my) < 0 ? -1 : 1;
      if (((ey / l) * out * L[0] - (ex / l) * out * L[1] > 0.3) === lit) { ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); }
    }
    ctx.stroke();
  }
  ctx.restore();
  path(0, 0); ctx.lineWidth = Math.max(0.6, size * 0.022); ctx.strokeStyle = plateInk('#0c1118', 0); ctx.stroke();
}

/*
 * The Plate Mill's press at work (ART_GUIDE Batch 75, renderer/b/platemill.js). At rest the mill is its whole picture: the
 * press up, the hot plate on its table run out to the front of the pit. While it works the table runs back under the press on
 * its rails, the press comes down on the plate three times, a short glow as it lands, and the table runs out again: the
 * opening without them laid over the mill (platemill-bed@T), then the table (platemill-die) and the ram (platemill-ram, its
 * rods up into the crown), each moved to where it is. Paused, out of goods, without a Worker or power, or with less motion
 * asked for, it stands still, and it goes on from where it stopped. Looks only.
 */
const MILL = {
  from: 14, // (px a tile: any smaller and the press stands still, too small to see it move)
  rest: 1.0, run: 1.1, gap: 0.12, n: 3, down: 0.2, hold: 0.14, up: 0.5, wait: 0.24, // (seconds: the plate out in front, the table's way in or out, the pause before and after the strokes; the strokes, and one's parts)
  glow: 0.42, // (seconds the glow of a landing lasts)
  // On screen, in tiles from the tile's middle (tools/install_platemill.py): the height the table and the ram stand at, at
  // the one end of their way and the other, and how big they look there; the opening; where the press lands.
  die: [0.1975, 0.0276, 0.9735], ram: [-0.0001, -0.1441, 1.0599], open: [-0.16, 0.2887, 0.2844], land: -0.0007,
};
const MILL_AT = new Map(); // (building id -> { t: how far through its round, at: R.time it was last drawn }: looks only)
/** Where Plate Mill b's press is now: { in: its table, 0 run out to 1 under the press, down: the ram, 0 up to 1 on the plate, lit: the glow of its landing, 0 to 1 }, or null at rest. */
function millPose(b) {
  if (!b || !b.id || !b.built || (LESS_MOTION && LESS_MOTION.matches)) return null;
  const M = MILL, one = M.down + M.hold + M.up + M.wait, work = M.gap * 2 + one * M.n, round = M.rest + M.run * 2 + work;
  if (MILL_AT.of !== S) { MILL_AT.clear(); MILL_AT.of = S; } // (ids start again with each game)
  let a = MILL_AT.get(b.id);
  if (!a) { if (!b.working) return null; MILL_AT.set(b.id, (a = { t: (b.id * 0.37) % M.rest, at: R.time })); }
  if (b.working && !gameStands()) a.t = (a.t + Math.min(0.25, Math.max(0, R.time - a.at))) % round; // (off screen it waits)
  a.at = R.time;
  const ease = (k) => k * k * (3 - 2 * k), t = a.t - M.rest;
  if (t <= 0) return null;
  if (t < M.run) return { in: ease(t / M.run), down: 0, lit: 0 };
  if (t >= M.run + work) return { in: ease(1 - (t - M.run - work) / M.run), down: 0, lit: 0 };
  const w = t - M.run - M.gap, k = w < 0 ? M.n : Math.floor(w / one), q = w - k * one, up = q - M.down - M.hold;
  if (k >= M.n) return { in: 1, down: 0, lit: 0 };
  return { in: 1, down: q < M.down ? (q / M.down) ** 2 : up < 0 ? 1 : up < M.up ? ease(1 - up / M.up) : 0, lit: q < M.down ? 0 : Math.max(0, 1 - (q - M.down) / M.glow) ** 1.5 };
}
/** The press at work, over Plate Mill b's picture at screen point cx, cy, s px a tile. */
function millDraw(ctx, b, owner, cx, cy, s) {
  if (s < MILL.from || R.inMap) return;
  const p = millPose(b), bed = p && artFor('platemill-bed', owner), die = ART['platemill-die'], ram = ART['platemill-ram'], [y0, y1, w] = MILL.open;
  if (!bed || !die || !ram) return;
  const put = (art, [a, z, big], k) => { const g = 1 + (big - 1) * k; drawArt(ctx, art, cx, cy + (a + (z - a) * k - a * g) * s, s * g); }; // (from a, as it was rendered, toward z, where it looks `big` times the size)
  drawArt(ctx, bed, cx, cy, s);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - w * s, cy + y0 * s, w * 2 * s, (y1 - y0) * s); ctx.clip(); // (what goes up under the crown, or down behind the kerb, is hidden)
  put(die, MILL.die, p.in);
  if (p.down > 0) put(ram, MILL.ram, 1 - p.down); // (up, only its lower edge shows under the crown, and the empty pit's picture has that)
  ctx.restore();
  if (p.lit > 0.02) { // the plate flares as the press lands
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [col, w, a] of [['#ff7a28', 0.42, 0.55], ['#ffd68c', 0.22, 0.45]]) { ctx.globalAlpha = a * p.lit; ctx.drawImage(glowDisc(col), cx - w * s, cy + (MILL.land - w * 0.62) * s, w * 2 * s, w * 1.24 * s); }
    ctx.restore();
  }
}

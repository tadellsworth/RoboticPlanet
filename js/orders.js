'use strict';
/*
 * Terrafall — orders. Every change a player makes to the game goes through one of these: a name and plain arguments
 * (numbers, strings, ids, lists of ids, small plain objects), never live objects. In a single-player game the screens'
 * act() (ui.js) runs it at once; in multiplayer it's sent to every device and run on each at the same tick (see
 * lockstep.js), so every device plays the same game. applyOrder(p, name, args) runs order `name` for player p, if
 * what it holds is of the right kind (ORDER_ARGS below: an order may come from anyone's page): each checks that what it's
 * given is p's to command (a building, a robot, a road) before it acts, and gives back what the game function behind it
 * gives back (the screens tell the player how it went).
 */

/** Building `id` if it's player p's (and still there), else null. A megastructure knocked out or offline (MEGA) is no one's to command. */
function ownB(p, id) { const e = getE(id); return e && !e.dead && e.owner === p && BDEFS[e.type] && S.buildings.includes(e) && !(e.mDown || e.mOff) ? e : null; }
/** Robot (or vehicle) `id` if it's player p's (and still there, and of a kind with BOTS[type][flag], if flag), else null. */
function ownU(p, id, flag) { const e = getE(id); return e && !e.dead && e.owner === p && BOTS[e.type] && S.bots.includes(e) && (!flag || BOTS[e.type][flag]) ? e : null; }
/** The ids in `ids` that are player p's robots. */
function ownIds(p, ids) { return Array.isArray(ids) ? ids.filter((id) => !!ownU(p, id)) : []; }
/** Building `id` (anyone's), if it's still there. */
function liveB(id) { const e = getE(id); return e && !e.dead && BDEFS[e.type] && S.buildings.includes(e) ? e : null; }
/** Robot `id` (anyone's), if it's still there. */
function liveU(id) { const e = getE(id); return e && !e.dead && BOTS[e.type] && S.bots.includes(e) ? e : null; }
/** A building or a robot (anyone's), if it's still there. */
function liveE(id) { return liveB(id) || liveU(id); }
/** Is (i, j) a tile's place: whole numbers? (An order can come from a changed page: a list or a text can pass for one.) */
function wholeTile(i, j) { return Number.isInteger(i) && Number.isInteger(j); }
/** Can a Bot Foundry be set to make v (ORDERS.fmode)? 'off', 'alt' (Workers and warbots in turn), or a robot it builds. */
function foundryMakes(v) { return v === 'off' || v === 'alt' || (FOUNDRY_ORDER.includes(v) && !BOTS[v].sea && !BOTS[v].rail && !BOTS[v].air); }
/** How many warbots an order sends: `want` of the `avail` that can go (-1: all of them). */
function armyN(want, avail) { return want < 0 ? avail : Math.min(avail, want | 0); }

/**
 * The computer colonies the pause menu's Rival difficulty changes (ORDERS.rivalDifficulty): every computer colony still
 * in, not a person's seat (in multiplayer one can reconnect). None where the level is fixed: a mission, a Contingency
 * battle (Ironman or not: its campaign set it), a watched game.
 */
function rivalDifficultyFixed() { return !!(S.mission || S.contingency || S.watch); }
function rivalDifficultyTargets() {
  if (rivalDifficultyFixed()) return [];
  const multiplayer = typeof MP !== 'undefined' && MP.on;
  const humanColonies = multiplayer ? new Set(MP.humans.map(mpCol)) : null;
  return S.players.filter((r) => r.ai && !r.out && !r.absent && !isWild(r.id) && !humanColonies?.has(r.id));
}

/**
 * Horde's Waves level changed during the game (the pause menu, ORDERS.rivalDifficulty): the waves from the next one on are
 * the new level's; those already out or waiting in the Maw stay as they are, and so does the countdown running. Horde's
 * records and achievements count only for a game kept at one level (the owner, Dec 30 2026): H.was is the level it started
 * at once changed (hordeMixed), H.wasN the wave then; set back before another wave is out, it's as if never changed.
 * Not in a co-op scenario (its goals set the level).
 */
function hordeLevelFixed() { return !S.horde || !!S.scen || rivalDifficultyFixed(); }
function hordeRelevel(p, lv) {
  const H = S.horde, was = H.lv;
  if (hordeLevelFixed() || !hordeLevelOn(lv)) return false;
  if (lv === was) return true;
  const ended = !hordeEndless() && H.n >= H.of;
  if (!H.was) { H.was = was; H.wasN = H.n; } else if (H.was === lv && H.wasN === H.n) { delete H.was; delete H.wasN; }
  // (a Fixed game past its last wave on Warlord stays Endless: that wave can't be cleared again)
  if (hordeEndless() && H.n >= H.of) H.goal = 'endless';
  H.lv = lv;
  if (ended && hordeEndless()) H.at = Math.max(H.at, S.time + hordeGap(H.n + 1, lv)); // (the last wave was the last: a full countdown to one more)
  S.difficulty = lv;
  const who = typeof MP !== 'undefined' && MP.on ? `${playerName(p)} set the waves to ${DIFFICULTY[lv].label}` : `The waves are now ${DIFFICULTY[lv].label}`;
  hordeSay(`${who}, from wave ${H.n + 1} on.${hordeEndless() && H.goal !== 'endless' ? ' Warlord is always Endless.' : ''}${hordeMixed() ? ' Records and achievements no longer count in this game.' : ' Records and achievements count again.'}`, undefined, undefined, 'info');
  return true;
}

const ORDERS = {
  /** Wear a skin, '' for none (js/skins.js): only for show, so nothing else asks about it and hashState doesn't hold it. */
  wear(p, id) { if (!human(p) || (id && !ownKey(SKINS, id))) return false; S.players[p].skin = id; return true; },
  rivalDifficulty(p, diff) {
    if (rivalDifficultyFixed() || S.winner >= 0 || !human(p) || !ownKey(DIFFICULTY, diff)) return false;
    if (typeof MP !== 'undefined' && MP.on) {
      // Check the sender's person seat, including co-op. Current connection status can be ahead of this turn.
      const host = MP.humans.find((seat) => !mpAI(seat, MP.turn));
      if (ORDER_BY < 0 || ORDER_BY !== host || mpCol(ORDER_BY) !== p) return false;
    } else if (p !== 0) return false;
    if (S.horde) return hordeRelevel(p, diff); // (Horde has no rivals: the level of its waves)
    const rivals = rivalDifficultyTargets();
    if (!rivals.length) return false;
    if (S.difficulty === diff) return true;
    const after = DIFFICULTY[diff];
    // (the easiest level they were at this game, S.diffLow: records and achievements go by it, so Hard for the last
    // minute of a win is no Hard win)
    if (DIFF_ORDER.indexOf(diff) < DIFF_ORDER.indexOf(S.diffLow || S.difficulty)) S.diffLow = diff;
    else if (!S.diffLow) S.diffLow = S.difficulty;
    S.difficulty = diff;
    for (const r of rivals) {
      // (keeping its personality's economy bonus, as newGame gives it, and Power Tools': P.tools)
      const econ = (r.style && PERSONALITIES[r.style] && PERSONALITIES[r.style].econ) || 1;
      r.mult = after.mult * econ * (r.tools || 1);
      r.boon = after.boon ? 1 : 0; // (Sovereign's income, from now on: incomeMul)
      r.aiT = Math.min(r.aiT || 0, after.think);
    }
    const who = typeof MP !== 'undefined' && MP.on ? `${playerName(p)} set the rival difficulty to ${after.label}` : `Rival difficulty is now ${after.label}`;
    for (const r of S.players) if (!r.ai && !r.absent && !isWild(r.id)) postMsg(r.id, `${who}: the computer colonies play at that level from now on.`, undefined, undefined, 'info');
    return true;
  },
  /**
   * Surrender (the pause menu, confirmed first): player p gives up to the rival beating it (surrenderTo), which takes
   * everything it had, as when a Command Base falls. Versus games only (not Colony, a mission or a watched game).
   */
  /** Contingency: play card i of p's hand in this battle (at tile x, y for those aimed): js/contingency-battle.js. */
  contQuit(p) { return typeof contQuitBattle === 'function' && contQuitBattle(p); }, // (withdraw, in a battle several people play)
  contCard(p, i, x, y) { return typeof contPlayCard === 'function' && !!S.contingency && contPlayCard(p, i, x, y); },
  /**
   * Let fallen teammate q help command p's colony (on), or take it back (off): while q is down (FALLEN), its people's
   * orders go to p's colony (mpOrderCol). Only p's own people can give it (not q helping). It ends by itself when q is
   * back, or p falls too.
   */
  lend(p, q, on) {
    if (!Number.isInteger(q) || q === p || !S.players[q] || !isDown(q) || !allies(p, q) || isWild(q)) return false;
    if (typeof MP !== 'undefined' && MP.on && (ORDER_BY < 0 || mpCol(ORDER_BY) !== p)) return false;
    const Q = S.players[q];
    if (on) {
      if (Q.help === p) return true;
      Q.help = p;
      postMsg(p, `${playerName(q, true)} is helping command your colony until their base is retaken. Take it back any time.`, undefined, undefined, 'info');
      postMsg(q, `${playerName(p)} lets you help command their colony: your orders go to it until your base is retaken.`, undefined, undefined, 'good');
    } else {
      if (Q.help !== p) return true;
      delete Q.help;
      postMsg(p, `You took command of your colony back from ${playerName(q, true)}.`, undefined, undefined, 'info');
      postMsg(q, `${playerName(p)} has taken command of their colony back: you're watching again.`, undefined, undefined, 'info');
    }
    return true;
  },
  surrender(p) {
    if (S.mission || S.watch || S.mode === 'colony' || S.winner >= 0 || !human(p) || S.players[p].out) return false;
    const by = surrenderTo(p);
    if (by < 0) return false;
    surrender(p, by);
    return true;
  },
  /* ---------------------------------------------------------------- building settings (its panel) */
  prio(p, id, v) {
    const b = ownB(p, id); if (!b || !['low', 'normal', 'high'].includes(v)) return;
    b.prio = v === 'normal' ? undefined : v;
    if (b.built) delete b.sitePrio; else b.sitePrio = !!b.prio; // a site's priority ends when it's built
  },
  smode(p, id, v) { const b = ownB(p, id); if (b && ['normal', 'fill', 'empty'].includes(v)) b.smode = v === 'normal' ? undefined : v; },
  accept(p, id, g) {
    const b = ownB(p, id); if (!b || !GOOD[g]) return;
    b.reject = b.reject || {};
    if (b.reject[g]) delete b.reject[g]; else b.reject[g] = true;
    if (!Object.keys(b.reject).length) delete b.reject;
  },
  pmode(p, id, v) { const b = ownB(p, id); if (b && (v === 'marked' || v === 'all')) b.pmode = v; },
  autoSupply(p, id, on) {
    const b = ownB(p, id); if (!b) return;
    b.autoOff = !on;
    if (b.autoOff) b.auto = null;
    S.players[p].railT = undefined; // plan the line again now
    railPlan(p);
  },
  /** Its supply order for good g, d more (or fewer). */
  keep(p, id, g, d) { const b = ownB(p, id); if (b && GOOD[g]) setKeep(b, g, ((b.keep && b.keep[g]) || 0) + (+d || 0)); },
  /** A Command Base's Keep Ammo here: n Ammo held for its guards (setLanderAmmo; 0, the default, holds none). */
  ammoKeep(p, id, n) { const b = ownB(p, id); if (b && b.type === 'lander') setLanderAmmo(b, n); },
  /** Its cap on good g (Hold at most): d steps up (+1) or down (−1) along CAP_STEPS; up past the last, no cap. */
  cap(p, id, g, d) { const b = ownB(p, id); if (b && ownKey(GOOD, g)) setCap(b, g, +d || 0); },
  fmode(p, id, v) { const b = ownB(p, id); if (b && foundryMakes(v)) b.mode = v; },
  omode(p, id, v) { const b = ownB(p, id); if (b) b.omode = v === 'first' ? 'first' : undefined; },
  pause(p, id, on) { const b = ownB(p, id); if (b) setPaused(b, !!on); },
  cancelMove(p, id) { const b = ownB(p, id); if (b && b.moving) cancelMove(b); },
  pack(p, id) { const b = ownB(p, id); if (!b || !BDEFS[b.type].mobile) return 0; const u = packCrawler(b); return u ? u.id : 0; },
  /** Convert Wall `id` to a Gate (orderGate): '' done, 'wait' waiting for its goods, 'off' (with `off`) called off, or why not. */
  gate(p, id, off) { const b = ownB(p, id); return b ? orderGate(p, b, !!off) : 'That Wall is gone.'; },
  /** Aim Mass Driver `id` at Catcher `to`, or pair it with Mass Driver `to` (0: stand down; a pair breaks both ways). '' or why not. */
  mdAim(p, id, to) { const b = ownB(p, id); if (!b || !BDEFS[b.type].mdriver) return 'That Mass Driver is gone.'; const c = to ? ownB(p, to) : null; if (to && !c) return 'Tap one of your Catchers, or another of your Mass Drivers.'; return setMdAim(p, b, c); },
  /** Mass Driver `id` throws a Catcher kit to tile (i, j), paid from storage now (i < 0: the kit not yet thrown is called off). '' or why not. */
  mdKit(p, id, i, j) { const b = ownB(p, id); if (!b || !BDEFS[b.type].mdriver) return 'That Mass Driver is gone.'; i = Math.floor(+i); j = Math.floor(+j); if (!Number.isFinite(i) || !Number.isFinite(j)) return 'Outside the map.'; return setMdKit(p, b, i, j); },
  /** Send good g from Mass Driver `id` (on), or stop sending it: its goods list, which overrides automatic supply. '' or why not. (A Catcher sends nothing.) */
  mdSend(p, id, g, on) { const b = ownB(p, id); if (!b || !BDEFS[b.type].mdriver) return 'That Mass Driver is gone.'; return setMdSend(b, String(g), !!on); },
  /** Mass Driver `id` back to automatic supply (its goods list goes). */
  mdAuto(p, id) { const b = ownB(p, id); if (!b || !BDEFS[b.type].mdriver) return 'That Mass Driver is gone.'; return setMdAuto(b); },
  /** The reserve of good g Mass Driver `id` leaves at home, d more (or less). */
  mdReserve(p, id, g, d) { const b = ownB(p, id); if (b && BDEFS[b.type].mdriver) setMdReserve(b, String(g), +d || 0); },
  ferryLine(p, id, to) { const b = ownB(p, id); if (!b) return 'That Port is gone.'; return setFerryLine(b, to ? ownB(p, to) : null); },
  /**
   * Plan a Maglev line from Maglev Terminal `id` (built, with a line to spare) to tile (bi, bj): the far Terminal (or a
   * Terminal there); at the end of a suspended line, the lost Terminal rebuilt (half price). With (hx, hy): Route via a
   * hub, two lines through a new hub Terminal there. `bends`: the tiles it bends at, in order from the Terminal (a list
   * of [i, j], up to MAGLEV.bends). { ok, reason, id }.
   */
  magLine(p, id, bi, bj, hx, hy, bends) {
    const b = ownB(p, id);
    if (!b) return { ok: false, reason: 'That Maglev Terminal is gone.' };
    if (hx != null && hy != null) return placeMagRoute(p, b, bi | 0, bj | 0, hx | 0, hy | 0);
    if (bends != null && !(Array.isArray(bends) && bends.length <= MAGLEV.bends && bends.every((q) => Array.isArray(q) && q.length === 2))) return { ok: false, reason: 'Those bends aren\'t possible.' };
    return placeMagLine(p, b, bi | 0, bj | 0, (bends || []).map((q) => [q[0] | 0, q[1] | 0]));
  },
  /**
   * Change the bends of the Maglev line from Terminal `id` to Terminal `to` (both p's, joined) to `bends` (tiles in
   * order from `id`, up to MAGLEV.bends; [] for a straight line): a construction job, paid for the length and pylons
   * added, what's taken down coming back as crates. { ok, reason, id } (the job's site, 0 if done at once).
   */
  magRebend(p, id, to, bends) {
    const b = ownB(p, id), o = ownB(p, to);
    if (!b || !o) return { ok: false, reason: 'That Maglev Terminal is gone.' };
    if (!(Array.isArray(bends) && bends.length <= MAGLEV.bends && bends.every((q) => Array.isArray(q) && q.length === 2))) return { ok: false, reason: 'Those bends aren\'t possible.' };
    return placeMagRebend(p, b, o, bends.map((q) => [q[0] | 0, q[1] | 0]));
  },
  /** Link Mooring Mast `id` to Mast `to` (an Airship line), or (to 0) unlink it. '' or why not. */
  mastLine(p, id, to) { const b = ownB(p, id); if (!b) return 'That Mooring Mast is gone.'; const o = to ? ownB(p, to) : null; if (to && !o) return 'Tap another of your Mooring Masts.'; return setMastLine(p, b, o); },
  airSupply(p, id, on) { const b = ownB(p, id); if (b && !(on && onHomeNet(b))) b.airSupply = !!on; }, // (On does nothing where a road from home reaches: Haulers supply it, see dispatch)
  pipeToRefinery(p, id) {
    const b = ownB(p, id); if (!b || !BDEFS[b.type].pump) return { why: 'That Oil Pump is gone.' };
    const r = pipeToRefinery(p, b);
    if (r.why) return { why: r.why };
    const n = pipeUp(p, r.tiles);
    return { n, owed: r.tiles.filter((t) => S.pipePlan[t] === p + 1).length };
  },
  pipeToFuel(p, id) {
    const b = ownB(p, id); if (!b || !fuelUser(BDEFS[b.type])) return { why: 'That building is gone.' };
    const r = pipeToFuel(p, b);
    if (r.why) return { why: r.why };
    const n = pipeUp(p, r.tiles);
    return { n, owed: r.tiles.filter((t) => S.pipePlan[t] === p + 1).length };
  },
  gprio(p, id, v) { const b = ownB(p, id); if (b && ['low', 'normal', 'high'].includes(v)) b.gprio = v === 'normal' ? undefined : v; },
  keepW(p, id, v) { const b = ownB(p, id); if (!b) return; b.keepW = v === null || v === undefined ? undefined : clamp(v | 0, 0, 99); b.stockT = 0; },
  keepWAll(p, v) {
    S.players[p].keepW = clamp(v | 0, 0, 99);
    for (const b of S.buildings) if (!b.dead && b.owner === p && BDEFS[b.type].mil && b.type !== 'lander') delete b.keepW;
  },
  /**
   * Aim defences `ids` (p's Pulse Turrets, Minigun Nests, Mortar Pits, Flak Guns, Bunkers, Keeps) at enemy `tid`, or (tid 0)
   * back to picking their own targets: see focusWhy. Gives back { n: how many took it, why: the first refusal }.
   */
  focus(p, ids, tid) {
    const all = [...new Set(Array.isArray(ids) ? ids.slice(0, 64) : [ids])].map((id) => ownB(p, id)).filter((b) => b), bs = all.filter((b) => canFocus(BDEFS[b.type]));
    if (!bs.length) return { n: 0, why: all.length ? focusWhy(all[0], null) : 'That defense is gone.' };
    if (!tid) { for (const b of bs) clearFocus(b); return { n: bs.length, why: '' }; }
    const t = liveE(tid);
    let n = 0, why = '';
    for (const b of bs) { const w = focusWhy(b, t); if (w) why = why || w; else { setFocus(b, t); n++; } }
    return { n, why: n ? '' : why };
  },
  hold(p, id, on) { const b = ownB(p, id); if (b && BDEFS[b.type].mil) setHold(b, !!on); },
  sortie(p, id) { const b = ownB(p, id); return b && b.garrison ? sortieNow(b) : 0; },
  callWorker(p, id) {
    const b = ownB(p, id); if (!b) return { why: 'That building is gone.' };
    const r = callWorker(p, b);
    return { uid: r.u ? r.u.id : 0, already: !!r.already, why: r.why };
  },
  /** Keep staffed (a building's panel): its Worker is never moved off by the automatic shortage and stall moves. */
  /** A Depot's, Port's or Rail Station's "Keep N Workers here" (crewDepots, sim.js): 0 lets them all go back to the general pool. */
  keepWk(p, id, n) {
    const b = ownB(p, id);
    if (!b || !crewHome(b) || !b.built || !Number.isFinite(n)) return false;
    const v = clamp(n | 0, 0, crewMost(b)); // (a Rail Station keeps one)
    if (v) b.keepWk = v; else delete b.keepWk;
    delete b.aiCrew; // (a player's number from now on, not a rival's own: aiDepotCrew)
    return true;
  },
  /**
   * A Depot's or Rail Station's "Haulers based here" (crewDepots, sim.js): 0 lets them all go back to the general pool.
   * `kind` 'truck' or 'tanker': its "Freight Trucks based here" or "Tankers based here" (b.keepTk, b.keepTn).
   */
  keepHl(p, id, n, kind) {
    if (kind != null && kind !== 'hauler' && kind !== 'truck' && kind !== 'tanker') return false;
    const b = ownB(p, id), k = BASE_KEEP[kind || 'hauler'];
    if (!b || !haulHome(b) || !b.built || !Number.isFinite(n)) return false;
    const v = clamp(n | 0, 0, kind && kind !== 'hauler' ? HAUL_BASE.vans : HAUL_BASE.most);
    if (v) b[k] = v; else delete b[k];
    return true;
  },
  /** Work under fire at a building or site of p's (b.uf: braveB in sim.js): its jobs are done despite enemies about. */
  uf(p, id, on) {
    const b = ownB(p, id); if (!b) return false;
    setUf(b, !!on);
    if (on) S.players[p].stats.uf = (S.players[p].stats.uf || 0) + 1; // (a mission's goal: Hold the Line)
    return !!on;
  },
  /** Work under fire: everywhere (P.uf), for every building of p's and its crates. */
  ufAll(p, on) {
    const P = S.players[p]; if (!P) return false;
    if (on) { P.uf = 1; P.stats.uf = (P.stats.uf || 0) + 1; } else delete P.uf;
    return !!on;
  },
  /** Collect crates under fire (P.ufc: braveCrates): Haulers fetch crates with enemies about, and warbots on a flag carry them home mid-fight. */
  ufCrates(p, on) {
    const P = S.players[p]; if (!P) return false;
    if (on) { P.ufc = 1; P.stats.ufc = (P.stats.ufc || 0) + 1; } else delete P.ufc;
    return !!on;
  },
  keepStaff(p, id, on) {
    const b = ownB(p, id); if (!b || !BDEFS[b.type].staff || BDEFS[b.type].crew) return false;
    if (on) b.keepStaff = 1; else delete b.keepStaff;
    return !!on;
  },
  /** Machine Parts at one of p's mines or factories (b.mpOff: js/parts.js): on, as they come, it runs by itself while there are any; off, its Worker runs it. */
  selfRun(p, id, on) {
    const b = ownB(p, id); if (!b || !advOn() || !partsKind(b)) return false;
    b.mpOff = on ? undefined : 1;
    return !!on;
  },
  /** Run buildings on Machine Parts, for all of p's colony (P.mpOff). */
  selfRunAll(p, on) {
    const P = S.players[p]; if (!P || !advOn()) return false;
    if (on) delete P.mpOff; else P.mpOff = 1;
    return !!on;
  },
  /* ---------------------------------------------------------------- the Workforce panel (WF_ROWS: see wfOrder) */
  /** The Workforce ladder's order: a list of rows (Manual), or null (Back to Auto). */
  wfOrder(p, list) {
    const P = S.players[p]; if (!P) return false;
    if (list == null) { if (P.wf) { delete P.wf.order; wfTidy(P); } return true; }
    if (!Array.isArray(list) || list.length > 64) return false;
    P.wf = P.wf || {};
    P.wf.order = wfNormOrder(list);
    return true;
  },
  /** One of a preset's orders (WF_PRESETS: economy, war, build): Manual. */
  wfPreset(p, name) {
    const P = S.players[p]; if (!P || !ownKey(WF_PRESETS, name)) return false;
    P.wf = P.wf || {};
    P.wf.order = wfNormOrder(WF_PRESETS[name].order);
    return true;
  },
  /** Row k's minimum ('min', at least v Workers: 0 for none), cap ('cap', at most v: -1 for none) or pin ('pin', v true or false). */
  wfRow(p, k, what, v) {
    const P = S.players[p]; if (!P || !ownKey(WF_ROW, k) || !['min', 'cap', 'pin'].includes(what)) return false;
    P.wf = P.wf || {};
    const rows = P.wf.rows = P.wf.rows || {}, r = rows[k] = rows[k] || {};
    if (what === 'pin') { if (v) r.pin = 1; else delete r.pin; }
    else {
      const n = Math.round(+v);
      if (what === 'min') { if (n > 0) r.min = Math.min(WF_MAX, n); else delete r.min; }
      else if (Number.isFinite(n) && n >= 0) r.cap = Math.min(WF_MAX, n); else delete r.cap;
      if (r.min != null && r.cap != null && r.cap < r.min) { if (what === 'min') r.cap = r.min; else r.min = r.cap || undefined; if (!r.min) delete r.min; }
    }
    wfTidy(P);
    return true;
  },
  /** Rebalance now: Workers off buildings that can't work or make what there's plenty of, for the top jobs waiting. How many. */
  wfRebalance(p) { return S.players[p] ? wfRebalance(p) : 0; },
  rallyPost(p, id) {
    const b = ownB(p, id), P = S.players[p]; if (!b) return false;
    const on = P.rallyPost === b.id;
    P.rallyPost = on ? 0 : b.id;
    return !on;
  },
  unstation(p, id) { const b = ownB(p, id); return b && BDEFS[b.type].mil && b.type !== 'lander' ? unstation(p, b) : 0; },
  /** `want` warbots (-1: every spare one) into garrison `id`. How many went. */
  station(p, id, want) { const b = ownB(p, id); return b && BDEFS[b.type].mil && b.garrison ? stationWarbots(p, b, armyN(want, stationAvailable(p, b))) : 0; },
  /** Its stock limit: d (+5 or -5) more, or (d 0) no limit / back to the usual one. */
  limit(p, id, d) {
    const b = ownB(p, id); if (!b) return;
    if (typeof partsAsk === 'function') partsAsk(b); // (one that runs on Machine Parts goes by the new limit at once)
    if (!d) { b.limit = stockLimit(b) === Infinity ? BDEFS[b.type].limit || 20 : -1; return; }
    const cur = stockLimit(b), base = cur === Infinity ? (BDEFS[b.type].limit || 20) - d : cur;
    b.limit = clamp(Math.round((base + d) / 5) * 5, 5, 500);
  },
  demolish(p, id) {
    const b = ownB(p, id), T = b && BDEFS[b.type].portal ? tunById(b.tun) : null;
    if (!b || b.type === 'lander' || (T && baseLastWay(p, T))) return null;
    const r = demolish(b);
    if (r && T && (!T.op || (!tunPortal(T.a) && !tunPortal(T.b)))) tunCancel(p, T.id, 1); // (the entrance of a dig, or a tunnel's last portal: no ruin is left)
    return r;
  },
  repair(p, id) { const b = ownB(p, id); return b ? requestRepair(p, b) : 'That building is gone.'; },
  /** A dome's glass (The Gray Sound): mend it for Cement, or (`raise`) put it up again once broken. Mend every flooded factory under it. */
  seaGlass(p, id, raise) { const b = ownB(p, id); return b ? seaGlassWork(p, b, !!raise) : 'That building is gone.'; },
  seaMendAll(p, id) { const b = ownB(p, id); return b ? seaMendAll(p, b) : 'That building is gone.'; },
  /** Lay the shortest road from storage to building `id` (its panel's Lay road). */
  layRoad(p, id) {
    const b = ownB(p, id); if (!b) return { laid: 0, why: 'That building is gone.' };
    let laid = 0, why = '';
    for (const t of roadRouteTo(p, b) || []) {
      why = buildRoad(p, t % S.W, (t / S.W) | 0);
      if (why) break;
      laid++;
    }
    return { laid, why };
  },
  yard(p, id, k, n) { const b = ownB(p, id); if (b && BDEFS[b.type].yard && BDEFS[b.type].yard.includes(k)) orderAtYard(b, k, n | 0); },
  /** The Bot Foundry's queue: d more of kind k (0 clears it). */
  foundryOrder(p, id, k, d) {
    const b = ownB(p, id); if (!b || b.type !== 'foundry' || !ownKey(BOTS, k) || BOTS[k].magpod || (S.ocean && seaBotOff(k))) return;
    b.orders = b.orders || {};
    b.orders[k] = d === 0 ? 0 : clamp((b.orders[k] || 0) + (d | 0), 0, BOTS[k].jugg ? (typeof jugLeft === 'function' ? jugLeft(p, b) : 0) : 99);
    if (!hasOrders(b)) delete b.orders;
  },
  /** Move bot kind k up (d = -1) or down in the Foundry's build order, past the kinds not in `shown`. */
  foundryMove(p, id, k, d, shown) {
    const b = ownB(p, id); if (!b || b.type !== 'foundry') return;
    const list = Array.isArray(shown) ? shown : null;
    moveFoundryOrder(b, k, d < 0 ? -1 : 1, list ? (kk) => list.includes(kk) : null);
  },
  trade(p) { return acceptTrade(p); },
  research(p, k) { return TECHS[k] ? startResearch(p, k) : 'Unknown research.'; },
  cancelResearch(p) { cancelResearch(p); },
  refit(p, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(REFITS, k) ? startRefit(p, k) : 'Unknown refit.'; },
  cancelRefit(p) { cancelRefit(p); },
  evac(p) { return startEvac(p); },

  /* ---------------------------------------------------------------- building and paths */
  place(p, type, i, j, axis) {
    if (!BDEFS[type]) return { ok: false, reason: 'Unknown building.' };
    if (!wholeTile(i, j)) return { ok: false, reason: 'Outside the map.' };
    if (modNoBuild(type)) return { ok: false, reason: modNoBuild(type) }; // (No turrets, a challenge modifier)
    if (S.scen && typeof scenPlaceBan === 'function') { const why = scenPlaceBan(ORDER_BY, type); if (why) return { ok: false, reason: why }; } // (a co-op scenario's build menus: js/scenarios.js)
    // (axis: a Mass Driver's two tiles, east-west or north-south; an Orbital Lift's fall line, 0..7: LIFT_DIRS)
    const r = placeSite(p, type, i, j, undefined, undefined, BDEFS[type].lift ? liftDirOf(axis) : axis === 'ns' ? 'ns' : 'ew');
    if (r.ok) r.building.placedAt = S.time; // (when: it can be taken back for SITE_UNDO s, see undoSite)
    if (r.ok && BDEFS[type].door) brockDoorPair(p, r.building); // (across an extra large tunnel: two, js/blackrock.js)
    return { ok: r.ok, reason: r.reason, id: r.building ? r.building.id : 0 };
  },
  moveBuilding(p, id, i, j, axis) { const b = ownB(p, id); if (!b) return { ok: false, reason: 'That building is gone.' }; if (!wholeTile(i, j)) return { ok: false, reason: 'Outside the map.' }; const r = startMove(p, b, i, j, BDEFS[b.type].lift ? liftDirOf(axis) : axis === 'ns' || axis === 'ew' ? axis : undefined); return { ok: r.ok, reason: r.reason }; },
  link(p, kind, ai, aj, bi, bj) {
    const r = kind === 'viaduct' ? placeViaduct(p, ai, aj, bi, bj) : placeRopeway(p, ai, aj, bi, bj);
    if (r.ok) settlePlans(); // a Viaduct is paid from storage: what's there now goes in at once
    return { ok: r.ok, reason: r.reason };
  },
  /**
   * A plan made in Paths, all at once: take up roads, track and pipe; plan Ramps, Walls and Gates, roads, track and
   * pipe; then pay for what can be paid for now. Lists of tiles (walls: [tile, 'wall' | 'gate']). Counts come back.
   */
  paths(p, d) {
    d = d && typeof d === 'object' ? d : {};
    const L = (a) => (Array.isArray(a) ? a : []), out = { removed: 0, laid: 0, ramps: 0, walls: 0, gates: 0, rails: 0, railsUp: 0, pipes: 0, pipesUp: 0, why: '', wallWhy: '', rampWhy: '', railWhy: '' };
    for (const t of L(d.del)) if (S.road[t] || planBy(t, p)) { removeRoad(p, t % S.W, (t / S.W) | 0); out.removed++; }
    for (const t of L(d.railDel)) if (S.rail[t] || wayPlanBy('railPlan', t, p)) { takeUpRail(p, t); out.railsUp++; }
    const ramps = new Set(L(d.ramps)), xTiles = new Set(L(d.express).map((e) => (Array.isArray(e) ? e[0] : -1))), rampLater = [];
    settleHold++; // (the Ramps are paid at the end, with the track planned: one a Track Layer will build is left to it)
    try {
      for (const t of ramps) {
        const r = placeSite(p, 'ramp', t % S.W, (t / S.W) | 0, null, true);
        if (r.ok) out.ramps++;
        else if (xTiles.has(t) && /^Too far out/.test(r.reason)) rampLater.push(t); // (an Express lane's, out past reach: once its road is planned, RAMP_PLAN)
        else if (!out.rampWhy || r.reason === OPEN_WHY) out.rampWhy = r.reason;
      }
    } finally { settleHold--; }
    for (const w of L(d.walls)) {
      const [t, kind] = Array.isArray(w) ? w : [];
      if ((kind !== 'wall' && kind !== 'gate') || !(t >= 0 && t < S.W * mapRows())) continue;
      const r = placeSite(p, kind, t % S.W, (t / S.W) | 0);
      if (r.ok) { if (kind === 'gate') out.gates++; else out.walls++; } else if (!out.wallWhy || r.reason === OPEN_WHY) out.wallWhy = r.reason; // (the limit that stopped the rest, before one tile's own reason)
    }
    // (A tunnel tile out on no-one's land needs a planned or owned tile beside it (tunnelHead): one sketched from the
    // far end in is tried again once the rest of the sketch is planned.)
    const later = [], rock = (t) => S.terrain[t] === T_ROCK && S.owner[t] < 0;
    for (const t of L(d.add)) {
      if (S.road[t] || planBy(t, p) || ramps.has(t)) continue; // (a planned Ramp is the road there; another colony's plan is no road: both may plan a tile, PLAN_X)
      out.why = buildRoad(p, t % S.W, (t / S.W) | 0, true);
      if (out.why && rock(t)) { later.push(t); out.why = ''; continue; }
      if (out.why) break;
      out.laid++;
    }
    for (let go = true; go && later.length;) {
      go = false;
      for (let k = 0; k < later.length; k++) if (!buildRoad(p, later[k] % S.W, (later[k] / S.W) | 0, true)) { out.laid++; later.splice(k--, 1); go = true; }
    }
    if (later.length && !out.why) out.why = buildRoad(p, later[0] % S.W, (later[0] / S.W) | 0, true);
    if (rampLater.length) {
      settleHold++; RAMP_PLAN.by = p; RAMP_PLAN.any = false;
      try {
        for (const t of rampLater) { const r = placeSite(p, 'ramp', t % S.W, (t / S.W) | 0, null, true); if (r.ok) out.ramps++; else if (!out.rampWhy) out.rampWhy = r.reason; }
      } finally { RAMP_PLAN.by = -1; settleHold--; }
    }
    // Express lanes ([tile, direction 2-5]): a road of yours is turned one-way that way and marked for the Paver to
    // surface as a lane (a crossing with an ordinary road gets its overpass planned); a tile planned above (or planned
    // already) is noted (S.xdir) so it becomes a lane when Workers lay its base. Lanes never cross each other.
    out.lanes = 0;
    for (const e of L(d.express)) {
      const [t, v] = Array.isArray(e) ? e : [];
      if (!(t >= 0 && t < S.W * mapRows()) || !(v >= 2 && v <= 5)) continue;
      const i = t % S.W, j = (t / S.W) | 0;
      if (S.road[t]) {
        if ((!roadOwnedBy(p, t) && !roadClaimable(p, t)) || (S.paveMark[t] === 2 && S.road[t] >= 2 && (S.road[t] % 2) !== (v % 2))) continue;
        setRoadDir(i, j, v | 0);
        setPaveMark(p, i, j, true, 3);
        expressJoins(t);
        out.lanes++;
      } else if (S.plan[t] === p + 1 && !(S.xdir[t] && (S.xdir[t] % 2) !== (v % 2))) { S.xdir[t] = v | 0; out.lanes++; } // (nor across a lane only planned)
      else { // (a Ramp of yours planned for the lane where it climbs a cliff: the lane goes on up it when it's built, completeRamp)
        const b = S.bAt[t] ? getE(S.bAt[t]) : null;
        if (b && !b.dead && !b.built && b.owner === p && b.type === 'ramp') { b.xd = v | 0; out.lanes++; }
      }
    }
    const railLater = [];
    for (const t of L(d.rail)) { const w = queueRail(p, t, true); if (w && rock(t)) railLater.push(t); else if (w) { out.railWhy = out.railWhy || w; } else out.rails++; }
    for (let go = true; go && railLater.length;) { // (tunnel tiles sketched from the far end in: as roads' above)
      go = false;
      for (let k = 0; k < railLater.length; k++) if (!queueRail(p, railLater[k], true)) { out.rails++; railLater.splice(k--, 1); go = true; }
    }
    if (railLater.length) out.railWhy = out.railWhy || queueRail(p, railLater[0], true);
    for (const t of L(d.pipeDel)) if (S.pipe[t] === p + 1 || wayPlanBy('pipePlan', t, p)) { takeUpPipe(p, t); out.pipesUp++; }
    for (const t of L(d.pipe)) if (!queuePipe(p, t)) out.pipes++;
    // Clear ground: resource tiles marked for free Workers to clear (clearWhy), or their marks called off.
    out.cleared = 0; out.unclear = 0; out.clearWhy = '';
    for (const t of L(d.clearDel)) if (S.clr && S.clr[t] === p + 1) { setClr(t, -1); out.unclear++; }
    for (const t of L(d.clear).slice(0, CLEAR.most)) {
      if (S.clr && S.clr[t] === p + 1) continue;
      const w = clearWhy(p, t);
      if (w) { out.clearWhy = out.clearWhy || w; continue; }
      setClr(t, p);
      out.cleared++;
    }
    settlePlans(); // pay for what we can now, oldest plans first; the rest waits for the goods
    return out;
  },
  /**
   * A Terraform plan (Build → Terraform): tool one of TF_TOOLS, the tiles in the order dragged (Flatten: to level
   * `target`). Each that can be done becomes an Earthworks site for a Grader. What happened comes back (tfPlace).
   */
  terraform(p, tool, list, target) { return tfPlace(p, String(tool), Array.isArray(list) ? list.slice(0, TERRA.most) : [], target | 0); },
  /** Terraforming stage 4: open (on) or shut Sluice `id` ('' or why not: sluiceOrder). */
  sluice(p, id, on) { const b = getE(id | 0); return { why: sluiceOrder(p, b, !!on) }; },
  /** Terraforming stage 4: Sap Head `id`'s sap along `list` (tiles out from beside it), dug again from the start ('' or why not: sapPlan). */
  /** The Tunneler (TUNNEL): bore route `list` (tiles, the entrance first; or one tile of a tunnel to go on with; wide: an extra large one), or stop. */
  bore(p, uid, list, wide) { const u = ownU(p, uid, 'tunneler'); return { why: u ? orderBore(p, u, Array.isArray(list) ? list.slice(0, TUNNEL.most + 1).map((t) => t | 0) : [], wide ? 1 : 0) : 'That Tunneler is gone.' }; },
  /** Its Survey: hollow ground near where it stands (UG, js/caves.js). */
  survey(p, uid) { const u = ownU(p, uid, 'tunneler'); return { why: u ? ugSurveyOrder(p, u) : 'That Tunneler is gone.' }; },
  /** Its breaching charge (Blackrock): the last tiles of its dig blown open at once. */
  breach(p, uid) { const u = ownU(p, uid, 'tunneler'); return { why: u ? brockBreach(p, u) : 'That Tunneler is gone.' }; },
  /** A Warhead Hauler set off by hand (js/bombtruck.js). */
  detonate(p, uid) { return { why: btruckFire(p, ownU(p, uid, 'btruck')) }; },
  /** Dig down from a cave to the great cavern far under it (js/deep.js), or on with a dig begun before; boreStop stops it. */
  ucDig(p, uid) { const u = ownU(p, uid, 'tunneler'); return { why: u ? ucDigOrder(p, u.id) : 'That Tunneler is gone.' }; },
  /** All of p's drills down there stopped (on) or started again. */
  ucHush(p, on) { return { why: ucHushOrder(p, !!on) }; },
  /** Road from the foot of way down `id` up to p's own roads: { laid, why }. */
  ucRoad(p, id) { return ucRoadOrder(p, id | 0); },
  /** Everything of theirs down there mended, the drills first: { why, n, cost, left }. */
  ucMend(p) { return ucMendOrder(p); },
  /** Freight Truck `uid` (0: the nearest free one) goes for the Harrow's core `id` and brings it home: { why, u } (js/deep.js). */
  coreFetch(p, id, uid) { return coreFetch(p, id, uid || 0); },
  boreStop(p, uid) { const u = ownU(p, uid, 'tunneler'), H = u && S.hubs ? hubOfBot(u) : null; return H ? !hubOff(p, H.id) : !!u && boreStop(u); }, // (at work on a rail link: that is called off, or it would be sent straight back)
  /** Give tunnel `id` up: it collapses, portals too ('' or why not). */
  tunCancel(p, id) { return { why: tunCancel(p, id | 0) }; },
  /** Link `id` is paused (on: its Tunneler comes up, nothing new is begun) or goes on. */
  hubPause(p, id, on) { return { why: hubPause(p, id | 0, !!on) }; },
  /** Link by rail: the tunnel, stations, track and train between tiles `from` and `to`, one of them in a cave at least, as hubPlan (js/hubs.js) plans it. { why, fix, id }. */
  hubLink(p, from, to) { return hubLink(p, from | 0, to | 0); },
  /** Call off link `id` ('' or why not). */
  hubOff(p, id) { return { why: hubOff(p, id | 0) }; },
  /** The Tunneler drives back through the open tunnel of yours nearest it (within TUNNEL.backNear tiles), to stand by its other portal. */
  tunBack(p, uid) { const u = ownU(p, uid, 'tunneler'); return { why: u ? tunBackOrder(p, u) : 'That Tunneler is gone.' }; },
  /** Road or rail laid all through the tunnel whose portal is building `id` (its panel), paid now. */
  tunLay(p, id, kind) { const b = ownB(p, id); return { why: b && BDEFS[b.type].portal ? tunLayOrder(p, tunById(b.tun), kind === 'rail' ? 'rail' : 'road') : 'That portal is gone.' }; },
  /** The same for a tunnel by its own id (one dug as floor may have no portal: T.wk). */
  tunRun(p, id, kind) { return { why: tunLayOrder(p, tunById(id | 0), kind === 'rail' ? 'rail' : 'road') }; },
  sap(p, id, list) { const b = getE(id | 0); return { why: sapPlan(p, b, Array.isArray(list) ? list.slice(0, SAP.most + 1).map((t) => t | 0) : []) }; },
  /** The road crew limit: at most v Workers lay planned road at once (one of ROAD_CREWS; 0: no limit). */
  roadCrew(p, v) { if (ROAD_CREWS.includes(v)) S.players[p].roadCrew = v; },
  /** Mark a road for asphalt (or clear the mark); marking a rival's road outside its land takes it (roadClaimable). */
  paveMark(p, i, j, on) { if (inMap(i, j)) setPaveMark(p, i, j, !!on); },
  /** Turn a road's arrow: v 1 two-way, 2-5 one-way (east, south, west, north). */
  roadDir(p, i, j, v) { if (inMap(i, j) && S.road[tIdx(i, j)] && roadOwnedBy(p, tIdx(i, j)) && v >= 1 && v <= 5) setRoadDir(i, j, v | 0); }, // (an Express lane stays one-way: setRoadDir)
  /**
   * The junction tool, one tap: a light becomes a (planned) overpass, an overpass comes down, a planned overpass is
   * called off, and a plain junction gets a (planned) light. A light where an overpass can't go (a T-junction: only
   * three roads) comes down instead, and why comes back. What happened comes back for the banner.
   */
  /** A rail Signal on track tile (i, j) put up or taken down (Paths → Signals): { why, on } (why: '' if done). */
  railSignal(p, i, j) {
    if (!inMap(i | 0, j | 0)) return { why: 'Outside the map.' };
    const t = tIdx(i | 0, j | 0), why = toggleSignal(p, t);
    return { why, on: !!(S.sig && S.sig[t] !== undefined) };
  },
  junction(p, i, j) {
    if (!inMap(i, j)) return { what: 'none' };
    const t = tIdx(i, j), P = junPlanAt(t);
    if ((S.over[t] && S.over[t].owner !== p) || (S.lights[t] && S.lights[t].owner !== p) || (!S.over[t] && !S.lights[t] && S.road[t] && wayOwner(t) !== p)) return { what: 'notYours' };
    if (S.over[t]) { removeOverpass(t); markDirty(i, j); return { what: 'overDown' }; }
    if (P && P.kind === 'over') {
      cancelJunPlan(t);
      const lit = !!S.lights[t];
      if (lit) removeLight(t);
      return { what: 'overOff', lit };
    }
    if (S.lights[t] || P) {
      const why = placeOverpass(p, i, j);
      if (why) { const lit = !!S.lights[t]; if (lit) removeLight(t); cancelJunPlan(t); return { what: 'lightDown', why, lit }; }
      return { what: S.over[t] ? 'overUp' : 'overPlanned', lit: !!S.lights[t] };
    }
    const why = placeLight(p, i, j);
    if (why) return { what: 'error', why };
    return { what: S.lights[t] ? 'lightUp' : 'lightPlanned' };
  },

  /* ---------------------------------------------------------------- the army */
  /**
   * A right-click with robots selected (ids), on: a Ferry (ferry), a Repair Station (repair), an enemy robot (foe),
   * a building (b), an earthwork to shoot (i, j with ew) or open ground (i, j). A Tunneler in the selection drives there; the rest hunt, attack, station or
   * hold the ground. { kind, n, nr } comes back (or { why }). With spec.queue (Shift+right-click) the warbots add it
   * to their order queues instead (orderQueue): { kind: 'queue', step, n, nq, full, nr }.
   */
  command(p, ids, spec) {
    ids = [...new Set(ownIds(p, ids))];
    staffHand(p, ids);
    const units = ids.map(getE), tasks = units.map((u) => u.task);
    const wasIn = units.map((u) => { const g = u.inside ? getE(u.inside) : null; return g && !g.dead && BDEFS[g.type] && BDEFS[g.type].mil ? g.id : 0; });
    const assigned = (result) => {
      // Only groups whose units received a new task wait for Back to order.
      agManual(p, units.filter((u, k) => u.task !== tasks[k]));
      // (Army units that were inside a garrison and came out for it: the Supply Lines mission's "send a garrison out")
      const out = units.filter((u, k) => wasIn[k] && isArmy(u) && u.task !== tasks[k] && u.inside !== wasIn[k]).length;
      if (out && S.players[p] && S.players[p].stats) S.players[p].stats.garSent = (S.players[p].stats.garSent || 0) + out;
      return result;
    };
    let s = spec || {};
    if (s.i == null || s.j == null) s = { ...s, i: undefined, j: undefined }; // (half a tile is none: a null would count as 0, and stand as such in a ride's or a save's tile)
    // (A front's army, picked by F or its card (js/fronts.js), sent: the Standing Orders mission counts it.)
    if (s.front && units.some((u) => isArmy(u)) && S.players[p] && S.players[p].stats) S.players[p].stats.frontSent = (S.players[p].stats.frontSent || 0) + 1;
    // (Space: Gunships in the selection take the order as craft do, and a Dropship picked with robots lands them: spaceCommand.)
    // (Naval maps: Destroyers in the selection take the order as warships do: navalCommand.)
    if (navalOk()) { const nv = navalCommand(p, ids, s); if (nv) { const rest = ids.filter((id) => !isWarship(getE(id))); if (!rest.length) return assigned(nv); ids = rest; } }
    if (S.space || spaceMap() || S.ocean || S.stilt) { const sp = spaceCommand(p, ids, s); if (sp) { const rest = ids.filter((id) => !BOTS[getE(id).type].craft); if (!rest.length || sp.squad || sp.why) return assigned(sp); ids = rest; } }
    // Shift+right-click (s.queue): the army robots add it to their queues (orderQueue), any others take it as a plain
    // right-click. Anything a queue can't hold (an earthwork, a Ferry, a Troop Carrier...) is a plain right-click.
    const step = s.queue && !s.ew && !s.ferry && !s.carrier && !s.flag ? oqStep(p, s) : null;
    // (A callsign's special unit has no gun: at an enemy with no warbots along it would only drive up and be shot.)
    const mark = s.ferry || s.carrier ? null : s.b ? liveB(s.b) : s.foe ? liveU(s.foe) : null;
    if (mark && foes(mark.owner, p) && units.length && units.every((u) => BOTS[u.type].special)) return { why: `The ${BOTS[units[0].type].name} has no gun. Select it together with warbots to send it at an enemy.` };
    if (step) {
      const army = ids.map(getE).filter((u) => isArmy(u)), rest = ids.filter((id) => !isArmy(getE(id)));
      const q = orderQueue(p, army, step), r = rest.length ? ORDERS.command(p, rest, { ...s, queue: 0 }) : null;
      if (q.nq && S.players[p] && S.players[p].stats) S.players[p].stats.queued = (S.players[p].stats.queued || 0) + 1; // (Supply Lines' goal: a step queued after another)
      return assigned({ kind: 'queue', step: step[0], n: q.n, nq: q.nq, full: q.full, nr: (r && r.nr) || 0 });
    }
    for (const u of units) if (u) delete u.oq; // (a plain order: their queues are dropped)
    const out = { kind: '', n: 0, nr: 0 };
    // (Terraforming stage 4: `ew`, an Attack order on the earthwork on tile (i, j): they shoot it till it breaks: orderEwShoot)
    if (s.ew && !s.b && !s.foe && !s.ferry && Number.isInteger(s.i) && Number.isInteger(s.j) && inMap(s.i, s.j) && S.ewK && ewAt(tIdx(s.i, s.j))) {
      out.kind = 'ewshoot';
      out.n = orderEwShoot(p, ids, tIdx(s.i, s.j), out);
      return assigned(out);
    }
    // (Passenger Town: a building tapped, they go and stand beside it: at its sentry, they shoot it down)
    const ruin = !s.b && !s.foe && !s.ferry && S.town && inMap(s.i, s.j) ? townRuinAt(tIdx(s.i, s.j)) : null;
    // (The Dam: a dam tapped, they go and stand by it, the nearest spot within their reach of its face)
    const dam = !ruin && !s.b && !s.foe && !s.ferry && S.dam && inMap(s.i, s.j) ? damAt(tIdx(s.i, s.j)) : null;
    if (dam) {
      const u0 = getE(ids[0]);
      let bt = -1, bd = Infinity;
      if (u0) for (let j = dam.y0 - 4; j <= dam.y1 + 4; j++) for (let i = dam.x0 - 4; i <= dam.x1 + 4; i++) {
        if (!inMap(i, j)) continue;
        const t = tIdx(i, j);
        if (!walkable(t) || S.bAt[t] || damAt(t) || S.zone[t] !== botZone(u0) || damDist(dam, i + 0.5, j + 0.5) > DAM.reach - 0.6) continue;
        const d = dist2(i + 0.5, j + 0.5, u0.x, u0.y);
        if (d < bd) { bd = d; bt = t; }
      }
      if (bt >= 0) s = { ...s, i: bt % S.W, j: (bt / S.W) | 0 };
    }
    if (ruin) {
      const u0 = getE(ids[0]), st = townStands(ruin);
      if (u0 && st.length) { const t = st.reduce((a, c) => (dist2((c % S.W) + 0.5, ((c / S.W) | 0) + 0.5, u0.x, u0.y) < dist2((a % S.W) + 0.5, ((a / S.W) | 0) + 0.5, u0.x, u0.y) ? c : a)); s = { ...s, i: t % S.W, j: (t / S.W) | 0 }; }
    }
    if (s.carrier) { // (a right-click on your Troop Carrier: they climb aboard, and it waits for where to take them)
      const c = ownU(p, s.carrier, 'troop'); if (!c) return { why: 'That Troop Carrier is gone.' };
      const r = orderBoardCarrier(p, ids, c);
      return typeof r === 'string' ? { why: r } : assigned({ kind: 'carrier', n: r });
    }
    if (s.ferry) {
      const f = ownU(p, s.ferry, 'ferry'); if (!f) return { why: 'That Ferry is gone.' };
      const r = orderBoardFerry(p, ids, f);
      return typeof r === 'string' ? { why: r } : assigned({ kind: 'ferry', n: r });
    }
    const b = s.b ? liveB(s.b) : null;
    if (b && b.owner === p && BDEFS[b.type].mil && b.built) { const t = deploySpot(p, b.x, b.y); if (t >= 0) out.nr = orderPark(p, ids, t % S.W, (t / S.W) | 0); }
    else if (!b && inMap(s.i, s.j) && walkable(tIdx(s.i, s.j))) out.nr = orderPark(p, ids, s.i, s.j);
    if (b && b.owner === p && BDEFS[b.type].repair) {
      const r = orderRepair(p, ids, b);
      return typeof r === 'string' ? { why: r } : assigned({ kind: 'repair', n: r });
    }
    const foe = !b && s.foe ? liveU(s.foe) : null;
    if (foe && foes(foe.owner, p)) { out.kind = 'hunt'; out.n = orderHunt(p, ids, foe, out); }
    else if (b && foes(b.owner, p)) { out.kind = 'attack'; out.n = orderAttack(p, ids, b, out); }
    else if (b && b.owner === p && BDEFS[b.type].mil && b.built) { out.kind = 'station'; out.n = orderStation(p, ids, b, out); }
    else if (!b && inMap(s.i, s.j)) {
      if (!walkable(tIdx(s.i, s.j))) return { why: 'No route to that tile. Choose ground the selected units can reach.' };
      out.kind = 'move';
      out.n = orderMove(p, ids, s.i, s.j, out);
      if (out.n) farRide(p, units.filter((u, k) => u.task !== tasks[k] && u.task && u.task.type === 'hold' && isArmy(u)), s.i, s.j); // (far off: by train or Troop Carrier if that's quicker)
    }
    else out.kind = 'none';
    return assigned(out);
  },
  /**
   * Undo for a tap's order (the selection bar's Undo, under a finger): each robot goes back to what it was doing
   * before it, as noted then (orderSnapshot in ui.js): a list of [id, kind, a, b, post], kind 'in' (garrison a),
   * 'attack' (building a), 'hold' (the ground at a, b), 'stand' (holding tile a, b: orderStand) or 'free'; post is
   * where it was posted. How many went back.
   */
  undoCommand(p, list) {
    let n = 0;
    agManual(p, (Array.isArray(list) ? list : []).map((e) => ownU(p, Array.isArray(e) ? e[0] : 0)));
    for (const e of Array.isArray(list) ? list : []) {
      const [id, k, a, b, post] = Array.isArray(e) ? e : [], u = ownU(p, id), ids = [id];
      if (!u || !isArmy(u)) continue;
      delete u.oq;
      if (k === 'in') { const g = ownB(p, a); if (g) orderStation(p, ids, g); }
      else if (k === 'attack') { const t = liveB(a); if (t) orderAttack(p, ids, t); }
      else if (k === 'hold') orderMove(p, ids, a | 0, b | 0);
      else if (k === 'stand') { orderStand(p, [u]); if (u.task && u.task.type === 'stand') { u.task.i = a | 0; u.task.j = b | 0; } } // (it walks back to its tile)
      else if (!u.inside) { readyForOrder(u); u.task = null; } // it was standing free: free again (it finds itself a garrison)
      if (post && typeof post === 'object') u.post = { i: post.i | 0, j: post.j | 0 };
      else if (typeof post === 'number') u.post = post;
      else delete u.post;
      n++;
    }
    return n;
  },
  /* ---------------------------------------------------------------- spacecraft (space maps: js/sim.js, spaceCommand and the rest) */
  /** Shuttle uid tows drifting asteroid rid home to its pad. */
  tow(p, uid, rid) { const u = ownU(p, uid, 'craft'); return u ? orderTow(p, u, rid | 0) : 'That Shuttle is gone.'; },
  /** Dropship uid lands a squad at (i, j): robots `ids` (picked), or with none up to n of `kind` ('warbot' from the garrisons, 'worker' idle ones). */
  squad(p, uid, i, j, ids, kind, n) { const u = ownU(p, uid, 'craft'); if (!u) return 'That Dropship is gone.'; return orderSquad(p, u, i | 0, j | 0, Array.isArray(ids) ? ownIds(p, ids).slice(0, 12) : null, kind === 'worker' ? 'worker' : kind === 'warbot' ? 'warbot' : null, n | 0); },
  /** Gunships `ids`: 'attack' building tid, 'hunt' robot tid, 'hold' at (i, j), 'home' to their pads. */
  /** Capital ships `ids` (The Void Fleet): a Flagship 'move's to (i, j) or holds ('home'); Line Ships 'attack' building tid, 'hunt' robot or craft tid, 'hold' at (i, j), or escort their Flagship ('home'). How many took it. */
  capital(p, ids, kind, tid, i, j) { if (!['attack', 'hunt', 'hold', 'move', 'home'].includes(kind)) return 0; const t = tid ? getE(tid) : null; if ((kind === 'attack' || kind === 'hunt') && (!t || t.dead || !foes(t.owner, p))) return 0; if ((kind === 'move' || kind === 'hold') && !inMap(i | 0, j | 0)) return 0; return orderCapital(p, ownIds(p, ids), kind, tid | 0, (+i || 0) + 0.5, (+j || 0) + 0.5); },
  /** Flagship uid's deck: d more (or fewer) of `kind` (a Gunship or a Line Ship) on order. Its order now. */
  fyard(p, uid, kind, d) { const u = ownU(p, uid, 'flagship'); if (!u || !CAPITAL.flagship.yard.includes(kind) || botBanned(p, kind)) return -1; const n = clamp(((u.yard && u.yard[kind]) || 0) + (d | 0), 0, 99); u.yard = u.yard || {}; u.yard[kind] = n; if (!n) delete u.yard[kind]; if (!Object.keys(u.yard).length) delete u.yard; return n; },
  /** Gunships `ids` join Flagship fid's wing (fid 0: they leave it for a Launch Pad). How many took it. */
  wing(p, ids, fid) { return wingJoin(p, ownIds(p, Array.isArray(ids) ? ids : []), fid | 0); },
  gunships(p, ids, kind, tid, i, j) { if (!['attack', 'hunt', 'hold', 'home'].includes(kind)) return 0; const t = tid ? getE(tid) : null; if ((kind === 'attack' || kind === 'hunt') && (!t || t.dead || !foes(t.owner, p) || (S.ocean && torpWhy(t)))) return 0; staffHand(p, ids); return orderGunships(p, ownIds(p, ids), kind, tid | 0, (+i || 0) + 0.5, (+j || 0) + 0.5); },
  /** Shuttle uid flies a Drop Outpost kit out and lands it at (i, j) (space maps). */
  outpost(p, uid, i, j) { const u = ownU(p, uid, 'craft'); return u ? orderShuttleOutpost(p, u, i | 0, j | 0) : 'That Shuttle is gone.'; },
  /** Craft uid back to its pad (a job not yet under way called off). */
  craftHome(p, uid) { const u = ownU(p, uid, 'craft'); return !!u && recallCraft(u); },
  /** Submarines `ids` turn their engines off (`off`), or on again (The Gray Sound). How many did. */
  subQuiet(p, ids, off) { return S.ocean || S.stilt ? subQuiet(p, ownIds(p, Array.isArray(ids) ? ids : []), !!off) : 0; },
  /** Destroyers `ids`: 'move' to (i, j), 'hold', 'attack' enemy tid, 'escort' p's ship tid, 'patrol' to (i, j) and back, 'home' to a Port. How many took it. */
  navy(p, ids, kind, tid, i, j) { if (!['move', 'hold', 'attack', 'escort', 'patrol', 'home'].includes(kind)) return 0; staffHand(p, ids); return orderNavy(p, ownIds(p, Array.isArray(ids) ? ids : []), kind, tid | 0, i | 0, j | 0); },
  sail(p, fid, i, j) { const f = ownU(p, fid, 'ferry'); return f ? orderSail(p, f, i, j) : 'That Ferry is gone.'; },
  ferryBack(p, fid) { const f = ownU(p, fid, 'ferry'); if (f) ferryBack(f); },
  sailOut(p, fid) { const f = ownU(p, fid, 'ferry'); return f ? sailOut(p, f) : 'That Ferry is gone.'; },
  embark(p, fid) { const f = ownU(p, fid, 'ferry'); return f ? embarkWarbots(p, f, null) : 'That Ferry is gone.'; },
  disembark(p, fid) { const f = ownU(p, fid, 'ferry'); return f ? disembark(p, f) : 'That Ferry is gone.'; },
  foundPort(p, fid, i, j) { const f = ownU(p, fid, 'ferry'); return f ? orderFoundPort(p, f, i, j) : 'That Ferry is gone.'; },
  landing(p, fid, i, j, n) { const f = ownU(p, fid, 'ferry'); return f ? orderLanding(p, f, i, j, n | 0) : 'That Ferry is gone.'; },
  airdrop(p, uid, kind, i, j) { const u = ownU(p, uid, 'air'); if (!u || !(kind === 'outpost' || kind === 'mast' || ownKey(BOTS, kind))) return 'That plane is gone.'; if ((kind === 'mast') !== !!BOTS[u.type].airship) return BOTS[u.type].airship ? 'An Airship deploys a Mooring Mast.' : 'Pick one of your Cargo Planes.'; return orderAirdrop(p, u, kind, i | 0, j | 0, BOTS[u.type].seats); }, // (an Airship's: 'mast', a Mooring Mast, mastDropWhy)
  mastDropOff(p, uid) { const u = ownU(p, uid, 'airship'); return u ? mastDropOff(p, u) : 'That Airship is gone.'; },
  /** A Vulcan Bomber (uid) sent at a target: a building or a robot (tid); (ai, aj): a tile of the deck of the Viaduct tid is an end of. */
  strike(p, uid, tid, ai, aj) { const u = ownU(p, uid, 'bomber'), t = liveE(tid); return u && t ? orderStrike(p, u, t, ai, aj) : 'That target is gone.'; },
  /** A Vulcan Bomber (uid) sent to drop napalm on the ground at tile (i, j). '' or why not. */
  napalm(p, uid, i, j) { const u = ownU(p, uid, 'bomber'); return u ? orderNapalm(p, u, i, j) : 'That bomber is gone.'; },
  /** Scorch the earth: the Torches among `ids` each burn a patch of fertile soil at or round tile (i, j). { n, why } */
  scorch(p, ids, i, j) { agManual(p, ownIds(p, ids).map(getE)); return orderScorch(p, ownIds(p, ids), i, j); },
  tideburn(p, ids, i, j) { agManual(p, ownIds(p, ids).map(getE)); return orderTideBurn(p, ownIds(p, ids), i, j); }, // (Torches sent to burn the Bloom tide: BLOOM_TIDE)
  /** Under the Ice: Pikes and Mortar Pits `ids` shoot the ice over tile (i, j), or the ice wall there; Torches `ids` cut through the wall at it. { n, why } */
  reefShot(p, ids, i, j) { agManual(p, ownIds(p, Array.isArray(ids) ? ids : []).map(getE)); return S.reef ? reefShot(p, ownIds(p, Array.isArray(ids) ? ids : []), i | 0, j | 0) : { n: 0, why: 'There is no coral here.' }; },
  iceShot(p, ids, i, j) { return S.ice && Array.isArray(ids) ? iceShot(p, ids, i | 0, j | 0) : { n: 0, why: 'There is no ice here.' }; },
  iceCut(p, ids, i, j) { agManual(p, ownIds(p, ids).map(getE)); return S.ice ? iceCutOrder(p, ownIds(p, ids), i | 0, j | 0) : { n: 0, why: 'There is no ice here.' }; },
  /** The Giant Forest: Torches `ids` cut tree k, to fall the way `a` (64ths of a turn). { n, why } */
  treeCut(p, ids, k, a) { agManual(p, ownIds(p, ids).map(getE)); return S.forest ? woodCutOrder(p, ownIds(p, ids), k | 0, a | 0) : { n: 0, why: 'There are no giant trees here.' }; },
  treeBurn(p, ids, k) { agManual(p, ownIds(p, ids).map(getE)); return S.forest ? woodBurnOrder(p, ownIds(p, ids), k | 0) : { n: 0, why: 'There are no giant trees here.' }; }, // (Torches set tree k alight)
  trunkCut(p, ids, t) { agManual(p, ownIds(p, ids).map(getE)); return S.forest ? woodGapOrder(p, ownIds(p, ids), t | 0) : { n: 0, why: 'There are no giant trees here.' }; }, // (Torches cut through the fallen trunk on tile t)
  treeShoot(p, ids, k) { return S.forest && Array.isArray(ids) ? woodShoot(p, ids, k | 0) : { n: 0, why: 'There are no giant trees here.' }; }, // (Mortar Pits shoot tree k down)
  gemTurn(p, ids, k, a) { const l = Array.isArray(ids) ? ids : []; agManual(p, ownIds(p, l).map(getE).filter(isArmy)); return S.geode ? gemTurnOrder(p, l, k, a) : { n: 0, why: 'There are no big crystals here.' }; }, // (The Geode: a Worker or Warbot turns crystal k to point the way a)
  gemShoot(p, ids, c) { agManual(p, ownIds(p, ids).map(getE)); return S.geode ? gemShootOrder(p, Array.isArray(ids) ? ids : [], c) : { n: 0, why: 'There are no big crystals here.' }; }, // (robots with guns and Mortar Pits shoot crystal or heap c till it blows up)
  /** The Salt Mirror: the army robots `ids` go to (i, j) side by side; follow the enemy's trail on tile (i, j); shoot the crust on tile t till it breaks (Mortar Pits too). { n, why } */
  /** Stormhold (js/stormhold.js): build, raise or mend the deck on cell c, or put a sea wall on a side of it (job: STILT_JOB). '' or why not. */
  deck(p, c, job) { return S.stilt ? stiltBuild(p, c | 0, job | 0) : 'Decks are only for Stormhold.'; },
  takeCover(p) { return S.stilt ? stiltCover(p) : { n: 0, why: 'There are no waves here.' }; },
  deckLegs(p, ids, c) { return S.stilt ? stiltLegsOrder(p, Array.isArray(ids) ? ids : [], c | 0) : { n: 0, why: 'There are no decks here.' }; }, // (Destroyers and Mortar Pits shoot a deck's legs away)
  saltSpread(p, ids, i, j) { agManual(p, ownIds(p, ids).map(getE)); return S.salt ? saltSpreadOrder(p, ownIds(p, ids), i | 0, j | 0) : { n: 0, why: 'There is no salt crust here.' }; },
  saltFollow(p, ids, i, j) { agManual(p, ownIds(p, ids).map(getE)); return S.salt ? saltFollowOrder(p, ownIds(p, ids), i | 0, j | 0) : { n: 0, why: 'There are no trails here.' }; },
  saltBreak(p, ids, t) { agManual(p, ownIds(p, ids).map(getE)); return S.salt ? saltBreakOrder(p, Array.isArray(ids) ? ids : [], t | 0) : { n: 0, why: 'There is no salt crust here.' }; },
  trunkClear(p, t) { return S.forest ? woodClearOrder(p, t | 0) : { n: 0, why: 'There are no giant trees here.' }; }, // (a Worker clears the fallen trunk on tile t)
  park(p, ids, i, j) { return orderPark(p, ownIds(p, ids), i, j); },
  /**
   * Graders by hand (GRADER_HAND): spec { i, j } drive there and wait; { site } work that Earthworks or Ramp site;
   * { auto: 1 } back to the automatic pick. { n, kind, why }.
   */
  grader(p, ids, spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    return orderGrader(p, ownIds(p, ids), s.auto ? { auto: 1 } : s.site ? { site: s.site | 0 } : { i: s.i | 0, j: s.j | 0 });
  },
  /** The Command Base packs up and drives to (i, j), or if it's on the move already goes there instead (BASE_MOVE in js/sim.js). '' or why not. */
  baseMove(p, i, j) { return moveBase(p, i, j); },
  /** The Command Base packs up where it stands, and its truck waits for orders; drive the truck to (i, j) to wait there. '' or why not. */
  basePack(p) { return basePack(p); },
  baseDrive(p, i, j) { return driveBase(p, i, j); },
  /** Set the Command Base on the move up where its truck stands. '' or why not. */
  baseSet(p) { return baseSetHere(p); },
  crawl(p, uid, i, j) { const u = ownU(p, uid, 'crawler'); return u ? driveCrawler(u, i, j) : 'That Crawler is gone.'; },
  deploy(p, uid) { const u = ownU(p, uid, 'crawler'); return u ? deployCrawler(u) : 'That Crawler is gone.'; },
  yardAdd(p, id) { const b = ownB(p, id); return b ? orderYard(p, b) : 'That building is gone.'; },
  trainArmor(p, uid) { const u = ownU(p, uid, 'rail'); return u ? orderTrainArmor(p, u) : 'That train is gone.'; },
  trainStream(p, uid) { const u = ownU(p, uid, 'rail'); return u ? orderTrainStream(p, u) : 'That train is gone.'; }, // (the Streamliner: TRAIN_STREAM)
  trainLong(p, uid) { const u = ownU(p, uid, 'rail'); return u ? orderTrainLong(p, u) : 'That train is gone.'; }, // (the Long Train: TRAIN_LONG)
  /** Remove upgrade k ('armor', 'stream', 'long', 'troop', 'tank', 'layer') from Freight Train uid at the next Rail Station, part of its cost back (TRAIN_STRIP). */
  trainStrip(p, uid, k) { const u = ownU(p, uid, 'rail'); return u ? orderTrainStrip(p, u, String(k)) : 'That train is gone.'; },
  /**
   * An armored Freight Train with a Troop Car (uid) on an assault run to track tile (i, j), taking army robots `ids` (the
   * ones selected) aboard first at its home station (sim.js "Assault run"). '' or why not.
   */
  trainAssault(p, uid, i, j, ids) { const u = ownU(p, uid, 'rail'); return u ? orderAssault(p, u, i | 0, j | 0, ownIds(p, ids).slice(0, 64)) : 'That train is gone.'; },
  /** Call train uid's assault run off: it backs out to its station. '' or why not. */
  trainAssaultOff(p, uid) { const u = ownU(p, uid, 'rail'); return u ? assaultOff(p, u) : 'That train is gone.'; },
  trainCar(p, uid, k) { const u = ownU(p, uid, 'rail'); return u ? (CAR_KINDS.includes(k) ? orderTrainCar(p, u, k) : 'No such car.') : 'That train is gone.'; },
  /** A Track Layer's Lay track (on) or Stop laying (off) on Freight Train uid (orderLay, sim.js "Track Layer"): '' or why not. */
  /** A Track Layer's Deploy station: Freight Train uid puts up a Rail Station by tile (i, j) from what it carries (orderDeploy): '' or why not. */
  trainDeploy(p, uid, i, j) { const u = ownU(p, uid, 'rail'); return u ? orderDeploy(p, u, i, j) : 'That train is gone.'; },
  trainLay(p, uid, on) { const u = ownU(p, uid, 'rail'); return u ? orderLay(p, u, !!on) : 'That train is gone.'; }, // (a Troop Car or Tank Car: TRAIN_CARS)
  /**
   * One action on several of player p's Freight Trains at once (the Trains panel, Shift+U): `what` 'stream', 'long', 'armor',
   * 'car' (k 'troop' or 'tank') or 'strip' (k the upgrade to remove), each train by the same order its own panel gives
   * (trainStream, trainArmor, trainCar, trainStrip), so the same costs, paid train by train in the order given, and the
   * same refusals. { n: how many took it, why: [[train id, why not], ...] }.
   */
  trains(p, ids, what, k) {
    const out = { n: 0, why: [] }, f = { stream: 'trainStream', long: 'trainLong', armor: 'trainArmor', car: 'trainCar', strip: 'trainStrip', lay: 'trainLay' }[what];
    if (!f || !Array.isArray(ids)) return out;
    const seen = new Set();
    for (const id of ids.slice(0, 256)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const r = ORDERS[f](p, id, k);
      if (r) out.why.push([id, r]); else out.n++;
    }
    if (out.n) { const P = S.players[p]; P.stats.trainsAll = (P.stats.trainsAll || 0) + 1; } // (Iron Road's goal: an order from the Trains panel)
    return out;
  },
  /**
   * A command for player p's computer ally `to` (-1: every one on its team): `kind` one of ALLY_KINDS, with a spot
   * (i, j) for Attack here and Defend this area (and for Attack, `tid`, an enemy building or robot tapped there), or
   * the good for Ask for goods. Each ally carries it out or says why not (allyCommand, ai.js): { n } took it, `why`
   * the first refusal, (i, j) where it went.
   */
  allyCmd(p, to, kind, i, j, tid) {
    if (!human(p) || !S.players[p] || S.players[p].out || S.watch || !ALLY_KINDS.includes(kind)) return { n: 0, why: '' };
    const qs = allyCmdTargets(p, Number.isInteger(to) ? to : -1);
    if (!qs.length) return { n: 0, why: 'No computer ally on your team.' };
    let g = '';
    if (kind === 'goods') { g = i; if (!ALLY_GOODS.includes(g)) return { n: 0, why: 'Pick a good.' }; i = j = -1; tid = 0; }
    else if (kind === 'attack' || kind === 'defend') {
      const e = kind === 'attack' && Number.isInteger(tid) && tid ? liveE(tid) : null;
      if (e && e.owner >= 0 && foes(e.owner, p)) { tid = e.id; i = Math.floor(e.x); j = Math.floor(e.y); }
      else { tid = 0; if (!Number.isInteger(i) || !Number.isInteger(j) || !inMap(i, j)) return { n: 0, why: 'Tap a spot on the map.' }; }
    } else { i = j = -1; tid = 0; }
    let n = 0, why = '';
    for (const q of qs) { const r = allyCommand(q, p, kind, i, j, tid, g); if (r) why = why || r; else n++; }
    return { n, why, i, j };
  },
  sendAttack(p, tid, n, all) { const t = liveB(tid); return t && foes(t.owner, p) ? sendAttack(p, t, n | 0, !!all) : 0; },
  fireMissile(p, tid) { const t = liveB(tid); return t && foes(t.owner, p) ? fireMissile(p, t) : false; },
  missileAt(p, sid, i, j) { const s = ownB(p, sid); return s && BDEFS[s.type].missile ? fireMissileAt(s, i, j) : false; },
  /** Aim Lance of Corvane `id` through tile (i, j): it starts charging (or, charging, turns to the new aim). '' or why not. */
  lanceAim(p, id, i, j) { const b = ownB(p, id); return b && BDEFS[b.type].lance ? setLanceAim(b, i | 0, j | 0) : 'That Lance is gone.'; },
  /** Call Orbital Lift `id`'s climber down with `load` (a key of LIFT.drops). '' or why not. */
  liftCall(p, id, load) { const b = ownB(p, id); return b && BDEFS[b.type].lift ? liftCall(b, String(load)) : 'That Orbital Lift is gone.'; },
  /** Send good g up from Orbital Lift `id` (on), or stop sending it. '' or why not. */
  liftSend(p, id, g, on) { const b = ownB(p, id); return b && BDEFS[b.type].lift ? setLiftSend(b, String(g), !!on) : 'That Orbital Lift is gone.'; },
  /** The reserve of good g Orbital Lift `id` leaves at home, d more (or less). */
  liftReserve(p, id, g, d) { const b = ownB(p, id); if (b && BDEFS[b.type].lift) setLiftReserve(b, String(g), +d || 0); },
  /** Turn Orbital Lift site `id`'s fall line to direction d (0..7), while it's still a site. '' or why not. */
  liftDir(p, id, d) { const b = ownB(p, id); return b && BDEFS[b.type].lift ? setLiftDir(b, liftDirOf(d)) : 'That Orbital Lift is gone.'; },
  /** Lance `id`'s Use Reactor switch: with a Reactor and Generators both in reach, charge on the Reactor (faster, Uranium a shot). */
  lanceReactor(p, id, on) { const b = ownB(p, id); if (b && BDEFS[b.type].lance) b.lUseR = !!on; },
  /** Begin Great Uplink `id`'s transmission (the Great Uplink win: 8 minutes held makes contact). '' or why not. */
  gupBegin(p, id) { const b = ownB(p, id); return b && BDEFS[b.type].gup ? gupBegin(b) : 'That Great Uplink is gone.'; },
  /** Stand down Great Uplink `id`'s transmission: its progress is lost. '' or why not. */
  gupStop(p, id) { const b = ownB(p, id); return b && BDEFS[b.type].gup ? gupStop(b) : 'That Great Uplink is gone.'; },
  /** The Mandate Array (MANDATE): lock onto colony t's command channel; stand down (a lock is lost, a held colony let go). */
  mandateAim(p, id, t) { const b = ownB(p, id); return b && BDEFS[b.type].mandate && Number.isInteger(t) ? mandateAim(b, t) : 'That Mandate Array is gone.'; },
  mandateStop(p, id) { const b = ownB(p, id); return b && BDEFS[b.type].mandate ? mandateStop(b) : 'That Mandate Array is gone.'; },
  /** Aim Sundering Ray `id`'s blow `mode` ('deep': Strike the Deep, 'quake') at tile (i, j): it winds up (or, winding up, turns to it). '' or why not. */
  sunderAim(p, id, i, j, mode) { const b = ownB(p, id); return b && BDEFS[b.type].sunder ? setSunderAim(b, i | 0, j | 0, mode === 'deep' ? 'deep' : 'quake') : 'That Sundering Ray is gone.'; },
  /** Sundering Ray `id`'s Use Reactor switch (as the Lance's). */
  sunderReactor(p, id, on) { const b = ownB(p, id); if (b && BDEFS[b.type].sunder) b.sUseR = !!on; },
  /** Call off Sundering Ray `id`'s wind-up (the blow is lost). */
  sunderStop(p, id) { const b = ownB(p, id); if (b && BDEFS[b.type].sunder && b.sOn) { sunderStop(b); b.sAim = null; } },
  /** Set Atmosphere Engine `id`'s Storm Front down centred on tile (i, j) (from Rain; not near its own circle nor in another Engine's). '' or why not. */
  atmosStorm(p, id, i, j) { const b = ownB(p, id); return b && BDEFS[b.type].atmos ? setAtmosStorm(b, i, j) : 'That Atmosphere Engine is gone.'; },
  /** Call Atmosphere Engine `id`'s Storm Front off. */
  atmosStormOff(p, id) { const b = ownB(p, id); if (b && BDEFS[b.type].atmos) atmosStormOff(b); },
  /** Terraforming stage 5: aim Leveller `id` at the hill under tile t (setLevelAim). '' or why not. */
  levelAim(p, id, t) { const b = ownB(p, id); return b && BDEFS[b.type].lvl ? setLevelAim(b, Number.isInteger(t) ? t : -1) : 'That Leveler is gone.'; },
  /** Terraforming stage 5: Leveller `id` raises a ridge along `line` (tile indices, each beside the last: setLevelRidge). '' or why not. */
  levelRidge(p, id, line) { const b = ownB(p, id); return b && BDEFS[b.type].lvl ? setLevelRidge(b, Array.isArray(line) && line.length <= LVL.ridgeMost ? line.slice() : line) : 'That Leveler is gone.'; },
  /** Call Leveller `id` off its hill or its ridge. */
  levelStop(p, id) { const b = ownB(p, id); if (b && BDEFS[b.type].lvl) levelStop(b); },
  /** Call off Lance `id`'s charge (the charge is lost). */
  lanceStop(p, id) { const b = ownB(p, id); if (b && BDEFS[b.type].lance && b.lOn) { lanceStop(b); b.lAim = null; } },
  nukeAt(p, sid, i, j) { const s = ownB(p, sid); return s && BDEFS[s.type].nukeSilo ? fireNukeAt(s, i, j) : false; },
  /** `want` warbots (-1: every spare one) out of garrisons to hold the ground round (i, j): { sent, rally } (the flag's id). */
  rally(p, i, j, want) {
    if (!inMap(i, j)) return { sent: 0, rally: 0 };
    const n = armyN(want, rallyAvailable(p, i, j));
    const r = n > 0 ? sendToRally(p, i, j, n) : { sent: 0 };
    return { sent: r.sent || 0, rally: r.rally ? r.rally.id : 0 };
  },
  /** `want` warbots after enemy robot eid. */
  hunt(p, eid, want) {
    const e = liveU(eid); if (!e || !foes(e.owner, p)) return { sent: 0, rally: 0 };
    const n = armyN(want, rallyAvailable(p, Math.floor(e.x), Math.floor(e.y)));
    const r = n > 0 ? sendHunt(p, e, n) : { sent: 0 };
    return { sent: r.sent || 0, rally: r.rally ? r.rally.id : 0 };
  },
  /**
   * `want` warbots against enemy building tid, from garrisons in reach of it; if none are, to a rally flag beside it
   * (they attack what stands there). How many went.
   */
  assault(p, tid, want) {
    const b = liveB(tid); if (!b || !foes(b.owner, p) || b.owner < 0) return 0;
    let n = armyN(want, attackAvailable(p, b)), sent = n > 0 ? sendAttack(p, b, n) : 0;
    if (!sent) {
      for (const [di, dj] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const ii = b.x + di, jj = b.y + dj;
        if (!inMap(ii, jj) || !walkable(tIdx(ii, jj)) || S.bAt[tIdx(ii, jj)]) continue;
        n = armyN(want, rallyAvailable(p, ii, jj));
        if (n > 0) { const res = sendToRally(p, ii, jj, n); sent = res.sent; if (sent) res.rally.target = b.id; } // (it comes down with the target: followRallies)
        break;
      }
    }
    return sent || 0;
  },
  recallRally(p, rid) { const r = rallyById(rid); return r && r.owner === p ? recallRally(rid) : 0; },
  recallAll(p) { return recallAll(p); },
  /** Hold (Shift+H, or Hold on the selection bar): these army robots of player p stay on the tile they stand on and fire at what comes in reach (orderStand). How many. */
  stand(p, ids) {
    const us = (Array.isArray(ids) ? ids : []).slice(0, 400).map((id) => ownU(p, id)).filter((u) => u && isArmy(u) && !u.inside);
    agManual(p, us);
    for (const u of us) delete u.oq;
    return orderStand(p, us);
  },
  /** Call back just these warbots of player p (C with them selected): home to their posts, marching; how many went. */
  recallBots(p, ids) {
    const us = (Array.isArray(ids) ? ids : []).slice(0, 400).map((id) => ownU(p, id)).filter((u) => u && isArmy(u));
    agManual(p, us);
    return recallBots(p, us);
  },
  /** Robots (a list of ids, or one) sent to the nearest Bot Foundry to be recycled: how many went, or why none could. */
  recycle(p, ids) { const us = ownIds(p, Array.isArray(ids) ? ids : [ids]); for (const id of us) { const u = getE(id); delete u.grp; delete u.grpOut; delete u.grpNew; delete u.grpGo; } return orderRecycle(p, us); },
  /** Robot `id` kept after all: its trip to be recycled is called off. True if it was on one. */
  unrecycle(p, id) { const u = ownU(p, id); if (!u || !recycling(u)) return false; stopRecycle(u); return true; },
  /** The Workers beyond what the colony needs (see workersWanted, spareBots) sent to be recycled: how many went. */
  recycleSpare(p) { return recycleSpare(p, 'worker', workersWanted(p)); },
  /** Call back the warbots of player p attacking building tid. */
  callBack(p, tid) {
    let n = 0;
    for (const u of S.bots) if (!u.dead && u.owner === p && isArmy(u) && u.task && u.task.type === 'attack' && u.task.target === tid) { u.task = null; u.path = null; n++; }
    return n;
  },
  /**
   * Take back construction site `id` (Undo after placing it, or Ctrl+Z): only a site of yours placed with `place` no
   * more than SITE_UNDO s ago and not finished yet. Everything paid or delivered for it comes back (see undoSite):
   * { back: {good: n}, type } (or { why }).
   */
  /** Passenger Town: order building `id` stripped for salvage (on), or call it off. '' or why not. */
  townStrip(p, id, on) { return S.town && !isWild(p) ? townStrip(p, id | 0, !!on) : 'No town here.'; },
  /** The Dam: order dam k (its index) wrecked or shored up (what: 'wreck' or 'mend'), or call it off. '' or why not. */
  damOrder(p, k, what, on) { return S.dam && !isWild(p) ? damOrder(p, k | 0, String(what), !!on) : 'No dam here.'; },
  /** Demolish it: player p's robots shoot enemy megastructure `id` on past 0 until it's destroyed (on), or hold it to seize it (off). '' or why not. */
  megaWreck(p, id, on) { const b = liveB(id); return b && !isWild(p) ? megaWreckOrder(p, b, !!on) : 'That megastructure is gone.'; },
  undoSite(p, id) {
    const b = ownB(p, id);
    if (!b) return { why: 'That site is gone.' };
    if (b.built) return { why: `The ${BDEFS[b.type].name} is finished already: Dismantle it from its panel instead.` };
    if (typeof b.placedAt !== 'number' || b.moveFrom || S.time - b.placedAt > SITE_UNDO) return { why: `Too late to take the ${BDEFS[b.type].name} back: Dismantle it from its panel instead.` };
    return { back: undoSite(b), type: b.type };
  },
  /** The Boosts menu's Terrain painter (js/painter.js): tool `tool` (PAINT.tools) on tiles `list` at once. { n, why }. */
  paint(p, tool, list) { return paintTerrain(String(tool), Array.isArray(list) ? list : []); },
  /* ---------------------------------------------------------------- trade routes (a Trade Terminal's panel) */
  /** Set Trade Terminal `id`'s standing route: send `give`, bring back `get` (give null: stop it). '' or why not. */
  tradeRoute(p, id, give, get) { const b = ownB(p, id); if (!b || !BDEFS[b.type].terminal) return 'That Trade Terminal is gone.'; return setTradeRoute(b, give ? String(give) : null, get ? String(get) : null); },
  /** Escort on or off at Trade Terminal `id`: two warbots ride along with each convoy. */
  /** A co-op scenario with sending (Argos landing): a lot of good g from p's Command Base to its partner's. '' or why not. */
  scenSend(p, g) { return typeof scenSendGoods === 'function' && S.scen ? scenSendGoods(p, String(g)) : 'You can\'t send goods to your partner in this game.'; }, // (js/scenarios.js)
  /** A co-op scenario with a dig (Pathfinder salvage): p's Graders to the next dig site. '' or why not. */
  scenDig(p) { return typeof scenDigSend === 'function' && S.scen ? scenDigSend(p) : 'There is nothing to dig in this game.'; }, // (js/scenarios.js)
  scenReserve(p, kind) { return typeof scenCallReserve === 'function' && S.scen ? scenCallReserve(p, String(kind)) : 'No reserve in this game.'; }, // (a co-op scenario's shared reserve: js/scenarios.js)
  tradeEscort(p, id, on) { const b = ownB(p, id); if (b && BDEFS[b.type].terminal) b.escort = !!on; },
  /* ---------------------------------------------------------------- Vulcan Bombers */
  /** Call off bomber `uid`'s strike while it's still on the ground (waiting for Ammo or Fuel, say). '' or why not. */
  strikeCancel(p, uid) { const u = ownU(p, uid, 'bomber'); return u ? cancelStrike(p, u) : 'That bomber is gone.'; },
  /** Put Airship `uid` on the line Mooring Mast `mid` is on (mid 0: on no line). '' or why not. */
  /* ---------------------------------------------------------------- Army Groups (sim.js: agNew and the rest) */
  /** A new Army Group of units `ids` (the selection's, or none): its id, or why not. */
  agNew(p, ids) { if (!human(p)) return 'Only a person\'s colony has Army Groups.'; return agNew(p, ownIds(p, Array.isArray(ids) ? ids : [])); },
  /** Units `ids` into group gid (out of any other); its target size grows to fit them. How many. */
  agAdd(p, gid, ids) {
    const g = agById(gid); if (!g || g.owner !== p) return 0;
    const us = agOrderable(p, ownIds(p, Array.isArray(ids) ? ids : [])); // (army units and Gunships)
    const was = agMembers(g).length + us.filter((u) => u.grp !== g.id).length;
    if (was > g.size) g.size = Math.min(AGROUP.maxSize, was);
    agTake(g, us.filter((u) => u.grp !== g.id));
    return us.length;
  },
  /** Units `ids` out of their groups, back to the Reserve. How many. */
  agLeave(p, ids) {
    let n = 0;
    for (const u of agOrderable(p, ownIds(p, Array.isArray(ids) ? ids : []))) {
      if (!u.grp) { if (u.grpOut) { delete u.grpOut; n++; } continue; }
      const g = agById(u.grp);
      delete u.grp; delete u.grpNew; delete u.grpGo; n++;
      if (g && agGunOff(u, g.flag)) continue;
      if (g && u.task && u.task.type === 'hold' && u.task.rally === g.flag) callBack(u);
    }
    return n;
  },
  /** Rename group gid ('' back to its badge's name). Its name. */
  agName(p, gid, name) { const g = agById(gid); if (!g || g.owner !== p) return ''; g.name = agCleanName(name) || agOrdinal(g.n); return g.name; },
  /** Group gid's target size, set to v (1 to AGROUP.maxSize). */
  agSize(p, gid, v) { const g = agById(gid); if (g && g.owner === p) g.size = clamp(v | 0, 1, AGROUP.maxSize); },
  /** Group gid a place up (-1) or down (1) in the order reinforcements fill them. */
  agPrio(p, gid, d) { const g = agById(gid); return !!g && g.owner === p && agMove(g, +d); },
  /** Group gid's home: building bid (an Outpost, Keep, Barracks or Command Base of p's) or, with none, the tile (i, j). '' or why not. */
  agHome(p, gid, bid, i, j) {
    const g = agById(gid); if (!g || g.owner !== p) return 'That group is gone.';
    if (bid) {
      const b = ownB(p, bid);
      if (!b || !b.built || !(b.type === 'outpost' || b.type === 'keep' || b.type === 'barracks' || b.type === 'lander')) return 'Pick one of your finished Outposts, Keeps or Barracks, your Command Base, or open ground.';
      g.home = { b: b.id };
    } else {
      if (!inMap(i | 0, j | 0) || !walkable(tIdx(i | 0, j | 0)) || S.bAt[tIdx(i | 0, j | 0)]) return 'Pick open ground your units can walk to.';
      g.home = { x: i | 0, y: j | 0 };
    }
    return '';
  },
  /** Group gid's standing order: k (hold, defend, patrol, attack, follow, raid), its points [[i, j]...], Defend area's or the Raid's radius r, the group fg to follow, a Raid's rep (1 again and again, 0 once). '' or why not. */
  agOrder(p, gid, k, pts, r, fg, rep) { const g = agById(gid); if (!g || g.owner !== p) return 'That group is gone.'; return agSetOrder(g, String(k), pts, r | 0, fg | 0, rep === 0 ? 0 : 1); },
  /**
   * A commander (sim.js "Commanders") for p's units `ids`: put on group gid (they join it), or on a new group of them (gid
   * 0). goal 'push' (pts: [the spot], tb: the building to take or 0), 'line' (hold the line drawn: pts, 2 to 5 tiles), 'adv' (push to
   * the line drawn, then hold it: pts, 2 to 5 tiles), 'front'
   * (defend the front at that place on the border: pts: [the place]), 'fall' (fall back to the line drawn, then hold it: pts, 2 to 5 tiles), 'escort' (guard the road or track along pts, 1 to 5 tiles) or 'harass' (tb: any
   * building of the colony to raid, or pts: [the middle of the ground to raid], tb 0), st its style (0
   * Careful, 1 Balanced, 2 Bold; -1 as it is). path: the way drawn for a push, 1 to CMD.drawn.most tiles from the army to the target
   * (left out: the commander picks its own). The group's id, or why not.
   */
  cmdSet(p, gid, ids, goal, pts, tb, st, path) {
    if (!human(p)) return 'Only a person\'s colony has commanders.';
    let g = gid ? agById(gid) : null;
    if (gid && (!g || g.owner !== p)) return 'That group is gone.';
    const us = agOrderable(p, ownIds(p, Array.isArray(ids) ? ids : [])), made = !g;
    if (!g) { if (!us.length) return 'There are no army robots to command.'; const id = agNew(p, us.map((u) => u.id)); if (typeof id !== 'number') return id; g = agById(id); }
    const why = cmdSet(g, String(goal), pts, tb | 0, st | 0, path);
    if (why) { if (made) agDisband(g); return why; }
    if (!made && us.length) agTake(g, us.filter((u) => u.grp !== g.id));
    cmdShowWay(g);
    return g.id;
  },
  /** Yes to request `id` of group gid's commander (cmdAsk): the robots that can be spared join it. How many (0: none can now; -1: that request no longer stands). */
  cmdSend(p, gid, id) { const g = agById(gid); return !g || g.owner !== p || !cmdOn(g) ? -1 : cmdAnswer(g, id | 0, true); },
  /** Ignore request `id` of group gid's commander: it is quiet about that need for a while (CMD.ask.ignore). */
  cmdIgnore(p, gid, id) { const g = agById(gid); return !!g && g.owner === p && cmdOn(g) && cmdAnswer(g, id | 0, false) === 0; },
  /** The style of group gid's commander: 0 Careful, 1 Balanced, 2 Bold. */
  cmdStyle(p, gid, st) { const g = agById(gid); if (!g || g.owner !== p || !cmdOn(g) || !CMD_STYLES[st]) return false; g.ord.st = st; g.ord.lookT = 0; return true; },
  /** The share (%) of the new army robots group gid's commander gets, in tens: what the other commanders leave at most. What it is now. */
  cmdShare(p, gid, v) { const g = agById(gid); if (!g || g.owner !== p || !cmdOn(g)) return 0; g.ord.sh = clamp(Math.round((+v || 0) / 10) * 10, 0, 100 - cmdShares(p, g)); return g.ord.sh; },
  /** Dismiss group gid's commander: an ordinary group again, holding where its home is. */
  cmdDismiss(p, gid) { const g = agById(gid); return !!g && g.owner === p && cmdOn(g) && !agSetOrder(g, 'hold', []); },
  /** Group gid's behaviours: ret (Retreat when weak: 0, 25 or 50 % health), rel (Reload rotation: 0 or 1), st (Stance: 'agg', 'def' or 'hold'); null leaves one as it is. The behaviours. */
  agBeh(p, gid, ret, rel, st) { const g = agById(gid); if (!g || g.owner !== p) return null; return agSetBeh(g, ret == null ? null : ret | 0, rel == null ? null : rel | 0, st == null ? null : String(st)); },
  /** Army Group gid's "Ride carriers": on (the default), its long marches ride Troop Carriers when that's quicker; off, it always walks. */
  agRide(p, gid, on) { const g = agById(gid); if (!g || g.owner !== p) return false; if (on) delete g.walk; else { g.walk = 1; for (const R of (S.rides || []).slice()) if (R.g === g.id && R.ph === 'meet') rideEnd(R); for (const R of (S.trides || []).slice()) if (R.g === g.id && R.ph === 'meet') trideEnd(R); } return true; },
  /** Troop Carrier cid drives to (i, j), off any ride of its own: it lets its riders out there (short of danger); empty, it waits there. '' or why not. */
  tcDrive(p, cid, i, j) { const c = ownU(p, cid, 'troop'); return c ? orderDrive(p, c, i | 0, j | 0) : 'That Troop Carrier is gone.'; },
  /** Troop Carrier cid takes your Workers near it aboard (TROOP.reach), to drive them somewhere by hand. How many, or why not. */
  tcWorkers(p, cid) { const c = ownU(p, cid, 'troop'); return c ? orderCarrierWorkers(p, c) : 'That Troop Carrier is gone.'; },
  /** Troop Carrier cid takes warbots from its Barracks aboard (else those near it), as many as fit. How many, or why not. */
  tcArmy(p, cid) { const c = ownU(p, cid, 'troop'); return c ? orderCarrierArmy(p, c) : 'That Troop Carrier is gone.'; },
  /** Troop Carrier cid lets everyone aboard out where it is, and goes home. '' or why not. */
  tcOut(p, cid) { const c = ownU(p, cid, 'troop'); return c ? orderCarrierOut(p, c) : 'That Troop Carrier is gone.'; },
  /** Troop Carrier cid goes home to its Barracks, with anyone aboard (an Army Group's get out where it is and walk on). '' or why not. */
  tcHome(p, cid) { const c = ownU(p, cid, 'troop'); return c ? orderCarrierHome(p, c) : 'That Troop Carrier is gone.'; },
  /** Group gid takes all of p's new army robots (and Gunships from the pads): on (1; one group at a time, the others' goes off), or off (0). */
  agReinf(p, gid, on) { const g = agById(gid); if (!g || g.owner !== p) return false; for (const q of agList(p)) delete q.reinf; if (on) g.reinf = 1; return true; },
  /** A Raid's Repeat (1) or Once (0), the raid going on as it is. */
  agRaidRep(p, gid, rep) { const g = agById(gid); if (!g || g.owner !== p || g.ord.k !== 'raid') return false; g.ord.rep = rep ? 1 : 0; if (rep) delete g.ord.done; return true; },
  /** Back to order: group gid's standing order goes on, its units back on it. */
  agResume(p, gid) { const g = agById(gid); if (g && g.owner === p) agResume(g); },
  /** Disband group gid: its units go back to the Reserve. */
  agDisband(p, gid) { const g = agById(gid); if (!g || g.owner !== p) return false; agDisband(g); return true; },
  shipLine(p, uid, mid) { const u = ownU(p, uid, 'airship'); if (!u) return 'That Airship is gone.'; const b = mid ? ownB(p, mid) : null; if (mid && !b) return 'That Mooring Mast is gone.'; return setShipLine(p, u, b); },
  /** Orbital platforms: raise (up 1) or lower (0) drawbridge k, ordered by a colony that holds one of its control boxes. '' or why not. */
  bridgeSet(p, k, up) { return orbSet(p, k, !!up); },
  /** A Vulcan Bomber (uid) sent to tear up the enemy road or track at tile (i, j). '' or why not. */
  bombRoad(p, uid, i, j) { const u = ownU(p, uid, 'bomber'); return u ? orderRoadBomb(p, u, i, j) : 'That bomber is gone.'; },
  /** The Missile (m), Air (a) and Sea (s) commanders: one thing of commander k set (staffSet, js/sim.js STAFF). */
  staff(p, k, what, v) { return human(p) && staffSet(p, k, what, v | 0); },
  /** The Sea commander's job, and where (a job with a place). '' or why not. */
  staffSea(p, goal, i, j) { return human(p) ? staffSeaSet(p, goal, i ?? -1, j ?? -1) : 'No.'; },
  /** The Missile commander's question about a nuclear launch answered: launch, or not now. '' or why not. */
  staffNuke(p, yes) { return human(p) ? staffNuke(p, !!yes) : 'No.'; },
  /** The Theater commander: p's armies gids, Missiles, bombers and ships all at enemy building bid and its base, as hard as st (0 Careful, 1 Balanced, 2 Bold). '' or why not. */
  theater(p, bid, st, gids, add) { return human(p) ? staffWarStart(p, bid | 0, st | 0, Array.isArray(gids) ? gids : [], !!add) : 'No.'; },
  /** Group gid's robots that stepped out for an order of yours are sent back to it (agCallIn). How many. */
  agBack(p, gid) { const g = agById(gid); return g && g.owner === p ? agCallIn(g) : 0; },
  /** The color of all your Work Lights (Blackrock, LAMP_COLORS): only for show too. */
  lampColor(p, k) { if (!human(p) || !S.brock || !ownKey(LAMP_COLORS, k)) return false; S.players[p].lamp = k; return true; },
};

/* ------------------------------------------------------------------ what an order may hold
 * An order comes from another player's page, and in a public game that is a stranger's: it can hold anything at all. So
 * before one is carried out (applyOrder) it is held against its line in ORDER_ARGS, and one that doesn't fit does nothing,
 * the same on every page. That it is his to give (his building, his robot) and possible now, the order itself looks.
 * A line has a word for each argument, `?` behind it where it may be left out (null: a message knows no undefined):
 *   id    a building's, robot's or group's number, 0 for none       ids    a list of them
 *   n     a whole number: a tile's i or j, how many, up or down     tiles  a list of tile numbers
 *   on    yes or no (or 1 or 0)                                     pts    a list of spots [i, j]
 *   text  a short text                                              a|b|c  one of these words
 *   TECHS, REFITS...: one of that table (ORDER_TABLES)               the rest: ORDER_KINDS
 * A new order needs its line here, and its honest arguments in tools/orders-fuzz-test.js.
 */
const wholeN = (v) => Number.isInteger(v) && Math.abs(v) <= 1e9;
const ORDER_IDS = 400, ORDER_TILES = 3000; // (most in one order: three times the robots anyone can have, and more road than anyone draws before pressing Build)
const listOf = (v, most, ok) => Array.isArray(v) && v.length <= most && v.every((e) => ok(e));
const maybe = (v, ok) => v === null || v === undefined || ok(v);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** (the kinds a person's Bot Foundry builds: ships, trains and aircraft come from their own yards) */
const foundryKind = (k) => FOUNDRY_ORDER.includes(k) && !BOTS[k].sea && !BOTS[k].rail && !BOTS[k].air;
const ORDER_KINDS = {
  id: (v) => wholeN(v) && v >= 0,
  n: wholeN,
  on: (v) => v === true || v === false || v === 0 || v === 1,
  text: (v) => typeof v === 'string' && v.length <= 200,
  ids: (v) => listOf(v, ORDER_IDS, ORDER_KINDS.id),
  tiles: (v) => listOf(v, ORDER_TILES, wholeN),
  pts: (v) => listOf(v, CMD.drawn.most, (q) => Array.isArray(q) && q.length === 2 && q.every(wholeN)),
  idOrIds: (v) => ORDER_KINDS.id(v) || ORDER_KINDS.ids(v),
  // what the build menu places (a Wall, Gate or Ramp is drawn in Paths, but goes down the same; a Sap Head: older games')
  building: (v) => BUILD_MENU.includes(v) || ['wall', 'gate', 'ramp', 'saphead'].includes(v),
  axis: (v) => v === 'ns' || v === 'ew' || (wholeN(v) && v >= 0 && v < 8), // (a Mass Driver's two tiles, an Orbital Lift's fall line)
  mode: (v) => v === 'off' || v === 'alt' || foundryKind(v),
  robot: foundryKind,
  rows: (v) => listOf(v, 64, ORDER_KINDS.text),
  // a goods word, or a tile's i (allyCmd: Ask for goods, or where)
  GOOD: (v) => ownKey(GOOD, v) && (advOn() || !ADV_GOODS.includes(v)), // (without Titanium in the game its goods are in no list a page shows)
  goodOrN: (v) => ORDER_KINDS.GOOD(v) || wholeN(v),
  upgradeOrOn: (v) => v === '' || TRAIN_UP_KS.includes(v) || ORDER_KINDS.on(v), // (trains: which car or upgrade ('': its action needs none), or Lay track on)
  onOrN: (v) => typeof v === 'boolean' || wholeN(v),
  // Paths' plan (ORDERS.paths)
  plan: (d) => isObj(d) && orderLoad(d) <= ORDER_TILES && ['del', 'railDel', 'ramps', 'add', 'rail', 'pipeDel', 'pipe', 'clear', 'clearDel'].every((k) => maybe(d[k], ORDER_KINDS.tiles)) &&
    maybe(d.walls, (l) => listOf(l, ORDER_TILES, (w) => Array.isArray(w) && wholeN(w[0]) && (w[1] === 'wall' || w[1] === 'gate'))) &&
    maybe(d.express, (l) => listOf(l, ORDER_TILES, (e) => Array.isArray(e) && wholeN(e[0]) && wholeN(e[1]))),
  // where a right-click sends robots (ORDERS.command), and Graders (ORDERS.grader)
  spec: (s) => isObj(s) && ['b', 'foe', 'ferry', 'carrier', 'flag', 'site'].every((k) => maybe(s[k], ORDER_KINDS.id)) && ['i', 'j'].every((k) => maybe(s[k], wholeN)) &&
    ['queue', 'front', 'ew', 'auto'].every((k) => maybe(s[k], ORDER_KINDS.on)),
  // what robots were at before (ORDERS.undoCommand): [id, kind, a, b, post]
  were: (l) => listOf(l, ORDER_IDS, (e) => Array.isArray(e) && ORDER_KINDS.id(e[0]) && ['in', 'attack', 'hold', 'stand', 'free'].includes(e[1]) && maybe(e[2], wholeN) && maybe(e[3], wholeN) &&
    maybe(e[4], (q) => ORDER_KINDS.id(q) || (isObj(q) && wholeN(q.i) && wholeN(q.j)))),
};
/** (the tables an argument may be a key of, or one of) */
const ORDER_TABLES = { DIFFICULTY, WF_PRESETS, WF_ROW, TECHS, REFITS, BOTS, AG_ORDERS, CMD_GOALS, DROPS: LIFT.drops, CARS: CAR_KINDS, TRAIN_UPS: TRAIN_UP_KS, ALLY_KINDS, STANCES: AGROUP.stances, TF_TOOLS, ROAD_CREWS };
const ORDER_ARGS = {
  wear: 'text', lampColor: 'warm|orange|amber|cold|red|green', rivalDifficulty: 'DIFFICULTY', contQuit: '', contCard: 'n n? n?', lend: 'n on', surrender: 'n?',
  // a building's panel
  prio: 'id low|normal|high', smode: 'id normal|fill|empty', accept: 'id GOOD', pmode: 'id marked|all', autoSupply: 'id on', keep: 'id GOOD n', ammoKeep: 'id n', cap: 'id GOOD n',
  fmode: 'id mode', omode: 'id turns|first', pause: 'id on', selfRun: 'id on', selfRunAll: 'on', cancelMove: 'id', pack: 'id', gate: 'id on?', mdAim: 'id id?', mdKit: 'id n n', mdSend: 'id GOOD on', mdAuto: 'id', mdReserve: 'id GOOD n',
  ferryLine: 'id id?', magLine: 'id n n n? n? pts?', magRebend: 'id id pts', mastLine: 'id id?', airSupply: 'id on', pipeToRefinery: 'id', pipeToFuel: 'id', gprio: 'id low|normal|high',
  keepW: 'id n?', keepWAll: 'n', focus: 'idOrIds id?', hold: 'id on', sortie: 'id', callWorker: 'id', keepWk: 'id n', keepHl: 'id n hauler|truck|tanker?', uf: 'id on', ufAll: 'on', ufCrates: 'on', keepStaff: 'id on',
  wfOrder: 'rows?', wfPreset: 'WF_PRESETS', wfRow: 'WF_ROW min|cap|pin onOrN', wfRebalance: '', rallyPost: 'id', unstation: 'id', station: 'id n', limit: 'id n', demolish: 'id', repair: 'id',
  seaGlass: 'id on?', seaMendAll: 'id', layRoad: 'id', yard: 'id BOTS n', foundryOrder: 'id robot n', foundryMove: 'id robot n rows?',
  trade: '', research: 'TECHS', cancelResearch: '', refit: 'REFITS', cancelRefit: '', evac: '',
  // building and paths
  place: 'building n n axis?', moveBuilding: 'id n n axis?', link: 'viaduct|ropeway n n n n', paths: 'plan', terraform: 'TF_TOOLS tiles n?', sluice: 'id on', sap: 'id tiles', bore: 'id tiles on?', survey: 'id', breach: 'id', detonate: 'id', boreStop: 'id',
  ucDig: 'id', ucHush: 'on', ucRoad: 'id', ucMend: '', coreFetch: 'id id?',
  hubLink: 'n n', hubOff: 'id', hubPause: 'id on', tunCancel: 'id', tunBack: 'id', tunLay: 'id road|rail', tunRun: 'id road|rail', roadCrew: 'ROAD_CREWS', paveMark: 'n n on', roadDir: 'n n n', railSignal: 'n n', junction: 'n n',
  // the army
  command: 'ids spec', undoCommand: 'were', tow: 'id id', squad: 'id n n ids? warbot|worker? n?', capital: 'ids attack|hunt|hold|move|home id? n? n?', fyard: 'id BOTS n', wing: 'ids id?',
  staff: 'm|a|s|t on|aims|keep|back|open|hard n', theater: 'id n ids on?', staffSea: 'guard|escort|hunt|hold|block|shell n? n?', staffNuke: 'on', bombRoad: 'id n n',
  gunships: 'ids attack|hunt|hold|home id? n? n?', outpost: 'id n n', craftHome: 'id', subQuiet: 'ids on', navy: 'ids move|hold|attack|escort|patrol|home id? n? n?',
  sail: 'id n n', ferryBack: 'id', sailOut: 'id', embark: 'id', disembark: 'id', foundPort: 'id n n', landing: 'id n n n?', airdrop: 'id outpost|mast|warbot|worker n n', mastDropOff: 'id',
  strike: 'id id n? n?', napalm: 'id n n', strikeCancel: 'id', scorch: 'ids n n', tideburn: 'ids n n', reefShot: 'ids n n', iceShot: 'ids n n', iceCut: 'ids n n', treeCut: 'ids n n', treeBurn: 'ids n', trunkCut: 'ids n', treeShoot: 'ids n', trunkClear: 'n', gemTurn: 'ids n n', gemShoot: 'ids n', deck: 'n n', takeCover: '', deckLegs: 'ids n', saltSpread: 'ids n n', saltFollow: 'ids n n', saltBreak: 'ids n', park: 'ids n n', grader: 'ids spec', crawl: 'id n n', basePack: '', baseDrive: 'n n', baseMove: 'n n', baseSet: '', deploy: 'id', yardAdd: 'id',
  trainArmor: 'id', trainStream: 'id', trainLong: 'id', trainStrip: 'id TRAIN_UPS', trainAssault: 'id n n ids', trainAssaultOff: 'id', trainCar: 'id CARS', trainDeploy: 'id n n', trainLay: 'id on',
  trains: 'ids stream|long|armor|car|strip|lay upgradeOrOn?', allyCmd: 'n ALLY_KINDS goodOrN? n? id?', sendAttack: 'id n on?', fireMissile: 'id', missileAt: 'id n n', nukeAt: 'id n n',
  lanceAim: 'id n n', lanceReactor: 'id on', lanceStop: 'id', liftCall: 'id DROPS', liftSend: 'id GOOD on', liftReserve: 'id GOOD n', liftDir: 'id n', gupBegin: 'id', gupStop: 'id', mandateAim: 'id n', mandateStop: 'id',
  sunderAim: 'id n n deep|quake', sunderReactor: 'id on', sunderStop: 'id', atmosStorm: 'id n n', atmosStormOff: 'id', levelAim: 'id n', levelRidge: 'id tiles', levelStop: 'id',
  rally: 'n n n', hunt: 'id n', assault: 'id n', recallRally: 'id', recallAll: '', stand: 'ids', recallBots: 'ids', recycle: 'idOrIds', unrecycle: 'id', recycleSpare: '', callBack: 'id',
  townStrip: 'id on', damOrder: 'n wreck|mend on', megaWreck: 'id on', undoSite: 'id', paint: 'text tiles', bridgeSet: 'n on',
  tradeRoute: 'id GOOD? GOOD?', tradeEscort: 'id on', scenSend: 'GOOD', scenDig: '', scenReserve: 'BOTS', shipLine: 'id id?',
  // Army Groups, their commanders, Troop Carriers
  agNew: 'ids', agAdd: 'id ids', agLeave: 'ids', agName: 'id text', agSize: 'id n', agPrio: 'id n', agHome: 'id id? n? n?', agOrder: 'id AG_ORDERS pts? n? id? on?',
  cmdSet: 'id? ids CMD_GOALS pts id? n pts?', cmdSend: 'id id', cmdIgnore: 'id id', cmdStyle: 'id n', cmdShare: 'id n', cmdDismiss: 'id',
  agBeh: 'id n? on? STANCES?', agRide: 'id on', agReinf: 'id on', agRaidRep: 'id on', agResume: 'id', agBack: 'id', agDisband: 'id', tcDrive: 'id n n', tcWorkers: 'id', tcArmy: 'id', tcOut: 'id', tcHome: 'id',
};
/** (each line once, as the looks to be had at its arguments) */
const ORDER_LOOKS = Object.fromEntries(Object.entries(ORDER_ARGS).map(([name, line]) => [name, line.split(' ').filter(Boolean).map((w) => {
  const open = w.endsWith('?'), k = open ? w.slice(0, -1) : w, words = k.includes('|') ? k.split('|') : null;
  const ok = words ? (v) => words.includes(v) : Array.isArray(ORDER_TABLES[k]) ? (v) => ORDER_TABLES[k].includes(v) : ORDER_TABLES[k] ? (v) => ownKey(ORDER_TABLES[k], v) : ORDER_KINDS[k];
  return open ? (v) => maybe(v, ok) : ok;
})]));
/** The few that go by the game as it stands, too. */
const ORDER_STATE = {
  // (the Terrain painter is for a game of your own: js/painter.js)
  paint: () => typeof MP === 'undefined' || !MP.on,
  // (back to a spot on the map, posted at a garrison: one that may have fallen since, but no robot, nor a number nothing has had
  // yet: the next robot built would get it)
  undoCommand: (l) => l.every(([, k, a, b, post]) => (k !== 'stand' || inMap(a, b)) && (typeof post !== 'number' || (post < S.nextId && (getE(post) || { ent: 'b' }).ent === 'b'))),
};
/** What order `name` is given of `args`: as many as its line has words. The rest nobody reads, and 200,000 of them would be more than a page can hand over (how many that is, each browser decides for itself). */
function orderArgs(name, args) { return Array.isArray(args) && ownKey(ORDER_LOOKS, name) ? args.slice(0, ORDER_LOOKS[name].length) : []; }
/** Does order `name` hold what it may (ORDER_ARGS)? Never throws: a look that did would be a no. */
function orderFits(p, name, args) {
  try {
    return ownKey(ORDER_LOOKS, name) && ORDER_LOOKS[name].every((ok, k) => ok(args[k])) && (!ownKey(ORDER_STATE, name) || ORDER_STATE[name](...orderArgs(name, args)));
  } catch (e) { return false; }
}

/**
 * What a player's orders may cost everybody, in a multiplayer game: every page carries out everyone's, and a stranger's page
 * could send thousands at once. A point is the work of sending one robot across a big map, the most common heavy order (1 to
 * 3 ms); an order costs its `heavy` points, or 1, and 1 more for each robot in it, or each ten tiles. A player may be `room`
 * points behind, and `turn` points are worked off a turn (S.spent: how far behind each is, by lockstep player). An order there
 * is no room for isn't carried out, on any page alike; but an honest page never sends one: it holds its own back for the next
 * turns (mpPace in js/lockstep.js). 900 is seven clicks at once with all of 120 robots, 25 a turn two such clicks a second for
 * as long as you like.
 */
const ORDER_WORK = { room: 900, turn: 25, tiles: ['paths', 'terraform', 'sap', 'bore', 'levelRidge'],
  heavy: { rally: 60, hunt: 60, assault: 60, sendAttack: 60, allyCmd: 30, cmdSet: 20, hubLink: 20, ucRoad: 20, ferryLine: 20, ferryBack: 10, agResume: 10, wfRebalance: 10, recallAll: 10, layRoad: 10, deploy: 10, pipeToRefinery: 5, pipeToFuel: 5 } };
/** How many things a list holds, or an object's lists together (Paths' plan). */
function orderLoad(v) { return Array.isArray(v) ? v.length : isObj(v) ? Object.values(v).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0) : 0; }
/** What order `name` costs, by what it holds alone: the same on every page, its sender's too. */
function orderCost(name, args) {
  const n = orderArgs(name, args).reduce((a, v) => a + orderLoad(v), 0), w = ORDER_WORK;
  return Math.min(w.room, (ownKey(w.heavy, name) ? w.heavy[name] : 1) + (w.tiles.includes(name) ? Math.ceil(n / 10) : n));
}

/**
 * Who gave the order being carried out: in a co-op game (S.crew), the person (their lockstep player, `by`), so a
 * construction site placed by it remembers who placed it (b.by: see addBuilding); -1 otherwise (and the computer's).
 */
let ORDER_BY = -1;

/** Run order `name` for player p (args: a list). What it gives back, or undefined if there's no such order. */
function applyOrder(p, name, args, by) {
  const f = ownKey(ORDERS, name) ? ORDERS[name] : null; // (a name is a text: an object's would be asked for its own, and could throw)
  if (!f || !S || !S.players[p]) return undefined;
  // A colony out of the game, or down (its base fallen: FALLEN), gives no orders: its people watch. (One a standing
  // teammate lets help command gives orders to that teammate's colony instead: mpOrderCol in js/lockstep.js.)
  if (S.players[p].out && name !== 'rivalDifficulty') return undefined;
  args = orderArgs(name, args);
  if (!orderFits(p, name, args)) return undefined;
  ORDER_BY = Number.isInteger(by) && by >= 0 ? by : -1;
  const on = DANGER.on;
  gameMoves(true); // (an order is the game moving: dangerMap in js/sim.js)
  try {
    return f(p, ...args);
  } catch (e) {
    // (a bad order is dropped, the same way on every device; the game goes on)
    if (typeof console !== 'undefined') console.warn(`Order ${name} failed:`, e && e.message);
    return undefined;
  } finally { ORDER_BY = -1; gameMoves(on); }
}

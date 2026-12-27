'use strict';
/*
 * Terrafall: Contingency's four factions and their sealed orders (CONTINGENCY.md, Factions). The rules only, no screens:
 * js/contingency-orders-ui.js draws the Sealed orders panel, js/contingency-battle.js does what they do in a battle.
 *
 * Each callsign has a founding strength in every battle and one on the globe, a weakness, a milestone, and three sealed
 * orders. An order opens on its date (CONT_ORDER_AT), and the milestone, once a campaign, opens the next one at once.
 * Each is a choice of one of two, kept for the campaign; the rivals open and use theirs too.
 *
 * A side's file is in its `file`: { p: the three picks (CONT_ORDERS keys, or null), at: the year of each, mile: the
 * year of the milestone (0: not yet), early: the order it opened (-1), n: battles won or territories cleared toward it,
 * u: the year each once-only or yearly order was last used, card: the year TYRIAN last bought its cheaper card }. A campaign
 * saved before the factions has none: contFile starts one, and the orders whose dates are past are open to pick at once.
 */

/** The years the three orders open. */
const CONT_ORDER_AT = [6, 12, 18];
const CONT_ORDER_N = ['I', 'II', 'III'];
/** Every number of the factions, in one place. */
const CONT_FX = {
  // founding strengths, in battle: COBALT's road price and pace, RUBICON's mines and smelters, VIRIDIAN's farms, TYRIAN's trades
  road: 0.75, pave: 1.25, mine: 1.15, farm: 1.2, trade: 1.2,
  // and on the globe: Old Growth's years and most a year; what TYRIAN's first card of the year saves
  oldYears: 5, oldMax: 4, cardOff: 2,
  // weaknesses: COBALT's dearer walls, RUBICON's farms and the Murmur drawn to it, VIRIDIAN's slow foundries (for so many seconds), TYRIAN's smaller kit
  fortCost: 7, farmSlow: 0.8, lure: 1.5, slowFoundry: 0.75, slowFor: 300, fewer: 1,
  // the orders
  seawall: 5, freeRoad: 40, supplyPer: 2, supplyMax: 5, convoyAt: 180, convoyBots: 4, cross: 0.5,
  foundry: 1.3, shaftMax: 5, shaftGoods: 2, salvagePer: 2, salvageMax: 8, salvageAuto: 3, groupCost: 7,
  beltYears: 3, beltMax: 8, biofuel: 40, garden: 20, gardenDecay: 3,
  post: 8, codeYears: 2, codeUplinks: 4, crewCost: 6, crewBots: 4, crewMax: 2, strikeEvery: 3,
};
/** The callsigns, in CONT_CS_NAMES' order: style, icon (CG_ICONS), founding strengths, weakness, milestone, and their orders' keys. */
const CONT_FACTIONS = [
  { icon: 'road', style: 'Roads, movement, supply',
    battle: ['The Paved Front', 'Roads, bridges and tunnels cost 25% less and are built 25% faster.'],
    globe: ['Through Road', 'A Command Group can move two borders through land you hold. It can still attack only across one.'],
    weak: 'Fortifying costs 7 Reserve a level, not 5.',
    mile: 'Link 6 territories to your home, by land or sea', need: 6, unit: 'territories linked to your home',
    orders: [['seawall', 'interstate'], ['supply', 'convoys'], ['trunk', 'engineers']] },
  { icon: 'pick', style: 'Industry, heavy armies',
    battle: ['Deep Seams', 'Ore Mines and Smelters work 15% faster.'],
    globe: ['Iron Ranks', 'Your Command Groups keep their stars when they lose a battle. Everyone else\'s lose one.'],
    weak: 'Bio Farms work 20% slower, and the Murmur spreads into your land 50% more often.',
    mile: 'Win 4 battles', need: 4, unit: 'battles won',
    orders: [['foundries', 'shafts'], ['patterns', 'salvage'], ['works', 'siege']] },
  { icon: 'leaf', style: 'Growth, holding ground, clearing the Murmur',
    battle: ['Good Ground', 'Bio Farms and Agribots work 20% faster.'],
    globe: ['Old Growth', 'Territories you have held for 5 years pay +1 Reserve, up to +4.'],
    weak: 'Bot Foundries build 25% slower for the first 5 minutes of a battle.',
    mile: 'Clear the Murmur from 2 territories', need: 2, unit: 'territories cleared of the Murmur',
    orders: [['firebreak', 'greenbelt'], ['regrowth', 'biofuel'], ['garden', 'harvest']] },
  { icon: 'coin', style: 'Money, orbit, deals',
    battle: ['Old Rates', 'Trade Posts give 20% better rates.'],
    globe: ['The Ledger', 'The first card you buy each year costs 2 less. Trade Posts pay +1 Reserve.'],
    weak: 'Each Command Group lands with 1 warbot fewer.',
    mile: 'Hold both Trade Posts, or bank 40 Reserve', need: 40, unit: 'Reserve banked',
    orders: [['station', 'keepers'], ['codes', 'crews'], ['broker', 'strike']] },
];
/** The sealed orders: name, icon, what it does; cs and tier (0 to 2) from the table above. `use`: one you call yourself (contOrderUse). */
const CONT_ORDERS = {
  seawall:    { name: 'Seawall Standard', icon: 'anchor', desc: 'Sea battles start with a Port. Each coastal territory you hold pays +1 Reserve, up to +5.' },
  interstate: { name: 'Interstate', icon: 'speed', desc: 'Every battle starts with Turbo Motors: ground and rail robots move 15% faster. Your first 40 road tiles are free.' },
  supply:     { name: 'Supply Lines', icon: 'net', desc: '+1 Reserve a year for every 2 territories linked by land to your home, up to +5.' },
  convoys:    { name: 'Relay Convoys', icon: 'truck', desc: 'In battles next to land you hold, a Troop Carrier brings 4 more warbots at 3 minutes.' },
  trunk:      { name: 'The Grand Trunk', icon: 'trunk', desc: 'Once a year, one Command Group can cross any distance of linked land and attack from there.' },
  engineers:  { name: 'Accord Engineers', icon: 'bridge', desc: 'Bridges, tunnels and viaducts cost half. A territory you take from a rival keeps its fortifications and gains a level.' },
  foundries:  { name: 'War Foundries', icon: 'factory', desc: 'Bot Foundries build 30% faster in every battle.' },
  shafts:     { name: 'Deep Shafts', icon: 'drill', desc: 'Each territory with a resource pays +1 Reserve, up to +5, and gives twice the goods at the start of your battles.' },
  patterns:   { name: 'Heavy Patterns', icon: 'shield', desc: 'Every battle starts with your warbots and Bulwarks at Mk II, and one Bulwark for every Command Group.' },
  salvage:    { name: 'Salvage Rights', icon: 'wrench', desc: 'Each battle you win pays 1 Reserve for every 2 enemy buildings destroyed, up to 8. An auto-resolved win pays 3.' },
  works:      { name: 'Mountain Works', icon: 'keep', desc: 'Every battle starts with a Keep. New Command Groups cost 7 Reserve, not 14.' },
  siege:      { name: 'Siege Doctrine', icon: 'siege', desc: 'Enemy fortifications count as one level lower when you attack.' },
  firebreak:  { name: 'Firebreak', icon: 'flame', desc: 'The Murmur can\'t spread into your land, guarded or not. You get the Torch Doctrine refit free.' },
  greenbelt:  { name: 'Green Belt', icon: 'belt', desc: 'Old Growth starts after 3 years and pays up to +8.' },
  regrowth:   { name: 'Regrowth', icon: 'sprout', desc: 'Every battle starts with Nanite Repair: robots and buildings repair themselves. One territory a year gains a fortification level.' },
  biofuel:    { name: 'Biofuel', icon: 'fuel', desc: 'Every battle starts with a Generator beside your base and 40 Fuel.' },
  garden:     { name: 'The Garden Holds', icon: 'dome', use: true, desc: 'Once a campaign, build an Atmosphere Engine on land you hold for 20 Reserve. The Murmur meter falls by 3 a year, not 1.' },
  harvest:    { name: 'Last Harvest', icon: 'wheat', use: true, desc: 'Once a campaign, every territory you hold pays double for a year.' },
  station:    { name: 'Station Keepers', icon: 'sat', desc: 'Orbital Drops cost half, and any territory you hold can launch to Argos.' },
  keepers:    { name: 'Ledger Keepers', icon: 'ledger', desc: 'A Trade Post pays 8 Reserve a year, not 4.' },
  codes:      { name: 'Pathfinder Codes', icon: 'codes', desc: 'Hold the Uplinks for 2 years to win, not 3.', short: 'Hold 4 Uplinks for one turn to win, or 3 for two.' },
  crews:      { name: 'Contract Crews', icon: 'crew', desc: 'In a battle, pay 6 Reserve to land 4 warbots by your base. Twice a battle.' },
  broker:     { name: 'Truce Broker', icon: 'scales', use: true, desc: 'Once a campaign, a five-year truce that no rival can refuse or break.', short: 'Once a campaign, a six-year truce that no rival can refuse or break.' },
  strike:     { name: 'Orbital Strike', icon: 'strike', use: true, desc: 'Every third year, a ringfall on any territory: −1 fortification, and its Command Groups lose a star.', short: 'Every turn, a ringfall on any territory: −1 fortification, and its Command Groups lose a star.' },
};
CONT_FACTIONS.forEach((F, cs) => F.orders.forEach((o, tier) => o.forEach((k) => { CONT_ORDERS[k].cs = cs; CONT_ORDERS[k].tier = tier; })));

/* ------------------------------------------------------------------ a side's file */

/** Side s's file, started if it has none yet (a campaign from before the factions). */
function contFile(run, s) {
  const S = run.sides[s];
  return S.file || (S.file = { p: [null, null, null], at: [0, 0, 0], mile: 0, early: -1, n: 0, u: {}, card: 0 });
}
/** Has side s order k? */
function contHas(run, s, k) { const F = s >= 0 && run.sides[s] && run.sides[s].file; return !!F && F.p[CONT_ORDERS[k].tier] === k; }
/** The turn order `tier` opens on: its date, or in a short campaign (three years a turn) the first turn from then on. */
function contOrderDate(run, tier) { const n = contPace(run).years; return 1 + Math.ceil((CONT_ORDER_AT[tier] - 1) / n) * n; }
/** What order k does, as this campaign's clock has it (js/contingency.js CONT_PACE). */
function contOrderDesc(run, k) { const O = CONT_ORDERS[k]; return (run.opts.short && O.short) || contByTurn(run, O.desc); }
/** Is side s callsign cs (never the Murmur, or no one)? */
function contIsCs(run, s, cs) { return s >= 0 && !!run.sides[s] && run.sides[s].cs === cs; }
/** The orders side s has, in order. */
function contOrdersOf(run, s) { const F = run.sides[s].file; return F ? F.p.filter(Boolean) : []; }
/** Is side s's order `tier` (0 to 2) open: its date has come, or the milestone opened it? */
function contTierOpen(run, s, tier) { return run.turn >= CONT_ORDER_AT[tier] || contFile(run, s).early === tier; }
/** The orders open to side s with no pick made yet (their numbers, 0 to 2). */
function contWaiting(run, s) { const F = contFile(run, s); return run.sides[s].alive ? [0, 1, 2].filter((k) => F.p[k] === null && contTierOpen(run, s, k)) : []; }
/** Side s's next order still sealed (0 to 2), or -1. */
function contNextTier(run, s) { return [0, 1, 2].find((k) => !contTierOpen(run, s, k)) ?? -1; }
/** Does side s's file (from a save) make sense? */
function contFileOk(S) {
  const F = S.file, int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi, yr = (x) => int(x, 0, CONT.maxTurns + 1);
  if (F == null) return true;
  return typeof F === 'object' && Array.isArray(F.p) && F.p.length === 3 && Array.isArray(F.at) && F.at.length === 3 && F.at.every(yr) && yr(F.mile) && int(F.early, -1, 2) && int(F.n, 0, 1e6) &&
    F.p.every((k, i) => k === null || (typeof k === 'string' && Object.prototype.hasOwnProperty.call(CONT_ORDERS, k) && CONT_ORDERS[k].cs === S.cs && CONT_ORDERS[k].tier === i)) &&
    (F.card == null || yr(F.card)) && !!F.u && typeof F.u === 'object' && Object.keys(F.u).every((k) => Object.prototype.hasOwnProperty.call(CONT_ORDERS, k) && yr(F.u[k]));
}

/** The territories linked to side s's home through its own land (by sea too with `sea`), the home not counted; none with the home lost. */
function contLinked(run, s, sea) {
  const home = run.sides[s].home;
  if (home < 0 || run.t[home].owner !== s) return [];
  const seen = new Set([home]), q = [home];
  while (q.length) for (const L of CONT_MAP.links[q.shift()]) if ((L.kind === 'land' || (sea && L.kind === 'sea')) && run.t[L.to].owner === s && !seen.has(L.to)) { seen.add(L.to); q.push(L.to); }
  seen.delete(home);
  return [...seen];
}
/** Side s's milestone: { have, need, done } (TYRIAN's two ways: have and need the Reserve's, posts the Trade Posts held). */
function contMile(run, s) {
  const S = run.sides[s], F = CONT_FACTIONS[S.cs], need = F.need;
  if (S.cs === 0) { const have = contLinked(run, s, true).length; return { have, need, done: have >= need }; }
  if (S.cs === 3) { const posts = run.t.filter((T) => T.owner === s && T.special === 'trade').length; return { have: S.reserve, need, posts, done: posts >= 2 || S.reserve >= need }; }
  const have = contFile(run, s).n;
  return { have, need, done: have >= need };
}
/** What reached side s's milestone, for the report. */
function contMileLine(run, s) {
  const S = run.sides[s], M = contMile(run, s);
  if (S.cs === 0) return `${M.have} territories linked to ${contName(S.home)}`;
  if (S.cs === 3) return M.posts >= 2 ? 'both Trade Posts held' : `${S.reserve} Reserve banked`;
  return `${M.have} ${CONT_FACTIONS[S.cs].unit}`;
}
/** Count one toward side s's milestone, if it's callsign cs's (a battle won, a territory cleared). */
function contCount(run, s, cs) { if (contIsCs(run, s, cs)) contFile(run, s).n++; }
/** Side s takes the Murmur under territory t down by n levels: cleared, it counts toward VIRIDIAN's milestone. */
function contQuell(run, t, s, n = 1) {
  const T = run.t[t];
  if (T.murmur <= 0) return;
  T.murmur = Math.max(0, T.murmur - n);
  if (!T.murmur) contCount(run, s, 2);
}

/* ------------------------------------------------------------------ opening and picking */

/** Side s keeps order k of the two in its (open) order; the other is struck from the file. True if done. */
function contPickOrder(run, s, k) {
  const S = run.sides[s], O = Object.prototype.hasOwnProperty.call(CONT_ORDERS, k) ? CONT_ORDERS[k] : null;
  if (run.phase !== 'plan' || !O || O.cs !== S.cs || !contWaiting(run, s).includes(O.tier)) return false;
  const F = contFile(run, s);
  F.p[O.tier] = k; F.at[O.tier] = run.turn;
  // Firebreak: Torch Doctrine with it (already fitted, what it cost comes back)
  if (k === 'firebreak') { if (S.refits.includes('torch')) S.reserve += CONT_REFITS.torch.cost; else { S.refits.push('torch'); S.refits.sort(); } }
  return true;
}
/** The person's pick, said in the year's report. */
function contKeepOrder(run, s, k) {
  if (!contPickOrder(run, s, k)) return false;
  contLog(run, `Sealed order ${CONT_ORDER_N[CONT_ORDERS[k].tier]} opened: ${CONT_ORDERS[k].name}. You can no longer pick the other.`, s, true);
  return true;
}
/**
 * The start of a year, the income in: milestones reached, orders opened, and the rivals' picks. What happened goes in the
 * report just made, under a heading of its own.
 */
function contOrdersTurn(run) {
  const ours = run.sides.map(() => []), theirs = []; // (each person's own lines, and what the computer's sides opened)
  for (const T of run.t) if (T.owner >= 0 && !T.since) T.since = run.turn; // (held since before the factions: counted from now)
  for (let s = 0; s < 4; s++) {
    const S = run.sides[s];
    if (!S.alive) continue;
    const F = contFile(run, s), next = contNextTier(run, s), me = S.human;
    if (!F.mile && next >= 0 && contMile(run, s).done) {
      F.mile = run.turn; F.early = next;
      if (me) ours[s].push(`Milestone reached: ${contMileLine(run, s)}. Order ${CONT_ORDER_N[next]} is open, ${contOrderDate(run, next) - run.turn} year${contOrderDate(run, next) - run.turn === 1 ? '' : 's'} early. Pick one of the two.`);
    }
    CONT_ORDER_AT.forEach((at, k) => { if (me && at <= run.turn && at > run.turn - contPace(run).years && F.p[k] === null && F.early !== k) ours[s].push(`Order ${CONT_ORDER_N[k]} opens on its date. Pick one of the two.`); });
    const why = {};
    if (!S.human) for (const k of contAiPicks(run, s, why)) theirs.push(`${contSideName(run, s)} opened ${CONT_ORDERS[k].name}${why[k] ? `, in response to ${contCite(why[k])}` : ''}. ${contOrderDesc(run, k)}`);
  }
  const R = run.reports[run.reports.length - 1];
  if (!R) return;
  for (const s of run.mp ? contPeople(run) : [0]) {
    if (!ours[s].length && !theirs.length) continue;
    const lines = contReportOf(R, s), at = lines.indexOf('§ Standing');
    lines.splice(at < 0 ? lines.length : at, 0, '§ Sealed orders', ...ours[s], ...theirs.map((l) => contWhose(run, l, s)));
  }
}

/* ------------------------------------------------------------------ what they change on the globe */

/** What side s's strengths and orders add to its income this year, on top of its territories': a list of [name, Reserve]. */
function contOrderIncome(run, s) {
  const S = run.sides[s], X = CONT_FX, out = [], add = (name, n) => { if (n > 0) out.push([name, n]); };
  const held = contHeld(run, s);
  if (contHas(run, s, 'seawall')) add(CONT_ORDERS.seawall.name, Math.min(X.seawall, held.filter((t) => CONT_MAP.coastal[t]).length));
  if (contHas(run, s, 'supply')) add(CONT_ORDERS.supply.name, Math.min(X.supplyMax, Math.floor(contLinked(run, s).length / X.supplyPer)));
  if (contHas(run, s, 'shafts')) add(CONT_ORDERS.shafts.name, Math.min(X.shaftMax, held.filter((t) => run.t[t].res).length));
  if (S.cs === 2) {
    const belt = contHas(run, s, 'greenbelt'), years = belt ? X.beltYears : X.oldYears;
    add(CONT_FACTIONS[2].globe[0], Math.min(belt ? X.beltMax : X.oldMax, held.filter((t) => run.turn - (run.t[t].since || run.turn) >= years).length));
  }
  return out;
}
/** A fortification level's price, a Command Group's, and the years of Uplinks that win, for side s. */
function contFortCost(run, s) { return contIsCs(run, s, 0) ? CONT_FX.fortCost : CONT.fortCost; }
function contGroupCost(run, s) { return contHas(run, s, 'works') ? CONT_FX.groupCost : CONT.groupCost; }
function contUplinkYears(run, s) { // (in a short campaign, turns: two; Pathfinder Codes make it one for four Uplinks)
  const codes = contHas(run, s, 'codes');
  if (run.opts.short) return codes && contUplinksToward(run, s) >= CONT_FX.codeUplinks ? 1 : contPace(run).hold;
  return codes ? CONT_FX.codeYears : CONT.uplinkYears;
}
/** The Murmur meter's fall this year: more while anyone holds The Garden Holds. */
function contMeterFall(run) { return [0, 1, 2, 3].some((s) => run.sides[s].alive && contHas(run, s, 'garden')) ? CONT_FX.gardenDecay : CONT.meterDecay; }
/** Can the Murmur never spread into territory t (Firebreak)? */
function contFireproof(run, t) { return contHas(run, run.t[t].owner, 'firebreak'); }
/** The fortification side s's defence at t counts as in battle b: a level less against Siege Doctrine. */
function contFortIn(run, b) {
  const f = contFortOf(run, b.at);
  return f > 0 && b.sides.some((s) => s !== b.defender && s !== CONT_MURMUR && contHas(run, s, 'siege')) ? f - 1 : f;
}
/** Regrowth, at the year's end: each side with it gains a fortification level somewhere, where a rival is nearest first. */
function contRegrow(run) {
  for (let s = 0; s < 4; s++) {
    if (!run.sides[s].alive || !contHas(run, s, 'regrowth')) continue;
    const near = (t) => (CONT_MAP.links[t].some((L) => L.kind !== 'below' && run.t[L.to].owner >= 0 && !contFriends(run, s, run.t[L.to].owner)) ? 1 : 0);
    const worth = (t) => near(t) * 4 + (run.t[t].home === s ? 2 : 0) + (run.t[t].uplink ? 2 : 0) - run.t[t].fort;
    const t = contHeld(run, s).filter((i) => run.t[i].fort < CONT.maxFort).sort((a, b) => worth(b) - worth(a) || a - b)[0];
    if (t === undefined) continue;
    run.t[t].fort++;
    contLog(run, `Regrowth: the fortification at ${contName(t)} is now level ${run.t[t].fort}.`, s);
  }
}

/* ------------------------------------------------------------------ the longer moves */

/** Side s's group orders that ride the Grand Trunk this year, but for group `not`. */
function contTrunkUsed(run, s, not) {
  return Object.keys(run.orders).some((id) => { const g = contGroup(run, +id); return g && g.side === s && g.id !== not && contPathBy(run, g.id, run.orders[id]) === 'trunk'; });
}
/**
 * How group id could cross `path` this year: 'step' (one border), 'silent' (Silent Running), 'road' (COBALT: two borders,
 * onto its own land), 'trunk' (The Grand Trunk: its own land as far as it's linked, then one more border), or null.
 * Every territory on the way, but the last, must be its side's.
 */
function contPathBy(run, id, path) {
  const g = contGroup(run, id);
  if (!g || !path || !path.length) return null;
  const s = g.side, hops = [];
  let at = g.at;
  for (let k = 0; k < path.length; k++) {
    const m = contMovesFrom(run, s, at).find((x) => x.to === path[k]);
    if (!m || !contMayEnter(run, s, path[k]) || (k < path.length - 1 && run.t[path[k]].owner !== s)) return null;
    hops.push(m); at = path[k];
  }
  if (path.length === 1) return 'step';
  const own = run.t[at].owner === s, ground = hops.every((m) => m.kind === 'land' || m.kind === 'sea');
  if (path.length === 2 && contIsCs(run, s, 0) && own && ground) return 'road';
  if (path.length === 2 && run.sides[s].silent === id) return 'silent';
  if (contHas(run, s, 'trunk') && ground && hops.every((m, k) => m.kind === 'land' || k === hops.length - 1) && !(own && hops[hops.length - 1].kind !== 'land')) return 'trunk';
  return null;
}
/** Everywhere group id may be ordered now: a Map from the territory to { path, cost, by } (contPathBy), the shortest way each. */
function contRoutes(run, id) {
  const g = contGroup(run, id), out = new Map();
  if (!g) return out;
  const s = g.side, moves = (a) => contMovesFrom(run, s, a).filter((m) => contMayEnter(run, s, m.to));
  for (const m of moves(g.at)) out.set(m.to, { path: [m.to], cost: m.cost, by: 'step' });
  const ground = (m) => m.kind === 'land' || m.kind === 'sea';
  if (contIsCs(run, s, 0)) for (const m of moves(g.at)) if (ground(m) && run.t[m.to].owner === s) for (const n of moves(m.to)) {
    if (n.to !== g.at && ground(n) && run.t[n.to].owner === s && !out.has(n.to)) out.set(n.to, { path: [m.to, n.to], cost: 0, by: 'road' });
  }
  if (contHas(run, s, 'trunk') && !contTrunkUsed(run, s, id)) {
    const way = new Map([[g.at, []]]), q = [g.at];
    while (q.length) {
      const a = q.shift(), W = way.get(a);
      for (const m of moves(a)) {
        if (!ground(m) || m.to === g.at) continue;
        const mine = run.t[m.to].owner === s, path = [...W, m.to];
        if (mine && m.kind === 'land' && !way.has(m.to)) { way.set(m.to, path); q.push(m.to); }
        if (!out.has(m.to) && (!mine || m.kind === 'land')) out.set(m.to, { path, cost: 0, by: 'trunk' });
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ the orders you call */

/** Can side s call order k (one with `use`) now: '' if so, or why not. */
function contOrderWhy(run, s, k) {
  const O = CONT_ORDERS[k], F = contFile(run, s), last = F.u[k] || 0;
  if (!O || !O.use || !contHas(run, s, k)) return 'Not one of your orders.';
  if (k === 'strike') { const left = last ? last + CONT_FX.strikeEvery - run.turn : 0; if (left > 0) return `Ready again at T+${run.turn + left}.`; }
  else if (last) return `Used at T+${last}.`;
  if (run.phase !== 'plan') return `Only while you plan the ${contTurnWord(run)}.`;
  if (k === 'garden' && run.sides[s].reserve < CONT_FX.garden) return `Costs ${CONT_FX.garden} Reserve.`;
  if (O.use && k !== 'harvest' && !contOrderTargets(run, s, k).length) return k === 'broker' ? 'No rival left to make a truce with.' : k === 'strike' ? 'Nothing to strike.' : 'No territory for it.';
  return '';
}
/** What order k can be called on: rivals (Truce Broker) or territories (The Garden Holds, Orbital Strike). */
function contOrderTargets(run, s, k) {
  if (k === 'broker') return [0, 1, 2, 3].filter((r) => r !== s && run.sides[r].alive && !contFriends(run, s, r));
  if (k === 'garden') return contHeld(run, s).filter((t) => !run.t[t].mega && !contIsArgos(t));
  if (k === 'strike') return run.t.map((T, t) => t).filter((t) => { const T = run.t[t]; return t !== CONT_MAP.hollow && T.mega !== 'dome' && T.owner >= 0 && !contFriends(run, s, T.owner) && (T.fort > 0 || run.groups.some((g) => g.at === t && g.stars > 1 && !contFriends(run, s, g.side))); });
  return [];
}
/** What Last Harvest would pay side s now: its territories' income again. */
function contHarvest(run, s) { return Math.max(0, contHeld(run, s).reduce((v, t) => v + contIncomeOf(run, t), 0)); }
/** Side s calls order k (on `target`: a territory, or a rival). True if done. */
function contOrderUse(run, s, k, target) {
  if (contOrderWhy(run, s, k) || (k !== 'harvest' && !contOrderTargets(run, s, k).includes(target))) return false;
  const S = run.sides[s], F = contFile(run, s);
  if (k === 'garden') { S.reserve -= CONT_FX.garden; contSetMega(run, target, 'atmos'); }
  if (k === 'harvest') { const n = contHarvest(run, s); S.reserve += n; contLog(run, `Last Harvest: every territory pays double this ${contTurnWord(run)}. Reserve +${n}.`, s, true); }
  if (k === 'broker') {
    run.truces.push({ a: s, b: target, left: contPace(run).truce, fickle: false, firm: true, since: run.turn });
    contLog(run, `Truce Broker: ${contPace(run).truce} years of truce with ${contSideName(run, target)}. Neither side can break it.`, s, true, [target]);
  }
  if (k === 'strike') {
    const T = run.t[target];
    if (T.fort > 0) T.fort--;
    for (const g of contGroupAt(run, target)) if (!contFriends(run, s, g.side)) g.stars = Math.max(1, g.stars - 1);
    contLog(run, `Orbital Strike: a ringfall on ${contName(target)}. Fortification and rank reduced.`, s, true, [T.owner]);
  }
  F.u[k] = run.turn;
  return true;
}
/** Contract Crews before battle b: side s pays for one more crew of warbots in its kit (at most CONT_FX.crewMax a battle, those hired in it counted). */
function contHireCrew(run, b, s) {
  const S = run.sides[s], n = (b.crew && b.crew[s]) || 0;
  if (b.result || !b.sides.includes(s) || !contHas(run, s, 'crews') || n >= CONT_FX.crewMax || S.reserve < CONT_FX.crewCost) return false;
  S.reserve -= CONT_FX.crewCost;
  (b.crew = b.crew || {})[s] = n + 1;
  b.odds = contOdds(run, b);
  return true;
}

/* ------------------------------------------------------------------ in auto-resolve */

/** Does side s fight battle b next to land it holds (Relay Convoys can drive in)? */
function contBeside(run, b, s) { return CONT_MAP.links[b.at].some((L) => L.kind !== 'orbit' && L.kind !== 'below' && run.t[L.to].owner === s); }
/**
 * What the factions are worth in auto-resolve, tuned over thousands of campaigns with the computer on every side so that
 * each callsign wins about as often (tools/contingency-factions-test.js, Balance). perk: a founding strength, by callsign;
 * bots: warbots an order lands or builds (each: for every Command Group there); mul: an order that works all battle.
 */
const CONT_ODDS = {
  perk: [1.05, 1.01, 1.06, 1.04],
  fewer: 0.75, // (TYRIAN lands a warbot fewer: over a whole battle that's worth a quarter of one)
  bots: { convoys: 1.3, works: 1.6 }, each: { patterns: 1.2 }, crew: 2.1,
  mul: { interstate: 1.05, engineers: 1.02, foundries: 1.05, patterns: 1.02, regrowth: 1.05, biofuel: 1.05 }, seawall: 1.03,
};
/** What side s's orders are worth in battle b, in warbots (n Command Groups there). */
function contOrderBots(run, b, s, n) {
  const O = CONT_ODDS;
  let p = contIsCs(run, s, 3) ? O.fewer * n : 0;
  for (const o of contOrdersOf(run, s)) p += (o === 'convoys' && !contBeside(run, b, s) ? 0 : O.bots[o] || 0) + (O.each[o] || 0) * n;
  return p + O.crew * ((b.crew && b.crew[s]) || 0);
}
/** And as a factor on its strength. */
function contOrderMul(run, b, s) {
  let k = CONT_ODDS.perk[run.sides[s].cs];
  for (const o of contOrdersOf(run, s)) k *= CONT_ODDS.mul[o] || (o === 'seawall' && CONT_MAP.coastal[b.at] ? CONT_ODDS.seawall : 1);
  return k;
}

/* ------------------------------------------------------------------ what the rivals make of the others' orders */

/**
 * How the computer's sides answer the orders the others have opened (CONTINGENCY.md, Rivals that react). They go by what
 * they have heard: an order counts from the year after the one it was opened in, when everyone has read it in a report,
 * so a pick a person hasn't shown yet stays secret. An ally's is never answered, and a neighbour under truce only by a pick.
 *
 *  picks: which of the others' orders each order answers (contAiPicks leans to it by `lean`, times the doctrine's `ear`:
 *         the Herald hears nothing)
 *  hits:  orders that make a side hit harder or sooner: the Warden builds a level higher where it faces one (contWardenWalls)
 *  pays:  orders that pay by the year: the Architect asks less for a truce with such a side (`askLess`), and the Salvager
 *         (the Architect by half: `prey`) goes for the ground they pay from, by what the loss of it would cost (at most `most`)
 *  crews: how many of Contract Crews' crews an attacker counts on meeting: anywhere, and at a home
 */
const CONT_ANSWER = {
  picks: {
    siege: ['regrowth', 'engineers'], engineers: ['regrowth'], strike: ['regrowth', 'engineers'], trunk: ['codes'],
    convoys: ['foundries', 'patterns', 'crews'], regrowth: ['foundries', 'convoys'], crews: ['interstate', 'foundries', 'patterns', 'convoys'], biofuel: ['patterns'], patterns: ['interstate', 'convoys', 'crews'],
    works: ['convoys', 'crews'], broker: ['patterns', 'convoys', 'trunk', 'works', 'siege'],
  },
  lean: 1, ear: { balanced: 1, turtle: 1, tycoon: 0.6, raider: 0.6, rusher: 0 },
  hits: ['interstate', 'foundries', 'patterns', 'convoys', 'crews', 'siege', 'works', 'trunk', 'strike'], walls: 2,
  pays: ['seawall', 'supply', 'shafts', 'greenbelt', 'keepers'], prey: { raider: 1, tycoon: 0.5 }, most: 3, askLess: 4,
  crews: [1, 2],
};
/** Has everyone heard that side s opened order k (in an earlier year)? */
function contHeard(run, s, k) { return contHas(run, s, k) && contFile(run, s).at[CONT_ORDERS[k].tier] < run.turn; }
/** Do sides a and b hold land next to each other? */
function contNextDoor(run, a, b) { return run.t.some((T, t) => T.owner === a && CONT_MAP.links[t].some((L) => L.kind !== 'below' && run.t[L.to].owner === b)); }
/** The orders of `list` that side s has heard of, the newest first: [{ s: whose, k }]. Never an ally's; foe: only of sides next door that it has no truce with. */
function contHeardOf(run, s, list, foe) {
  const turn = (r) => ((run.seed >>> 0) % 4 + s + r) % 4, all = []; // (opened in the same year: whose comes first differs from one side and campaign to the next)
  for (let r = 0; r < 4; r++) if (r !== s && run.sides[r].alive && !contAllies(run, s).includes(r) && (!foe || (!contFriends(run, s, r) && contNextDoor(run, s, r)))) for (const k of list) if (contHeard(run, r, k)) all.push({ s: r, k, at: contFile(run, r).at[CONT_ORDERS[k].tier] });
  return all.sort((a, b) => b.at - a.at || turn(a.s) - turn(b.s));
}
/** Heard orders (contHeardOf), as they stand in the year's log until the report is read: "{0:siege,2:works}". */
function contCite(list) { return `{${list.map((x) => `${x.s}:${x.k}`).join(',')}}`; }
/** A line with such orders, as side `me` reads it: "our Siege Doctrine" if one of them is its own, else "COBALT's Mountain Works". named: its own by its callsign too (a line that another side says). */
function contWhose(run, line, me, named) {
  return line.replace(/\{([0-3]:[a-z]+(?:,[0-3]:[a-z]+)*)\}/g, (x, l) => {
    const all = l.split(',').map((y) => y.split(':')), [r, k] = all.find((y) => +y[0] === me) || all[0];
    return `${+r === me && !named ? 'our' : contSideName(run, +r) + '\'s'} ${CONT_ORDERS[k].name.replace(/^The /, '')}`;
  });
}
/** What losing territory t would cost its owner by the year, of what its orders pay (those side s has heard of): { n, k: the order that would lose the most }. */
function contOrderLoss(run, s, t) {
  const T = run.t[t], r = T.owner, out = { n: 0, k: '' };
  if (r < 0 || r === s || !run.sides[r].alive) return out;
  const list = CONT_ANSWER.pays.filter((k) => contHeard(run, r, k));
  if (!list.length) return out;
  const name = (k) => (k === 'greenbelt' ? CONT_FACTIONS[2].globe[0] : CONT_ORDERS[k].name), pay = () => new Map(contOrderIncome(run, r));
  const all = pay(); T.owner = -1; const without = pay(); T.owner = r;
  let most = 0;
  for (const k of list) {
    const n = (all.get(name(k)) || 0) - (without.get(name(k)) || 0) + (k === 'keepers' && T.special === 'trade' ? CONT_FX.post - CONT.income.trade : 0);
    if (n > 0) out.n += n;
    if (n > most) { most = n; out.k = k; }
  }
  return out;
}
/** The Warden, once a neighbour's orders hit harder: up to `walls` levels a year on its land facing one (the newest order first), one more than it would build. */
function contWardenWalls(run, s, usual, most) {
  if (run.sides[s].doctrine !== 'turtle') return;
  const all = contHeardOf(run, s, CONT_ANSWER.hits, true);
  for (const by of all.filter((x, i) => all.findIndex((y) => y.s === x.s) === i)) {
    const facing = contHeld(run, s).filter((t) => run.t[t].fort >= usual(t) && run.t[t].fort < Math.min(most, usual(t) + 1) && CONT_MAP.links[t].some((L) => L.kind !== 'below' && run.t[L.to].owner === by.s));
    const up = facing.sort((a, b) => run.t[b].fort - run.t[a].fort || a - b).slice(0, CONT_ANSWER.walls).filter((t) => contFortify(run, s, t));
    if (!up.length) continue;
    contLog(run, `Fortification raised at ${up.map(contName).join(' and ')}, in response to ${contCite([by])}.`, s, true);
    return;
  }
}

/* ------------------------------------------------------------------ the rivals' orders */

/**
 * The rival (or the computer playing your side) picks each open order: which suits its doctrine and where it stands, with a
 * little of the run's chance, and which answers what the others have opened (CONT_ANSWER). In `why`, by the order it
 * picked: the ones it answers (contHeardOf).
 */
function contAiPicks(run, s, why = {}) {
  const S = run.sides[s], d = S.doctrine, held = contHeld(run, s), n = (f) => held.filter(f).length, out = [];
  const war = d === 'rusher' || d === 'raider', like = {
    seawall: n((t) => CONT_MAP.coastal[t]) * 0.45, interstate: war ? 1.6 : 0.9,
    supply: contLinked(run, s).length * 0.3, convoys: war ? 1.8 : 1,
    trunk: war || d === 'balanced' ? 1.6 : 1, engineers: d === 'turtle' || d === 'tycoon' ? 1.5 : 1,
    foundries: war ? 1.8 : 1.1, shafts: n((t) => run.t[t].res) * 0.45,
    patterns: d === 'tycoon' ? 1 : 1.5, salvage: d === 'raider' || d === 'tycoon' ? 1.6 : 0.8,
    works: war ? 1 : 1.6, siege: war ? 1.6 : 1,
    firebreak: 0.8 + 0.5 * n((t) => CONT_MAP.links[t].some((L) => run.t[L.to].murmur > 0)), greenbelt: d === 'turtle' || d === 'tycoon' ? 1.8 : 1.3,
    regrowth: war ? 1 : 1.7, biofuel: war ? 1.6 : 1,
    garden: run.meter >= 30 ? 1.8 : 1, harvest: 1.4,
    station: war ? 1.3 : 1, keepers: 0.4 + 1.2 * n((t) => run.t[t].special === 'trade'),
    codes: 1.3 + 0.4 * contUplinks(run, s), crews: war ? 1.6 : 1,
    broker: war ? 0.8 : 1.5, strike: war ? 1.6 : 1.1,
  };
  const X = CONT_ANSWER, lean = X.lean * (X.ear[d] || 0);
  for (const tier of contWaiting(run, s)) {
    const two = CONT_FACTIONS[S.cs].orders[tier].map((o) => ({ o, v: like[o] + contRand(run) * 0.8, by: lean && X.picks[o] ? contHeardOf(run, s, X.picks[o]) : [] }));
    const best = (f) => two.slice().sort((a, b) => f(b) - f(a))[0], own = best((x) => x.v);
    const got = own.o === 'codes' && contUplinks(run, s) ? own : best((x) => x.v + (x.by.length ? lean : 0)); // (never away from a win in reach)
    if (!contPickOrder(run, s, got.o)) continue;
    out.push(got.o);
    if (got.by.length) why[got.o] = got.by;
  }
  return out;
}
/** The rival calls its once-only orders when they're worth it (contAiPlan). */
function contAiOrders(run, s) {
  const why = {};
  for (const k of contAiPicks(run, s, why)) contLog(run, `Sealed order opened: ${CONT_ORDERS[k].name}${why[k] ? `, in response to ${contCite(why[k])}` : ''}.`, s, true); // (a campaign saved before the factions: its orders open as the year is ended)
  const S = run.sides[s], strong = (r) => contStrength(run, r), ready = (k) => contHas(run, s, k) && !contOrderWhy(run, s, k);
  if (ready('harvest') && (run.turn >= 22 || contHeld(run, s).length >= 9)) contOrderUse(run, s, 'harvest');
  if (ready('garden') && S.reserve >= CONT_FX.garden + 6) {
    const mates = (t) => CONT_MAP.links[t].filter((L) => L.kind !== 'orbit' && run.t[L.to].owner === s).length;
    contOrderUse(run, s, 'garden', contOrderTargets(run, s, 'garden').sort((a, b) => mates(b) - mates(a) || a - b)[0]);
  }
  if (ready('broker')) {
    // with the strongest rival at its borders, once it's outmatched or about to win
    const by = contOrderTargets(run, s, 'broker').filter((r) => contHeld(run, s).some((t) => CONT_MAP.links[t].some((L) => run.t[L.to].owner === r))).sort((a, b) => strong(b) - strong(a) || a - b)[0];
    if (by !== undefined && (S.streak >= 1 || strong(by) > strong(s) * 1.1)) contOrderUse(run, s, 'broker', by);
  }
  if (ready('strike')) {
    const v = (t) => run.t[t].fort * 2 + run.groups.filter((g) => g.at === t).reduce((a, g) => a + g.stars, 0) + (run.t[t].uplink && run.sides[run.t[t].owner].streak >= 1 ? 8 : 0) + (CONT_MAP.links[t].some((L) => run.t[L.to].owner === s) ? 4 : 0);
    contOrderUse(run, s, 'strike', contOrderTargets(run, s, 'strike').sort((a, b) => v(b) - v(a) || a - b)[0]);
  }
}

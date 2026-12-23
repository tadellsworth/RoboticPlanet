'use strict';
/*
 * Terrafall: Contingency, the campaign's engine (CONTINGENCY.md). No screens: js/contingency-ui.js draws it.
 *
 * A run conquers Ithaca I territory by territory, one turn a year on the Arrival clock, from T+1 to T+31. Everything is
 * in the run object (plain JSON: it is the save) and every roll comes from its own seeded generator (run.rng, mulberry32
 * as makeRng in js/util.js, its state kept in the run), so the same seed and the same choices give the same run, on any
 * device, and a later multiplayer globe can share it as orders.
 *
 * The atlas comes from js/contingency-atlas.js (places from tools/atlas/make.py; its rules never change with the picture:
 * tools/contingency-atlas-test.js). The four factions and their sealed orders are js/contingency-orders.js. Sides 0 to 3 are the four vanguards; side 0 is the person playing (human), the others rivals, each with a doctrine (PERSONALITIES in
 * js/defs.js). The Murmur fight as CONT_MURMUR in a battle's sides.
 *
 * A turn (contAdvance moves it on, stopping where the person has something to do):
 *   plan     Income has come in; the person buys (contBuy*), gives orders (contOrder), answers truce offers; End turn
 *            (contEndTurn) moves on.
 *   battles  The rivals spend and give their orders, all orders are revealed together and the moves made; every
 *            contested territory gets a battle. Battles without the person are auto-resolved at once; the person's wait
 *            for Play or Auto-resolve (contAutoResolve, or contBattleResult with a played battle's outcome).
 *   murmur   The Murmur spread, and a level-3 territory may surge into a held neighbour (a battle of its own: the
 *            person's surges wait as battles do).
 *   report   Events, megastructures, truces, the year's report, the win checks; then the next year's income.
 */

const CONT = {
  version: 1,
  saveKey: 'terrafall.contingency',
  slots: 5,               // campaigns kept on this device (the Campaigns screen)
  lastTurn: 31,           // T+31: the window (the last turn), when the turn cap is on
  maxTurns: 120,          // (with the turn cap off: a run still ends somewhere)
  groupCost: 14, fortCost: 5, startGroups: 2, groupsPer: 6, maxGroups: 5, maxFort: 3, maxStars: 5,
  orbitCost: 3, orbitCostCharter: 1,
  income: { plain: 2, res: 3, uplink: 3, trade: 3, landmark: 4 },
  homeLoss: 1 / 3,        // of the Reserve, when a home territory falls
  truceTurns: 5, distrust: 5,
  uplinksToWin: 3, uplinkYears: 3,
  rivalIncome: { easy: 0.8, medium: 0.9, normal: 1.0, hard: 1.15, warlord: 1.3, sovereign: 1.3 },
  rivalBattle: { easy: 0.9, medium: 0.95, normal: 1.0, hard: 1.06, warlord: 1.12, sovereign: 1.12 },
  besideBots: 0.6,        // an ally's Command Group next door joins with this share of its warbots
  playedEdge: 0.92,       // your auto-resolve odds are figured on this much of your strength: a little below playing it
  oddsPow: 2.2,
  meterPerBattle: 2, meterDecay: 1, meterMax: 100,
  spread: { base: 0.1, perMeter: 0.005, rampant: 1.7, slowed: 0.5, grow: 0.4, surge: 0.5, answer: 0.2 },
  megaChance: 0.06, megaChanceArchitect: 0.22,
};
/**
 * How a campaign's clock runs. full: a turn is a year. short (run.opts.short; with several people only): a turn is three,
 * so 11 turns from T+1 to T+31. What goes by the date (the sealed orders, the weapons, what a rival remembers) goes by it
 * there too, and what goes by the turn (income, moves, battles) is as in any campaign, but for these, which make a third of
 * the turns as full a campaign (measured: tools/contingency-factions-test.js balance): groups, the Command Groups each
 * starts with; hold, the turns the Uplinks are held to win; truce, its years; spread, how much likelier the Murmur is to
 * spread; xp, half a star (1) or a whole one (2) for a win auto-resolved.
 */
const CONT_PACE = {
  full: { years: 1, groups: CONT.startGroups, hold: CONT.uplinkYears, truce: CONT.truceTurns, spread: 1, xp: 1 },
  short: { years: 3, groups: 4, hold: 2, truce: 6, spread: 2.2, xp: 2 },
};
function contPace(run) { return run.opts.short ? CONT_PACE.short : CONT_PACE.full; }
/** What a turn is called in this campaign, and a line that says "a year" of what happens every turn, as it goes here. */
function contTurnWord(run) { return run.opts.short ? 'turn' : 'year'; }
function contByTurn(run, text) { return run.opts.short ? text.replace(/\b([Aa]|[Ee]ach|[Tt]his|[Tt]he|[Nn]ext|[Oo]ne) year(?!\w)/g, '$1 turn') : text; }
const CONT_MURMUR = 4; // (a battle's side for the Murmur)
/** The four callsigns and their colours, as LORE.md has them (fixed here: a battle recolours the game's own while it runs). */
const CONT_CS_NAMES = ['COBALT', 'RUBICON', 'VIRIDIAN', 'TYRIAN'];
const CONT_CS_COLORS = ['#38d4ff', '#ff5a6e', '#5be06c', '#b36bff'];
const CONT_DOCTRINES = ['balanced', 'turtle', 'raider', 'rusher', 'tycoon'];
/** Each callsign: who sent it (LORE.md, The four vanguards) and its own card; what it's good and bad at is in CONT_FACTIONS (js/contingency-orders.js). */
const CONT_CALLSIGNS = [
  { who: 'A federation of coastal cities, losing them to the sea and the war. Wrote the Accord\'s road standards.', card: 'road' },
  { who: 'A mountain republic of mining houses. Built most of the war\'s machines, then the Foundry designs.', card: 'surge' },
  { who: 'An agricultural union whose farmland the war burned. Designed the Bio Farms and Agribots.', card: 'reseed' },
  { who: 'A merchant league of orbital stations. Paid for the Pathfinder, back when the powers still cooperated.', card: 'credit' },
];
const CONT_REFITS = {
  heavy:    { name: 'Heavier Kit', cost: 16, desc: '+2 warbots in every battle' },
  outpost:  { name: 'Forward Outpost', cost: 12, desc: 'battles start with an Outpost built' },
  research: { name: 'Sealed Research', cost: 14, desc: 'one Research Lab upgrade, done in every battle (picked as you fit it)' },
  foundry:  { name: 'Foundry Pattern', cost: 18, desc: 'start every battle with a Bot Foundry' },
  torch:    { name: 'Torch Doctrine', cost: 10, desc: 'Torches do more to the Murmur' },
  lift:     { name: 'Orbital Lift Charter', cost: 12, desc: 'moves to Argos cost 1 Reserve instead of 3' },
};
/** Cards: one use each. battle: played in a battle (in auto-resolve, a strength bonus); else used on the globe. own: a callsign's. */
const CONT_CARDS = {
  drop:     { name: 'Orbital Drop', cost: 7, battle: 1.15, desc: 'reinforcements land mid-battle, at a spot you choose' },
  ringfall: { name: 'Called Ringfall', cost: 6, battle: 1.08, globe: 'fort', desc: 'a ringfall strike mid-battle, or −1 fortification on a territory next to yours' },
  ledger:   { name: 'Accord Ledger Deal', cost: 4, globe: 'ledger', desc: 'a big trade at old Accord rates: +10 Reserve while you hold a Trade Post' },
  flare:    { name: 'Corvane Flare', cost: 5, battle: 1.1, desc: 'enemy batteries drain at the start of a battle' },
  silent:   { name: 'Silent Running', cost: 5, globe: 'silent', desc: 'one Command Group moves two borders this turn' },
  road:     { name: 'Road Standard', cost: 5, battle: 1.06, own: 0, desc: 'the battle starts with your base linked to its nearest Stone and Ore by road' },
  surge:    { name: 'Foundry Surge', cost: 6, battle: 1.1, own: 1, desc: 'for the first 5 minutes the Bot Foundry builds at double speed' },
  reseed:   { name: 'Reseed', cost: 6, globe: 'reseed', own: 2, desc: 'a territory you hold loses all its Murmur and grows +1 income for 3 turns' },
  credit:   { name: 'Ledger Credit', cost: 4, globe: 'credit', own: 3, desc: 'buy any card at half price this turn' },
};
const CONT_MEGA = {
  lance:    { name: 'Lance of Corvane', desc: 'every 3 turns, strikes a territory 2 borders away: −1 fortification, and its Command Groups lose a star (yours: you pick the target)' },
  ray:      { name: 'Sundering Ray', desc: 'every 2 turns, quakes a neighbour: −1 Murmur, or −1 enemy fortification (yours: you pick which)' },
  dome:     { name: 'Shield Dome', desc: 'enemy cards can\'t touch this territory; defending here, auto-resolve counts as +1 star' },
  city:     { name: 'Arrival City', desc: '+3 Reserve a turn; counts as fortification level 3' },
  lift:     { name: 'Orbital Lift', desc: 'orbital launch from here (reach Argos), and Orbital Drops cost half' },
  atmos:    { name: 'Atmosphere Engine', desc: 'this territory and its neighbours +1 Reserve; the Murmur can\'t spread into them; rivals\' neighbouring territories −1' },
  deepcore: { name: 'Deep Core', desc: '+3 Reserve, but +1 Murmur on its neighbours each turn' },
  uplink:   { name: 'Great Uplink', desc: 'counts as two Uplinks toward victory' },
};
const CONT_EVENTS = {
  ringfall: { name: 'Ringfall season', line: 'Forecast: a ringfall season. Fresh Ore and Crystal expected in the strike zones; strike sites will pay double. Listen for the Murmur.',
    now: 'Ringfall season. Fresh Crystal in the strike zones: strike sites pay double this year.' },
  flare:    { name: 'Flare year', line: 'Forecast: a Corvane flare year. Battery reserves will drain; every battle will start low. Nothing to do but wait.',
    now: 'Corvane flare year. Battery reserves draining. Every landing starts low.' },
  wren:     { name: 'A Wren year', line: 'Forecast: the Wren is on approach. On schedule, as always. Trade Post deals at half price.',
    now: 'The Wren in orbit, on schedule, as always. Its cargo list: seed stock, school tablets, 4,000 pairs of children\'s shoes. Trade Post deals at half price.' },
  dust:     { name: 'Dust year', line: 'Forecast: Rust front inbound. Visibility zero across the Rust; attacks there will falter. Haulers, hold position.',
    now: 'Dust year. Visibility zero across the Rust. Haulers, hold position.' },
};
/** Each region's resources, dealt to its territories (one each) from the run's seed, and its battle map shapes. */
const CONT_REGION_RES = {
  rust: ['ore', 'ore'], green: ['fiber'], ember: ['fiber', 'stone'], grass: [], black: ['crude'], polar: ['ore'],
  cinder: ['crystal', 'crystal'], steam: ['fuel'], shoals: [], bloom: ['crystal', 'crystal'], hollow: [], argos: [],
};
const CONT_RES_NAMES = { ore: 'Ore', fiber: 'Fiber', stone: 'Stone', crude: 'Crude', fuel: 'Fuel', crystal: 'Crystal' };
/** The fixed places of the atlas (LORE.md, The atlas): the rest is dealt each run. */
const CONT_FIXED = {
  special: { pathfinder: 'pathfinder', passenger: 'passenger', ledger: 'trade', geyser: 'trade' },
  uplinks: ['northcap', 'stillwater', 'lantern', 'lunar'],
  fifthFrom: ['goldleaf', 'foxford', 'herdway', 'windsweep', 'delta', 'heron', 'ringfall', 'ashfield', 'cinderrift', 'terraces', 'southcap'],
  homesFrom: ['redwash', 'dustgate', 'ironbluff', 'tallpine', 'goldleaf', 'foxford', 'herdway', 'windsweep', 'delta', 'heron', 'ringfall', 'ashfield', 'cinderrift', 'terraces'],
  murmurStart: { violet: 2, bloomedge: 2 },
  argos: ['lunar', 'silent'],
};

/* ------------------------------------------------------------------ the atlas as a graph */

/** The atlas, indexed once: territories by index, their links (each { to, kind: 'land'|'sea'|'orbit'|'below' }). */
const CONT_MAP = (() => {
  const T = CONT_TERR.map(([id, name, region, lon, lat], i) => ({ i, id, name, region, lon, lat }));
  const ix = {}; T.forEach((t) => { ix[t.id] = t.i; });
  const links = T.map(() => []);
  const add = (a, b, kind, extra) => { links[ix[a]].push({ to: ix[b], kind, ...extra }); links[ix[b]].push({ to: ix[a], kind, ...extra }); };
  for (const [a, b] of CONT_LAND) add(a, b, 'land');
  for (const [a, b, sea] of CONT_SEA) add(a, b, 'sea', { sea });
  for (const [a, b] of CONT_BELOW) add(a, b, 'below');
  for (const [a, b] of CONT_ORBIT) add(a, b, 'orbit');
  const coastal = T.map(() => false);
  for (const [a, b] of CONT_SEA) { coastal[ix[a]] = true; coastal[ix[b]] = true; }
  for (const id of ['delta', 'heron', 'palmkeys', 'lantern']) coastal[ix[id]] = true;
  return { T, ix, links, coastal, n: T.length, hollow: ix.hollow, argos: CONT_FIXED.argos.map((id) => ix[id]) };
})();
function contName(t) { return CONT_MAP.T[t].name; }
function contIsArgos(t) { return CONT_MAP.argos.includes(t); }
/** A territory's name to start a sentence with ("The Delta"). */
function contNameCap(t) { const n = contName(t); return n[0].toUpperCase() + n.slice(1); }

/* ------------------------------------------------------------------ the run's seeded rolls */

/** The run's next roll in [0, 1): mulberry32, its state in run.rng (saved with the run). */
function contRand(run) {
  let a = (run.rng = (run.rng + 0x6D2B79F5) | 0);
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function contPick(run, arr) { return arr[Math.floor(contRand(run) * arr.length)]; }
function contShuffle(run, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(contRand(run) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** A number from the seed and a few integers (for the battles' map seeds: fixed by the run). */
function contHash(...k) { let h = 2166136261; for (const v of k) { h ^= v >>> 0; h = Math.imul(h, 16777619); h ^= h >>> 13; } return h >>> 0; }

/* ------------------------------------------------------------------ a new run */

/**
 * A new run. opts: seed (a number; else 1), callsign (0..3: yours), difficulty (a DIFFICULTY key), doctrines (the
 * other three sides' doctrines in callsign order, each a PERSONALITIES key or 'random'; default all random, each
 * different), murmur ('off' | 'normal' | 'rampant'), events (true), turnCap (true), ironman (false), watch (true: the
 * computer plays your side as well, with doctrine opts.youDoctrine: tests and Observer).
 * people: two to four people on one globe (js/contingency-mp.js), a list of { cs, name, team }: they take the first sides,
 * in that order, and the computer the rest (doctrines: theirs, in callsign order). The run then has `mp` (see contPeople).
 */
function contNewRun(opts = {}) {
  const seed = (opts.seed >>> 0) || 1;
  const run = {
    v: CONT.version, seed, rng: (seed ^ 0x5eed1e55) | 0, turn: 1, phase: 'plan', over: null,
    opts: { difficulty: DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal', murmur: ['off', 'normal', 'rampant'].includes(opts.murmur) ? opts.murmur : 'normal',
      events: opts.events !== false, turnCap: opts.turnCap !== false, ironman: !!opts.ironman, watch: !!opts.watch, ...(opts.short ? { short: true } : {}) },
    sides: [], t: [], groups: [], nextGroup: 1, orders: {}, battles: [], battleN: 0,
    meter: 0, meterMax: 0, hollowDone: 0, event: null, nextEvent: null,
    truces: [], alliance: null, offers: [], window: false,
    log: [], reports: [], stats: { battles: 0, played: 0, peak: [0, 0, 0, 0] },
  };
  const people = Array.isArray(opts.people) && opts.people.length > 1 ? opts.people : null;
  const first = people ? people.map((P) => clamp(P.cs | 0, 0, 3)) : [clamp(opts.callsign | 0, 0, 3)];
  // the sides: you (or everyone playing) first, then the other callsigns in order, each with a doctrine (random: each different)
  const others = [0, 1, 2, 3].filter((c) => !first.includes(c));
  const want = Array.isArray(opts.doctrines) ? opts.doctrines : [];
  const used = new Set(want.filter(isDoctrine));
  const docs = others.map((c, k) => {
    if (isDoctrine(want[k])) return want[k];
    const free = CONT_DOCTRINES.filter((d) => !used.has(d));
    const d = contPick(run, free.length ? free : CONT_DOCTRINES); used.add(d); return d;
  });
  const youDoc = isDoctrine(opts.youDoctrine) ? opts.youDoctrine : 'balanced';
  [...first, ...others].forEach((cs, s) => run.sides.push({
    cs, doctrine: s < first.length ? (run.opts.watch ? youDoc : null) : docs[s - first.length], human: s < first.length && !run.opts.watch,
    reserve: 10, refits: [], cards: [], credit: false, home: -1, alive: true, streak: 0, trustUntil: 0, broke: 0, out: 0,
  }));
  if (people) {
    run.mp = { names: people.map((P) => String(P.name || '').slice(0, 16)) };
    if (people.some((P) => Number.isInteger(P.team))) run.mp.teams = run.sides.map((S, s) => (people[s] && Number.isInteger(people[s].team) ? people[s].team : -1 - s));
    run.pacts = []; run.carry = [];
  }
  // the territories: fixed places, then the dealt ones
  const M = CONT_MAP;
  for (const T of M.T) {
    run.t.push({ owner: -1, fort: 0, murmur: 0, res: null, special: CONT_FIXED.special[T.id] || null, uplink: false, home: -1, mega: null, megaAt: 0, reseed: 0 });
  }
  for (const id of CONT_FIXED.uplinks) run.t[M.ix[id]].uplink = true;
  for (const [region, res] of Object.entries(CONT_REGION_RES)) {
    const ts = contShuffle(run, M.T.filter((T) => T.region === region && !run.t[T.i].special).map((T) => T.i));
    res.forEach((r, k) => { if (ts[k] !== undefined) run.t[ts[k]].res = r; });
  }
  // the homes: four, at least three borders apart, dealt to the sides
  const homes = contDealHomes(run);
  contShuffle(run, homes).forEach((h, s) => {
    const T = run.t[h]; T.owner = s; T.home = s; T.fort = 2; run.sides[s].home = h;
  });
  // the fifth Uplink, somewhere no one starts
  const fifth = CONT_FIXED.fifthFrom.map((id) => M.ix[id]).filter((i) => run.t[i].home < 0);
  run.t[contPick(run, fifth)].uplink = true;
  // the Murmur
  if (run.opts.murmur !== 'off') {
    for (const [id, l] of Object.entries(CONT_FIXED.murmurStart)) run.t[M.ix[id]].murmur = l;
    // the ground answers the Uplinks' signal (LORE.md): every Uplink on the planet starts with the Murmur under it
    run.t.forEach((T, i) => { if (T.uplink && !contIsArgos(i)) T.murmur = Math.max(T.murmur, 1); });
  }
  run.t[M.hollow].murmur = 3;
  // the Command Groups: two each, at home
  for (let s = 0; s < 4; s++) for (let k = 0; k < contPace(run).groups; k++) contAddGroup(run, s, run.sides[s].home, 1);
  contBeginTurn(run);
  return run;
}

/** Four home territories, each at least three borders from the others (by any link a group can cross). */
function contDealHomes(run) {
  const from = CONT_FIXED.homesFrom.map((id) => CONT_MAP.ix[id]);
  const D = from.map((a) => contDistances([a]));
  for (let tries = 0; tries < 400; tries++) {
    const pick = [];
    for (const k of contShuffle(run, from.map((_, k) => k))) {
      if (pick.every((j) => D[j][from[k]] >= 3)) pick.push(k);
      if (pick.length === 4) return pick.map((k) => from[k]);
    }
  }
  return from.slice(0, 4); // (never: the atlas has room for four)
}

/** Borders from a set of territories to every other, by land, sea, orbit (not into the Hollow). */
function contDistances(starts) {
  const d = new Array(CONT_MAP.n).fill(99), q = [];
  for (const s of starts) { d[s] = 0; q.push(s); }
  while (q.length) {
    const a = q.shift();
    for (const L of CONT_MAP.links[a]) if (L.kind !== 'below' && d[L.to] > d[a] + 1) { d[L.to] = d[a] + 1; q.push(L.to); }
  }
  return d;
}

function contAddGroup(run, side, at, stars) {
  const g = { id: run.nextGroup++, side, at, stars: stars || 1, xp: 0 };
  run.groups.push(g);
  return g;
}

/* ------------------------------------------------------------------ who plays a side */

/*
 * A solo run has one person, in side 0 (none in a watched one). With several people (run.mp, js/contingency-mp.js) theirs
 * are the sides with `human` set, whichever they are; `away` on one of those means its person isn't here, and the computer
 * holds its ground: it defends, orders nothing and spends nothing. run.mp: names (each side's person), teams (a number a
 * side: the same number wins together; none: every side for itself), me (this device's side: never read by the rules, only
 * by its screens and its Campaigns list).
 */
/** The sides people play, in order. */
function contPeople(run) { return [0, 1, 2, 3].filter((s) => run.sides[s].human); }
/** Is a person at side s's controls now (theirs, and they're here)? */
function contHere(run, s) { const S = s >= 0 && run.sides[s]; return !!S && S.human && !S.away; }
/** Does the report speak for side s ("Home territory lost", not "COBALT lost its home territory")? Yours; everyone's own with several people. */
function contOurs(run, s) { return run.mp ? s >= 0 && s < 4 && run.sides[s].human : s === 0; }
/** Is side s a rival, whose income and battles the difficulty weighs (never your side, nor the computer playing it in tests)? */
function contIsRival(run, s) { return !run.sides[s].human && (s !== 0 || !!run.mp); }
/** This device's side: 0, or with several people the one its person plays. For the screens only. */
function contMe(run) { return run && run.mp && Number.isInteger(run.mp.me) ? run.mp.me : 0; }

/* ------------------------------------------------------------------ what a side has */

function contHeld(run, s) { const out = []; run.t.forEach((T, i) => { if (T.owner === s) out.push(i); }); return out; }
function contGroups(run, s) { return run.groups.filter((g) => g.side === s); }
function contGroupAt(run, t, s) { return run.groups.filter((g) => g.at === t && (s === undefined || g.side === s)); }
function contGroup(run, id) { return run.groups.find((g) => g.id === id) || null; }
/** How many Command Groups side s may have: 2, +1 for every 6 territories, at most 5. */
function contGroupCap(run, s) { return Math.min(CONT.maxGroups, contPace(run).groups + Math.floor(contHeld(run, s).length / CONT.groupsPer)); }
/** Can side s buy a Command Group now? (A rival with no home left can't.) */
function contCanBuyGroup(run, s) {
  const S = run.sides[s];
  if (!S.alive || contGroups(run, s).length >= contGroupCap(run, s) || !contHeld(run, s).length) return false;
  if (!S.human && !(S.home >= 0 && run.t[S.home].owner === s)) return false;
  return S.reserve >= contGroupCost(run, s);
}
/** The fortification a territory counts as (Arrival City counts as 3). */
function contFortOf(run, t) { const T = run.t[t]; return T.mega === 'city' ? Math.max(3, T.fort) : T.fort; }
/** Uplinks side s holds (a Great Uplink counts twice). */
function contUplinks(run, s) { let n = 0; run.t.forEach((T) => { if (T.owner === s && T.uplink) n += T.mega === 'uplink' ? 2 : 1; }); return n; }
/** Uplinks toward side s's win: its own and, while allied, its ally's. */
function contUplinksToward(run, s) { return contAllies(run, s).reduce((n, a) => n + contUplinks(run, a), contUplinks(run, s)); }
/** Resource types side s holds: each adds that good to every battle's starting stock (supply lines). */
function contSupply(run, s) { const set = new Set(); run.t.forEach((T) => { if (T.owner === s && T.res) set.add(T.res); }); return [...set].sort(); }
/** Can side s launch to orbit from territory t (the Pathfinder's site, its own Orbital Lift, or any land of the Station Keepers)? */
function contLaunch(run, t) { return CONT_MAP.T[t].id === 'pathfinder' || run.t[t].mega === 'lift' || (!contIsArgos(t) && t !== CONT_MAP.hollow && contHas(run, run.t[t].owner, 'station')); }

/** A territory's Reserve a turn for its owner (CONTINGENCY.md: the income table; the Murmur, megastructures, the year). */
function contIncomeOf(run, t) {
  const T = run.t[t], I = CONT.income, M = CONT_MAP;
  if (T.owner < 0) return 0;
  let v = T.special === 'pathfinder' || T.special === 'passenger' ? I.landmark : T.special === 'trade' ? I.trade : T.uplink ? I.uplink : T.res ? I.res : I.plain;
  if (T.special === 'trade' && run.sides[T.owner].cs === 3) v += contHas(run, T.owner, 'keepers') ? CONT_FX.post - I.trade : 1; // (TYRIAN: better rates; Ledger Keepers)
  if (run.event === 'ringfall' && M.T[t].region === 'cinder' && T.res === 'crystal') v *= 2;
  v -= T.murmur;
  if (T.mega === 'city' || T.mega === 'deepcore') v += 3;
  if (T.reseed > 0) v += 1;
  for (const L of M.links[t]) {
    const N = run.t[L.to];
    if (N.mega === 'atmos' && L.kind !== 'orbit') v += N.owner === T.owner ? 1 : N.owner >= 0 && !contFriends(run, N.owner, T.owner) ? -1 : 0;
  }
  if (T.mega === 'atmos') v += 1;
  return v;
}
function contIncome(run, s) {
  let v = 0;
  run.t.forEach((T, i) => { if (T.owner === s) v += contIncomeOf(run, i); });
  for (const [, n] of contOrderIncome(run, s)) v += n;
  if (contIsRival(run, s)) v *= CONT.rivalIncome[run.opts.difficulty];
  return Math.max(0, Math.round(v));
}

/* ------------------------------------------------------------------ truces and alliances */

function contTruce(run, a, b) { return run.truces.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)) || null; }
/** The alliance side s is in (one at a time), or null: run.alliance, or with several people one of run.pacts. */
function contAlliance(run, s) { return (run.pacts || (run.alliance ? [run.alliance] : [])).find((A) => A.a === s || A.b === s) || null; }
/** Side s's allies: its teammates (run.mp.teams), and the side it's in an alliance with. */
function contAllies(run, s) {
  const out = contTeam(run, s).filter((x) => x !== s), A = contAlliance(run, s), b = A ? (A.a === s ? A.b : A.a) : -1;
  if (b >= 0 && !out.includes(b)) out.push(b);
  return out;
}
function contAlly(run, s) { const a = contAllies(run, s); return a.length ? a[0] : -1; }
/** The sides that win together with side s, itself among them. (An alliance isn't one: it ends when a win is near.) */
function contTeam(run, s) { const T = run.mp && run.mp.teams; return T && s >= 0 && s < 4 ? [0, 1, 2, 3].filter((x) => x === s || T[x] === T[s]) : [s]; }
/** Sides that won't move into each other's territory: a truce, or allies. */
function contFriends(run, a, b) { return a === b || !!contTruce(run, a, b) || contAllies(run, a).includes(b); }

/** What a rival makes of a truce from side s, now: { yes, price, line }. Steward, Warden, Architect, Salvager, Herald. */
function contTruceAnswer(run, rival, s, price) {
  const R = run.sides[rival], d = R.doctrine, P = PERSONALITIES[d];
  if (run.sides[s].trustUntil > run.turn) return { yes: false, line: 'Truce breach on record. Request denied.' };
  if (contTruce(run, rival, s) || contAllies(run, rival).includes(s)) return { yes: false, line: 'A truce is already in force.' };
  if (run.sides[s].streak >= 1 || R.streak >= 1) return { yes: false, line: `${R.streak >= 1 ? 'We are' : 'You are'} transmitting. No truce until it is settled.` }; // (it would end at once: contTruceNotice)
  const heard = (...k) => k.find((x) => contHeard(run, s, x)); // (what side s has opened, once everyone has read of it: CONT_ANSWER)
  if (d === 'rusher') return { yes: false, line: 'Arrival in one day. No delay authorised.' };
  if (d === 'balanced') {
    const clears = heard('garden', 'firebreak'), yes = contStrength(run, s) >= contStrength(run, rival) * 1.25 || run.meter >= (clears ? 30 : 50);
    return { yes, line: yes && clears ? `${CONT_ORDERS[clears].name} serves the settlement clause. A truce is logged.` : yes ? 'Accord clause 4: parties shall settle disputes by arbitration. A truce is logged.' : 'The tribunal finds no grounds for a truce at this time.' };
  }
  if (d === 'turtle') {
    const home = R.home, at = (t) => CONT_MAP.links[t].some((L) => run.t[L.to].owner === s), gate = home >= 0 && at(home);
    const near = !gate && home >= 0 && !!heard('siege') && CONT_MAP.links[home].some((L) => at(L.to)); // (Siege Doctrine: two borders off is too near)
    return { yes: !gate && !near, line: gate ? 'You stand at our gate. No truce.' : near ? 'Siege Doctrine, two borders from our gate. No truce.' : `Line held. Truce accepted. Day ${contWardenDay(run)}.` };
  }
  if (d === 'tycoon') { const good = heard(...CONT_ANSWER.pays), ask = good ? CONT_ANSWER.askLess : 6; return { yes: price >= ask, price: ask, line: price >= ask ? (good ? `${CONT_ORDERS[good].name}: a sound neighbour. Terms accepted.` : 'A sound investment. Terms accepted.') : `Peace has a price. ${ask} Reserve.` }; }
  if (d === 'raider') { const ask = 4; return { yes: price >= ask, price: ask, fickle: true, line: price >= ask ? 'Payment received. We\'ll stay off your roads. For now.' : `Truces cost ${ask}. Everything costs something.` }; }
  return { yes: false, line: '' };
}
function contWardenDay(run) { return String(12054 + (run.turn - CONT.lastTurn) * 365).replace(/\B(?=(\d{3})+$)/g, ','); }

/** Side s offers rival a truce, paying price Reserve if asked. Returns the answer; a yes starts it at once. */
function contOfferTruce(run, s, rival, price = 0) {
  if (run.phase !== 'plan' || rival === s || !run.sides[rival].alive) return { yes: false, line: '' };
  const A = contTruceAnswer(run, rival, s, price);
  if (A.yes) {
    const pay = A.price || 0;
    if (run.sides[s].reserve < pay) return { yes: false, line: 'Not enough Reserve.' };
    run.sides[s].reserve -= pay; run.sides[rival].reserve += pay;
    run.truces.push({ a: s, b: rival, left: contPace(run).truce, fickle: !!A.fickle, since: run.turn });
    contLog(run, `Truce with ${contSideName(run, rival)} for ${contPace(run).truce} years${pay ? ` (${pay} Reserve paid)` : ''}.`, s);
  }
  return A;
}
/** Answer an offer in run.offers (a rival's truce or alliance). */
function contAnswer(run, k, yes) {
  const O = run.offers[k];
  if (!O || run.phase !== 'plan') return false;
  run.offers.splice(k, 1);
  if (yes) contAgree(run, O);
  return true;
}
/** Offer O (to, from, kind) is taken: the truce or the alliance is in force. */
function contAgree(run, O) {
  if (O.kind === 'truce') { run.truces.push({ a: O.to, b: O.from, left: contPace(run).truce, fickle: false, since: run.turn }); contDealLog(run, O.to, O.from, (n) => `Truce with ${n} for ${contPace(run).truce} years.`); }
  if (O.kind === 'alliance' && !(run.mp ? contAllies(run, O.to).length || contAllies(run, O.from).length : run.alliance)) {
    run.truces = run.truces.filter((x) => !((x.a === O.to && x.b === O.from) || (x.a === O.from && x.b === O.to)));
    const A = { a: O.to, b: O.from, since: run.turn, ending: 0 };
    if (run.mp) run.pacts.push(A); else run.alliance = A;
    contDealLog(run, O.to, O.from, (n) => `Alliance with ${n}, for the run. Allied Uplinks count together.`);
  }
}
/** A deal between sides a and b, said to a and, if it's a person's too, to b: line(the other's name). */
function contDealLog(run, a, b, line, big) {
  contLog(run, line(contSideName(run, b)), a, big);
  if (run.mp && contOurs(run, b)) contLog(run, line(contSideName(run, a)), b, big);
}
/** Side s breaks its truce with rival: its groups lose a star in morale, and no rival offers it a truce for 5 years. */
function contBreakTruce(run, s, rival) {
  const T = contTruce(run, s, rival);
  if (!T || T.firm) return false; // (firm: the Truce Broker's, for its whole term)
  run.truces.splice(run.truces.indexOf(T), 1);
  for (const g of contGroups(run, s)) g.stars = Math.max(1, g.stars - 1);
  run.sides[s].trustUntil = run.turn + CONT.distrust; run.sides[s].broke++;
  const theirs = `${contSideName(run, s)} broke its truce with ${contSideName(run, rival)}. Truce breach logged for review by the Accord tribunal.`;
  if (contOurs(run, s)) contLog(run, `Truce with ${contSideName(run, rival)} ended by us. Truce breach logged for review by the Accord tribunal.`, s, !!run.mp, run.mp ? [rival] : [], theirs);
  else contLog(run, theirs, run.mp ? rival : 0);
  return true;
}

/**
 * With an Uplink win near, an ordinary truce ends, so that nobody wins behind one: with a year's notice as either side
 * (or its team) starts transmitting, or at once where the next year could win it: TYRIAN with its second order still to
 * pick may yet open Pathfinder Codes. (The Truce Broker's stands. Alliances: contYearEnd.)
 */
function contTruceNotice(run) {
  const years = (s) => (contIsCs(run, s, 3) && !run.opts.short && !contFile(run, s).p[1] ? CONT_FX.codeYears : contUplinkYears(run, s));
  for (const x of run.truces.slice()) {
    if (x.firm || !run.sides[x.a].alive || !run.sides[x.b].alive) continue;
    const left = Math.min(...[x.a, x.b].flatMap((s) => contTeam(run, s)).map((s) => (run.sides[s].streak >= 1 ? years(s) - run.sides[s].streak : Infinity)));
    if (left === Infinity || (x.notice && left > 1)) continue;
    const r = (run.mp ? run.sides[x.a].human : x.a === 0) ? x.b : x.a, other = r === x.a ? x.b : x.a, w = contTurnWord(run);
    if (left > 1) { x.notice = true; x.left = Math.min(x.left, contPace(run).years); } else run.truces.splice(run.truces.indexOf(x), 1);
    contDealLog(run, other, r, (n) => (left > 1 ? `Truce with ${n}: notice served, as an Uplink win is near. It ends next ${w}.` : `Truce with ${n} ended: an Uplink win could be a ${w} away.`), true);
  }
}

/* ------------------------------------------------------------------ the turn */

/** Income, truce offers: the start of a year (phase plan). */
function contBeginTurn(run) {
  run.phase = 'plan'; run.orders = {}; run.battles = []; run.offers = []; run.year = []; run.aims = {};
  if (run.carryOffer) { run.offers.push(run.carryOffer); run.carryOffer = null; }
  if (run.mp) { run.offers.push(...run.carry); run.carry = []; }
  run.event = run.nextEvent; run.nextEvent = null;
  for (let s = 0; s < 4; s++) {
    const S = run.sides[s];
    S.credit = false; S.silent = null;
    if (!S.alive) continue;
    const inc = contIncome(run, s);
    S.reserve += inc; S.lastIncome = inc;
  }
  contOrdersTurn(run); // (the milestones, the sealed orders opening, the rivals' picks: js/contingency-orders.js)
  // a rival may offer you a truce (the Steward, when you're clearly stronger or the Murmur meter is high)
  for (const s of run.mp ? contPeople(run) : [0]) if (run.sides[s].alive && run.sides[s].trustUntil <= run.turn) for (let r = 0; r < 4; r++) {
    const R = run.sides[r];
    if (r === s || R.human || !R.alive || R.doctrine !== 'balanced' || contTruce(run, s, r) || contAllies(run, s).includes(r) || run.sides[s].streak || R.streak) continue; // (nor with an Uplink win near: contTruceNotice)
    if (contStrength(run, s) >= contStrength(run, r) * 1.4 || run.meter >= 60) run.offers.push({ kind: 'truce', from: r, to: s, line: 'Accord clause 4: parties shall settle disputes by arbitration. We propose a truce of ' + (run.opts.short ? 'six' : 'five') + ' years.' });
  }
  // the AI answers its own offers when the computer plays your side
  if (!run.mp && !run.sides[0].human) contAutoAnswer(run, 0);
}

/** End turn (the people's orders are in): the rivals spend and order, everything moves at once, the battles are set. */
function contEndTurn(run) {
  if (run.phase !== 'plan') return false;
  run.offers = []; // (unanswered offers lapse)
  for (let s = 0; s < 4; s++) if (run.sides[s].alive && !run.sides[s].human) contAiPlan(run, s);
  contMoves(run);
  run.phase = 'battles';
  contAdvance(run);
  return true;
}

/** Moves the turn on until the person has something to do (a battle of theirs, or the next year's plan), or it's over. */
function contAdvance(run) {
  for (let guard = 0; guard < 20; guard++) {
    if (run.phase === 'battles' || run.phase === 'surges') {
      for (const b of run.battles) if (!b.result && !b.human) contResolve(run, b, null);
      if (run.battles.some((b) => !b.result)) return 'battle';
      if (run.phase === 'battles') { contAfterBattles(run); run.phase = 'murmur'; continue; }
      run.phase = 'report'; continue;
    }
    if (run.phase === 'murmur') { contMurmurSpread(run); run.phase = 'surges'; continue; }
    if (run.phase === 'report') {
      contYearEnd(run);
      if (run.over) { run.phase = 'over'; return 'over'; }
      run.turn += contPace(run).years;
      contBeginTurn(run);
      return 'plan';
    }
    return run.phase;
  }
  return run.phase;
}

/* ------------------------------------------------------------------ spending */

function contSpend(run, s, n) { const S = run.sides[s]; if (S.reserve < n) return false; S.reserve -= n; return true; }
/** Buy a Command Group: lands at 1 star in territory t, which side s holds. */
function contBuyGroup(run, s, t) {
  if (run.phase !== 'plan' || run.t[t].owner !== s) return false;
  if (!contCanBuyGroup(run, s)) return false;
  contSpend(run, s, contGroupCost(run, s));
  const g = contAddGroup(run, s, t, 1);
  if (contOurs(run, s)) contLog(run, `Reserve Command Base readied at ${contName(t)}.`, s);
  return g;
}
/** Fortify territory t one level (up to 3). */
function contFortify(run, s, t) {
  const T = run.t[t];
  if (run.phase !== 'plan' || T.owner !== s || T.fort >= CONT.maxFort || !contSpend(run, s, contFortCost(run, s))) return false;
  T.fort++;
  return true;
}
/** Buy refit k for side s (Sealed Research: `pick`, the Research Lab upgrade it seals, a TECHS key; Power Tools unpicked). */
function contBuyRefit(run, s, k, pick) {
  const S = run.sides[s], R = CONT_REFITS[k];
  if (run.phase !== 'plan' || !R || S.refits.includes(k) || !contSpend(run, s, R.cost)) return false;
  S.refits.push(k); S.refits.sort();
  if (k === 'research') S.sealed = TECH_ORDER.includes(pick) ? pick : 'tools';
  return true;
}
/** What a card costs side s now (Ledger Credit: half; a Wren year: the Ledger Deal at half; an Orbital Lift or Station Keepers: Drops at half; TYRIAN's first of the year: 2 less). */
function contCardCost(run, s, k) {
  const C = CONT_CARDS[k];
  let c = C.cost;
  if (run.sides[s].credit) c = Math.ceil(c / 2);
  if (k === 'ledger' && run.event === 'wren') c = Math.ceil(c / 2);
  if (k === 'drop' && (contHas(run, s, 'station') || run.t.some((T) => T.owner === s && T.mega === 'lift'))) c = Math.ceil(c / 2);
  if (contIsCs(run, s, 3) && contFile(run, s).card !== run.turn) c = Math.max(1, c - CONT_FX.cardOff);
  return c;
}
/** Cards side s can buy: the five shared ones and its callsign's own. */
function contCardsFor(run, s) { return Object.keys(CONT_CARDS).filter((k) => CONT_CARDS[k].own === undefined || CONT_CARDS[k].own === run.sides[s].cs); }
function contBuyCard(run, s, k) {
  if (run.phase !== 'plan' || !contCardsFor(run, s).includes(k) || run.sides[s].cards.length >= 6) return false;
  if (!contSpend(run, s, contCardCost(run, s, k))) return false;
  contFile(run, s).card = run.turn;
  run.sides[s].cards.push(k);
  return true;
}
/**
 * Use a globe card (ringfall on a territory, ledger, silent on a group, reseed on a territory, credit). Battle cards are
 * given to a battle instead (contBattleCard).
 */
function contUseCard(run, s, k, target) {
  const S = run.sides[s], C = CONT_CARDS[k], at = S.cards.indexOf(k);
  if (run.phase !== 'plan' || at < 0 || !C || !C.globe) return false;
  if (C.globe === 'fort') {
    const T = run.t[target];
    if (!T || T.owner === s || T.owner < 0 || T.mega === 'dome' || T.fort <= 0 || contFriends(run, s, T.owner)) return false;
    if (!CONT_MAP.links[target].some((L) => run.t[L.to].owner === s && L.kind !== 'below')) return false;
    T.fort--;
    contLog(run, `Called ringfall on ${contName(target)}. Fortification reduced.`, s);
  } else if (C.globe === 'ledger') {
    if (!run.t.some((T) => T.owner === s && T.special === 'trade')) return false;
    S.reserve += 10;
    contLog(run, 'Accord Ledger deal closed at the old rates. Reserve +10.', s);
  } else if (C.globe === 'silent') {
    const g = contGroup(run, target);
    if (!g || g.side !== s) return false;
    S.silent = g.id;
  } else if (C.globe === 'reseed') {
    const T = run.t[target];
    if (!T || T.owner !== s) return false;
    contQuell(run, target, s, 3); T.reseed = 3;
    contLog(run, `${contNameCap(target)} reseeded. The Bloom burned back; the ground takes.`, s);
  } else if (C.globe === 'credit') {
    S.credit = true;
  }
  S.cards.splice(at, 1);
  return true;
}

/* ------------------------------------------------------------------ orders */

/** The links group g can cross from territory a now: each { to, kind, cost }. */
function contMovesFrom(run, s, a) {
  const out = [];
  for (const L of CONT_MAP.links[a]) {
    if (L.kind === 'orbit') continue;
    if (L.kind === 'below' && (run.hollowDone || CONT_MAP.T[a].id !== 'violet')) continue;
    out.push({ to: L.to, kind: L.kind, cost: 0 });
  }
  // orbit: from a launch site to Argos, and from Argos back to any launch site side s holds
  const cost = run.sides[s].refits.includes('lift') ? CONT.orbitCostCharter : CONT.orbitCost;
  if (contLaunch(run, a)) for (const m of CONT_MAP.argos) out.push({ to: m, kind: 'orbit', cost });
  if (contIsArgos(a)) run.t.forEach((T, i) => { if (T.owner === s && contLaunch(run, i)) out.push({ to: i, kind: 'orbit', cost }); });
  return out;
}
/** May side s's group move into territory t (not a friend's)? */
function contMayEnter(run, s, t) {
  const o = run.t[t].owner;
  return !(o >= 0 && o !== s && contFriends(run, s, o));
}
/**
 * Order group id along path: one territory, or more where contPathBy allows it (Silent Running, COBALT's Through Road,
 * The Grand Trunk once a year: all but the last must be yours). An empty path cancels its order. Returns true if the
 * order stands.
 */
function contOrder(run, id, path) {
  const g = contGroup(run, id);
  if (!g || run.phase !== 'plan') return false;
  delete run.orders[id];
  if (!path || !path.length) return true;
  const s = g.side, S = run.sides[s];
  const by = contPathBy(run, id, path);
  if (!by || (by === 'trunk' && contTrunkUsed(run, s, id))) return false;
  let at = g.at, cost = 0;
  for (const t of path) { cost += contMovesFrom(run, s, at).find((x) => x.to === t).cost; at = t; }
  if (cost > S.reserve - contOrderCost(run, s)) return false;
  run.orders[id] = path.slice();
  return true;
}
/** Reserve side s's orders will cost (orbit). */
function contOrderCost(run, s) {
  let c = 0;
  for (const [id, path] of Object.entries(run.orders)) {
    const g = contGroup(run, +id);
    if (!g || g.side !== s) continue;
    let at = g.at;
    for (const t of path) { const m = contMovesFrom(run, s, at).find((x) => x.to === t); c += m ? m.cost : 0; at = t; }
  }
  return c;
}

/**
 * (With several people) Allies ordered onto the same ground don't fight each other for it: the stronger goes in, and the
 * other's Command Groups stop next door, on ground of their own, from where they fight beside it (contHelpers). Whoever
 * stands there already goes first; as strong as each other, the one that holds less. (The Hollow takes an assault each.)
 */
function contSideBySide(run) {
  for (let t = 0; t < CONT_MAP.n; t++) {
    if (t === CONT_MAP.hollow) continue;
    const by = {}, at = {};
    for (const g of run.groups) {
      const P = run.orders[g.id], go = P && P.length ? P[P.length - 1] : g.at;
      if (go !== t || run.t[t].owner === g.side || !contMayEnter(run, g.side, t)) continue;
      (by[g.side] = by[g.side] || []).push(g);
      if (go === g.at) at[g.side] = 1;
    }
    const sides = [0, 1, 2, 3].filter((s) => by[s]), might = (s) => by[s].reduce((n, g) => n + contWarbots(run, g), 0);
    const first = (a, b) => (at[b] || 0) - (at[a] || 0) || might(b) - might(a) || contHeld(run, a).length - contHeld(run, b).length || a - b;
    for (const s of sides) {
      const lead = sides.filter((x) => x === s || contAllies(run, s).includes(x)).sort(first)[0];
      if (lead === s || at[s]) continue;
      for (const g of by[s]) { const P = run.orders[g.id].slice(0, -1); if (P.length) run.orders[g.id] = P; else delete run.orders[g.id]; }
      contLog(run, `${contNameCap(t)}: ${contSideName(run, lead)} had orders for it too, and goes in. Our Command Group holds next door, to fight beside them.`, s, true, [lead], `${contNameCap(t)}: ${contSideName(run, s)} had orders for it too. Its Command Group holds next door, to fight beside us.`);
    }
  }
}

/** All orders revealed at once: every group moves, then each contested territory gets a battle. */
function contMoves(run) {
  const from = {};
  if (run.mp) contSideBySide(run);
  // pay for orbit, drop orders that no longer stand (a truce made since), then move
  for (let s = 0; s < 4; s++) {
    const c = contOrderCost(run, s);
    if (c) run.sides[s].reserve = Math.max(0, run.sides[s].reserve - c);
  }
  const moved = new Set();
  for (const g of run.groups) {
    const path = run.orders[g.id];
    if (!path || !contMayEnter(run, g.side, path[path.length - 1])) continue;
    from[g.id] = g.at; g.at = path[path.length - 1]; moved.add(g.id);
  }
  run.moved = [...moved];
  if (run.mp) run.mp.moves = run.moved.map((id) => [contGroup(run, id).side, from[id], ...run.orders[id]]); // (shown to everyone at the reveal)
  run.battles = [];
  for (let t = 0; t < CONT_MAP.n; t++) {
    const T = run.t[t], here = contGroupAt(run, t);
    if (!here.length) continue;
    const sides = [...new Set(here.map((g) => g.side))].sort((a, b) => a - b);
    const intruders = sides.filter((s) => s !== T.owner);
    if (!intruders.length) continue;
    const groups = {}; for (const s of sides) groups[s] = here.filter((g) => g.side === s).map((g) => g.id);
    if (t === CONT_MAP.hollow) { for (const s of sides) contNewBattle(run, t, 'hollow', [s, CONT_MURMUR], -1, { [s]: groups[s] }, from); continue; }
    if (T.owner >= 0) {
      const garrison = groups[T.owner] || contFortOf(run, t) > 0;
      if (!garrison && intruders.length === 1) { contTake(run, t, intruders[0], 'walk'); continue; }
      contNewBattle(run, t, garrison ? 'assault' : 'claim', garrison ? [T.owner, ...intruders] : intruders, garrison ? T.owner : -1, groups, from);
      continue;
    }
    if (sides.length === 1) {
      if (T.murmur > 0 && run.opts.murmur !== 'off') contNewBattle(run, t, 'murmur', [sides[0], CONT_MURMUR], CONT_MURMUR, groups, from);
      else contTake(run, t, sides[0], 'walk');
      continue;
    }
    contNewBattle(run, t, 'claim', sides, -1, groups, from);
  }
}

/** A new battle at territory t: its kind ('assault', 'claim', 'murmur', 'surge', 'hollow'), sides (CONT_MURMUR for them), defender. */
function contNewBattle(run, t, kind, sides, defender, groups, from) {
  const b = {
    id: ++run.battleN, turn: run.turn, at: t, kind, sides: sides.slice(), defender, groups: {}, from: {},
    seed: contHash(run.seed, run.turn, t, run.battleN), human: false, result: null, cards: {},
  };
  for (const s of sides) if (s !== CONT_MURMUR) { b.groups[s] = (groups[s] || []).slice(); for (const id of b.groups[s]) if (from[id] !== undefined) b.from[id] = from[id]; }
  b.human = sides.some((s) => s !== CONT_MURMUR && contHere(run, s));
  b.odds = contOdds(run, b);
  // the computer plays a battle card where the odds are against it
  b.sides.forEach((s) => {
    if (s === CONT_MURMUR || run.sides[s].human) return;
    const k = run.sides[s].cards.find((c) => CONT_CARDS[c].battle);
    if (k && b.odds[b.sides.indexOf(s)] < 0.7) contBattleCard(run, b, s, k);
    while (b.odds[b.sides.indexOf(s)] < 0.7 && run.sides[s].reserve >= CONT_FX.crewCost + 4 && contHireCrew(run, b, s)); // (Contract Crews)
  });
  run.battles.push(b);
  return b;
}

/* ------------------------------------------------------------------ strength and the odds */

/** A Command Group's kit: warbots by rank (4 at 1 star, 14 at 5), +2 with Heavier Kit, one fewer for TYRIAN. */
function contWarbots(run, g) { return 4 + Math.round(2.5 * (g.stars - 1)) + (run.sides[g.side].refits.includes('heavy') ? 2 : 0) - (contIsCs(run, g.side, 3) ? CONT_FX.fewer : 0); }
/** A side's strength over the whole globe (for truces and the AI): its groups' kits and its fortifications. */
function contStrength(run, s) {
  let v = 0;
  for (const g of contGroups(run, s)) v += contWarbots(run, g);
  run.t.forEach((T) => { if (T.owner === s) v += 1 + T.fort; });
  return v + run.sides[s].reserve / 4;
}
/** Side s's strength in battle b (CONTINGENCY.md: rank × callsign and refit factors × fortification and terrain). */
function contPower(run, b, s) {
  const t = b.at, T = run.t[t];
  if (s === CONT_MURMUR) {
    const m = run.meter, lvl = Math.max(1, T.murmur);
    if (b.kind === 'hollow') return 22 + m * 0.1;
    let p = b.kind === 'surge' ? 5 + 3 * 3 + m * 0.06 : 2 + 3 * lvl + m * 0.04;
    if (lvl >= 3 && (m >= 60 || run.turn >= 20)) p += 4; // (the Harrow comes up)
    return p;
  }
  const S = run.sides[s], gs = (b.groups[s] || []).map((id) => contGroup(run, id)).filter(Boolean);
  let p = 0;
  for (const g of gs) p += contWarbots(run, g);
  const def = b.defender === s, more = contOrderBots(run, b, s, gs.length); // (what its sealed orders land or build)
  if (!def) p += more;
  else {
    const f = contFortIn(run, b);
    if (!gs.length) p = 1.5 + 2.5 * f + more;
    else p = (p + more) * (1 + 0.15 * f);
    if (T.mega === 'dome') p += 2.5;
    if (T.home === s) p *= 1.1;
    if (['polar', 'shoals', 'argos'].includes(CONT_MAP.T[t].region)) p *= 1.08;
  }
  // an ally's Command Group next door joins as a teammate
  const near = contHelpers(run, b, s);
  if (near.length) p += CONT.besideBots * Math.max(...near.map((g) => contWarbots(run, g)));
  let k = contOrderMul(run, b, s); // (the callsign's founding strength, and its sealed orders)
  for (const r of S.refits) k *= { outpost: 1.04, research: 1.05, foundry: 1.07 }[r] || 1;
  if (S.refits.includes('torch') && b.sides.includes(CONT_MURMUR)) k *= 1.25;
  k *= 1 + 0.02 * contSupply(run, s).length;
  const card = b.cards[s];
  if (card && CONT_CARDS[card] && CONT_CARDS[card].battle) k *= CONT_CARDS[card].battle;
  if (run.event === 'dust' && CONT_MAP.T[t].region === 'rust' && !def) k *= 0.9;
  if (contIsRival(run, s)) k *= CONT.rivalBattle[run.opts.difficulty];
  if (S.human) k *= CONT.playedEdge;
  return Math.max(0.5, p * k);
}
/** The Command Groups of side s's allies next door to battle b (and not fighting in it): the best of them joins as a teammate. */
function contHelpers(run, b, s) {
  const allies = contAllies(run, s).filter((a) => !b.sides.includes(a));
  return allies.length ? run.groups.filter((g) => allies.includes(g.side) && CONT_MAP.links[b.at].some((L) => L.to === g.at && L.kind !== 'orbit')) : [];
}
/** Each side's chance to win battle b, in b.sides' order (they sum to 1). */
function contOdds(run, b) {
  // (Math.pow may differ by a bit between browsers, and x^2.2 has no exact form in util.js: left open, since one device
  // works out each year; with several people it sends the others the result: js/contingency-mp.js)
  const w = b.sides.map((s) => Math.pow(contPower(run, b, s), CONT.oddsPow)), sum = w.reduce((a, c) => a + c, 0); // lint-ok
  return w.map((x) => x / sum);
}
/** Give a battle card from side s's hand to battle b (before it's resolved): one card a side a battle. */
function contBattleCard(run, b, s, k) {
  const S = run.sides[s], at = S.cards.indexOf(k);
  if (b.result || at < 0 || !CONT_CARDS[k].battle || b.cards[s] || !b.sides.includes(s)) return false;
  S.cards.splice(at, 1); b.cards[s] = k; b.odds = contOdds(run, b);
  return true;
}

/* ------------------------------------------------------------------ battles: results */

/** Auto-resolve battle b (a seeded roll on its odds). */
function contAutoResolve(run, b) { if (!b || b.result || (run.opts.ironman && run.playing === b.id)) return false; // (Ironman: a battle begun is played out)
  contResolve(run, b, null); contAdvance(run); return true; }
/**
 * A played battle's outcome: { winner: a side (or CONT_MURMUR), survivors: { side: warbots left }, mega: a CONT_MEGA key
 * finished by the winner, forts: fortification level standing, withdrew: true when you withdrew, razed: { side: enemy
 * buildings it destroyed } (Salvage Rights) }.
 */
function contBattleResult(run, b, out) { if (!b || b.result) return false; contResolve(run, b, out || {}); contAdvance(run); return true; }

function contResolve(run, b, played) {
  b.odds = contOdds(run, b);
  let wi;
  if (played && played.winner !== undefined && b.sides.includes(played.winner)) wi = b.sides.indexOf(played.winner);
  else {
    const r = contRand(run);
    let acc = 0; wi = b.sides.length - 1;
    for (let k = 0; k < b.sides.length; k++) { acc += b.odds[k]; if (r < acc) { wi = k; break; } }
  }
  const W = b.sides[wi], close = b.odds[wi] < 0.45, t = b.at, T = run.t[t];
  b.result = { winner: W, played: !!played, close, withdrew: !!(played && played.withdrew) };
  (run.year = run.year || []).push({ at: t, sides: b.sides.slice(), winner: W, kind: b.kind });
  run.stats.battles++; if (played) run.stats.played++;
  if (b.sides.length > 1 && !b.sides.includes(CONT_MURMUR)) run.meter = Math.min(CONT.meterMax, run.meter + CONT.meterPerBattle);
  else run.meter = Math.min(CONT.meterMax, run.meter + 1);
  run.meterMax = Math.max(run.meterMax, run.meter);
  // the losers retreat, a star down (a 1-star group has nothing left to lose: it's lost; RUBICON's keep theirs), or are lost with nowhere to go
  for (const s of b.sides) {
    if (s === W || s === CONT_MURMUR) continue;
    for (const id of b.groups[s] || []) contRetreat(run, b, contGroup(run, id));
  }
  if (W !== CONT_MURMUR) {
    contCount(run, W, 1); // (RUBICON's milestone)
    if (contHas(run, W, 'salvage')) {
      const razed = played ? (played.razed && played.razed[W]) || 0 : 0, pay = played ? Math.min(CONT_FX.salvageMax, Math.floor(razed / CONT_FX.salvagePer)) : CONT_FX.salvageAuto;
      if (pay) { run.sides[W].reserve += pay; contLog(run, `Salvage Rights at ${contName(t)}: ${played ? `${razed} of their buildings stripped` : 'the field stripped'}. Reserve +${pay}.`, W); }
    }
  }
  // the winner: a star for a played win, half a star for an auto-resolved one; maybe a star off on a close one
  if (W !== CONT_MURMUR) {
    for (const id of b.groups[W] || []) {
      const g = contGroup(run, id);
      if (!g) continue;
      if (played) g.stars = Math.min(CONT.maxStars, g.stars + 1);
      else if ((g.xp += contPace(run).xp) >= 2) { g.xp = 0; g.stars = Math.min(CONT.maxStars, g.stars + 1); }
      if (!played && close && contRand(run) < 0.5 && g.stars > 1) { g.stars--; b.result.scarred = true; }
    }
    if (played && played.survivors && played.survivors[W] !== undefined) b.result.survivors = played.survivors[W];
  }
  // the ground
  if (b.kind === 'hollow') {
    for (const id of b.groups[b.sides[0]] || []) { const g = contGroup(run, id); if (g && g.at === t) g.at = b.from[id] !== undefined ? b.from[id] : CONT_MAP.ix.violet; }
    if (W !== CONT_MURMUR) contHollowFalls(run, W);
    else contLog(run, `${contSideLabel(run, b.sides[0])} assault on the Hollow failed.`, b.sides[0], true, [], `${contSideName(run, b.sides[0])}'s assault on the Hollow failed.`);
    return;
  }
  if (W === CONT_MURMUR) {
    if (b.kind === 'surge' && T.owner >= 0) {
      const o = T.owner;
      if (T.home === o) contHomeLost(run, o);
      T.owner = -1; T.fort = 0; T.murmur = Math.max(T.murmur, 2); T.mega = null;
      contLog(run, `${contNameCap(t)} overrun by a Murmur surge. Contact lost.`, o, true);
    } else contLog(run, `${contNameCap(t)}: the landing failed. The Murmur hold the ground.`, b.sides[0], true);
    return;
  }
  const was = T.owner, keeps = was >= 0 && was !== W && contHas(run, W, 'engineers'); // (Accord Engineers: the works stand)
  if (played && played.forts !== undefined && !keeps) T.fort = clamp(played.forts | 0, 0, CONT.maxFort);
  if (was !== W) {
    if (!played && T.fort > 0 && !keeps) T.fort--;
    contTake(run, t, W, b.kind, !!(played && played.keepMega));
  } else contLog(run, `${contNameCap(t)} held${b.sides.length > 2 ? ' against ' + b.sides.filter((s) => s !== W).map((s) => contSideName(run, s)).join(' and ') : b.sides.length === 2 ? ' against ' + contSideName(run, b.sides.find((s) => s !== W)) : ''}.${b.result.scarred ? ' Losses heavy.' : ''}`, W, true, b.sides);
  contQuell(run, t, W);
  // a megastructure finished in the battle (played), or now and then in an auto-resolved one
  const megaChance = run.sides[W].doctrine === 'tycoon' ? CONT.megaChanceArchitect : CONT.megaChance;
  if (played && played.mega && CONT_MEGA[played.mega]) contSetMega(run, t, played.mega);
  else if (!played && !T.mega && contRand(run) < megaChance) contSetMega(run, t, contMegaFor(run, t, W));
}

/** Group g lost battle b: retreat to where it came from if still held, else a neighbour its side holds; a star down. */
function contRetreat(run, b, g) {
  if (!g) return;
  const s = g.side, t = b.at, o = b.from[g.id];
  let to = o !== undefined && run.t[o].owner === s ? o : -1;
  if (to < 0) for (const L of CONT_MAP.links[t]) if (L.kind !== 'orbit' && L.kind !== 'below' && run.t[L.to].owner === s && L.to !== t) { to = L.to; break; }
  if (to < 0 || g.stars <= 1) {
    run.groups.splice(run.groups.indexOf(g), 1);
    contLog(run, `Command Group ${g.id} lost at ${contName(t)}${to < 0 ? '. No line of retreat' : ''}.`, s, true, b.sides);
    return;
  }
  const iron = contIsCs(run, s, 1); // (Iron Ranks)
  if (!iron) g.stars--;
  g.xp = 0; g.at = to;
  contLog(run, `${contNameCap(t)}: Command Group ${g.id} withdrew to ${contName(to)}. ${iron ? 'Its rank stands' : 'Rank reduced'}.`, s, true, b.sides);
}

/** Side s takes territory t (by a battle won, or walking in). Its megastructure is wrecked in the fighting, unless the winner seized it in a battle played (keepMega). */
function contTake(run, t, s, how, keepMega) {
  const T = run.t[t], was = T.owner;
  if (was === s) return;
  if (was >= 0 && T.home === was) contHomeLost(run, was);
  T.owner = s; T.reseed = 0; T.since = run.turn;
  if (was >= 0 && contHas(run, s, 'engineers')) T.fort = Math.min(CONT.maxFort, T.fort + 1);
  if (T.mega && was >= 0 && keepMega) contLog(run, `${CONT_MEGA[T.mega].name} at ${contName(t)} seized intact. It answers to the Sponsor now.`, s, true, [was]);
  else if (T.mega && was >= 0) { contLog(run, `${CONT_MEGA[T.mega].name} at ${contName(t)} destroyed in the fighting.`, s, true, [was]); T.mega = null; }
  if (was >= 0) contLog(run, `${contNameCap(t)} taken from ${contSideName(run, was)}. Command authority transferred.`, s, true, [was]);
  else contLog(run, `${contNameCap(t)} claimed for the Sponsor${how === 'walk' ? '. Uncontested' : ''}.${T.uplink ? ' Uplink secured. Listening on all channels. No response.' : ''}`, s, how !== 'walk');
}
function contHomeLost(run, s) {
  const S = run.sides[s], lose = Math.floor(S.reserve * CONT.homeLoss);
  S.reserve -= lose;
  const theirs = `${contSideName(run, s)} lost its home territory.`;
  contLog(run, contOurs(run, s) ? `Home territory lost. Command core transferred to the Carrier. Reserve stock abandoned: ${lose}.` : theirs, s, true, [], theirs);
}
function contHollowFalls(run, s) {
  run.hollowDone = run.turn;
  run.t.forEach((T, t) => { if (T.owner === s) contQuell(run, t, s, 3); T.murmur = 0; });
  run.meter = Math.floor(run.meter / 2);
  const say = (what) => `${what}. The murmur has stopped. … Faint signal, region unknown.`, theirs = say(contSideName(run, s) + ' destroyed the Deep\'s mound');
  contLog(run, contOurs(run, s) ? say('The Deep\'s mound destroyed') : theirs, s, true, [], theirs);
}

/** The megastructure a winner would finish at t: Arrival City at Passenger Town, an Uplink's Great Uplink, else by seed. */
function contMegaFor(run, t, s) {
  const T = run.t[t];
  if (T.special === 'passenger') return 'city';
  if (T.uplink && contRand(run) < 0.5) return 'uplink';
  if (contIsArgos(t)) return 'dome';
  return contPick(run, ['lance', 'ray', 'dome', 'city', 'lift', 'atmos', 'deepcore']);
}
function contSetMega(run, t, k) {
  const T = run.t[t];
  if (k === 'uplink' && !T.uplink) k = 'dome';
  T.mega = k; T.megaAt = run.turn;
  contLog(run, `${CONT_MEGA[k].name} completed at ${contName(t)}.`, T.owner, true);
}

/** After the battles: groups that stayed put (and fought no one) clear a level of the Murmur where they stand. */
function contAfterBattles(run) {
  const fought = new Set(run.battles.flatMap((b) => Object.values(b.groups).flat()));
  const moved = new Set(run.moved || []);
  for (const g of run.groups) {
    const T = run.t[g.at];
    if (!moved.has(g.id) && !fought.has(g.id) && T.murmur > 0 && T.owner === g.side) contQuell(run, g.at, g.side);
  }
  // a territory left empty and unfortified on Argos stays its owner's; elsewhere too (holding needs no garrison)
}

/* ------------------------------------------------------------------ the Murmur */

function contGuarded(run, t) { const T = run.t[t]; return contFireproof(run, t) || T.fort > 0 || run.groups.some((g) => g.at === t) || T.mega === 'atmos' || CONT_MAP.links[t].some((L) => run.t[L.to].mega === 'atmos' && L.kind === 'land'); }
function contSpreadChance(run) {
  if (run.opts.murmur === 'off') return 0;
  const P = CONT.spread;
  let p = P.base + P.perMeter * run.meter;
  if (run.opts.murmur === 'rampant') p *= P.rampant;
  if (run.hollowDone) p *= P.slowed;
  return p * contPace(run).spread;
}
/** The Murmur spread (+1 into a neighbour no one guards), grow where no one holds, and surge from level 3. */
function contMurmurSpread(run) {
  run.battles = [];
  run.meter = Math.max(0, run.meter - contMeterFall(run));
  const p = contSpreadChance(run);
  if (!p) return;
  const M = CONT_MAP, spreadTo = [];
  for (let t = 0; t < M.n; t++) {
    const T = run.t[t];
    if (T.murmur <= 0 || contIsArgos(t)) continue;
    const next = M.links[t].filter((L) => L.kind !== 'orbit' && !contIsArgos(L.to) && L.to !== M.hollow && run.t[L.to].murmur < 3 && !contGuarded(run, L.to)).map((L) => L.to);
    if (next.length) { // (RUBICON's digging draws it: half again as often into its land)
      const r = contRand(run), q = p * T.murmur / 2;
      if (r < q * CONT_FX.lure) { const to = contPick(run, next); if (r < q || contIsCs(run, run.t[to].owner, 1)) spreadTo.push(to); }
    }
    if (t !== M.hollow && T.owner < 0 && T.murmur < 3 && !contGuarded(run, t) && contRand(run) < p * CONT.spread.grow) spreadTo.push(t);
  }
  // the Deep Core draws them
  run.t.forEach((T, t) => { if (T.mega === 'deepcore') for (const L of M.links[t]) if (L.kind !== 'orbit' && !contIsArgos(L.to) && L.to !== M.hollow && !contFireproof(run, L.to)) spreadTo.push(L.to); });
  const seen = new Set();
  for (const t of spreadTo) {
    if (seen.has(t)) continue; seen.add(t);
    const T = run.t[t];
    if (T.murmur >= 3) continue;
    T.murmur++;
    if (T.owner >= 0) contLog(run, `Ground sensors: the murmur under ${contName(t)} growing. Level ${T.murmur}.`, T.owner);
  }
  // they never go away for good: after the Deep's mound falls, the Hollow fills again, slowly
  if (run.hollowDone && run.t[M.hollow].murmur < 3 && contRand(run) < 0.25) run.t[M.hollow].murmur++;
  // a side transmitting on its Uplinks draws them: the ground answers the signal, and may surge under an Uplink
  for (let t = 0; t < M.n; t++) {
    const T = run.t[t];
    if (!T.uplink || T.owner < 0 || contIsArgos(t) || run.sides[T.owner].streak < 1 || run.battles.some((b) => b.at === t)) continue;
    if (contRand(run) >= CONT.spread.answer * (run.opts.murmur === 'rampant' ? 1.4 : 1)) continue;
    const o = T.owner;
    contNewBattle(run, t, 'surge', [o, CONT_MURMUR], o, { [o]: contGroupAt(run, t, o).map((g) => g.id) }, {});
    contLog(run, `The ground under ${contName(t)} answers the Uplink's signal. Murmur surge. Hold until dawn.`, o, true);
  }
  // surges: a level-3 territory may send one into a neighbour someone holds
  for (let t = 0; t < M.n; t++) {
    if (run.t[t].murmur < 3 || t === M.hollow) continue;
    const held = M.links[t].filter((L) => L.kind === 'land' && run.t[L.to].owner >= 0 && !contIsArgos(L.to)).map((L) => L.to);
    if (!held.length || contRand(run) >= p * CONT.spread.surge) continue;
    const at = contPick(run, held);
    if (run.battles.some((b) => b.at === at)) continue;
    const o = run.t[at].owner;
    contNewBattle(run, at, 'surge', [o, CONT_MURMUR], o, { [o]: contGroupAt(run, at, o).map((g) => g.id) }, {});
    contLog(run, `Murmur surge out of ${contName(t)} into ${contName(at)}. Hold until dawn.`, o, true);
  }
}

/* ------------------------------------------------------------------ the year's end */

function contYearEnd(run) {
  const M = CONT_MAP;
  // megastructures act on the globe
  run.t.forEach((T, t) => {
    if (!T.mega || T.owner < 0) return;
    const s = T.owner;
    if (!contWeaponReady(run, t)) return;
    // the shot: the target you picked (if it still stands in range), else the weapon's own choice
    const aim = run.sides[s].human && run.aims && run.aims[t];
    const picked = aim && !aim.skip && contWeaponTargets(run, t).find((x) => x.to === aim.to && x.mode === aim.mode);
    const shot = picked || contWeaponAuto(run, t);
    if (!shot) return;
    const i = shot.to, how = picked ? ', as ordered' : '';
    if (shot.mode === 'strike') {
      if (run.t[i].fort > 0) run.t[i].fort--;
      for (const g of contGroupAt(run, i)) if (!contFriends(run, s, g.side)) g.stars = Math.max(1, g.stars - 1);
      contLog(run, `Lance of Corvane fired on ${contName(i)}${how}. Fortification and rank reduced.`, s, true, [run.t[i].owner]);
    } else if (shot.mode === 'murmur') {
      contQuell(run, i, s);
      contLog(run, `Sundering Ray quake under ${contName(i)}${how}. Murmur activity down.`, s);
    } else {
      run.t[i].fort--;
      contLog(run, `Sundering Ray quake under ${contName(i)}${how}. Their walls cracked.`, s, true, [run.t[i].owner]);
    }
  });
  for (const T of run.t) if (T.reseed > 0) T.reseed--;
  contRegrow(run);
  // truces run down; a kept one may become an alliance; a Salvager may break one
  for (const x of run.truces.slice()) {
    const r = (run.mp ? run.sides[x.a].human : x.a === 0) ? x.b : x.a;
    if (x.fickle && run.sides[r].doctrine === 'raider' && contRand(run) < 0.15) { contBreakTruce(run, r, r === x.a ? x.b : x.a); continue; }
    if ((x.left -= contPace(run).years) <= 0) {
      run.truces.splice(run.truces.indexOf(x), 1);
      const other = r === x.a ? x.b : x.a;
      const free = run.mp ? !run.mp.teams && !run.sides[r].human && !contAllies(run, r).length && !contAllies(run, other).length : !run.alliance;
      const near = [r, other].some((s) => contUplinksToward(run, s) >= CONT.uplinksToWin); // (an Uplink win near: as with contTruceNotice, no alliance to hide behind)
      if (free && !x.firm && !x.notice && !near && run.sides[r].doctrine !== 'raider') {
        const O = { kind: 'alliance', from: r, to: other, line: `Truce kept ${run.opts.short ? 'six' : 'five'} years. We propose an alliance for the duration.` };
        if (run.mp) { if (contHere(run, other)) run.carry.push(O); } else run.pendingAlliance = O;
      } else contDealLog(run, other, r, (n) => `Truce with ${n} lapsed.`);
    }
  }
  for (const A of run.pacts ? run.pacts.slice() : run.alliance ? [run.alliance] : []) if (A.ending && A.ending <= run.turn) {
    if (run.pacts) { run.pacts.splice(run.pacts.indexOf(A), 1); contDealLog(run, A.a, A.b, (n) => `Alliance with ${n} ended, as notified.`, true); } else {
      contLog(run, `Alliance with ${contSideName(run, A.a === 0 ? A.b : A.a)} ended, as notified.`, 0, true);
      run.alliance = null;
    }
  }
  // the events: one may roll for the coming year
  if (run.opts.events) {
    const r = contRand(run), keys = Object.keys(CONT_EVENTS);
    run.nextEvent = r < 0.4 ? keys[Math.floor(r / 0.1)] : null;
    if (run.nextEvent) contLogAll(run, CONT_EVENTS[run.nextEvent].line);
  }
  // who's still in it
  for (let s = 0; s < 4; s++) {
    const S = run.sides[s];
    if (!S.alive) continue;
    const held = contHeld(run, s).length, gs = contGroups(run, s).length;
    run.stats.peak[s] = Math.max(run.stats.peak[s], held);
    if (!held && !gs && run.mp && S.human) continue; // (a person's: below)
    if (!held && !gs) { S.alive = false; S.out = run.turn; contLogAll(run, `${contSideName(run, s)}: carrier signal lost. “${contVoice(run, s, 'surrender')}”`, true); }
  }
  for (const s of run.mp ? contPeople(run) : [0]) if (run.sides[s].alive && !contGroups(run, s).length && (run.sides[s].reserve < contGroupCost(run, s) || !contHeld(run, s).length)) {
    run.sides[s].alive = false; run.sides[s].out = run.turn;
    if (run.mp) contLog(run, 'Reserve exhausted. Carrier dark. From here we can only listen.', s, true, [0, 1, 2, 3].filter((x) => x !== s), 'carrier signal lost.');
  }
  // the Uplink count and the win checks
  for (let s = 0; s < 4; s++) { const S = run.sides[s]; S.streak = S.alive && contUplinksToward(run, s) >= CONT.uplinksToWin ? S.streak + 1 : 0; }
  for (const A of run.pacts || (run.alliance ? [run.alliance] : [])) if (!A.ending && [A.a, A.b].some((s) => run.sides[s].streak >= 1)) {
    A.ending = run.turn + contPace(run).years;
    contDealLog(run, run.mp ? A.a : 0, run.mp ? A.b : 0, () => `Alliance notice served: an Uplink win is near. The alliance ends next ${contTurnWord(run)}.`, true);
  }
  contCheckWin(run);
  if (!run.over) contTruceNotice(run);
  if (!run.over && run.pendingAlliance) { run.carryOffer = run.pendingAlliance; }
  if (!run.mp) run.pendingAlliance = null;
  contReport(run);
}

/* ------------------------------------------------------------------ the globe's weapons: the Lance and the Sundering Ray */

/** Will the weapon at territory t fire at this year's end (the Lance every 3 years, the Ray every 2, from when it was finished)? */
function contWeaponReady(run, t) {
  const T = run.t[t], age = run.turn - T.megaAt, every = { lance: 3, ray: 2 }[T.mega];
  return !!every && T.owner >= 0 && age > 0 && Math.floor(age / every) > Math.floor((age - contPace(run).years) / every);
}
/**
 * What the weapon at t can hit now, each { to, mode }: the Lance any enemy territory two borders away ('strike': −1
 * fortification, its groups −1 star); the Ray a neighbour with Murmur under it ('murmur': −1) or an enemy's with
 * fortifications ('fort': −1). Never a Shield Dome's territory, Argos from the Ray, or the Hollow.
 */
function contWeaponTargets(run, t) {
  const T = run.t[t], s = T.owner, out = [], foe = (i) => run.t[i].owner >= 0 && !contFriends(run, s, run.t[i].owner) && run.t[i].mega !== 'dome';
  if (s < 0) return out;
  if (T.mega === 'lance') {
    const d = contDistances([t]);
    for (let i = 0; i < CONT_MAP.n; i++) if (d[i] === 2 && i !== CONT_MAP.hollow && foe(i)) out.push({ to: i, mode: 'strike' });
  } else if (T.mega === 'ray') {
    for (const L of CONT_MAP.links[t]) {
      const i = L.to;
      if (L.kind === 'orbit' || contIsArgos(i) || i === CONT_MAP.hollow || out.some((x) => x.to === i && x.mode)) continue;
      if (run.t[i].murmur > 0) out.push({ to: i, mode: 'murmur' });
      if (foe(i) && run.t[i].fort > 0) out.push({ to: i, mode: 'fort' });
    }
  }
  return out;
}
/** The weapon's own choice (a rival's, or yours on Skip): the Lance the most fortified target, the Ray the Murmur first. */
function contWeaponAuto(run, t) {
  const all = contWeaponTargets(run, t);
  if (run.t[t].mega === 'lance') return all.sort((a, b) => run.t[b.to].fort - run.t[a.to].fort || a.to - b.to)[0] || null;
  return all.find((x) => x.mode === 'murmur') || all.find((x) => x.mode === 'fort') || null;
}
/**
 * Side s aims its weapon at t for this year's shot (the Spend phase): `to` and `mode` one of contWeaponTargets, or
 * `to` null to Skip (the weapon chooses). Kept in run.aims until the year's end. Returns true if the aim stands.
 */
function contAim(run, s, t, to, mode) {
  if (run.phase !== 'plan' || !run.t[t] || run.t[t].owner !== s || !contWeaponReady(run, t)) return false;
  run.aims = run.aims || {};
  if (to === null || to === undefined) { run.aims[t] = { skip: true }; return true; }
  if (!contWeaponTargets(run, t).some((x) => x.to === to && x.mode === mode)) return false;
  run.aims[t] = { to, mode };
  return true;
}

/** The win checks: the Uplinks held three years running (two with Pathfinder Codes), conquest of every home, the last one standing, the window. */
function contCheckWin(run) {
  const alive = [0, 1, 2, 3].filter((s) => run.sides[s].alive), T = (s) => contTeam(run, s), sum = (s, f) => T(s).reduce((n, x) => n + f(x), 0);
  const homes = [0, 1, 2, 3].map((s) => run.sides[s].home).filter((h) => h >= 0);
  const uplinks = (s) => sum(s, (x) => contUplinks(run, x)), land = (s) => sum(s, (x) => contHeld(run, x).length), stars = (s) => sum(s, (x) => contStars(run, x));
  const up = alive.filter((s) => run.sides[s].streak >= contUplinkYears(run, s)).sort((a, b) => uplinks(b) - uplinks(a) || land(b) - land(a) || a - b);
  if (up.length) return contWin(run, up[0], 'uplinks');
  const conq = homes.length ? alive.find((s) => homes.every((h) => T(s).includes(run.t[h].owner))) : undefined;
  if (conq !== undefined) return contWin(run, conq, 'conquest');
  if (run.mp ? !contPeople(run).some((s) => run.sides[s].alive) : !run.sides[0].alive && !run.opts.watch) return contWin(run, -1, 'lost'); // (everyone playing is out)
  if (!alive.length) return contWin(run, -1, 'lost'); // (watching: all four went dark in one year)
  if (alive.every((s) => T(alive[0]).includes(s))) return contWin(run, alive[0], 'conquest');
  if (run.opts.turnCap && run.turn >= CONT.lastTurn) {
    const best = alive.sort((a, b) => uplinks(b) - uplinks(a) || land(b) - land(a) || stars(b) - stars(a) || a - b)[0];
    return contWin(run, best, 'window');
  }
  if (run.opts.turnCap && run.turn === CONT.lastTurn - contPace(run).years) {
    run.window = true;
    contLogAll(run, `Arrival clock: T+${run.turn}. The window opens: every Uplink territory will be fought over. Whoever holds the most at T+31 speaks for Ithaca I.`, true);
  }
  if (run.turn >= CONT.maxTurns) {
    const best = alive.sort((a, b) => land(b) - land(a) || a - b)[0];
    return contWin(run, best, 'window');
  }
  return null;
}
function contStars(run, s) { return contGroups(run, s).reduce((a, g) => a + g.stars, 0); }
function contWin(run, s, how) {
  run.over = { winner: s, how, turn: run.turn };
  return run.over;
}
/** Did side s win (or its team: contTeam)? */
function contWon(run, s) { return !!run.over && run.over.winner >= 0 && contTeam(run, run.over.winner).includes(s); }

/* ------------------------------------------------------------------ the year report (the colony's log voice) */

function contSideName(run, s) { return s === CONT_MURMUR ? 'the Murmur' : CONT_CS_NAMES[run.sides[s].cs]; }
function contSideLabel(run, s) { return run.sides[s].human ? 'Our' : contSideName(run, s) + '\'s'; }
/** Probability of contact: a little lower each year, never shown as zero (0.2% at T+31, as every match says). */
function contContact(turn) { return Math.max(0.1, 0.2 * Math.pow(2, (CONT.lastTurn - turn) / 6)); } // (only shown: lint-ok)
/**
 * Log a line of the year. s: whose it is (0: ours, as the colony writes it; a rival's: heard by long-range listening);
 * big: it goes in the report's headline part; also: other sides it concerns; heard: how the others hear it, where s's
 * own report says it in the first person (kept only with several people, each with a report of their own).
 */
function contLog(run, line, s, big, also, heard) {
  const L = { line, s: s === undefined ? 0 : s, big: !!big, also: also || [] };
  if (run.mp && heard && heard !== line) L.heard = heard;
  run.log.push(L);
}
/** A line for everyone's report, in their own lines (the forecast, a carrier gone dark). */
function contLogAll(run, line, big) { contLog(run, line, run.mp ? CONT_MURMUR : 0, big); }
/**
 * The year's report, from the year's log, in the colony's log voice (LORE.md, Your colony's voice): the year's event,
 * our own lines, then what long-range listening heard, the rivals who spoke to us, our standing, the Murmur, and the
 * contact line (or the ending). Lines starting with '§' are the report's headings (the screen shows them as such).
 * Kept in run.reports as { turn, lines }; with several people, `by` has each person's own (contReportOf).
 */
function contReport(run) {
  const R = { turn: run.turn, lines: [] };
  if (run.mp) { R.by = {}; for (const s of contPeople(run)) R.by[s] = contReportFor(run, s); } else R.lines = contReportFor(run, 0);
  run.reports.push(R);
  if (run.reports.length > CONT.lastTurn + 2) run.reports.shift();
  run.log = [];
  return R.lines;
}
/** The lines of report R as side s has them. */
function contReportOf(R, s) { return (R && R.by && R.by[s]) || (R && R.lines) || []; }
/** Side me's report of the year (contReport). */
function contReportFor(run, me) {
  const S = run.sides[me], lines = [];
  const ours = run.log.filter((L) => L.s === me || L.also.includes(me) || L.s === CONT_MURMUR);
  const heard = run.log.filter((L) => !ours.includes(L) && L.big);
  const forecast = ours.filter((L) => /^Forecast:/.test(L.line));
  lines.push(`Arrival clock: T+${run.turn}. Year report.`);
  if (run.event) lines.push(contByTurn(run, CONT_EVENTS[run.event].now));
  const who = (L) => (L.s !== me && L.s >= 0 && L.s < 4 ? contSideName(run, L.s) + ': ' : ''), say = (L) => who(L) + contWhose(run, L.s !== me && L.heard ? L.heard : L.line, me, !!who(L));
  const own = ours.filter((L) => !forecast.includes(L));
  if (own.length) { lines.push('§ Our lines'); for (const L of own) lines.push(say(L)); }
  if (heard.length) { lines.push('§ Long-range listening'); for (const L of heard) lines.push(say(L)); }
  // the rivals' lines: who fought us this year speaks
  const said = new Set(), voices = [];
  for (const b of run.year || []) if (b.sides.includes(me)) for (const s of b.sides) if (s !== me && s !== CONT_MURMUR && !said.has(s) && run.sides[s].doctrine) {
    said.add(s);
    voices.push(`${contSideName(run, s)}: “${contVoice(run, s, b.winner === s ? 'attack' : b.winner === me ? 'surrender' : 'attack')}”`);
  }
  if (voices.length) { lines.push('§ On open channels'); lines.push(...voices); }
  lines.push('§ Standing');
  if (S.alive) {
    lines.push(`Reserve: ${S.reserve}. Territories held: ${contHeld(run, me).length} of ${CONT_MAP.n}. Command Groups: ${contGroups(run, me).length}.`);
    const u = contUplinksToward(run, me);
    lines.push(u ? `Uplinks held: ${u} of 5.${S.streak ? ` Transmitting: ${contTurnWord(run)} ${S.streak} of ${contUplinkYears(run, me)}.` : ''} Listening on all channels. No response.` : 'Uplinks held: none. Nothing to listen with.');
  }
  const lead = contLeaders(run, me);
  for (const s of lead) lines.push(`Warning: ${contSideName(run, s)} transmitting on ${contUplinksToward(run, s)} Uplinks. ${run.opts.short ? 'Turn' : 'Year'} ${run.sides[s].streak} of ${contUplinkYears(run, s)}.`);
  const infested = run.t.filter((T, i) => T.murmur > 0 && i !== CONT_MAP.hollow).length;
  lines.push(`Murmur meter: ${Math.round(run.meter)}. ${infested ? `Ground sensors register them under ${infested} territor${infested === 1 ? 'y' : 'ies'}.` : 'The ground is quiet.'}`);
  if (!run.over) for (const L of forecast) lines.push(L.line);
  if (run.over) { lines.push('§ The end of the run'); lines.push(...contEnding(run, me)); }
  else lines.push(`Probability of contact: ${contContact(run.turn).toFixed(1)}%. Still counting.`);
  return lines;
}
/** The other sides transmitting on their Uplinks (side me's allies aside), as side me is warned of them. */
function contLeaders(run, me) { const ally = contAllies(run, me); return [0, 1, 2, 3].filter((s) => s !== me && run.sides[s].alive && run.sides[s].streak > 0 && !ally.includes(s)); }
/** A rival's line, in its doctrine's voice ({day}: the Warden's count). */
function contVoice(run, s, kind = 'attack') {
  const V = PERSONALITIES[run.sides[s].doctrine || 'balanced'].voice;
  return contPick(run, V[kind] || V.attack).replace('{day}', contWardenDay(run));
}
/**
 * The ending's lines (the win screen, CONTINGENCY.md: Winning and losing): Ithaca I secured, with the year it was and
 * that year's odds of contact (at T+31, every match's own line); or "Reserve exhausted. Carrier dark."; or the rival
 * that now speaks for the planet. Then each beaten rival's on-defeat line, and the run's numbers. (me: whose ending.)
 */
function contEnding(run, me = contMe(run)) {
  const O = run.over, out = [], won = contWon(run, me);
  if (!O) return out;
  const year = run.turn, odds = contContact(year).toFixed(1);
  if (won) {
    out.push(`Ithaca I secured for the Sponsor. Awaiting colonists. Arrival clock: T+${year}. Probability of contact: ${odds}%. Still counting.`);
  } else if (O.winner < 0 || !run.sides[me].alive) {
    out.push('Reserve exhausted. Carrier dark.');
  }
  if (!won && O.winner >= 0 && (run.mp || run.sides[me].alive)) {
    const how = { uplinks: `transmitting on ${contUplinks(run, O.winner)} Uplinks for ${contUplinkYears(run, O.winner) === 1 ? 'a turn' : `${contUplinkYears(run, O.winner)} ${contTurnWord(run)}s`}`, conquest: 'holding every landing', window: 'holding the most Uplinks when the window closed' }[O.how];
    out.push(`${contSideName(run, O.winner)} speaks for Ithaca I, ${how}. Command authority transferred. Hold position.`);
  }
  // each beaten rival's on-defeat line (beaten: every rival when we win; else those whose carriers went dark)
  for (let s = 0; s < 4; s++) {
    const R = run.sides[s];
    if (s === me || (run.mp && (R.human || contTeam(run, me).includes(s))) || s === O.winner || !(won || !R.alive)) continue;
    out.push(`${contSideName(run, s)}${R.alive ? '' : `, carrier dark at T+${R.out}`}: “${contVoice(run, s, 'surrender')}”`);
  }
  const st = run.stats, auto = st.battles - st.played;
  out.push(`Years: ${year}. Battles: ${st.battles} (${st.played} played, ${auto} auto-resolved). Territories held at most: ${st.peak[me]} of ${CONT_MAP.n}. Uplinks at the end: ${contUplinks(run, me)} of 5. Murmur meter at its highest: ${Math.round(run.meterMax)}.`);
  if (run.hollowDone) out.push(`The Deep's mound fell at T+${run.hollowDone}. The murmur stopped. They never go away for good.`);
  return out;
}

/* ------------------------------------------------------------------ the rivals on the globe (by doctrine) */

const CONT_AI = {
  balanced: { attack: 0.55, uplink: 1.8, murmur: 1.3, fortTo: 2, keepHome: true, refits: ['torch', 'heavy', 'research'], cards: 0 },
  turtle:   { attack: 0.7, uplink: 1.6, murmur: 1.0, fortTo: 3, keepHome: true, refits: ['heavy', 'research'], cards: 0 },
  raider:   { attack: 0.5, uplink: 1.1, murmur: 0.8, fortTo: 2, keepHome: false, refits: ['outpost', 'heavy'], cards: 2, res: 1.6 },
  rusher:   { attack: 0.38, uplink: 0.9, murmur: 0, fortTo: 1, keepHome: false, refits: ['heavy'], cards: 0, hunt: true },
  tycoon:   { attack: 0.55, uplink: 1.2, murmur: 1.0, fortTo: 2, keepHome: true, refits: ['foundry', 'research', 'heavy'], cards: 1, city: true },
};

/** How much territory t is worth to side s (its income, and what it stands for; `prey`: and what its owner's orders draw from it, contOrderLoss). */
function contValue(run, s, t, A, prey) {
  const T = run.t[t];
  let v = 2 + (T.res ? 1 : 0) + (T.special ? 2 : 0) - T.murmur * 0.5;
  if (T.uplink) v += 3 * A.uplink * (run.window || run.turn > 20 ? 1.6 : 1);
  if (T.home >= 0 && T.home !== s) v += 3;
  if (T.res && A.res) v *= A.res;
  if (T.special === 'passenger' && A.city) v += 4;
  if (T.mega) v += 2;
  // stop a leader: its Uplinks are worth more to everyone else
  if (T.owner >= 0 && T.owner !== s && run.sides[T.owner].streak >= 1 && T.uplink) v += 6 * run.sides[T.owner].streak;
  if (prey) v += prey(t);
  return v;
}

/** What side s (the computer) does this year: spend, then order its groups (CONTINGENCY.md, Rival AI on the globe). */
function contAiPlan(run, s) {
  const S = run.sides[s], A = CONT_AI[S.doctrine] || CONT_AI.balanced, held = contHeld(run, s);
  if (!held.length && !contGroups(run, s).length) return;
  contAiOrders(run, s); // (its sealed orders: a pick still waiting, and the ones it calls)
  const threat = (t) => CONT_MAP.links[t].some((L) => L.kind !== 'below' && run.groups.some((g) => g.at === L.to && !contFriends(run, s, g.side)));
  // what it makes of the others' orders (CONT_ANSWER): the ground they pay from, and the crews they can call in
  const share = CONT_ANSWER.prey[S.doctrine] || 0, worth = new Map();
  const prize = share ? (t) => { if (!worth.has(t)) worth.set(t, contFriends(run, s, run.t[t].owner) ? 0 : share * Math.min(CONT_ANSWER.most, contOrderLoss(run, s, t).n)); return worth.get(t); } : null;
  const value = (t) => contValue(run, s, t, A, prize), wary = CONT_ANSWER.ear[S.doctrine] > 0, against = (g, t, with_) => contOddsAgainst(run, s, g, t, with_, wary);
  const usual = (t) => (t === S.home || run.t[t].uplink ? A.fortTo : Math.min(A.fortTo, threat(t) ? A.fortTo - 1 : 0));
  // spend: groups first (the Warden fortifies first), then fortifications, refits and cards
  const fortify = () => {
    const want = held.filter((t) => run.t[t].fort < usual(t))
      .sort((a, b) => (b === S.home) - (a === S.home) || run.t[b].uplink - run.t[a].uplink || a - b);
    for (const t of want) { if (S.reserve < contFortCost(run, s) + (S.doctrine === 'turtle' ? 0 : 4)) break; contFortify(run, s, t); }
    contWardenWalls(run, s, usual, A.fortTo);
  };
  if (S.doctrine === 'turtle') fortify();
  while (contCanBuyGroup(run, s)) {
    const at = held.filter((t) => !contIsArgos(t)).sort((a, b) => threat(b) - threat(a) || (b === S.home) - (a === S.home) || a - b)[0];
    if (at === undefined || !contBuyGroup(run, s, at)) break;
  }
  if (S.doctrine !== 'turtle') fortify();
  for (const k of A.refits) if (!S.refits.includes(k) && S.reserve >= CONT_REFITS[k].cost + 6) contBuyRefit(run, s, k);
  // a full Reserve with nothing left to buy goes on battle cards
  if (S.reserve >= 30 && S.cards.length < 3) for (const k of ['drop', 'flare', CONT_CALLSIGNS[S.cs].card].filter((c) => CONT_CARDS[c].battle)) if (S.reserve >= 24 && S.cards.length < 3) contBuyCard(run, s, k);
  if (A.cards && S.reserve >= 12) {
    const want = S.doctrine === 'raider' ? ['silent', 'flare'] : run.turn >= 18 ? ['ringfall'] : ['drop'];
    for (const k of want) if (S.cards.length < A.cards + 1 && S.reserve >= contCardCost(run, s, k) + 6) contBuyCard(run, s, k);
    const own = CONT_CALLSIGNS[S.cs].card;
    if (S.reserve >= 16 && !S.cards.includes(own)) contBuyCard(run, s, own);
  }
  // globe cards: the Ledger Deal, Reseed on infested land, Called Ringfall on a fortified neighbour
  for (const k of S.cards.slice()) {
    if (k === 'ledger') contUseCard(run, s, k);
    if (k === 'reseed') { const t = held.find((i) => run.t[i].murmur >= 2); if (t !== undefined) contUseCard(run, s, k, t); }
    if (k === 'ringfall') { const t = run.t.map((T, i) => i).find((i) => run.t[i].fort >= 2 && run.t[i].owner >= 0 && run.t[i].owner !== s && !contFriends(run, s, run.t[i].owner) && CONT_MAP.links[i].some((L) => run.t[L.to].owner === s)); if (t !== undefined) contUseCard(run, s, k, t); }
  }
  // the computer playing your side offers a truce now and then, to a neighbour that might take one
  if (s === 0 && !run.mp && ((run.turn - 1) / contPace(run).years) % 6 === 2) for (let r = 1; r < 4; r++) {
    if (run.sides[r].alive && ['turtle', 'tycoon', 'raider'].includes(run.sides[r].doctrine) && S.reserve >= 14 && held.some((t) => CONT_MAP.links[t].some((L) => run.t[L.to].owner === r))) {
      if (contOfferTruce(run, 0, r, 6).yes) break;
    }
  }
  // orders
  const gs = contGroups(run, s).sort((a, b) => b.stars - a.stars || a.id - b.id);
  const taken = new Map(); // target -> groups sent
  // a side transmitting on 3 Uplinks: everyone else goes for its Uplinks
  const leader = [0, 1, 2, 3].filter((r) => r !== s && run.sides[r].alive && run.sides[r].streak >= 1 && !contAllies(run, s).includes(r)).sort((a, b) => run.sides[b].streak - run.sides[a].streak)[0];
  const toLeader = leader !== undefined ? contDistances(contHeld(run, leader).filter((t) => run.t[t].uplink)) : null;
  const prey = contPrey(run, s), hunt = A.hunt ? contDistances(contHeld(run, prey).length ? contHeld(run, prey) : [run.sides[prey].home]) : null;
  const keeper = A.keepHome && threat(S.home) && run.t[S.home].fort < 3 ? gs.find((g) => g.at === S.home) : null;
  const used = new Set(keeper ? [keeper.id] : []);
  let lured = -1, shy = -1;
  // joint attacks first: where two or more groups can reach the same enemy ground, they go in together
  const reach = new Map();
  for (const g of gs) {
    if (used.has(g.id)) continue;
    for (const m of contMovesFrom(run, s, g.at)) {
      const o = run.t[m.to].owner;
      if (m.cost || m.to === CONT_MAP.hollow || o < 0 || o === s || !contMayEnter(run, s, m.to)) continue;
      reach.set(m.to, [...(reach.get(m.to) || []), g]);
    }
  }
  const joint = [...reach.entries()].filter(([, l]) => l.length > 1)
    .map(([t, l]) => ({ t, l, odds: against(l[0], t, l.slice(1).map((g) => g.id)) }))
    .sort((a, b) => value(b.t) * b.odds - value(a.t) * a.odds || a.t - b.t);
  for (const J of joint) {
    const l = J.l.filter((g) => !used.has(g.id));
    if (l.length < 2) continue;
    const odds = against(l[0], J.t, l.slice(1).map((g) => g.id));
    const stop = run.t[J.t].owner === leader && run.t[J.t].uplink;
    if (odds < (stop ? 0.3 : A.attack) || Math.max(...l.map((g) => against(g, J.t))) >= A.attack) continue;
    for (const g of l) if (contOrder(run, g.id, [J.t])) { used.add(g.id); taken.set(J.t, [...(taken.get(J.t) || []), g.id]); }
  }
  for (const g of gs) {
    if (used.has(g.id)) continue;
    const opts = [...contRoutes(run, g.id)].map(([to, R]) => ({ to, path: R.path, cost: R.cost })).filter((m) => m.cost <= S.reserve); // (COBALT's longer moves with them)
    let best = null, bestV = 0;
    // where it would go had it not heard of the Contract Crews, and had it not heard what the ground pays (for the report)
    const calm = { t: -1, v: 0 }, plain = { t: -1, v: 0 }, note = (o, t, v) => { if (v > o.v) { o.t = t; o.v = v; } };
    // staying: worth it where a threat is near, or to clear the Murmur under you
    const here = run.t[g.at];
    let stay = (threat(g.at) ? value(g.at) * (g.at === S.home ? 1.4 : 0.8) : 0) + (here.murmur > 0 && here.owner === s ? 1.5 : 0);
    for (const m of opts) {
      const t = m.to, T = run.t[t];
      if (t === CONT_MAP.hollow) {
        if (g.stars >= 3 && (S.doctrine === 'balanced' ? run.meter >= 25 : run.meter >= 55)) { const v = 12 * against(g, t); if (v > bestV) { best = m.path; bestV = v; } note(calm, t, v); note(plain, t, v); }
        continue;
      }
      if (T.owner === s) {
        // move up to the front (an interior group goes where the fighting is)
        if (threat(g.at) && g.at === S.home) continue;
        const front = threat(t) || CONT_MAP.links[t].some((L) => run.t[L.to].owner !== s && L.kind !== 'below');
        let v = front && !threat(g.at) && !CONT_MAP.links[g.at].some((L) => run.t[L.to].owner !== s && L.kind !== 'below') ? 1 : 0;
        if (toLeader && toLeader[t] < toLeader[g.at]) v = Math.max(v, 2.5);
        if (v > bestV) { best = m.path; bestV = v; }
        note(calm, t, v); note(plain, t, v);
        continue;
      }
      const stop = T.owner === leader && T.uplink;
      const score = (odds, worth) => {
        let v = worth * odds;
        if (T.owner < 0 && T.murmur > 0) v *= A.murmur || 0.8; // (the Herald ignores the Murmur)
        if (odds < A.attack && T.owner >= 0 && !stop) v *= 0.25;
        if (toLeader && toLeader[t] < toLeader[g.at]) v += 2;
        if (odds < 0.45) v *= 0.3;
        if (hunt && T.owner === prey) v *= 1.6;
        if (hunt) v += Math.max(0, 6 - hunt[t]) * 0.3;
        if (run.window && T.uplink) v *= 2;
        if (m.cost) v -= m.cost * 0.6;
        if (taken.has(t) && T.owner < 0 && T.murmur === 0) v *= 0.2; // (one walks in alone)
        return v;
      };
      const odds = against(g, t, taken.get(t)), v = score(odds, value(t));
      if (v > bestV) { best = m.path; bestV = v; }
      note(calm, t, wary && T.owner >= 0 && contHeard(run, T.owner, 'crews') ? score(contOddsAgainst(run, s, g, t, taken.get(t)), value(t)) : v);
      note(plain, t, prize && prize(t) ? score(odds, contValue(run, s, t, A)) : v);
    }
    const goes = best && bestV > stay ? best[best.length - 1] : -1;
    if (calm.t !== goes && calm.v > stay && calm.t !== CONT_MAP.hollow && run.t[calm.t].owner >= 0 && run.t[calm.t].owner !== s && contHeard(run, run.t[calm.t].owner, 'crews')) shy = calm.t;
    if (bestV <= stay || !best) continue;
    // Silent Running: a second border, through our own ground
    if (best.length === 1 && S.silent === null && S.cards.includes('silent') && run.t[best[0]].owner === s) {
      const two = contMovesFrom(run, s, best[0]).find((m) => run.t[m.to].owner >= 0 && run.t[m.to].owner !== s && contMayEnter(run, s, m.to) && against(g, m.to) > 0.6);
      if (two) { contUseCard(run, s, 'silent', g.id); best = [best[0], two.to]; }
    }
    if (contOrder(run, g.id, best)) {
      const to = best[best.length - 1];
      taken.set(to, [...(taken.get(to) || []), g.id]);
      if (to === goes && (to !== plain.t || plain.v <= stay) && run.t[to].owner >= 0 && prize && prize(to) > 0) lured = to;
    }
  }
  // said in the report, where what it heard is what changed its plan (an attack put off year after year: once)
  if (lured >= 0) contLog(run, `Command Group sent to ${contName(lured)}, a source of income for ${contCite([{ s: run.t[lured].owner, k: contOrderLoss(run, s, lured).k }])}.`, s, true);
  if (taken.has(shy)) shy = -1;
  if (shy >= 0 && shy !== S.shy) contLog(run, `Attack on ${contName(shy)} put off. ${contCite([{ s: run.t[shy].owner, k: 'crews' }])} are expected there.`, s, true);
  if (shy >= 0) S.shy = shy; else delete S.shy;
  // battle cards go into its fights automatically (contAiCards, as the battles are set)
}
/** Who the Herald goes after: you; with several people, the one still in it who holds the most (and has no truce with it). */
function contPrey(run, s) {
  if (!run.mp) return 0;
  const P = contPeople(run).filter((p) => run.sides[p].alive), open = P.filter((p) => !contFriends(run, s, p));
  return (open.length ? open : P.length ? P : contPeople(run)).sort((a, b) => contHeld(run, b).length - contHeld(run, a).length || a - b)[0] || 0;
}
/** The chance side s's group g (and any already sent there) would take territory t. wary: counting the Contract Crews its holder is known to hire (the computer's plans, never what a person is shown). */
function contOddsAgainst(run, s, g, t, with_, wary) {
  const T = run.t[t], o = T.owner;
  const b = { at: t, kind: 'assault', sides: [s], defender: -1, groups: { [s]: [g.id, ...(with_ || [])] }, cards: {} };
  if (t === CONT_MAP.hollow) { b.kind = 'hollow'; b.sides.push(CONT_MURMUR); b.defender = CONT_MURMUR; }
  else if (o >= 0) { b.sides.push(o); b.defender = o; b.groups[o] = contGroupAt(run, t, o).map((x) => x.id); if (!b.groups[o].length && !contFortOf(run, t)) return 1; }
  else if (T.murmur > 0) { b.kind = 'murmur'; b.sides.push(CONT_MURMUR); b.defender = CONT_MURMUR; }
  else return 1;
  if (wary && o >= 0 && contHeard(run, o, 'crews')) b.crew = { [o]: CONT_ANSWER.crews[T.home === o ? 1 : 0] };
  return contOdds(run, b)[0];
}
/** The computer answers side s's offers (it plays your side in tests and Observer runs): yes to every truce and alliance. */
function contAutoAnswer(run, s) {
  for (let k = run.offers.length - 1; k >= 0; k--) if (run.offers[k].to === s) contAnswer(run, k, true);
}

/* ------------------------------------------------------------------ the person's turn, played by the computer (tests) */

/** One whole turn with every battle auto-resolved (side 0 played by the computer when it isn't human). */
function contAutoTurn(run) {
  if (run.phase === 'plan') contEndTurn(run);
  for (let guard = 0; guard < 50 && run.phase !== 'plan' && run.phase !== 'over'; guard++) {
    const b = run.battles.find((x) => !x.result);
    if (b) contAutoResolve(run, b); else contAdvance(run);
  }
  return run.phase;
}

/* ------------------------------------------------------------------ saving: the campaigns */

/** A checksum of a string (FNV-1a, 32 bits). */
function contSum(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
/** The run as a save (a string: the run's JSON with a checksum). */
function contSave(run) { const body = JSON.stringify(run); return JSON.stringify({ k: 'terrafall-contingency', v: CONT.version, sum: contSum(body), run: body }); }
/** A save back to a run, or null if it isn't a sound Contingency save (wrong kind, version, checksum or shape). */
function contLoad(str) {
  try {
    const o = JSON.parse(str);
    if (!o || o.k !== 'terrafall-contingency' || o.v !== CONT.version || typeof o.run !== 'string' || contSum(o.run) !== o.sum) return null;
    const run = JSON.parse(o.run.replace(/\bVERMILION\b/g, CONT_CS_NAMES[1])); // (the red callsign's name until Dec 23 2026, in the reports of campaigns begun before then)
    return contValid(run) ? run : null;
  } catch (e) { return null; }
}
/** Is this a run the engine can carry on (the right shape everywhere it matters)? */
function contValid(run) {
  const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  if (!run || run.v !== CONT.version || !Number.isInteger(run.rng) || !int(run.turn, 1, CONT.maxTurns + 1)) return false;
  if (!Array.isArray(run.sides) || run.sides.length !== 4 || !Array.isArray(run.t) || run.t.length !== CONT_MAP.n || !Array.isArray(run.groups)) return false;
  if (!['plan', 'battles', 'murmur', 'surges', 'report', 'over'].includes(run.phase)) return false;
  for (const S of run.sides) if (!S || !int(S.cs, 0, 3) || !Number.isFinite(S.reserve) || S.reserve < 0 || !Array.isArray(S.cards) || !Array.isArray(S.refits) || !contFileOk(S)) return false;
  if (run.mp != null && !contMpOk(run)) return false;
  if (!Array.isArray(run.truces) || !run.truces.every((x) => x && int(x.a, 0, 3) && int(x.b, 0, 3) && x.a !== x.b && int(x.left, 0, CONT.maxTurns))) return false;
  for (const T of run.t) if (!T || !int(T.owner, -1, 3) || !int(T.fort, 0, 3) || !int(T.murmur, 0, 3) || (T.mega !== null && !CONT_MEGA[T.mega]) || (T.since != null && !int(T.since, 0, CONT.maxTurns + 1))) return false;
  for (const g of run.groups) if (!g || !int(g.side, 0, 3) || !int(g.at, 0, CONT_MAP.n - 1) || !int(g.stars, 1, 5)) return false;
  if (run.aims != null) {
    if (typeof run.aims !== 'object' || Array.isArray(run.aims)) return false;
    for (const [k, a] of Object.entries(run.aims)) if (!/^\d+$/.test(k) || +k >= CONT_MAP.n || !a || typeof a !== 'object' || !(a.skip === true || (int(a.to, 0, CONT_MAP.n - 1) && ['strike', 'murmur', 'fort'].includes(a.mode)))) return false;
  }
  if (run.logs != null && !(Array.isArray(run.logs) && run.logs.length <= 3 && run.logs.every((k) => ['kestrel', 'survey', 'halvard'].includes(k)))) return false; // (the wrecks' logs recovered: js/landmarks.js)
  return Array.isArray(run.battles) && run.opts && typeof run.opts === 'object';
}
/** Is a run with several people sound: who plays each side, their names and teams, the alliances and offers between them? */
function contMpOk(run) {
  const M = run.mp, int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi, pair = (x) => x && int(x.a, 0, 3) && int(x.b, 0, 3) && x.a !== x.b;
  return typeof M === 'object' && !Array.isArray(M) && Array.isArray(M.names) && M.names.length <= 4 && M.names.every((n) => n == null || (typeof n === 'string' && n.length <= 16)) &&
    (M.teams == null || (Array.isArray(M.teams) && M.teams.length === 4 && M.teams.every((n) => int(n, -4, 4)))) && (M.me == null || int(M.me, 0, 3)) &&
    contPeople(run).length > 0 && Array.isArray(run.pacts) && run.pacts.every(pair) && Array.isArray(run.carry) && run.carry.every((O) => O && int(O.from, 0, 3) && int(O.to, 0, 3));
}
/*
 * The campaigns on this device: up to CONT.slots runs, each in a storage key of its own (CONT.saveKey + '.slot.' + id),
 * with a small index (CONT.saveKey + '.slots': { active, list: [{ id, cs, diff, turn, held, iron, at }] }) for the
 * Campaigns screen. contStore and contRestore work on the active campaign. A run saved before there were campaigns (the
 * one key CONT.saveKey) becomes campaign 1 the first time the index is read. A battle in progress lives in the normal
 * game save (SAVE_KEY) as any game does; one from another campaign that would be overwritten is kept beside its
 * campaign (contSlotKey(id) + '.battle') until that campaign plays it again (js/contingency-battle.js).
 */
const CONT_SLOTS_KEY = CONT.saveKey + '.slots';
function contSlotKey(id) { return `${CONT.saveKey}.slot.${id}`; }
function contLS() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
/** The index of campaigns (migrating the old single save into campaign 1 the first time). */
function contSlots() {
  const L = contLS();
  if (!L) return { active: 0, list: [] };
  let ix = null;
  try { ix = JSON.parse(L.getItem(CONT_SLOTS_KEY) || 'null'); } catch (e) { ix = null; }
  if (ix && Array.isArray(ix.list)) { ix.list = ix.list.filter((x) => x && Number.isInteger(x.id) && x.id > 0); return ix; }
  ix = { active: 0, list: [] };
  try {
    const old = L.getItem(CONT.saveKey), run = old ? contLoad(old) : null;
    if (run && run.phase !== 'over') { L.setItem(contSlotKey(1), old); ix.list.push(contSlotInfo(1, run)); ix.active = 1; }
    L.setItem(CONT_SLOTS_KEY, JSON.stringify(ix));
    if (old) L.removeItem(CONT.saveKey);
  } catch (e) { /* storage unavailable or full */ }
  return ix;
}
function contSlotsPut(ix) { try { contLS().setItem(CONT_SLOTS_KEY, JSON.stringify(ix)); return true; } catch (e) { return false; } }
/** A campaign's line in the index: callsign, difficulty, year, territories held, Ironman, when last played. */
function contSlotInfo(id, run) {
  const me = contMe(run);
  return { id, seed: run.seed, cs: run.sides[me].cs, diff: run.opts.difficulty || 'normal', turn: run.turn, held: contHeld(run, me).length, iron: !!run.opts.ironman, playing: !!run.playing, at: Date.now(), // lint-ok: when last played, for the Campaigns screen (not the run)
    ...(run.mp ? { mp: contPeople(run).filter((s) => s !== me).map((s) => String(run.mp.names[s] || 'Player')), gid: String(run.mp.gid || '') } : {}) }; // (with several people: the others, and its id)
}
/** The active campaign's id (0: none). */
function contSlotActive() { return contSlots().active || 0; }
/** Make campaign id the active one (false if there's no such campaign). */
function contSlotUse(id) {
  const ix = contSlots();
  if (!ix.list.some((x) => x.id === id)) return false;
  ix.active = id;
  return contSlotsPut(ix);
}
/** Room for another campaign? */
function contSlotsFull() { return contSlots().list.length >= CONT.slots; }
/** A new, empty campaign made active (its run comes with the next contStore); 0 if every slot is taken. */
function contSlotNew() {
  const ix = contSlots();
  if (ix.list.length >= CONT.slots) return 0;
  const id = ix.list.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  ix.active = id;
  contSlotsPut(ix);
  return id;
}
/** Campaign id's run (or null). */
function contSlotRun(id) { try { const s = contLS().getItem(contSlotKey(id)); return s ? contLoad(s) : null; } catch (e) { return null; } }
/** The campaign of your own whose run has this seed (0: none). One with several people goes by its id (cgmSlot, js/contingency-mp-ui.js). */
function contSlotOfSeed(seed) { const x = contSlots().list.find((y) => y.seed === seed && !y.mp); return x ? x.id : 0; }
/** Delete campaign id: its run, any battle kept beside it, its line in the index. */
function contSlotDelete(id) {
  const ix = contSlots(), L = contLS();
  ix.list = ix.list.filter((x) => x.id !== id);
  if (ix.active === id) ix.active = 0;
  try { L.removeItem(contSlotKey(id)); L.removeItem(contSlotKey(id) + '.battle'); } catch (e) { /* storage unavailable */ }
  return contSlotsPut(ix);
}
/** The active campaign's run saved (with no campaign active, a new one is made, if there's room). */
function contStore(run) {
  try {
    const ix = contSlots();
    let id = ix.active && ix.list.some((x) => x.id === ix.active) ? ix.active : 0;
    if (!id) { if (ix.list.length >= CONT.slots) return false; id = ix.list.reduce((m, x) => Math.max(m, x.id), 0) + 1; }
    contLS().setItem(contSlotKey(id), contSave(run));
    ix.list = ix.list.filter((x) => x.id !== id).concat([contSlotInfo(id, run)]).sort((a, b) => a.id - b.id);
    ix.active = id;
    return contSlotsPut(ix);
  } catch (e) { return false; }
}
/** The active campaign's run, or null. */
function contRestore() { const id = contSlotActive(); return id ? contSlotRun(id) : null; }
/** The active campaign forgotten (a run that's over). */
function contForget() { const id = contSlotActive(); if (id) contSlotDelete(id); }
/** A campaign as a file's text (Ironman campaigns aren't offered: they keep one save). */
function contFileText(run) { return JSON.stringify({ terrafall: 1, kind: 'contingency', savedAt: new Date().toISOString(), save: contSave(run) }); } // lint-ok: the file's date
/** A campaign file's text back to a run, or null (not a Contingency file, or an Ironman one). */
function contFromFile(text) {
  let save = String(text || '');
  try { const o = JSON.parse(save); if (o && o.terrafall && o.kind === 'contingency' && typeof o.save === 'string') save = o.save; } catch (e) { return null; }
  const run = contLoad(save);
  return run && !run.opts.ironman ? run : null;
}

/* ------------------------------------------------------------------ a battle as a match (the bridge: js/contingency-battle.js plays it) */

/** Each region's map types for its battles (SHAPE_PRESETS indices): CONTINGENCY.md, Battles. */
const CONT_REGION_SHAPES = {
  rust: [0, 4, 2], green: [0, 11, 2], ember: [0, 5, 7], grass: [0, 1, 10], black: [13, 11], polar: [0, 8, 2],
  cinder: [14, 7], steam: [9, 5], shoals: [3], bloom: [0, 6, 7], hollow: [23], argos: [4, 0],
};
/** Battle b as a new game's setup: the ground, the size, the cap, the victory, who sits where and with what. */
function contBattleSetup(run, b) {
  const t = b.at, T = run.t[t], region = CONT_MAP.T[t].region, seats = b.sides.filter((s) => s !== CONT_MURMUR);
  const murmurOnly = seats.length === 1, three = seats.length > 2, home = T.home >= 0;
  const pick = (arr, k) => arr[contHash(b.seed, k) % arr.length];
  let shapes = CONT_REGION_SHAPES[region] || [0];
  if (three) shapes = shapes.filter((k) => SHAPE_PRESETS[k].ffa).concat(shapes.some((k) => SHAPE_PRESETS[k].ffa) ? [] : [0]);
  const shape = b.kind === 'hollow' ? 23 : pick(shapes, 1);
  const size = home ? 2 : three ? 1 : pick([0, 1], 2);
  const minutes = home ? 35 : 25;
  const level = contIsArgos(t) || run.opts.murmur === 'off' ? 0 : b.kind === 'hollow' ? 3 : b.kind === 'surge' ? Math.max(2, T.murmur) : T.murmur; // (a surge is the Murmur at full cry)
  // you first, then the others in the battle's order (with several people, those here): each with its groups' warbots, rank and refits
  // (b.order: a battle several people are playing keeps the order it began with; b.with: an ally beside one of them brings a part of its group: js/contingency-mp.js)
  const lead = run.mp ? seats.filter((s) => contHere(run, s)) : seats.filter((s) => s === 0), order = b.order || [...lead, ...seats.filter((s) => !lead.includes(s))];
  const beside = (s) => (b.with ? Object.keys(b.with).filter((a) => b.with[a] === s).reduce((n, a) => n + Math.round(CONT.besideBots * Math.max(0, ...contHelpers(run, b, s).filter((g) => g.side === +a).map((g) => contWarbots(run, g)))), 0) : 0);
  const seat = order.map((s) => {
    const gs = (b.groups[s] || []).map((id) => contGroup(run, id)).filter(Boolean);
    const stars = gs.length ? Math.max(...gs.map((g) => g.stars)) : 1;
    return { side: s, cs: run.sides[s].cs, doctrine: run.sides[s].doctrine || (run.mp && run.sides[s].human ? 'turtle' : 'balanced'), warbots: beside(s) + (gs.reduce((a, g) => a + contWarbots(run, g), 0) || (b.defender === s ? 2 : 4)) + CONT_FX.crewBots * ((b.crew && b.crew[s]) || 0),
      stars, refits: run.sides[s].refits.slice(), sealed: run.sides[s].refits.includes('research') ? run.sides[s].sealed || 'tools' : null, supply: contSupply(run, s), card: b.cards[s] || null, defender: b.defender === s,
      groups: gs.length, orders: contOrdersOf(run, s), convoy: contHas(run, s, 'convoys') && contBeside(run, b, s), crew: (b.crew && b.crew[s]) || 0 }; // (the sealed orders: js/contingency-battle.js)
  });
  return {
    biome: CONT_REGIONS[region][1], shape, shapeName: SHAPE_PRESETS[shape].name, size, sizeName: SIZE_PRESETS[size].name, minutes,
    mode: murmurOnly ? 'colony' : 'versus', victory: !murmurOnly && T.uplink && b.kind !== 'hollow' ? 'uplinks' : 'capture',
    murmur: level >= 2 ? 'active' : level === 1 ? 'quiet' : 'off', level, harrow: level >= 3 && (run.meter >= 60 || run.turn >= 20),
    hold: murmurOnly && b.kind !== 'hollow' ? TOD_LEN / 60 : 0, kind: b.kind, // (until dawn: one turn of the day, the night last)
    fort: b.defender >= 0 && b.defender !== CONT_MURMUR ? contFortIn(run, b) : 0, mega: T.mega, seat, difficulty: run.opts.difficulty,
    seed: b.seed, flare: run.event === 'flare',
  };
}

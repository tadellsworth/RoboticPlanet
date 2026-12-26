/*
 * Moving night and Local storms: two switches of a new game (off unless asked for), both part of the simulation.
 *
 *   newGame({ movingNight: true, localStorms: true })   sets S.settings.movingNight and S.settings.localStorms, and starts
 *                                                       S.mn and S.ls. With both off neither exists and a game plays as ever.
 *
 * Moving night: the 12-minute day (TOD_CYCLE) stays, but each place has its own hour, by how far east it lies: night comes
 * in from the east and moves west. localT(x, y) (js/sim.js) is the game's time at a place, and everything that asks "is it
 * night here?" goes by it: the Murmur (whose nests are worked through in bands, each with its own night), Arrival City's
 * lights, the calls a Deep Core, an Atmosphere Engine or a Sundering Ray brings, the rivals' guards, and the guns, which
 * reach one tile less into the dark unless a building lights the ground there (darkMiss). On the biggest maps the line takes
 * the whole day to cross, so some of the planet is always dark; on smaller ones it crosses faster.
 *
 * Local storms: one region at a time (two on the largest maps). A dust storm on dry ground, a sea storm on open water, a
 * blizzard in the cold biomes; none elsewhere. Each is forecast a minute ahead, forms, drifts and dies in a minute or two.
 * Where: by the seed and the clock, never aimed: the colonies' bases take turns (LSTORM). stormAt(t) says what tile t is in.
 *
 * The looks are in js/skies-draw.js.
 */

const MOVING_NIGHT = {
  pace: 6.2,      // seconds the line takes to cross a tile, west to east of it, on maps too small for a whole day of it
  bow: 0.09,      // the line is bowed: the middle of the map leads the top and bottom by this share of its height
  band: 90,       // the Murmur's bands: nests whose nights begin within this many seconds share one
  gun: 1,         // tiles less a gun reaches into the dark
  lamp: 3,        // tiles round a building at work that it lights
  soon: 45,       // the Murmur go for nothing where the light comes back sooner than this (seconds)
};
const LSTORM = {
  first: 240, gap: [110, 210], warn: 60, life: [75, 120], big: 16000, // (`big`: maps of this many tiles and up have two at once)
  form: 8, fade: 10,              // seconds it takes to spread out and to die down
  r: [0.11, 7, 13], drift: [0.1, 0.24],
  dust: 0.65, sea: 0.5, snow: 0.65, // robots in dust, ships in a sea storm, robots off the roads in a blizzard
  lands: { desert: 'dust', savanna: 'dust', volcanic: 'dust', polar: 'blizzard', autumn: 'blizzard' },
};
const STORM_NAMES = { dust: 'dust storm', sea: 'sea storm', blizzard: 'blizzard' };
/** What each kind does, in a few words. */
const STORM_DOES = { dust: 'robots in it crawl and no Missile flies from or to it', sea: 'ships in it make half speed', blizzard: 'aircraft there stay on the ground and robots crawl off the roads' };
function stormDoes(k) { return STORM_DOES[k] + (k === 'sea' && S.terr && S.terr.sup ? ' and blockades lift' : ''); } // (Supply lines: supShip in js/territories.js)

/** Why map type `shape` can't have a moving night or local storms ('' if it can): only maps under the planet's own sky. */
function noSkiesWhy(shape) {
  const SH = SHAPE_PRESETS[shape || 0] || {};
  if (SH.ocean) return `Not on ${SH.name}: it lies under the sea.`;
  if (SH.hollow || SH.caves || SH.alwaysNight || SH.geode) return `Not on ${SH.name}: it lies underground.`;
  if (SH.asteroids || SH.orbital || SH.graveyard || SH.vfleet) return `Not on ${SH.name}: it lies above the sky.`;
  return '';
}

/** Do the menus offer them: on Large maps and up (size: SIZE_PRESETS), under the sky (shape -1: Random, any map type)? */
function skiesOffered(shape, size) { return size >= 2 && (shape < 0 || !noSkiesWhy(shape)); }

/** Start both, as a new game asks (from newGame, with the bases and buildings in). */
function skiesStart(opts) {
  if (noSkiesWhy(S.settings.shape) || S.horde || S.scen) return; // (Horde's waves and the co-op scenarios have nights of their own)
  if (opts.movingNight) { S.settings.movingNight = 1; mnStart(); }
  if (opts.localStorms) { S.settings.localStorms = 1; S.ls = { next: LSTORM.first, n: 0, seq: 0, list: [], cov: S.players.map(() => 0), last: [] }; }
}

/* ------------------------------------------------------------------ moving night */

/**
 * S.mn: { p: seconds a tile, o: the delay of the first base, c: places with a raw delay below this one are a day behind
 * (the cut falls where no base is near), w: when each colony was last warned, f: when the Murmur's memories last faded }.
 * The bases' hours are spread as little as their places allow, and the first of them has its first night when it always
 * came (8 minutes 15).
 */
function mnStart() {
  const p = Math.min(TOD_LEN / S.W, MOVING_NIGHT.pace);
  S.mn = { p, o: 0, c: -1e9, w: S.players.map(() => -999), f: -999 };
  const at = [];
  for (const P of S.players) { const L = P.absent ? null : getE(P.lander); if (L) at.push(mnRaw(L.x + 0.5, L.y + 0.5)); }
  if (!at.length) return;
  at.sort((a, b) => a - b);
  // (round the clock: the biggest gap between two bases' hours is where the day turns over)
  let k = 0, big = at[0] + TOD_LEN - at[at.length - 1];
  for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > big + 1) { big = at[i] - at[i - 1]; k = i; }
  S.mn.o = at[k];
  if (k) S.mn.c = at[k] - big / 2;
  // (A start picked on Ithaca I: the last base to see the night has it at the usual hour and the others before, so nobody lands in the dark.)
  if (S.settings.landing) S.mn.o += Math.max(...at.map((r) => r - S.mn.o + (r < S.mn.c ? TOD_LEN : 0)));
}
/** Seconds the line needs from the map's east edge to (x, y). (A cave keeps the hour of the ground above it: ugFlat.) */
function mnRaw(x, y) { const v = (ugFlat(y) / S.H) * 2 - 1; return (S.W - x + MOVING_NIGHT.bow * S.H * v * v) * S.mn.p; }
/** How far behind the game's clock (x, y) is, in seconds (localT). Less than 0: ahead of it, out east of the first base. */
function mnDelay(x, y) { const r = mnRaw(x, y); return r - S.mn.o + (r < S.mn.c ? TOD_LEN : 0); }
/** Seconds into its own day at (x, y). */
function mnClock(x, y) { return dayClock(S.time - mnDelay(x, y)); }
/** Is it dark at (x, y) (its night, or the Ring's shadow)? For any game, with Moving night or without. */
function darkAt(x, y) { const c = dayClock(localT(x, y)); return (c >= NIGHT_FROM && c < NIGHT_TO) || (!!S.ecl && eclDark()); }
/** Seconds until night comes to (x, y); 0 while it is there. */
function mnUntil(x, y) { const c = mnClock(x, y); return c >= NIGHT_FROM && c < NIGHT_TO ? 0 : c < NIGHT_FROM ? NIGHT_FROM - c : TOD_LEN - c + NIGHT_FROM; }

/** The Murmur go for what is at (x, y): dark there, and for a while yet. */
function mnDarkFor(x, y) { if (S.ecl && eclDark()) return true; const c = mnClock(x, y); return c >= NIGHT_FROM && c < NIGHT_TO - MOVING_NIGHT.soon; }
/** One of them may stay up at (x, y): a little into the dusk and the dawn. */
function mnDarkStill(x, y) { if (S.ecl && eclDark()) return true; const c = mnClock(x, y); return c >= NIGHT_FROM - 30 && c < NIGHT_TO + 10; }
/** A strike planned now falls on (x, y) in the dark: its night begins with this band's (or soon after) and has time to run. */
function mnDuskFor(x, y) {
  const b = dayClock(murT()), wait = b < NIGHT_FROM ? NIGHT_FROM - b : 0, c = mnClock(x, y);
  return c < NIGHT_FROM ? NIGHT_FROM - c <= wait + 60 : c < NIGHT_TO && NIGHT_TO - c > wait + 110;
}
function mnZone(x, y) { return Math.floor((mnDelay(x + 0.5, y + 0.5) + 7200) / MOVING_NIGHT.band); }

/** The Murmur's second, with Moving night: each band of nests has its own night (S.mur.z), its turn taken one after another. */
function mnMurmurTick(C) {
  const M = S.mur;
  murmurDieback(); harrowMarks();
  if (murmurSmart()) murmurDeadTick();
  M.z = M.z || [];
  for (const id of M.nests) { const b = getE(id); if (b && !b.dead) { const z = mnZone(b.x, b.y); if (!M.z.some((e) => e.z === z)) M.z.push({ z, night: 0, warned: 0, wave: 0, at: 0, last: 0 }); } }
  M.z.sort((a, b) => a.z - b.z);
  let plans = M.plans || [], any = 0;
  for (const Z of M.z) {
    MZ = { z: Z.z, d: (Z.z + 0.5) * MOVING_NIGHT.band - 7200, others: plans.filter((pl) => pl.z !== Z.z) };
    const dark = (M.dark || []).filter((d) => !mzIn(d));
    M.night = Z.night; M.warned = Z.warned; M.wave = Z.wave; M.at = Z.at; M.lastNight = Z.last;
    M.plans = plans.filter((pl) => pl.z === Z.z); M.dark = (M.dark || []).filter((d) => mzIn(d));
    murmurNightTick(C);
    Z.night = M.night; Z.warned = M.warned; Z.wave = M.wave || 0; Z.at = M.at || 0; Z.last = M.lastNight || 0;
    for (const pl of M.plans || []) pl.z = Z.z;
    plans = MZ.others.concat(M.plans || []); M.dark = dark.concat(M.dark || []);
    if (Z.night) any = 1;
    MZ = null;
  }
  M.plans = plans; M.night = any; M.warned = 0; M.wave = 0; M.at = 0; M.lastNight = 0;
}
/** Has another band a strike on colony p in this round already (in the last five minutes)? */
function mnStruck(p, round) { return MZ.others.some((pl) => pl.p === p && pl.round === round && S.time - pl.at < 300); }
/** Is the nest nearest building b one of this band's? (It sends what comes for a Deep Core or an Atmosphere Engine.) */
function mnNearestIn(b) {
  let best = null, bd = Infinity;
  for (const id of S.mur.nests) { const e = getE(id); if (e && !e.dead) { const d = dist2(e.x, e.y, b.x, b.y); if (d < bd) { bd = d; best = e; } } }
  return !!best && mzIn(best);
}
/** The Murmur's memories fade once a night, not once a band's. */
function mnForgetDue() { if (S.time - S.mn.f < TOD_LEN - 5) return false; S.mn.f = S.time; return true; }
/** A band's dusk: the colonies with anything near its nests are told, at most every four minutes. */
function mnWarn() {
  const nests = S.mur.nests.map(getE).filter((b) => b && !b.dead && mzIn(b));
  for (const P of S.players) {
    if (P.absent || P.out || S.time - (S.mn.w[P.id] ?? -999) < 240) continue;
    let at = null, bd = sq(MURMUR.reach);
    for (const b of S.buildings) if (!b.dead && b.owner === P.id && !BDEFS[b.type].barrier) for (const e of nests) { const d = dist2(b.x, b.y, e.x, e.y); if (d < bd) { bd = d; at = b; } }
    if (!at) continue;
    S.mn.w[P.id] = S.time;
    postMsg(P.id, `${S.uc && S.uc.open ? 'On the surface the' : 'The'} Murmur are stirring: night is rolling in from the east and reaches your ${BDEFS[at.type].name} in about a minute. They come up only where it is dark. Bring your bots in close and man the guns.`, at.x, at.y, 'warn');
    if (isMe(P.id)) sfx('alert');
  }
}

/** Is the ground at (x, y) lit by a building at work (within MOVING_NIGHT.lamp tiles)? */
function mnLit(x, y) {
  const R = MOVING_NIGHT.lamp, ci = Math.floor(x), cj = Math.floor(y);
  for (let j = Math.max(0, cj - R); j <= Math.min(S.H - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(S.W - 1, ci + R); i++) {
    const id = S.bAt[j * S.W + i];
    if (!id || dist2(i, j, ci, cj) > R * R + 0.5) continue;
    const b = getE(id);
    if (b && !b.dead && mnLamp(b)) return true;
  }
  return false;
}
/** Does building b light the ground round it at night? Any colony's own, built and with its power on; no Wall, Gate or bridge. */
function mnLamp(b) { const def = BDEFS[b.type]; return b.built && b.owner >= 0 && !def.wild && !def.barrier && !def.viaduct && b.type !== 'bridge' && !b.cut && !murmurCutOn(b); }
/** Is (x, y) dark ground, out of every lamp's light, with Moving night? (Never in a cave: guns reach there as they always do.) */
function mnUnlit(x, y) { if (ugRow(y)) return false; const c = mnClock(x, y); return c >= NIGHT_FROM && c < NIGHT_TO && !mnLit(x, y); }
/** A gun with reach r, sqrt(d2) tiles from (x, y): is that too far to see in the dark? (Moving night only: S.mn.) */
function darkMiss(x, y, d2, r) { return r > 2 && d2 > sq(r - MOVING_NIGHT.gun) && mnUnlit(x, y); }
/** Gun building b's reach r as routes and plans reckon it: a tile less where nearly all the ground at its edge is unlit dark. */
function darkReach(b, r) {
  if (r <= 2) return r;
  let n = 0;
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, x = b.x + 0.5 + dcos(a) * (r - 0.4), y = b.y + 0.5 + dsin(a) * (r - 0.4); if (inMap(Math.floor(x), Math.floor(y)) ? mnUnlit(x, y) : true) n++; }
  return n >= 7 ? r - MOVING_NIGHT.gun : r;
}
/** What a gun at (cx, cy) with reach r accepts (nearestEnemyBot's `accepts`): undefined with Moving night off. */
function darkSees(cx, cy, r) { return S.mn ? (u) => !darkMiss(u.x, u.y, dist2(u.x, u.y, cx, cy), r) : undefined; }

/* ------------------------------------------------------------------ local storms */

/** Local storm e at game time t: { x, y, r } (it spreads out as it forms and shrinks as it dies; before it, where it will form). */
function stormSpot(e, t = S.time) {
  const a = clamp(t - e.t0, 0, e.t1 - e.t0), k = t < e.t0 ? 1 : clamp(Math.min(0.45 + (0.55 * (t - e.t0)) / LSTORM.form, 0.3 + (0.7 * (e.t1 - t)) / LSTORM.fade), 0, 1);
  return { x: e.x + e.vx * a, y: e.y + e.vy * a, r: e.r * k };
}
/** The kind of storm over (x, y) now ('dust', 'sea' or 'blizzard'), or ''. */
function stormHere(x, y) {
  if (!S.ls) return '';
  for (const e of S.ls.list) { if (S.time < e.t0 || S.time >= e.t1) continue; const c = stormSpot(e); if (dist2(c.x, c.y, x, y) <= c.r * c.r) return e.k; }
  return '';
}
/**
 * What tile t is in: 'dust' or 'blizzard' on land, 'sea' on water, '' otherwise (and always '' with Local storms off).
 * The one question to ask from outside: a blockade holds unless stormAt(its ship's tile) === 'sea' (supShip in js/territories.js).
 */
function stormAt(t) {
  if (!S.ls || !S.ls.list.length) return '';
  const k = stormHere((t % S.W) + 0.5, ((t / S.W) | 0) + 0.5);
  return k && (k === 'sea') === (S.terrain[t] === T_WATER) ? k : '';
}
/** Robot u's pace in the storm it is in (1: none). Not in the caves, nor in the calm of its side's Atmosphere Engine. */
function stormPace(u) {
  const k = stormHere(u.x, u.y);
  if (!k) return 1;
  const bt = BOTS[u.type];
  if (bt.sea) return k === 'sea' ? LSTORM.sea : 1;
  if (k === 'sea' || caveAt(u.x, u.y) || atmosOwnAt(u.x, u.y, u.owner)) return 1;
  if (k === 'dust') return LSTORM.dust;
  if (bt.air || bt.rail) return 1;
  const t = tIdx(clamp(Math.floor(u.x), 0, S.W - 1), clamp(Math.floor(u.y), 0, S.H - 1));
  return S.road[t] || S.bAt[t] ? 1 : LSTORM.snow;
}
/** The storm of kind k over (x, y), or on its way there within `ahead` seconds: { e, left: seconds until it is over }, or null. */
function stormNear(k, x, y, ahead = 0, pad = 0) {
  if (!S.ls) return null;
  for (const e of S.ls.list) {
    if ((k && e.k !== k) || S.time >= e.t1 || S.time < e.t0 - ahead) continue;
    const c = stormSpot(e);
    if (dist2(c.x, c.y, x, y) <= sq(c.r + pad)) return { e, left: e.t1 - S.time };
  }
  return null;
}
/** Why a Missile can't fly from (x0, y0) to (x1, y1) now, or ''. */
function stormMissile(x0, y0, x1, y1) {
  const a = stormNear('dust', x0, y0), b = a || stormNear('dust', x1, y1);
  return b ? `A dust storm over ${a ? 'the silo' : 'the target'} grounds the Missile: about ${Math.ceil(b.left)}s until it blows over.` : '';
}
/** Seconds aircraft bound from Airfield or Mast a to (x, y) must wait for a blizzard over either (0: they can go). */
function stormGround(a, x, y) { const e = stormNear('blizzard', a.x + 0.5, a.y + 0.5) || stormNear('blizzard', x, y); return e ? Math.max(1, Math.ceil(e.left)) : 0; }

/** What kind of storm can form with its middle on tile t and radius r, or '': by the ground there (the game's own biome lookup). */
function stormKind(t, r) {
  const i = t % S.W, j = (t / S.W) | 0, n = {};
  let all = 0;
  for (let k = 0; k < 24; k++) {
    const a = k * 2.4, q = r * 0.85 * Math.sqrt((k + 0.5) / 24), x = Math.round(i + dcos(a) * q), y = Math.round(j + dsin(a) * q);
    if (!inMap(x, y) || ugRow(y)) continue;
    const v = tIdx(x, y), what = S.terrain[v] === T_WATER ? (S.lava && S.lava[v] ? '' : 'sea') : LSTORM.lands[t2BaseBiome(v)] || '';
    all++; n[what] = (n[what] || 0) + 1;
  }
  for (const k of ['sea', 'dust', 'blizzard']) if ((n[k] || 0) >= Math.max(10, all * 0.6)) return k;
  return '';
}
/** Local storms, every third of a second: the next one placed (LSTORM.warn s ahead), the ones under way, the old ones gone. */
function stormTick() {
  const L = S.ls;
  for (const e of L.list) {
    if (S.time < e.t0 || S.time >= e.t1) continue;
    // (each colony is told once, as it reaches a building of theirs it matters to)
    const c = stormSpot(e), r2 = c.r * c.r;
    if (S.tick % 30 < 10) for (const P of S.players) {
      if (P.absent || P.out || isWild(P.id) || e.told.includes(P.id)) continue;
      const b = S.buildings.find((q) => !q.dead && q.owner === P.id && !BDEFS[q.type].barrier && (e.k !== 'sea' || BDEFS[q.type].port) && dist2(q.x + 0.5, q.y + 0.5, c.x, c.y) <= r2);
      if (!b) continue;
      e.told.push(P.id);
      postMsg(P.id, `The ${STORM_NAMES[e.k]} is over your ${BDEFS[b.type].name}: ${stormDoes(e.k)}, for about ${Math.max(5, Math.round((e.t1 - S.time) / 5) * 5)}s.`, b.x, b.y, 'warn');
    }
  }
  if (L.list.some((e) => S.time >= e.t1)) L.list = L.list.filter((e) => S.time < e.t1);
  if (S.time < L.next) return;
  const rng = makeRng(((S.seed ^ 0x2b97e1) + ++L.n * 7907) >>> 0), most = S.W * S.H >= LSTORM.big ? 2 : 1;
  L.next = S.time + LSTORM.gap[0] + rng() * (LSTORM.gap[1] - LSTORM.gap[0]);
  if (L.list.length >= most) return;
  const e = stormPlace(rng);
  if (!e) return;
  L.list.push(e);
  for (const P of S.players) {
    if (P.absent || P.out) continue;
    const B = getE(P.lander), d = B ? dirWords(e.x - B.x, e.y - B.y) : '';
    postMsg(P.id, `A ${STORM_NAMES[e.k]} is building${d ? ` to the ${d}` : ''} (${LSTORM.warn}s): ${stormDoes(e.k)}.`, Math.floor(e.x), Math.floor(e.y), 'warn');
  }
  if (!S.players[ME] || !S.players[ME].absent) sfx('alert');
}
/** 'north-east' for a step (dx, dy), '' if it's hardly any. */
function dirWords(dx, dy) { return Math.max(Math.abs(dx), Math.abs(dy)) < 4 ? '' : CMD_DIRS[((Math.round(datan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8]; }
/**
 * A storm to come, from the generator: a random spot where one can form, that keeps to the turn: never over a base the last
 * one to reach a base was over, nor over a base that has had more of them than another's. Null if none was found.
 */
function stormPlace(rng) {
  const L = S.ls, D = LSTORM, bases = [];
  for (const P of S.players) { const b = P.absent || P.out || isWild(P.id) ? null : getE(P.lander); if (b && !b.dead) bases.push({ p: P.id, x: b.x + 0.5, y: b.y + 0.5 }); }
  const least = Math.min(...bases.map((b) => L.cov[b.p] || 0));
  for (let k = 0; k < 80; k++) {
    const r = clamp(Math.min(S.W, S.H) * D.r[0], D.r[1], D.r[2]) * (0.9 + 0.35 * rng()), x = 3 + rng() * (S.W - 6), y = 3 + rng() * (S.H - 6);
    const a = rng() * Math.PI * 2, v = D.drift[0] + rng() * (D.drift[1] - D.drift[0]), dur = D.life[0] + rng() * (D.life[1] - D.life[0]);
    const kind = stormKind(tIdx(Math.floor(x), Math.floor(y)), r);
    if (!kind || L.list.some((e) => dist(e.x, e.y, x, y) < e.r + r + 12)) continue;
    const vx = dcos(a) * v, vy = dsin(a) * v;
    // (Where biomes meet, on Ithaca I or a planet of two, it stays on its own ground as it drifts.)
    if ((S.region || S.settings.biome2) && [0.5, 1].some((q) => { const i = Math.floor(x + vx * dur * q), j = Math.floor(y + vy * dur * q); return !inMap(i, j) || ugRow(j) || stormKind(tIdx(i, j), r) !== kind; })) continue;
    const over = (pad) => (kind === 'sea' ? [] : bases.filter((b) => { for (let q = 0; q <= 8; q++) if (dist2(x + (vx * dur * q) / 8, y + (vy * dur * q) / 8, b.x, b.y) <= sq(r + pad)) return true; return false; }));
    const hit = over(0);
    if (over(2).some((b) => (L.cov[b.p] || 0) > least || L.last.includes(b.p))) continue;
    for (const b of hit) L.cov[b.p] = (L.cov[b.p] || 0) + 1;
    if (hit.length) L.last = hit.map((b) => b.p);
    return { id: ++L.seq, k: kind, x, y, vx, vy, r, t0: S.time + D.warn, t1: S.time + D.warn + dur, told: [] };
  }
  return null;
}
/** Would a computer colony's (or a commander's) attack at (x, y) walk into a storm? One over it, or due there within half a minute. */
function stormHolds(x, y) { const s = S.ls && stormNear('', x, y, 30, 3); return !!s && s.e.k !== 'sea'; }

/* ------------------------------------------------------------------ the fingerprint and saves */

function skiesHash(int, num) {
  if (S.mn) { int(-7201); num(S.mn.p); num(S.mn.o); num(S.mn.c); num(S.mn.f); for (const v of S.mn.w) num(v); for (const z of (S.mur && S.mur.z) || []) { int(z.z); int(z.night); int(z.warned); int(z.wave); num(z.at); } }
  if (S.ls) { int(-7202); num(S.ls.next); int(S.ls.n); for (const e of S.ls.list) { int(e.id); num(e.x); num(e.y); num(e.r); num(e.t0); num(e.t1); } for (const v of S.ls.cov) int(v); for (const v of S.ls.last) int(v); }
}
function skiesCheckSave(o, bad) {
  const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), fin = Number.isFinite, int = Number.isInteger, N = o.players.length, who = (v) => int(v) && v >= 0 && v < N;
  if (o.mn != null) {
    const M = o.mn;
    if (!obj(M) || !['p', 'o', 'c', 'f'].every((k) => fin(M[k])) || M.p <= 0 || M.p > TOD_LEN || !Array.isArray(M.w) || M.w.length > N || !M.w.every(fin)) bad();
  }
  const z = o.mur && o.mur.z;
  if (z != null && !(o.mn != null && Array.isArray(z) && z.length <= 256 && z.every((e) => obj(e) && ['z', 'night', 'warned', 'wave'].every((k) => int(e[k])) && fin(e.at) && int(e.last)))) bad();
  if (o.ls != null) {
    const L = o.ls;
    if (!obj(L) || !fin(L.next) || !int(L.n) || L.n < 0 || !int(L.seq) || !Array.isArray(L.cov) || L.cov.length > N || !L.cov.every((v) => int(v) && v >= 0) || !Array.isArray(L.last) || !L.last.every(who) || !Array.isArray(L.list) || L.list.length > 8) bad();
    if (!L.list.every((e) => obj(e) && int(e.id) && Object.prototype.hasOwnProperty.call(STORM_NAMES, e.k) && ['x', 'y', 'vx', 'vy', 'r', 't0', 't1'].every((k) => fin(e[k])) && e.r > 0 && e.r < 64 && e.t1 > e.t0 && e.t1 - e.t0 < 600 && e.x >= 0 && e.y >= 0 && e.x <= o.W && e.y <= o.H && Array.isArray(e.told) && e.told.every(who))) bad();
  }
}

'use strict';
/*
 * Terrafall — lifetime stats: time played, games by mode and result, robots and buildings built, Command Bases
 * captured, the longest game, the fastest win, the favourite map (the Stats screen: main menu, More; and Your account).
 *
 * Display and device only, like js/goals.js: nothing here changes S, sends an order or is part of a save, a replay or
 * the game's hash. It reads the game (statsTick, from uiTick in js/ui.js) and keeps what it learns in localStorage
 * (STATS_KEY), so it works signed out; signed in, js/account.js syncs that key with the account ('merge', ACCT_MERGE).
 *
 * The stored document: { v: 1, dev: { <device id>: rec } }. Each device only ever writes its own rec (its id:
 * STATS_DEV_KEY, made once, never synced), with a sequence number (seq) that goes up with every write. Two copies merge
 * device by device, the higher seq winning (statsMerge): nothing is lost and nothing counts twice, however often two
 * devices (or a device signing in with what it played signed out) merge. The totals add the devices up (statsSum).
 *
 * Reset (Reset stats, statsReset): the document carries a reset epoch (reset: the time of the latest reset) and every
 * rec the epoch it counts under (ep). Two copies merge to the later epoch, and a rec from before it is dropped (statsDoc),
 * so a reset reaches every device as the account syncs and an old copy (another device's, or the account's) can't bring
 * the old counts back. Signed in, a reset is that (the account's stats, everywhere); signed out, it's this device only:
 * the other devices' recs kept here go (they're the account's) and this device counts under a new id, the account's
 * stats untouched. A game begun before a reset (ss.at, before statsSince) counts nothing afterwards, Continue or not.
 *
 * A rec: ms (real time played, ms), pm (ms by mode), g (by mode: { w, l, d, q } won, lost, drawn, left unfinished),
 * bots, blds, hq (robots built, buildings completed, enemy Command Bases captured), kill and mur (enemy robots and Murmur destroyed by you, statsKills),
 * ffa (multiplayer free-for-alls of four won), hlp (wins with help on, which don't count toward a rank), maps (games by map type), long and
 * fast ({ t: game seconds, map, mode, at }: the longest game, the fastest win). Modes (statsModeOf): 'vs:<difficulty>'
 * (single player against computers), 'mp' (multiplayer against people), 'coop' (people on one side: a shared colony,
 * co-op scenarios and Horde, 2 vs computers), 'colony', 'horde' (alone), 'mission', 'cont' (Contingency battles).
 *
 * Each game counts once. Its progress lives on its entry in js/goals.js's recent games (META.game.ss: the result
 * counted, st, and the robots, buildings and Command Bases already counted), which survives a save and a load: loading
 * a save finds it (an earlier save of the same planet and mode too), and counts only what's new. A game left before
 * its end (the main menu, or another game started) counts as left unfinished (q) if it ran a game minute; finished
 * later (Continue), that turns into its result. Time counts while a game is on screen, not paused, the end screen
 * not up and the page in view; replays, Observer games and the computer's games on the menu don't count.
 */

const STATS_KEY = 'terrafall.stats';
const STATS_DEV_KEY = 'terrafall.statsDevice';
const STATS_SINCE_KEY = 'terrafall.statsSince'; // (this device's last reset, signed in or out: not synced)
const STATS_FLUSH = 120;     // seconds between writes in a game (each write is a sync to the account when signed in)
const STATS_LEFT_MIN = 60;   // game seconds a game left unfinished must have run to count as a game
const STATS_MODES = [
  ['vs:easy', 'Versus · Settler'], ['vs:medium', 'Versus · Pioneer'], ['vs:normal', 'Versus · Colonist'], ['vs:hard', 'Versus · Commander'], ['vs:warlord', 'Versus · Warlord'], ['vs:sovereign', 'Versus · Sovereign'],
  ['mp', 'Multiplayer'], ['coop', 'Co-op'], ['colony', 'Colony'], ['horde', 'Horde'], ['mission', 'Missions'], ['cont', 'Contingency battles'],
];

/** The modes whose wins count toward a career rank (js/goals.js metaCareer). */
const STATS_RANK = ['vs:hard', 'vs:warlord', 'vs:sovereign', 'mp'];

/* ------------------------------------------------------------------ the counting (pure: tools/stats-test.js runs these) */

function statsBlank() { return { seq: 0, at: 0, ep: 0, ms: 0, pm: {}, g: {}, bots: 0, blds: 0, hq: 0, kill: 0, mur: 0, ffa: 0, hlp: 0, maps: {}, long: null, fast: null }; }

/** A document's reset epoch (0: never reset). */
function statsEpoch(v) { const r = v && typeof v === 'object' ? +v.reset : 0; return Number.isFinite(r) && r > 0 ? r : 0; }

/** A stored document, read safely (anything unreadable: empty), with only the recs from its latest reset on (`min`: a later one). */
function statsDoc(v, min) {
  const d = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const dev = d.dev && typeof d.dev === 'object' && !Array.isArray(d.dev) ? d.dev : {};
  const reset = Math.max(statsEpoch(d), min || 0), out = { v: 1, dev: {} };
  if (reset) out.reset = reset;
  for (const [id, r] of Object.entries(dev)) if (r && typeof r === 'object' && Number.isFinite(r.seq) && (+r.ep || 0) >= reset) out.dev[id] = r;
  return out;
}

/** Two documents made one: the later reset, then each device's rec from whichever copy has it further on (its higher seq). */
function statsMerge(a, b) {
  const R = Math.max(statsEpoch(a), statsEpoch(b));
  const A = statsDoc(a, R), B = statsDoc(b, R), out = { v: 1, dev: { ...A.dev } };
  if (R) out.reset = R;
  for (const [id, r] of Object.entries(B.dev)) {
    const o = out.dev[id];
    if (!o || r.seq > o.seq || (r.seq === o.seq && (r.ms || 0) > (o.ms || 0))) out.dev[id] = r;
  }
  return out;
}

/** The game's counts so far ({ bots, blds, hq }) into rec: only what wasn't counted (ss holds what was). */
function statsCount(rec, ss, cur) {
  let n = 0;
  for (const [k, s] of [['bots', 'r'], ['blds', 'b'], ['hq', 'h']]) {
    const v = Math.max(0, Math.floor(cur[k] || 0)), d = v - (ss[s] || 0);
    if (d > 0) { rec[k] = (rec[k] || 0) + d; ss[s] = v; n += d; }
  }
  return n > 0;
}

/**
 * A game's result into rec, once: res 'w' | 'l' | 'd' | 'q' (left unfinished). A game counted as left that is then
 * finished (a save loaded and played on) moves from left to its result; a result already counted stays (playing on
 * past a victory and then losing is still a win). info: { mode, t (game seconds), map, fast (may be a fastest win),
 * now }. True if rec changed.
 */
function statsResult(rec, ss, res, info) {
  if (ss.st && ss.st !== 'q') return false;
  if (ss.st === 'q' && res === 'q') return false;
  const mode = ss.st === 'q' && ss.md ? ss.md : info.mode;
  const row = (m) => (rec.g[m] = rec.g[m] || { w: 0, l: 0, d: 0, q: 0 });
  if (ss.st === 'q') row(mode).q -= 1; // (it may have been counted on another device: the sum still comes right)
  else if (info.map) rec.maps[info.map] = (rec.maps[info.map] || 0) + 1;
  row(mode)[res] += 1;
  if (res === 'w' && info.helped && STATS_RANK.includes(mode)) rec.hlp = (rec.hlp || 0) + 1;
  ss.st = res; ss.md = mode;
  const t = Math.floor(info.t || 0), at = info.now || 0;
  if (t > ((rec.long && rec.long.t) || 0)) rec.long = { t, map: info.map || '', mode, at };
  if (res === 'w' && info.fast && t > 0 && (!rec.fast || t < rec.fast.t)) rec.fast = { t, map: info.map || '', mode, at };
  return true;
}

/** Every device's recs added up, for the Stats screen. */
function statsSum(doc) {
  const D = statsDoc(doc), T = { ms: 0, pm: {}, g: {}, bots: 0, blds: 0, hq: 0, kill: 0, mur: 0, ffa: 0, hlp: 0, maps: {}, long: null, fast: null, devices: 0 };
  for (const r of Object.values(D.dev)) {
    T.devices++;
    T.ms += +r.ms || 0; T.bots += +r.bots || 0; T.blds += +r.blds || 0; T.hq += +r.hq || 0;
    for (const k of ['kill', 'mur', 'ffa', 'hlp']) T[k] += +r[k] || 0;
    for (const [m, v] of Object.entries(r.pm || {})) T.pm[m] = (T.pm[m] || 0) + (+v || 0);
    for (const [m, row] of Object.entries(r.g || {})) {
      const o = T.g[m] = T.g[m] || { w: 0, l: 0, d: 0, q: 0 };
      for (const k of ['w', 'l', 'd', 'q']) o[k] += +(row && row[k]) || 0;
    }
    for (const [m, v] of Object.entries(r.maps || {})) T.maps[m] = (T.maps[m] || 0) + (+v || 0);
    if (r.long && r.long.t > ((T.long && T.long.t) || 0)) T.long = r.long;
    if (r.fast && r.fast.t > 0 && (!T.fast || r.fast.t < T.fast.t)) T.fast = r.fast;
  }
  for (const o of Object.values(T.g)) for (const k of ['w', 'l', 'd', 'q']) o[k] = Math.max(0, o[k]);
  const all = Object.values(T.g);
  T.won = all.reduce((s, o) => s + o.w, 0); T.lost = all.reduce((s, o) => s + o.l, 0);
  T.drawn = all.reduce((s, o) => s + o.d, 0); T.left = all.reduce((s, o) => s + o.q, 0);
  T.played = T.won + T.lost + T.drawn + T.left;
  T.rank = Math.max(0, STATS_RANK.reduce((s, m) => s + ((T.g[m] && T.g[m].w) || 0), 0) - T.hlp);
  T.missions = (T.g.mission && T.g.mission.w) || 0;
  let fav = '', fn = 0;
  for (const [m, v] of Object.entries(T.maps)) if (v > fn) { fav = m; fn = v; }
  T.fav = fav ? { map: fav, n: fn } : null;
  return T;
}

/* ------------------------------------------------------------------ this device */

/** rec: this device's (in memory); S: the game followed (null: none); on: it counts; g: its entry (js/goals.js). */
const STATS = { rec: null, id: '', S: null, on: false, g: null, mode: '', map: '', me: 0, t: 0, flushT: STATS_FLUSH, dirty: false, last: 0 };

function statsLS(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function statsRead() { try { return statsDoc(JSON.parse(statsLS(STATS_KEY) || 'null')); } catch (e) { return statsDoc(null); } }

/** This device's id (made once, and again by a reset signed out: `fresh`; not synced: each device counts under its own). */
function statsDevice(fresh) {
  if (STATS.id && !fresh) return STATS.id;
  let id = fresh ? '' : statsLS(STATS_DEV_KEY);
  if (!id || !/^[a-z0-9]{6,24}$/.test(id)) {
    id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
    try { localStorage.setItem(STATS_DEV_KEY, id); } catch (e) { /* storage blocked: counted for this session only */ }
  }
  return (STATS.id = id);
}
function statsRec() {
  if (STATS.rec) return STATS.rec;
  const d = statsRead(), r = d.dev[statsDevice()];
  STATS.rec = { ...statsBlank(), ...(r || {}), ep: statsEpoch(d) };
  for (const k of ['pm', 'g', 'maps']) if (!STATS.rec[k] || typeof STATS.rec[k] !== 'object') STATS.rec[k] = {};
  return STATS.rec;
}

/** When stats last started from nothing here: the latest reset (the account's, or this device's own). */
function statsSince(doc) { return Math.max(statsEpoch(doc || statsRead()), +statsLS(STATS_SINCE_KEY) || 0); }

/**
 * A reset come in (the account synced one from another device): this device's rec starts again under it, its seq going
 * on, and the game followed, begun before it, stops counting. Before each write and each new game.
 */
function statsCatchUp(doc) {
  const R = statsEpoch(doc);
  if (!STATS.rec || (+STATS.rec.ep || 0) >= R) return;
  STATS.rec = { ...statsBlank(), seq: STATS.rec.seq || 0, ep: R };
  if (STATS.g && STATS.g.ss && (+STATS.g.ss.at || 0) < statsSince(doc)) STATS.on = false;
}

/** Write this device's rec into what's stored (which the account sync may have merged into since: kept). */
function statsFlush(force) {
  if (!STATS.dirty || (!force && STATS.flushT > 0)) return;
  STATS.flushT = STATS_FLUSH;
  STATS.dirty = false;
  const stored = statsRead();
  statsCatchUp(stored);
  const rec = statsRec();
  rec.seq = (rec.seq || 0) + 1;
  rec.at = Date.now();
  const doc = statsMerge(stored, { v: 1, ...(rec.ep ? { reset: rec.ep } : {}), dev: { [statsDevice()]: rec } });
  try { localStorage.setItem(STATS_KEY, JSON.stringify(doc)); } catch (e) { /* storage blocked or full */ }
}

/** The mode a game counts under. */
function statsModeOf(G) {
  if (G.contingency) return 'cont';
  if (G.mission) return 'mission';
  const mp = typeof MP !== 'undefined' && MP.on;
  if (mp || G.scen) {
    if (G.crew || G.scen || G.horde) return 'coop';
    const peopleFoes = G.players.some((Q) => Q && Q.id !== ME && !Q.ai && !Q.absent && foes(Q.id, ME));
    return peopleFoes ? 'mp' : 'coop';
  }
  if (G.horde) return 'horde';
  if (G.mode === 'colony') return 'colony';
  const d = G.diffLow || G.difficulty;
  return 'vs:' + (typeof DIFFICULTY !== 'undefined' && DIFFICULTY[d] ? d : 'normal');
}
/** The map type's name (Standard, Rift...), for a game on a map you picked: not missions or Contingency. */
function statsMapOf(G, mode) {
  if (mode === 'mission' || mode === 'cont') return '';
  const sh = typeof SHAPE_PRESETS !== 'undefined' && SHAPE_PRESETS[(G.settings && G.settings.shape) || 0];
  return sh ? sh.name : 'Standard';
}
/** The game's counts so far: robots built (not those it started with), buildings completed, rival Command Bases taken. */
function statsNow(G) {
  const P = G.players[STATS.me], st = (P && P.stats) || {};
  let hq = 0;
  for (const e of G.log || []) if (e && e.k === 'out' && e.q === STATS.me && e.p !== STATS.me && (!e.how || e.how === 'capture')) hq++;
  return { bots: (st.bots || 0) - (st.startBots || 0), blds: st.built || 0, hq };
}

/** The robots and Murmur you destroyed since the last look (metaSlew, js/goals.js) into this device's rec. */
function statsKills() {
  const K = META.kills;
  if (!K || !(K.k || K.m)) return;
  if (STATS.on && STATS.S === K.S && S === K.S && !metaAssisted()) { const rec = statsRec(); rec.kill = (rec.kill || 0) + K.k; rec.mur = (rec.mur || 0) + K.m; STATS.dirty = true; }
  K.k = K.m = 0;
}

/** Everything counted so far, on all of this player's devices, what isn't written yet included. */
function statsTotals() {
  const raw = statsLS(STATS_KEY);
  if (STATS.tot && STATS.totOf === raw && !STATS.dirty) return STATS.tot;
  const d = statsRead(), rec = STATS.rec;
  STATS.totOf = STATS.dirty ? undefined : raw;
  return (STATS.tot = statsSum(rec && STATS.dirty ? statsMerge(d, { v: 1, dev: { [statsDevice()]: { ...rec, seq: (rec.seq || 0) + 1 } } }) : d));
}

/** Does this game count: someone at the controls (not a replay, Observer, or the computer on the menu)? */
function statsCounts() {
  return !!S && UI.inGame && !!S.players[ME] && !S.players[ME].ai && !(typeof RP !== 'undefined' && RP.on) && !UI.watch;
}

/** A game on screen that isn't the one followed: the last one ends (left unfinished), this one is followed. */
function statsBegin() {
  if (STATS.S && STATS.S !== S) statsEnd('q');
  STATS.S = S; STATS.on = statsCounts(); STATS.g = null; STATS.me = ME;
  if (!STATS.on) return;
  if (typeof metaStart === 'function' && META.for !== S) metaStart();
  const g = typeof META !== 'undefined' ? META.game : null;
  if (!g) { STATS.on = false; return; }
  STATS.mode = statsModeOf(S); STATS.map = statsMapOf(S, STATS.mode);
  if (!g.ss && S.time > 5) {
    // A save loaded: the game's progress from its entry, even an earlier save's (the newest entry for this planet and mode).
    const old = metaGames().filter((e) => e !== g && e.ss && e.seed === S.seed && e.mode === g.mode).sort((a, b) => b.born - a.born)[0];
    if (old) { g.ss = old.ss; delete old.ss; }
  }
  if (!g.ss) { const c = S.time > 5 ? statsNow(S) : {}; g.ss = { r: c.bots || 0, b: c.blds || 0, h: c.hq || 0, at: Date.now() }; } // (a save from elsewhere: from here on)
  const doc = statsRead();
  statsCatchUp(doc);
  if ((+g.ss.at || 0) < statsSince(doc)) { STATS.on = false; return; } // (begun before a reset: it counts nothing now)
  STATS.g = g;
  META.gamesDirty = true;
}

/** The game followed ends: its counts and result (res; 'q' only if it ran long enough, or you were knocked out). */
function statsEnd(res) {
  const G = STATS.S, g = STATS.g;
  if (!STATS.on || !G || !g || !g.ss) { STATS.S = null; return; }
  const rec = statsRec();
  statsKills();
  if (statsCount(rec, g.ss, statsNow(G))) STATS.dirty = true;
  if (res === 'q' && G.players[STATS.me] && G.players[STATS.me].out) res = 'l'; // (knocked out, the game going on without you)
  if (res !== 'q' || G.time >= STATS_LEFT_MIN) {
    const P = G.players[STATS.me] || {};
    const helped = !!(G.unlimited || P.boosts || G.painted || (G.ban && Object.keys(G.ban).length) || (g.f && g.f.assist));
    const fast = (STATS.mode.startsWith('vs:') || STATS.mode === 'mp') && !helped;
    if (statsResult(rec, g.ss, res, { mode: STATS.mode, t: G.time, map: STATS.map, fast, helped, now: Date.now() })) STATS.dirty = true;
  }
  if (typeof META !== 'undefined') META.gamesDirty = true;
  if (typeof metaFlush === 'function') metaFlush(true);
  statsFlush(true);
  if (res === 'q') STATS.S = null;
}

/** From uiTick: the clock (real time, not paused), and once a second the game's counts. */
function statsTick() {
  const now = performance.now(), d = Math.min(1000, Math.max(0, now - (STATS.last || now)));
  STATS.last = now;
  if (!S || !UI.inGame) return;
  if (STATS.S !== S) statsBegin();
  if (!STATS.on || !STATS.g) return;
  const rec = statsRec();
  if (!UI.paused && $('screen-over').hidden && document.visibilityState !== 'hidden' && d > 0) {
    rec.ms += d; rec.pm[STATS.mode] = (rec.pm[STATS.mode] || 0) + d; STATS.dirty = true;
  }
  STATS.t -= d / 1000; STATS.flushT -= d / 1000;
  if (STATS.t > 0) return;
  STATS.t = 1;
  try {
    statsKills();
    if (statsCount(rec, STATS.g.ss, statsNow(S))) { STATS.dirty = true; META.gamesDirty = true; }
    statsFlush(false);
  } catch (e) { console.error('Terrafall: the stats skipped a beat.', e); }
}

/** From the end screens (showGameOver, showMissionOver): the result. */
function statsGameOver() {
  try {
    if (!S || !UI.inGame) return;
    if (STATS.S !== S) statsBegin();
    if (!STATS.on) return;
    const won = S.mission ? S.mission.result === 'won' : S.winner === ME || allies(S.winner, ME);
    const res = won ? 'w' : !S.mission && (S.endHow === 'draw' || !S.players[S.winner]) ? 'd' : 'l';
    statsEnd(res);
  } catch (e) { console.error('Terrafall: the stats missed a result.', e); }
}

/** From toMenu: a game left before its end counts as left unfinished (Continue can still finish it). */
function statsLeave() {
  try { if (STATS.S && STATS.S === S) statsEnd('q'); } catch (e) { console.error('Terrafall: the stats missed a game left.', e); }
  STATS.S = null;
}

/**
 * Reset stats. Signed in: the account's, on every device (a new reset epoch, later than any before: every copy merged
 * with this one drops what came before it). Signed out: this device's (the other devices' recs kept here go, this device
 * counts under a new id; the epoch stays, so the account's stats, signing in again, aren't touched). Either way the game
 * followed, if any, and any game begun before now count nothing more (statsSince).
 */
function statsReset() {
  const signed = typeof acctMe === 'function' && !!acctMe();
  const now = Date.now(), d = statsRead(), old = statsRec();
  let R = statsEpoch(d);
  if (signed) R = Math.max(now, R + 1);
  else statsDevice(true);
  STATS.rec = { ...statsBlank(), seq: signed ? (old.seq || 0) + 1 : 1, at: now, ep: R };
  STATS.dirty = false; STATS.on = false;
  const doc = { v: 1, ...(R ? { reset: R } : {}), dev: { [statsDevice()]: STATS.rec } };
  try {
    localStorage.setItem(STATS_SINCE_KEY, String(now));
    localStorage.setItem(STATS_KEY, JSON.stringify(doc));
  } catch (e) { /* storage blocked: reset for this session only */ }
  if (signed && typeof acctSync === 'function') acctSync(true, 'now').catch(() => {});
  return doc;
}

/* ------------------------------------------------------------------ the Stats screen */

/** Time played: "12 h 05 min", "42 min", "under a minute". */
function statsHours(ms) {
  const m = Math.floor((ms || 0) / 60000);
  if (m < 1) return ms > 0 ? 'under a minute' : '0 min';
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}
function statsModeName(m) { const r = STATS_MODES.find(([k]) => k === m); return r ? r[1] : m; }

function renderLifeStats() {
  statsFlush(true);
  const T = statsSum(statsRead()), signed = typeof acctMe === 'function' && !!acctMe();
  const clock = (t) => (typeof metaClock === 'function' ? metaClock(t) : fmtTime(t));
  const where = (r) => [statsModeName(r.mode).replace('Versus · ', ''), r.map].filter(Boolean).join(' · ');
  const tile = (label, val, sub) => `<div class="rc-tile"><span>${label}</span><b>${val}</b><small>${esc(sub || '\u00a0')}</small></div>`;
  const tiles = [
    tile('Time played', statsHours(T.ms), 'Playing, not paused'),
    tile('Games played', T.played, `${T.won} won · ${T.lost} lost`),
    tile('Win rate', T.won + T.lost ? Math.round((T.won / (T.won + T.lost)) * 100) + '%' : '–', T.won + T.lost ? 'Of the games won or lost' : 'No results yet'),
    tile('Missions completed', T.missions, 'Missions won'),
    tile('Robots built', T.bots.toLocaleString(), 'Beyond your starting crew'),
    tile('Buildings built', T.blds.toLocaleString(), 'Completed'),
    tile('Command Bases captured', T.hq, 'Rival colonies taken'),
    tile('Enemy robots destroyed', T.kill.toLocaleString(), 'By your side'),
    tile('Murmur killed', T.mur.toLocaleString(), 'By your side'),
    tile('Longest game', T.long ? clock(T.long.t) : '–', T.long ? where(T.long) : 'None yet'),
    tile('Fastest win', T.fast ? clock(T.fast.t) : '–', T.fast ? where(T.fast) : 'Versus or multiplayer'),
    tile('Favorite map', T.fav ? esc(T.fav.map) : '–', T.fav ? `${T.fav.n} game${T.fav.n === 1 ? '' : 's'}` : 'None yet'),
  ].join('');
  const rows = STATS_MODES.filter(([k]) => T.g[k] || T.pm[k]);
  const extra = Object.keys(T.g).filter((k) => !STATS_MODES.some(([m]) => m === k));
  const table = rows.length || extra.length
    ? `<table class="rc-fast lf-modes"><thead><tr><th>Mode</th><th>Played</th><th>Won</th><th>Lost</th><th>Drawn</th><th>Left</th><th>Time</th></tr></thead><tbody>` +
      [...rows.map(([k]) => k), ...extra].map((k) => {
        const o = T.g[k] || { w: 0, l: 0, d: 0, q: 0 };
        return `<tr><th>${esc(statsModeName(k))}</th><td>${o.w + o.l + o.d + o.q}</td><td>${o.w}</td><td>${o.l}</td><td>${o.d}</td><td>${o.q}</td><td>${statsHours(T.pm[k] || 0)}</td></tr>`;
      }).join('') + '</tbody></table>'
    : '<p class="hint">No games yet. Play one and it goes here, by mode: Versus by rival level, multiplayer, co-op, Colony, Horde, missions and Contingency battles.</p>';
  const maps = Object.entries(T.maps).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const mapList = maps.length ? `<h3>Maps</h3><div class="lf-maps">${maps.map(([m, n]) => `<span><b>${esc(m)}</b> ${n}</span>`).join('')}</div>` : '';
  const kept = signed
    ? 'Kept with your Google account: every device you sign in on adds its games to the same totals.'
    : typeof acctBaseUrl === 'function' && acctBaseUrl()
      ? 'Kept on this device. <button type="button" class="btn small ghost" id="lf-signin">Sign in</button> to keep them with your account and add up every device you play on.'
      : 'Kept on this device.';
  $('lf-body').innerHTML = `<p class="mode-desc">${kept} Each game counts once, when it ends: a game you leave before the end counts as <b>left</b> (finish it later with Continue and it counts as won or lost instead). Replays and Observer games don't count.</p>
    <div class="rc-tiles lf-tiles">${tiles}</div>
    <h3>By mode</h3>${table}${mapList}
    <div class="lf-reset" id="lf-reset"></div>`;
  const si = $('lf-signin');
  if (si) si.onclick = () => { sfx('click'); closeLifeStats(); openAccount(); };
  statsResetRow(signed, false);
}

/** The Reset stats button at the foot of the Stats screen, and its confirm step (`ask`). */
function statsResetRow(signed, ask, done) {
  const el = $('lf-reset');
  if (!el) return;
  if (!ask) {
    el.innerHTML = (done ? '<span class="lf-reset-ask">Stats reset: they count from zero again.</span>' : '') +
      '<button type="button" class="btn small ghost" id="lf-reset-go">Reset stats</button>';
    $('lf-reset-go').onclick = () => { sfx('click'); statsResetRow(signed, true); };
    return;
  }
  const who = signed
    ? 'Every device you\'re signed in on starts again from zero.'
    : 'This device\'s stats only: your account\'s, if you sign in, aren\'t touched.';
  el.innerHTML = `<span class="lf-reset-ask"><b>Reset all your lifetime stats? This can't be undone.</b> ${who}</span>
    <button type="button" class="btn small danger" id="lf-reset-yes">Reset</button><button type="button" class="btn small ghost" id="lf-reset-no">Keep them</button>`;
  $('lf-reset-yes').onclick = () => { sfx('click'); statsReset(); renderLifeStats(); statsResetRow(signed, false, true); };
  $('lf-reset-no').onclick = () => { sfx('click'); statsResetRow(signed, false); };
  $('lf-reset-no').focus();
}

function openLifeStats() {
  renderLifeStats();
  $('screen-life').hidden = false;
  $('lf-body').scrollTop = 0;
  try { history.pushState({ life: 1 }, ''); } catch (e) { /* no history to add to */ }
}
function closeLifeStats(fromBack) {
  if ($('screen-life').hidden) return;
  $('screen-life').hidden = true;
  if (!fromBack) try { if (history.state && history.state.life) history.back(); } catch (e) { /* as above */ }
}

/** From initUI: the Stats buttons (main menu's More, Your account) and screen, and a last write when the page goes. */
function initStats() {
  if ($('m-life')) $('m-life').onclick = () => { sfx('click'); openLifeStats(); };
  if ($('ac-life')) $('ac-life').onclick = () => { sfx('click'); closeAccount(); openLifeStats(); };
  if ($('lf-close')) $('lf-close').onclick = () => { sfx('click'); closeLifeStats(); };
  window.addEventListener('keydown', (e) => {
    if (UI.inGame || e.key !== 'Escape' || e.defaultPrevented || !$('screen-life') || $('screen-life').hidden) return;
    e.preventDefault(); closeLifeStats();
  });
  window.addEventListener('popstate', () => { if (!UI.inGame && !(history.state && history.state.life)) closeLifeStats(true); });
  window.addEventListener('pagehide', () => statsFlush(true));
}

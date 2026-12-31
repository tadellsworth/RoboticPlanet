'use strict';
/*
 * Terrafall — Replays: every single-player game is recorded on this device, and can be watched again.
 *
 * Recording. The game is deterministic (multiplayer runs it in lockstep on every device), so a game is its start and
 * the orders given in it: a recording holds a save of the game as it began (serializeGame, taken just before the
 * first step it records: a new game, or a save loaded, Continue and restore points too, which start a recording of
 * their own), then every order the player gave (act in js/ui.js: [tick, player, name, args], at the tick it was given;
 * what isn't an order but changes the game, noted as one: Keep playing '~keep', a Boost '~boost', a Boosts ban '~ban'), a fingerprint of the game (hashState) every REC_HASH_EVERY ticks,
 * and a save every REC_CP_EVERY ticks (two game minutes) to seek from. Each save is gzipped as it's taken; the
 * timeline's marks are the moments S.log keeps (a colony first hit, a run of buildings lost, a colony fallen). Not
 * recorded: multiplayer, Observer games, Missions and Contingency battles (their scripts run beside the orders), and
 * none at all with Record my games off (REC_PREF_KEY, on the Replays screen). Stored in IndexedDB (REC_DB: a small
 * `meta` row to list, the recording's bytes in `data`), saved again at every checkpoint and when the game is left;
 * the last REC_KEEP are kept (the oldest goes), and one stops keeping checkpoints past REC_MAX_BYTES (the orders go on).
 *
 * The file (and the stored bytes): 'TFR1', the header's length (4 bytes), the gzipped header JSON { v, meta, t0, h0,
 * endTick, orders, hashes, marks, cps: [{ tick, oi (orders before it), h, n (its bytes) }], startN }, then the start
 * save and each checkpoint, gzipped. A recording is untrusted (files are passed around): the saves go through
 * deserializeGame's checks, the orders through applyOrder's, and what's shown of it is escaped.
 *
 * Watching (Main menu, More, Replays): the start save is loaded and the orders are given again at their ticks
 * (playStep), with the map, panels and keys as read-only as Observer mode's (UI.watch, with `replay`: see js/watch.js).
 * The bar at the bottom: play / pause (Space), 1× 2× 4× 8× ([ ]), the clock, and the timeline with its marks: a
 * click or drag seeks, loading the nearest checkpoint before that moment and running the game on to it at full tilt.
 * Each fingerprint is checked as the game passes it: one that differs means this version plays the game otherwise
 * (the rules changed since it was recorded), and the bar says the replay is out of sync from then on.
 */

const REC_HASH_EVERY = 300;   // ticks between fingerprints (10 s)
const REC_CP_EVERY = 3600;    // ticks between checkpoints (2 game minutes)
const REC_KEEP = 10;          // recordings kept on this device
const REC_MAX_BYTES = 20e6;   // past this a recording keeps no more checkpoints
const REC_DB = 'terrafall.replays', REC_PREF_KEY = 'terrafall.record';
const RP_SPEEDS = [1, 2, 4, 8];

const REC = { on: false, pend: false, s: null, r: null, lastTick: -1, saving: Promise.resolve() };
const RP = { on: false, r: null, playing: false, oi: 0, hi: 0, seek: -1, busy: false, desync: -1, end: false, acc: 0, drag: false, old: false };

/* ------------------------------------------------------------------ bytes */

const REC_TE = new TextEncoder(), REC_TD = new TextDecoder();
/** Text to gzipped bytes (plain bytes where the browser can't gzip: gunzBytes tells them apart). */
async function gzBytes(str) {
  const b = REC_TE.encode(str);
  if (typeof CompressionStream === 'undefined') return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
async function gunzBytes(b) {
  if (b[0] !== 0x1f || b[1] !== 0x8b) return REC_TD.decode(b);
  return REC_TD.decode(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** This version's rules, in a word: a fingerprint of the buildings' and robots' numbers (a recording made with others may play out otherwise). */
let _recVer = null;
function recVersion() {
  if (_recVer) return _recVer;
  let h = 0x811c9dc5 | 0;
  const s = JSON.stringify([BDEFS, BOTS, typeof DIFFICULTY !== 'undefined' ? DIFFICULTY : 0]);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (_recVer = (h >>> 0).toString(36));
}

/** A recording as bytes (see the top). */
async function recEncode(r) {
  await r.startP;
  await Promise.all(r.cps.map((c) => c.p));
  const cps = r.cps.filter((c) => c.b);
  const head = { v: 1, meta: r.meta, t0: r.t0, h0: r.h0, endTick: r.endTick, orders: r.orders, hashes: r.hashes, marks: r.marks, startN: r.start.length, cps: cps.map((c) => ({ tick: c.tick, oi: c.oi, h: c.h, n: c.b.length })) };
  const hb = await gzBytes(JSON.stringify(head));
  const out = new Uint8Array(8 + hb.length + r.start.length + cps.reduce((a, c) => a + c.b.length, 0));
  out.set([84, 70, 82, 49]); // 'TFR1'
  new DataView(out.buffer).setUint32(4, hb.length);
  let k = 8;
  for (const b of [hb, r.start, ...cps.map((c) => c.b)]) { out.set(b, k); k += b.length; }
  return out;
}

/** Bytes to a recording, or an Error saying why not (not one, damaged). */
async function recDecode(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 8 || b[0] !== 84 || b[1] !== 70 || b[2] !== 82 || b[3] !== 49) throw new Error('not a recording');
  const n = new DataView(b.buffer, b.byteOffset).getUint32(4);
  if (8 + n > b.length) throw new Error('damaged');
  const h = JSON.parse(await gunzBytes(b.subarray(8, 8 + n)));
  const int = Number.isInteger, ok = h && h.v === 1 && h.meta && typeof h.meta === 'object' && int(h.t0) && int(h.endTick) && int(h.startN) &&
    Array.isArray(h.orders) && h.orders.every((o) => Array.isArray(o) && int(o[0]) && int(o[1]) && typeof o[2] === 'string' && Array.isArray(o[3])) &&
    Array.isArray(h.hashes) && h.hashes.every((x) => Array.isArray(x) && int(x[0]) && int(x[1])) &&
    Array.isArray(h.cps) && h.cps.every((c) => c && int(c.tick) && int(c.oi) && int(c.n) && c.n > 0) && (h.marks == null || Array.isArray(h.marks));
  if (!ok) throw new Error('damaged');
  let k = 8 + n;
  const take = (len) => { if (k + len > b.length) throw new Error('damaged'); const s = b.slice(k, k + len); k += len; return s; };
  const start = take(h.startN);
  const cps = h.cps.map((c) => ({ tick: c.tick, oi: c.oi, h: c.h, b: take(c.n) }));
  return { meta: h.meta, t0: h.t0, h0: h.h0, endTick: h.endTick, orders: h.orders, hashes: h.hashes, marks: (h.marks || []).filter((m) => m && Number.isFinite(m.t)), start, cps, bytes: b.length };
}

/* ------------------------------------------------------------------ recording */

/** Record my games: on unless turned off on the Replays screen. */
function recWanted() { try { return localStorage.getItem(REC_PREF_KEY) !== '0'; } catch (e) { return true; } }

/** Is the game in S one to record? A person's single-player game: not multiplayer, Observer, a Mission or Contingency, nor a replay. */
function recEligible() {
  return !!S && !S.watch && !S.mission && !S.contingency && !RP.on && !(typeof MP !== 'undefined' && MP.on) &&
    !(typeof UI !== 'undefined' && UI.watch) && !!S.players[ME] && !S.players[ME].ai;
}

/** A game comes into play (enterGame): the last recording ends, and this one starts recording at its first step. */
function recBegin(fromSave) {
  recEnd();
  if (typeof indexedDB === 'undefined' || !recWanted() || !recEligible()) return;
  recStart({ from: fromSave ? 'save' : 'new' });
}

/** Start recording the game in S (from its next step). */
function recStart(meta) {
  REC.on = true; REC.pend = true; REC.s = S; REC.lastTick = -1;
  REC.r = { meta: { id: Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36), at: Date.now(), me: ME, ver: recVersion(), ...meta },
    t0: 0, h0: 0, endTick: 0, orders: [], hashes: [], marks: [], cps: [], start: null, startP: null, bytes: 0 };
}

/** The first step recorded: the game as it is now is the recording's start (orders given before it are in it). */
function recFirst() {
  const r = REC.r, json = serializeGame();
  REC.pend = false;
  r.t0 = r.endTick = S.tick; r.h0 = hashState() >>> 0; r.orders = [];
  const P = S.players.filter((Q) => !Q.absent && !(typeof isWild === 'function' && isWild(Q.id)));
  const map = typeof metaOf === 'function' ? metaOf(S, '', 0).map : `Planet #${S.seed}`;
  Object.assign(r.meta, { map, mode: S.horde ? 'Horde' : S.mode === 'colony' ? 'Colony' : 'Versus', diff: S.difficulty, n: P.length, time0: S.time, t1: S.time });
  r.startP = gzBytes(json).then((b) => { r.start = b; r.bytes += b.length; });
}

/** An order given (act in js/ui.js), before it's done: noted at this tick. */
function recNote(p, name, args) {
  if (typeof ldNote === 'function') ldNote(name, args); // (a Daily or a Weekly keeps its own, recorded or not: js/leaders.js)
  if (!REC.on || REC.pend || S !== REC.s) return;
  REC.r.orders.push([S.tick, p, name, JSON.parse(JSON.stringify(args || []))]);
}

/** After each step recorded: the fingerprint, a checkpoint now and then. */
function recAfter() {
  if (S !== REC.s) { recEnd(); return; }
  const r = REC.r, t = S.tick;
  if (t === REC.lastTick) return;
  REC.lastTick = t;
  r.endTick = t; r.meta.t1 = S.time;
  if (t % REC_HASH_EVERY === 0) r.hashes.push([t, hashState() >>> 0]);
  if (S.winner >= 0 && r.meta.won == null) { r.meta.won = S.winner === ME || (typeof allies === 'function' && allies(S.winner, ME)) ? 1 : 0; recMarks(); recSave(); }
  if (t % REC_CP_EVERY === 0 && r.bytes < REC_MAX_BYTES) {
    const c = { tick: t, oi: r.orders.length, h: r.hashes[r.hashes.length - 1][1], b: null };
    c.p = gzBytes(serializeGame()).then((b) => { c.b = b; r.bytes += b.length; });
    r.cps.push(c);
    recMarks();
    recSave();
  }
}

/** The moments for the timeline, from S.log: a colony first hit, a run of three or more buildings lost, a colony fallen. */
function recMarks() {
  const r = REC.r;
  for (const e of S.log || []) {
    if (!(e.k === 'out' || e.k === 'hit' || (e.k === 'lost' && e.n >= 3))) continue;
    const key = `${e.k}:${e.p}:${Math.round(e.t)}`, m = r.marks.find((x) => x.key === key);
    if (m) m.n = e.n || 0; else r.marks.push({ key, t: Math.round(e.t), k: e.k, p: e.p, q: e.q ?? -1, n: e.n || 0 });
  }
}

/** Stop recording (leaving the game, or another starting): what was recorded is stored. */
function recEnd() {
  if (!REC.on) return;
  const r = REC.r, pend = REC.pend;
  if (!pend && S === REC.s) recMarks();
  REC.on = false; REC.pend = false; REC.r = null; REC.s = null;
  if (!pend) recSave(r);
}

/** Store recording r (the one being made, by default), after any store still going. */
function recSave(r = REC.r) {
  if (!r || !r.startP || typeof indexedDB === 'undefined') return REC.saving;
  REC.saving = REC.saving.then(() => recStore(r)).catch((e) => { if (typeof console !== 'undefined') console.warn('Terrafall: a recording could not be kept.', e && e.message); });
  return REC.saving;
}

/* ------------------------------------------------------------------ the store */

let _recDB = null;
function recDB() {
  if (!_recDB) {
    _recDB = new Promise((res, rej) => {
      const q = indexedDB.open(REC_DB, 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('meta', { keyPath: 'id' }); q.result.createObjectStore('data'); };
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    _recDB.catch(() => { _recDB = null; });
  }
  return _recDB;
}
function recTx(mode, fn) {
  return recDB().then((db) => new Promise((res, rej) => {
    const tx = db.transaction(['meta', 'data'], mode);
    const out = fn(tx.objectStore('meta'), tx.objectStore('data'));
    tx.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  }));
}

async function recStore(r) {
  const bytes = await recEncode(r);
  const meta = { ...r.meta, bytes: bytes.length, cps: r.cps.length, orders: r.orders.length };
  await recTx('readwrite', (m, d) => { m.put(meta); d.put(bytes, meta.id); });
  await recPrune(REC.r ? REC.r.meta.id : null);
}

/** Keep the newest REC_KEEP (never the one being made). */
async function recPrune(keep) {
  const all = await recList();
  const drop = all.filter((m) => m.id !== keep).slice(REC_KEEP - (keep ? 1 : 0));
  if (drop.length) await recTx('readwrite', (m, d) => { for (const x of drop) { m.delete(x.id); d.delete(x.id); } });
}

/** The recordings on this device, newest first (their meta rows). */
async function recList() {
  const rows = await recTx('readonly', (m) => m.getAll());
  return (rows || []).sort((a, b) => (b.at || 0) - (a.at || 0));
}
async function recLoad(id) { const b = await recTx('readonly', (m, d) => d.get(id)); if (!b) throw new Error('gone'); return recDecode(b); }
async function recBytes(id) { return recTx('readonly', (m, d) => d.get(id)); }
async function recDelete(id) { return recTx('readwrite', (m, d) => { m.delete(id); d.delete(id); }); }

/** A recording from a file, kept on this device as one of the list (a new id if it's already here). */
async function recImport(buf) {
  const r = await recDecode(buf);
  const all = await recList();
  const meta = { ...r.meta, id: String(r.meta.id || '').replace(/[^\w-]/g, '').slice(0, 40) || 'imp' };
  if (all.some((m) => m.id === meta.id)) meta.id += '-' + Date.now().toString(36);
  meta.at = Number.isFinite(meta.at) ? meta.at : Date.now();
  meta.bytes = r.bytes; meta.imported = 1;
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  await recTx('readwrite', (m, d) => { m.put(meta); d.put(bytes, meta.id); });
  await recPrune(REC.r ? REC.r.meta.id : null);
  return meta;
}

/* ------------------------------------------------------------------ playing a recording */

/**
 * One step of the game being played (main.js calls this for every step of a game in play): a replay's orders due
 * now are given first; a recording starts, or notes its fingerprints and checkpoints after.
 */
function playStep() {
  if (RP.on) rpApply();
  else if (REC.on && REC.pend && S === REC.s) recFirst();
  simStep(SIM_STEP);
  if (RP.on) rpAfter(); else if (REC.on && !REC.pend) recAfter();
  if (S.run && !RP.on && typeof ldStep === 'function') ldStep(); // (js/leaders.js)
}

/** Load recording r's start (cp null) or checkpoint cp into S, with the replay's place in its orders and fingerprints. */
async function rpLoad(r, cp) {
  const json = await gunzBytes(cp ? cp.b : r.start);
  deserializeGame(json);
  RP.oi = cp ? cp.oi : 0;
  RP.hi = r.hashes.findIndex((x) => x[0] > S.tick); if (RP.hi < 0) RP.hi = r.hashes.length;
  RP.desync = -1; RP.end = false;
  const want = cp ? cp.h : r.h0;
  if (Number.isInteger(want) && (hashState() >>> 0) !== want) rpDesync();
}

/** The orders due at this tick (and any left behind), given as they were. */
function rpApply() {
  const o = RP.r.orders;
  while (RP.oi < o.length && o[RP.oi][0] <= S.tick) {
    const [, p, name, args] = o[RP.oi++];
    if (name[0] !== '~') { applyOrder(p, name, args); continue; }
    // (what isn't an order, noted as one: Keep playing, keepPlaying in js/ui.js; Boosts and their bans, renderBoost)
    try {
      if (name === '~keep') { if (S.winner >= 0) { S.endless = true; S.winner = -1; S.endHow = null; } }
      else if (name === '~boost' && typeof boostRival === 'function' && S.players[args[0]] && typeof args[1] === 'string') boostRival(args[0], args[1]);
      else if (name === '~back' && typeof comeBack === 'function' && S.players[args[0]] && (args[1] === 'land' || args[1] === 'take')) comeBack(args[0], args[1], !!args[2]);
      else if (name === '~truce' && typeof setTruce === 'function') setTruce(!!args[0]);
      else if (name === '~nukes' && typeof setNukes === 'function') setNukes(!!args[0]);
      else if (name === '~ban' && typeof setBan === 'function' && ownKey(BOTS, args[0])) setBan(args[0], !!args[1]);
    } catch (e) { /* (a bad one is dropped, as applyOrder drops a bad order) */ }
  }
}

/** After a step: the fingerprint recorded for this tick, if there's one, checked. */
function rpAfter() {
  const H = RP.r.hashes;
  while (RP.hi < H.length && H[RP.hi][0] < S.tick) RP.hi++;
  if (RP.hi < H.length && H[RP.hi][0] === S.tick) { if ((hashState() >>> 0) !== H[RP.hi][1]) rpDesync(); RP.hi++; }
  // (a leaderboard's recording has no checkpoints, js/leaders.js: they are taken as it plays, to seek back to)
  const r = RP.r, last = r.cps[r.cps.length - 1];
  if (r.grow && S.tick % REC_CP_EVERY === 0 && !(last && last.tick >= S.tick)) {
    const c = { tick: S.tick, oi: RP.oi, h: hashState() >>> 0, b: null };
    gzBytes(serializeGame()).then((b) => { c.b = b; });
    r.cps.push(c);
  }
}

function rpDesync() { if (RP.desync < 0) RP.desync = S.tick; }

/** Is the recording played to its end? (Its last tick; or the game over, with no Keep playing to come.) */
function rpDone() {
  const r = RP.r, o = r.orders[RP.oi];
  return S.tick >= r.endTick || (S.winner >= 0 && !(o && o[0] <= S.tick));
}

/** Play recording r headless to its end (or to tick `to`): { tick, desync (the tick it went out of sync, or -1) }. Tests and tools. */
async function rpRun(r, to = Infinity, cp = null) {
  RP.on = true; RP.r = r;
  await rpLoad(r, cp);
  while (!rpDone() && S.tick < to) playStep();
  if (rpDone()) rpApply(); // (the orders given at its last tick)
  const out = { tick: S.tick, desync: RP.desync, oi: RP.oi };
  RP.on = false; RP.r = null;
  return out;
}

/** The checkpoint to seek from for tick t: the latest at or before it (null: the start). */
function rpCheckpoint(r, t) { let c = null; for (const x of r.cps) if (x.tick <= t && x.b) c = x; return c; }

/* ------------------------------------------------------------------ the replay on screen */

/** Watch recording r: its start into play, read-only, the replay bar up. */
async function rpOpen(r) {
  if (typeof watchEnd === 'function' && UI.watch) watchEnd();
  RP.on = true; RP.r = r; RP.busy = true; RP.seek = -1; RP.acc = 0;
  RP.old = !!r.meta.ver && r.meta.ver !== recVersion();
  const prev = S;
  try { await rpLoad(r, null); } catch (e) { RP.on = false; RP.r = null; RP.busy = false; S = prev; throw e; }
  RP.busy = false;
  ME = Number.isInteger(r.meta.me) && S.players[r.meta.me] ? r.meta.me : 0;
  if (!$('screen-replays').hidden) $('screen-replays').hidden = true;
  UI.watch = { replay: true, follow: false, cam: null, spot: null, spotT: 0, out: {}, events: [], input: inputSwap(WATCH_INPUT) };
  enterGame(true);
  document.body.classList.add('watching', 'replaying');
  setSpeed(1, true);
  $('replay-bar').hidden = false;
  rpBuildMarks();
  RP.playing = true;
  rpSync(true);
  updateHUD();
  placeMinimap();
}

/** Leave the replay (toMenu). */
function rpEnd() {
  if (!RP.on) return;
  RP.on = false; RP.r = null; RP.playing = false; RP.seek = -1; RP.busy = false;
  document.body.classList.remove('replaying');
  $('replay-bar').hidden = true;
}

/** Every frame of a replay (main.js, in place of the game's own steps): seeking at full tilt, or playing at its speed. */
function rpFrame(dt) {
  if (RP.busy) return;
  if (RP.seek >= 0) {
    const t0 = performance.now();
    while (S.tick < RP.seek && !rpDone() && performance.now() - t0 < 30) playStep();
    S.msgs.length = 0; // (what was said on the way isn't news)
    if (S.tick >= RP.seek || rpDone()) { RP.seek = -1; RP.end = rpDone(); if (RP.end) { RP.playing = false; rpApply(); } }
    return;
  }
  if (!RP.playing || UI.paused || RP.end) return;
  RP.acc += dt * UI.speed * GAME_PACE;
  let n = 0;
  while (RP.acc >= SIM_STEP && n < 40) {
    playStep(); RP.acc -= SIM_STEP; n++;
    if (rpDone()) { RP.end = true; RP.playing = false; RP.acc = 0; rpApply(); sfx('click'); break; } // (rpApply: the orders given at its last tick)
  }
  if (n >= 40) RP.acc = 0;
}

/** Seek to tick t: from the nearest checkpoint before it (or straight on, when it's ahead and nearer than that). */
async function rpSeek(t) {
  const r = RP.r;
  if (!RP.on || RP.busy) return;
  t = Math.round(clamp(t, r.t0, r.endTick));
  const cp = rpCheckpoint(r, t);
  if (!(S.tick <= t && S.tick >= (cp ? cp.tick : r.t0) && RP.desync < 0)) {
    RP.busy = true;
    const cam = { ...R.cam };
    try { await rpLoad(r, cp); } catch (e) { RP.busy = false; toast('That part of the recording couldn’t be read.', 'warn'); return; }
    RP.busy = false;
    if (!RP.on) return;
    UI.sel = []; UI.overShown = S.winner >= 0;
    if (typeof closeSheet === 'function') closeSheet();
    bakeMap();
    Object.assign(R.cam, cam);
  }
  RP.seek = t; RP.end = false; RP.acc = 0;
  rpSync();
}

/** Play or pause (at the end: from the start again). */
function rpToggle() {
  if (!RP.on) return;
  if (RP.end) { RP.playing = true; rpSeek(RP.r.t0); return; }
  RP.playing = !RP.playing;
  sfx('click');
  rpSync();
}

/** A tick's game time, by the recording's start (for the clock and the marks). */
function rpTime(t) { const r = RP.r; return (r.meta.time0 || 0) + (t - r.t0) * SIM_STEP; }

/** The marks along the timeline (each a moment from S.log: who, what), once a replay opens. */
function rpBuildMarks() {
  const r = RP.r, span = Math.max(1, r.endTick - r.t0), el = $('rp-marks');
  const who = (p) => (typeof callsign === 'function' ? callsign(p, true) : 'Colony ' + p);
  el.innerHTML = r.marks.map((m) => {
    const t = r.t0 + (m.t - (r.meta.time0 || 0)) / SIM_STEP;
    if (!(t >= r.t0 && t <= r.endTick)) return '';
    const mine = m.p === r.meta.me;
    const text = m.k === 'out' ? `${who(m.p)} fell` : m.k === 'hit' ? `${m.q >= 0 ? who(m.q) : 'Someone'} first hit ${who(m.p)}` : `${who(m.p)} lost ${m.n} buildings`;
    return `<button type="button" class="rp-mark ${esc(m.k)}${mine ? ' mine' : ''}" style="left:${((t - r.t0) / span * 100).toFixed(2)}%" data-t="${Math.round(t)}" title="${esc(fmtClock(m.t) + ': ' + text)}" aria-label="${esc(fmtClock(m.t) + ': ' + text)}"></button>`;
  }).join('');
  for (const b of el.children) b.onclick = () => { sfx('click'); rpSeek(+b.dataset.t); };
}

/** The bar up to date (every frame while it's up; `all`: its fixed parts too). */
function rpSync(all) {
  const r = RP.r;
  if (!RP.on || !r) return;
  const span = Math.max(1, r.endTick - r.t0), at = RP.seek >= 0 ? RP.seek : S.tick;
  const pp = $('rp-play');
  const icon = RP.playing && !RP.end ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  if (pp.dataset.s !== String(RP.playing && !RP.end)) { pp.innerHTML = icon; pp.dataset.s = String(RP.playing && !RP.end); pp.setAttribute('aria-label', RP.playing && !RP.end ? 'Pause (Space)' : 'Play (Space)'); pp.title = pp.getAttribute('aria-label'); }
  for (const b of $('rp-speed').children) { const on = +b.dataset.v === UI.speed; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } }
  const range = $('rp-range');
  if (all) { range.min = r.t0; range.max = r.endTick; }
  if (!RP.drag) range.value = at;
  $('rp-fill').style.width = ((at - r.t0) / span * 100).toFixed(2) + '%';
  $('rp-clock').textContent = `${fmtClock(rpTime(RP.drag ? +range.value : at))} / ${fmtClock(rpTime(r.endTick))}`;
  const note = RP.busy ? 'Loading…' : RP.seek >= 0 ? 'Seeking…'
    : RP.desync >= 0 ? `Replay out of sync (game version changed): from ${fmtClock(rpTime(RP.desync))} on, this isn’t the game as it was played.`
      : RP.end ? 'End of the recording. Play watches it again from the start.'
        : RP.old ? 'Recorded with an earlier version of the game: it may go out of sync.' : '';
  const n = $('rp-note');
  if (n.textContent !== note) { n.textContent = note; n.hidden = !note; n.classList.toggle('bad', RP.desync >= 0); }
}

/** Every frame of the interface while a replay is up (uiTick). */
function rpTick() {
  if (!RP.on || !S) return;
  rpSync();
}

/** The end of the game in a replay (showGameOver sends it here): a word, no end screen; the timeline goes on. */
function rpGameOver() {
  const w = S.winner, side = S.players.filter((P) => !P.absent && (P.id === w || allies(P.id, w)));
  if (RP.seek < 0) toast(`${side.map((P) => callsign(P.id, true)).join(' and ')} won${S.endHow === 'surrender' ? ': the last rival surrendered' : ''}.`, 'info');
}

/* ------------------------------------------------------------------ the Replays screen */

function recSize(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
function recSay(m) { const el = $('rp-msg'); el.textContent = m; el.hidden = !m; }

function openReplays() {
  recSay('');
  $('rp-rec').checked = recWanted();
  $('screen-replays').hidden = false;
  renderReplays();
}

async function renderReplays() {
  const list = $('rp-list');
  if (typeof indexedDB === 'undefined') { list.innerHTML = '<p class="hint">This browser can’t keep recordings.</p>'; return; }
  let rows = [];
  try { rows = await recList(); } catch (e) { list.innerHTML = '<p class="hint">Recordings aren’t available in this browser right now (its storage is blocked).</p>'; return; }
  $('rp-hint').textContent = `Your last ${REC_KEEP} single-player games are recorded on this device as you play (not Missions, Contingency, multiplayer or Observer). Watch one again, or keep it as a file.`;
  if (!rows.length) { list.innerHTML = '<div class="dx-none rp-empty"><svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path d="M3 5h18v14H3zM7 5v14M17 5v14M3 9.7h4M3 14.3h4M17 9.7h4M17 14.3h4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><b>No recordings yet</b><span>Play a game and it will be here.</span></div>'; return; }
  list.innerHTML = rows.map((m, i) => {
    const len = Math.max(0, (m.t1 || 0) - (m.time0 || 0));
    const line = [m.mode, m.diff && typeof DIFFICULTY !== 'undefined' && DIFFICULTY[m.diff] && m.mode !== 'Colony' ? DIFFICULTY[m.diff].label + ' rival' : '',
      (m.from === 'save' ? `from ${fmtClock(m.time0 || 0)} to ` : '') + fmtClock(m.t1 || 0) + (m.from === 'save' ? '' : ' played'),
      m.won === 1 ? 'won' : m.won === 0 ? 'lost' : '', typeof fmtSavedAt === 'function' ? fmtSavedAt(m.at) : '', recSize(m.bytes || 0)].filter(Boolean).join(' · ');
    return `<div class="sv-row rp-row"><i class="dx-gem${m.won === 1 ? ' won' : m.won === 0 ? ' lost' : ''}" aria-hidden="true">${i + 1}</i><div class="sv-info"><b>${esc(m.map || 'A game')}${m.imported ? ' <small>(from a file)</small>' : ''}</b><span>${esc(line)}</span></div>
      <div class="sv-acts"><button type="button" class="btn small primary" data-a="watch" data-i="${i}"${len < 1 ? ' disabled' : ''}>Watch</button>
      <button type="button" class="btn small" data-a="file" data-i="${i}" title="Download this recording as a file">File</button>
      <button type="button" class="btn small" data-a="del" data-i="${i}">Delete</button></div></div>`;
  }).join('');
  for (const b of list.querySelectorAll('button[data-a]')) b.onclick = () => replaysAct(b.dataset.a, rows[+b.dataset.i]);
}

async function replaysAct(a, m) {
  if (!m) return;
  sfx('click');
  if (a === 'del') {
    if (!window.confirm('Delete this recording? It can’t be watched again.')) return;
    try { await recDelete(m.id); } catch (e) { /* gone already */ }
    renderReplays();
  } else if (a === 'file') {
    try {
      const b = await recBytes(m.id), d = new Date(m.at || Date.now()), pad = (n) => String(n).padStart(2, '0');
      const name = `terrafall-replay-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.tfreplay`;
      recSay(b && plainDownload(name, new Blob([b], { type: 'application/octet-stream' })) ? `Downloaded ${name}: open it here with Open a file, on any device.` : 'Downloads aren’t possible here.');
    } catch (e) { recSay('That recording couldn’t be read.'); }
  } else if (a === 'watch') {
    recSay('Loading…');
    try { audioUnlock(); await rpOpen(await recLoad(m.id)); recSay(''); } catch (e) { console.warn(e); recSay('That recording couldn’t be played: it may be damaged, or from a version of the game this one can’t read.'); }
  }
}

function initReplays() {
  if (typeof document === 'undefined' || !$('m-replays')) return;
  $('m-replays').onclick = () => { audioUnlock(); sfx('click'); openReplays(); };
  $('rp-close').onclick = () => { sfx('click'); $('screen-replays').hidden = true; };
  $('screen-replays').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('screen-replays').hidden = true; } });
  $('rp-rec').onchange = () => { try { localStorage.setItem(REC_PREF_KEY, $('rp-rec').checked ? '1' : '0'); } catch (e) { /* storage unavailable */ } };
  $('rp-import').onclick = () => { $('rp-file').value = ''; $('rp-file').click(); };
  $('rp-file').onchange = async () => {
    const f = $('rp-file').files && $('rp-file').files[0];
    if (!f) return;
    try { await recImport(await f.arrayBuffer()); recSay('Recording added.'); renderReplays(); } catch (e) { recSay('That isn’t a Terrafall recording (or it’s damaged).'); }
  };
  // The bar.
  $('rp-play').onclick = () => rpToggle();
  $('rp-speed').innerHTML = RP_SPEEDS.map((v) => `<button type="button" class="btn small" data-v="${v}" aria-pressed="false" title="Replay speed ${v}×">${v}×</button>`).join('');
  for (const b of $('rp-speed').children) b.onclick = () => { setSpeed(+b.dataset.v); rpSync(); };
  const range = $('rp-range');
  range.oninput = () => { RP.drag = true; rpSync(); };
  range.onchange = () => { RP.drag = false; rpSeek(+range.value); };
  // Keys: Space plays or pauses (Esc still opens the pause menu, [ ] the speed: see js/watch.js).
  window.addEventListener('keydown', (e) => {
    if (!RP.on || !UI.inGame || UI.photo || topScreen() || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' && e.target.type !== 'range') return;
    if (e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); e.stopPropagation(); rpToggle(); }
  }, true);
  window.addEventListener('pagehide', () => { if (REC.on && !REC.pend) recSave(); });
}

initReplays();

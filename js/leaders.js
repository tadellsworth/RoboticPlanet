'use strict';
/*
 * Terrafall — Leaderboards for the Daily and the Weekly Planet: whose best time stands where. The server's half, with what
 * it keeps and how it tells a real time from a typed one, is relay/src/leaders.js. Interface only: nothing here is an
 * order, and js/sim.js never reads S.run.
 *  - On a board only by choice. No time, name or game is sent of anyone who hasn't joined, under a name picked for it (never
 *    Google's), and leaving deletes every entry. The choice is put once, plainly, after the first win that could be on a
 *    board; "Not now", or going on without a word, is an answer, and the Leaderboards screen has the same choice for later.
 *    Whether an account has joined on another device is asked only when it matters: at a win, or on that screen.
 *  - The try's start. A game of a Daily or a Weekly asks the server for a stamp in its first moments (ldStamp), signed in or
 *    not: it says when the try began, by the server's clock, and nothing about who plays.
 *  - The recording. The game keeps the orders given in it from its first tick (S.run, in every save of it, so a game
 *    continued another day or on another device still has them), with a fingerprint a minute. That is what is sent with a
 *    time, and what the time is checked by. It is there with Record my games off, and nothing of it leaves this device
 *    unless its player has joined. Names given to armies aren't in it: once the board is over, anyone may watch the best games.
 *  - Taken up again. A game saved and continued says where and in which version (S.run.w): the site is published several
 *    times a day, a Weekly may take three evenings, and each part is played again by the version it was played in.
 *  - What doesn't count, and is told at the end: Boosts, bans, painting the ground, the rivals' level changed, going back
 *    to a save more than LD_BACK before the furthest this try has been, a start the server never heard of, an old page (these
 *    two and going back are told at once, to a player who has joined), a win after the board has closed.
 *  - Won without the internet, or while the server is away: the time is kept here (m.send) and goes when it can.
 *  - Asking little. Boards are read from the menu at most every LD_MENU (one request for both), from the screen at most every
 *    LD_OPEN; what was last read is kept (LD_KEY) and shown meanwhile. A server without boards, or none, shows nothing at
 *    all; one that stops answering is left alone longer and longer. The game never waits for any of it.
 */

const LD_KEY = 'terrafall.leaders';
const LD_MENU = 15 * 60e3, LD_OPEN = 60e3, LD_SEEN = 3 * 864e5; // (LD_SEEN: how long the boards stay on the menu after the server last answered)
const LD_WAIT = [60e3, 5 * 60e3, 30 * 60e3, 3 * 3600e3];
const LD_HASH = 1800, LD_CHUNK = 300, LD_MOST = 20000, LD_PARTS = 400; // ticks between fingerprints; orders packed at a time; the most a recording holds, of orders and of times it was taken up again
const LD_BACK = 3 * 1800;                              // ticks: a game taken up this far back, or less, still counts (a crash, the last autosave)
const LD_ASK = [0, 12e3, 35e3, 70e3];                  // when the stamp is asked for, from the game's start (the server allows a minute and a half)
const LD = { memo: null, tab: 'day', busy: false, wait: 0, fails: 0, clock: false, over: null, tell: '', far: null, full: {}, fullAt: {}, say: '', bad: false, edit: false, leave: false, sending: false, painted: '', at: 0, mine: 0, meBusy: false, packing: new WeakSet(), first: WEEKLY_PLANS[0].from }; // (first: the first Weekly there was)

/* ------------------------------------------------------------------ what this device remembers */

/** { ok: when the server last answered, sub, on, name, pid, meAt: this account's standing there, no: said not now, boards: { id: { at, n, best, me } }, send: { id: { z, t, at, u } } (times waiting to go; u: whose, if they were signed in), far: { try: tick } } */
function ldMemo() {
  if (!LD.memo) { try { LD.memo = JSON.parse(localStorage.getItem(LD_KEY) || '{}'); } catch (e) { LD.memo = {}; } }
  const m = LD.memo && typeof LD.memo === 'object' ? LD.memo : (LD.memo = {});
  for (const k of ['boards', 'send', 'far']) if (!m[k] || typeof m[k] !== 'object') m[k] = {};
  return m;
}
function ldKeep() {
  const m = ldMemo(), now = ldNow();
  for (const id in m.send) if (!ldBoard(id) || now > ldBoard(id).closes) delete m.send[id];
  for (const k of Object.keys(m.boards).sort((a, b) => m.boards[b].at - m.boards[a].at).slice(8)) delete m.boards[k];
  for (const k of Object.keys(m.far).slice(0, -8)) delete m.far[k];
  try { localStorage.setItem(LD_KEY, JSON.stringify(m)); } catch (e) { /* storage blocked or full: kept while this page is open */ }
}
const ldNow = () => Date.now();

/** A board's name → { kind, date, from, ends, closes } (as boardOf in relay/src/leaders.js), or null. */
function ldBoard(id) {
  const m = /^([dw]):(\d{4}-\d\d-\d\d)$/.exec(id || ''), from = m ? Date.parse(m[2]) : NaN;
  if (!Number.isFinite(from)) return null;
  const week = m[1] === 'w', ends = from + (week ? 7 : 1) * 864e5;
  return { kind: m[1], date: m[2], from, ends, closes: ends + (week ? 24 : 6) * 36e5 };
}
/** The boards there are to look at, by tab: four (no last week's in the first week there was one). */
function ldTabs() {
  const now = ldNow(), last = weekOf(now - 7 * 864e5);
  return { day: 'd:' + dailyDate(now), yday: 'd:' + dailyDate(now - 864e5), week: 'w:' + weekOf(now), ...(last >= LD.first ? { lweek: 'w:' + last } : {}) };
}
/** A board's game: the options it's started with. */
function ldSetup(id) { const B = ldBoard(id); return B.kind === 'w' ? weeklySetup(B.date) : dailySetup(B.date); }
const LD_NAMES = { day: ['Today', "today's board"], yday: ['Yesterday', "yesterday's board"], week: ['This week', "this week's board"], lweek: ['Last week', "last week's board"] };
/** "today's board", for a board's name. */
function ldWhose(id) { const t = ldTabs(), k = Object.keys(t).find((x) => t[x] === id); return k ? LD_NAMES[k][1] : 'that board'; }
function ldOrd(n) { const t = n % 100, u = n % 10; return n + (t > 10 && t < 14 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); }
/** Ticks as the game's own clock shows them (S.time, a thirtieth added at a time: at a whole second it can stand a hair under it). */
function ldSecs(ticks) {
  let s = Math.floor(ticks / 30 + 1e-6);
  if (ticks % 30 === 0 && ticks < 2e6) { let t = 0; for (let i = 0; i < ticks; i++) t += SIM_STEP; s = Math.floor(t); }
  return s;
}
const ldTime = (ticks) => fmtTime(ldSecs(ticks));
/** How far time `b` is behind `a`, as the two are shown. */
const ldBehind = (a, b) => fmtTime(Math.max(0, ldSecs(b) - ldSecs(a)));

/* ------------------------------------------------------------------ the server */

/** May this page ask? Not from a file, offline, or a browser under automation (unless a test relay was named): as onlineMay in js/online.js. */
function ldMay() { return !!acctBaseUrl() && navigator.onLine !== false && !(navigator.webdriver && relayUrl() === RELAY_DEFAULT); }
/** ...and is there a point in it now? (Not right after it didn't answer: LD_WAIT.) */
function ldUp() { return ldMay() && ldNow() >= LD.wait; }
/** Are there boards, as far as we know? (The server has answered lately.) */
function ldThere() { return ldMay() && ldNow() - (ldMemo().ok || 0) < LD_SEEN; }
function ldBuild() { return feedbackBuild().split(/\s/)[0].toLowerCase().replace(/[^0-9a-z]/g, '').slice(0, 12) || 'dev'; }

/** Ask the server: its answer with `status`, or { status: 0 } when there was none. */
async function ldFetch(path, body, auth) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20e3), me = auth ? acctMe() : null;
  try {
    const r = await fetch(acctBaseUrl().replace(/\/account$/, '/leaders') + path, { method: body === undefined ? 'GET' : 'POST', body, signal: ctl.signal, credentials: 'omit', mode: 'cors', headers: me ? { authorization: 'Bearer ' + me.token } : {},
      cache: path[0] === '?' && ldNow() - LD.mine < 60e3 ? 'reload' : 'default' }); // (the browser keeps a board for a minute: not one from before this player's own time or name changed)
    const o = await r.json().catch(() => ({ ok: false, why: 'reply' }));
    if (o.ok && /^\/(finish|join|leave)$/.test(path)) LD.mine = ldNow();
    if (r.status === 401 && me && acctMe() && acctMe().token === me.token) acctSignedOut('Your sign-in on this device ended. Sign in again to keep syncing.');
    if (r.status === 404 && !path.startsWith('/run')) { ldMemo().ok = 0; ldFailed(); } // (a server that has none, or has them no more)
    // (a reading that's refused is no answer either: a device whose clock is wrong asks for a board there isn't, and would ask every second)
    else if (o.why === 'reply' || r.status >= 500 || (!o.ok && r.status !== 401 && (path[0] === '?' || path === '/me'))) ldFailed(); else { LD.fails = 0; LD.wait = 0; if (o.ok) ldMemo().ok = ldNow(); }
    return { ...o, status: r.status };
  } catch (e) { ldFailed(); return { ok: false, status: 0, why: 'net' }; } finally { clearTimeout(t); }
}
function ldFailed() { LD.wait = ldNow() + LD_WAIT[Math.min(LD.fails++, LD_WAIT.length - 1)]; }

/** Read boards `ids`: from the menu only each one's best and your place (`brief`), else its best hundred. */
async function ldRead(ids, brief, fresh) {
  if (LD.busy || !ldMay()) return false;
  LD.busy = true;
  const m = ldMemo(), who = () => (ldOn() ? m.pid : ''), pid = who(), now = ldNow();
  const r = await ldFetch(`?b=${ids.join(',')}${brief ? '&top=1' : ''}${pid ? '&me=' + pid : ''}${fresh ? '&fresh=1' : ''}`);
  LD.busy = false;
  LD.clock = r.why === 'board'; // (today, by this device, is no day the server knows)
  if (!r.ok || !r.boards) { ldPaint(); return false; }
  const at = who() === pid ? now : 0; // (who is asking became known meanwhile: their own place isn't in this, so it's read again at once)
  for (const id of ids) {
    const b = r.boards[id];
    if (!brief) LD.fullAt[id] = at; // (answered: not asked again at once, whatever it said)
    if (!b || !Array.isArray(b.top)) continue;
    const rows = b.top.filter((x) => x && typeof x.name === 'string' && Number.isFinite(x.t));
    m.boards[id] = { at, n: b.n | 0, best: rows[0] ? { name: rows[0].name, t: rows[0].t } : null, me: b.me || null };
    if (!brief) LD.full[id] = { n: b.n | 0, top: rows, me: b.me || null };
  }
  ldKeep();
  ldPaint();
  return true;
}

/** Is this account on the boards? (true, false, or null: not known on this device yet) */
function ldOn() {
  const me = acctMe(), m = ldMemo();
  if (!me) return false;
  return m.sub === ldSub() ? !!m.on : null;
}
const ldSub = () => (acctMe() ? acctMe().token.split('.')[0] : '');
/** Is a time waiting here this player's to send? (Not one won by somebody else who was signed in on this device.) */
const ldMine = (it) => !!it && (!it.u || it.u === ldSub());
/** The account was deleted, and its name and times with it (js/account.js): nothing of them is remembered here either. */
function ldForgot() {
  const m = ldMemo();
  for (const k of ['sub', 'on', 'name', 'pid', 'off', 'meAt']) delete m[k];
  m.send = {}; LD.full = {}; LD.fullAt = {};
  for (const b of Object.values(m.boards)) { b.me = null; b.at = 0; }
  ldKeep(); ldPaint();
}
function ldStanding(o) { Object.assign(ldMemo(), { sub: ldSub(), on: !!o.on, name: o.name || '', pid: o.pid || '', off: !!o.off, meAt: ldNow() }); ldKeep(); }
/** Ask it, when it isn't known here, or not since a week. */
async function ldAskMe() {
  const m = ldMemo();
  if (!acctMe() || LD.meBusy || !ldMay() || (ldOn() !== null && ldNow() - (m.meAt || 0) < 7 * 864e5)) return;
  LD.meBusy = true;
  const r = await ldFetch('/me', '{}', true);
  LD.meBusy = false;
  if (r.ok) {
    ldStanding(r);
    // (what was read before this was known is without this player's own places: read it again)
    for (const b of Object.values(m.boards)) { b.me = null; b.at = 0; }
    LD.fullAt = {};
  }
  ldPaint();
}

/* ------------------------------------------------------------------ a game that could be on a board */

/** A game of `opts` begins (startNewGame): if it's a Daily's or a Weekly's, its orders are kept from here, and its start is stamped. */
function ldStart(opts) {
  const b = opts.weekly ? 'w:' + opts.weekly : opts.daily ? 'd:' + opts.daily : '';
  if (!b || MP.on) return;
  // (i: this try's own name, for this device; z, o: its orders, packed and not yet, n of them; h: fingerprints; w: each time it was taken up again: after how many orders, the tick, the version; no: why it doesn't count)
  S.run = { b, i: ldNow().toString(36) + Math.floor(Math.random() * 1e6).toString(36), s: '', v: opts.scars || 'full', at: ldBuild(), t: 0, n: 0, z: [], o: [], h: [], w: [], no: '' };
  const id = S.run.i, from = ldNow();
  const ask = async (k) => {
    if (!S || !S.run || S.run.i !== id || S.run.s || S.run.no) return;
    const r = ldMay() ? await ldFetch('/start', JSON.stringify({ board: b, build: S.run.at })) : { ok: false };
    const run = S && S.run && S.run.i === id ? S.run : null;
    if (!run) return;
    if (r.ok && r.old) { ldNo(run, 'old'); if (ldOn()) LD.tell = 'Terrafall has been updated since this page was opened. Refresh the page so your times count on the leaderboards.'; }
    else if (r.ok && typeof r.stamp === 'string') run.s = r.stamp;
    else if (r.why === 'closed') ldNo(run, 'closed');
    else if (k + 1 < LD_ASK.length) setTimeout(() => ask(k + 1), Math.max(0, LD_ASK[k + 1] - (ldNow() - from)));
    else ldNo(run, 'late');
  };
  ask(0);
}

/** This try doesn't count, and why; its orders are no use then. */
function ldNo(r, why) { r.no = why; r.o = []; r.z = []; r.h = []; r.w = []; r.s = ''; }

/** An order given (recNote in js/replay.js, whether or not the game is being recorded for this device). */
function ldNote(name, args) {
  const r = S && S.run;
  if (!r || r.no) return;
  if (name[0] === '~' || name === 'rivalDifficulty' || name === 'paint') { ldNo(r, name === 'rivalDifficulty' ? 'level' : name === '~keep' ? 'over' : 'counts'); return; }
  if (name === 'agName') return; // (an army's name is the player's own words, and changes nothing in the game: see ldPrint)
  r.o.push([S.tick, name, JSON.parse(JSON.stringify(args || []))]);
  if (++r.n > LD_MOST) { ldNo(r, 'long'); return; }
  // Packed a few hundred at a time, so a long game's saves stay small.
  if (r.o.length >= LD_CHUNK * 2 && !LD.packing.has(r)) {
    LD.packing.add(r);
    const k = r.o.length;
    acctPack(JSON.stringify(r.o)).then((z) => { if (!r.no) { r.z.push(z); r.o.splice(0, k); } LD.packing.delete(r); }, () => LD.packing.delete(r));
  }
}

/** The game's fingerprint, as it is when no army of yours has been given a name (ldNote leaves those out): each has its first one for the moment it takes. */
function ldPrint() {
  const own = (S.agroups || []).filter((g) => g.owner === ME && g.name !== agOrdinal(g.n)), was = own.map((g) => g.name);
  const last = REC.on && REC.r ? REC.r.hashes[REC.r.hashes.length - 1] : null;
  if (!own.length) return last && last[0] === S.tick ? last[1] : hashState() >>> 0;
  try { for (const g of own) g.name = agOrdinal(g.n); return hashState() >>> 0; } finally { own.forEach((g, k) => { g.name = was[k]; }); }
}

/** After every step of a game in play (playStep). */
function ldStep() {
  const r = S.run;
  if (!r || r.no || r.t === S.tick) return; // (no step at all: the game was won earlier in this frame, simStep)
  if (r.t !== S.tick - 1) { ldNo(r, 'gap'); return; } // (played on by a version of the game that didn't keep its orders)
  r.t = S.tick;
  // (how far this try has been: to the tick while this page is open, and written down once a minute and when the page goes)
  if (!LD.far || LD.far.i !== r.i) LD.far = { i: r.i, t: ldMemo().far[r.i] || 0 };
  if (S.tick > LD.far.t) LD.far.t = S.tick;
  if (S.tick % LD_HASH) return;
  r.h.push([S.tick, ldPrint()]);
  ldFar();
}
function ldFar() {
  const m = ldMemo(), f = LD.far;
  if (f && f.t > (m.far[f.i] || 0)) { delete m.far[f.i]; m.far[f.i] = f.t; ldKeep(); }
}

/** A saved game comes into play (enterGame): is its try still whole, and not further back than LD_BACK? From here on it's this version's. */
function ldLoaded() {
  const r = S && S.run;
  if (!r || r.no || RP.on) return;
  ldFar();
  if (r.t !== S.tick) ldNo(r, 'gap');
  else if (S.tick < (ldMemo().far[r.i] || 0) - LD_BACK) ldNo(r, 'back');
  else if (r.w.length >= LD_PARTS) ldNo(r, 'long');
  else r.w.push([r.n, S.tick, ldBuild()]);
  if (r.no && ldOn()) LD.tell = `This game no longer counts for the leaderboards: ${LD_WHY[r.no]}.`;
}

/** A save's word for it is not trusted (checkSave): plain fields of the right kinds. */
function ldRunOk(r) {
  const int = (v) => Number.isInteger(v) && v >= 0, str = (v, n) => typeof v === 'string' && v.length <= n;
  return !!r && typeof r === 'object' && !Array.isArray(r) && !!ldBoard(r.b) && str(r.i, 40) && str(r.s, 200) && str(r.v, 12) && str(r.at, 12) && str(r.no, 12) && int(r.t) && int(r.n) &&
    Array.isArray(r.w) && r.w.every((w) => Array.isArray(w) && w.length === 3 && int(w[0]) && int(w[1]) && str(w[2], 12)) && Array.isArray(r.z) && r.z.every((z) => typeof z === 'string') && Array.isArray(r.h) && r.h.every((h) => Array.isArray(h) && h.length === 2 && h.every(int)) &&
    Array.isArray(r.o) && r.o.every((o) => Array.isArray(o) && o.length === 3 && int(o[0]) && typeof o[1] === 'string' && Array.isArray(o[2]));
}

const LD_WHY = {
  counts: 'Boosts were used in this game', level: 'the rivals\' level was changed', back: 'you went back more than three minutes to an earlier save', gap: 'part of this game was played in another version',
  old: 'this page is an older version of the game. Refresh it before the next one', shut: 'it had closed when you won', late: 'the server couldn\'t be reached when it began', closed: 'that planet\'s board was already closed when it began', long: 'it was too long to record', over: 'it had already been won', torn: 'the game\'s recording is damaged',
};

/**
 * The end screen of a Daily's or a Weekly's game (showGameOver): the time goes on the board, or could. The try is taken out
 * of the game here, so playing on, or winning again, sends nothing more.
 */
function ldOver(won) {
  LD.over = null;
  const r = S.run, box = $('o-board');
  delete S.run;
  if (box) { box.hidden = true; box.innerHTML = ''; }
  if (!r || !won || MP.on || !box) return;
  if (!r.no && (metaAssisted() || (S.diffLow && S.diffLow !== S.difficulty))) ldNo(r, S.diffLow && S.diffLow !== S.difficulty ? 'level' : 'counts');
  if (!r.no && !r.s) ldNo(r, 'late');
  if (!r.no && ldNow() > ldBoard(r.b).closes) ldNo(r, 'shut');
  if (r.no && !ldThere()) return; // (no boards that we know of: nothing to say. A game with a stamp has one, even if it can't be reached now)
  const o = LD.over = { id: r.b, t: S.tick, no: r.no, state: r.no ? 'no' : 'wait', place: 0, n: 0, s: S };
  delete ldMemo().far[r.i]; LD.far = null;
  if (o.no) { if (ldOn()) ldOverPaint(); return; }
  ldRecording(r, S.tick).then(async (z) => {
    // (a better time of this player's may be waiting here still: that one goes, and this one if the server won't have it)
    const m = ldMemo(), was = m.send[r.b];
    o.own = { z, t: o.t, at: ldNow(), u: ldSub() };
    if (!was || !ldMine(was) || was.t > o.t) { m.send[r.b] = o.own; ldKeep(); }
    if (ldOn() === null) await ldAskMe();
    if (ldOn()) { await ldSend(r.b); return; }
    await ldRead([r.b], false);
    o.state = 'could';
    ldOverPaint();
  }).catch((e) => { console.warn(e); if (!o.own) { o.no = 'torn'; o.state = 'no'; ldOverPaint(); } }); // (orders in a save that can't be read)
  ldOverPaint();
}

/** The recording the server takes (readRun in relay/src/leaders.js), packed. */
async function ldRecording(r, end) {
  const old = [];
  for (const z of r.z.slice()) old.push(...JSON.parse(await acctUnpack(z)));
  const orders = old.concat(r.o).filter((o) => o[0] <= end).map(([t, name, args]) => [t, 0, name, args]);
  return acctPack(JSON.stringify({ v: 1, board: r.b, stamp: r.s, build: r.at, scars: r.v, end, orders, hashes: r.h.filter((h) => h[0] <= end), ...(r.w.length ? { parts: r.w } : {}) }));
}

/** Send the time kept for board `id` (its player has joined). What the server says of it goes to the end screen, if that's of a game on this board. */
async function ldSend(id) {
  const m = ldMemo(), it = m.send[id], o = LD.over && LD.over.id === id && !LD.over.no ? LD.over : null;
  if (!ldMine(it) || LD.sending || !ldOn()) {
    if (o && o.state === 'wait') { if (!it) Object.assign(o, { state: 'no', no: 'shut' }); else o.state = ldOn() ? 'later' : 'could'; ldOverPaint(); }
    return;
  }
  LD.sending = true;
  if (o) { o.state = 'wait'; ldOverPaint(); }
  let r;
  try {
    const bin = atob(it.z.slice(3)), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    r = await ldFetch('/finish', buf, true);
  } catch (e) { r = { ok: false, status: 400, why: 'body' }; }
  LD.sending = false;
  if (r.ok) {
    delete m.send[id];
    m.boards[id] = { ...(m.boards[id] || { best: null }), at: 0, n: r.n | 0, me: r.aside ? { aside: 1, t: r.t } : r.waits ? { waits: 1, t: r.t } : { place: r.place, t: r.t, c: 0 } };
    if (o) Object.assign(o, { state: r.aside ? 'refused' : r.waits ? 'waits' : 'on', why: 'aside', place: r.place | 0, n: r.n | 0, better: !!r.better && r.t === o.t, best: r.t });
    ldKeep();
    await ldRead([id], false, true);
  } else if (r.why === 'join' || r.why === 'off-board') { ldStanding({ on: false, off: r.why !== 'join' }); if (o) o.state = r.why === 'join' ? 'could' : 'no'; if (o && o.state === 'no') o.no = 'off'; }
  else if (r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 401) { // (it wouldn't take it another time either)
    delete m.send[id];
    if (o && o.own && o.own.t !== it.t) { m.send[id] = o.own; ldKeep(); await ldSend(id); return; }
    ldKeep();
    if (o) { o.state = 'refused'; o.why = r.why; }
  }
  else if (o) o.state = 'later';
  ldOverPaint();
  ldPaint();
}

/** Join the boards as `name` (or take another name): whatever is waiting is sent with it. */
async function ldJoin(name) {
  const s = name.replace(/\s+/g, ' ').replace(/[\u2018\u2019\u02bb\u02bc]/g, "'").trim(); // (as boardName in relay/src/names.js, which has the last word)
  LD.bad = false;
  if (!/^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} _.'-]{0,14}[\p{L}\p{M}\p{N}.])$/u.test(s)) { LD.say = 'A name is 2 to 16 letters or numbers (spaces and . - _ \' may stand between them).'; LD.bad = true; return false; }
  LD.say = 'Asking the server…';
  ldSay();
  const r = await ldFetch('/join', JSON.stringify({ name: s }), true);
  if (!r.ok) {
    LD.bad = true;
    LD.say = { taken: 'Someone is on the boards under that name already. Try another.', word: 'That name can\'t be used here. Try another.', name: 'That name can\'t be used here. Use the letters of one alphabet, numbers, spaces and . - _ \'', often: 'You can\'t change your name again today. Try again tomorrow.',
      session: 'Your sign-in on this device ended. Sign in again first.', 'off-board': 'This account can\'t be on the leaderboards.' }[r.why] || 'The server can\'t be reached right now. Try again in a while.';
    return false;
  }
  LD.say = '';
  ldStanding({ on: true, name: r.name, pid: r.pid });
  delete ldMemo().no;
  LD.full = {}; LD.fullAt = {};
  return true;
}

/** Off every board: the name and all the times are deleted on the server; here, what was waiting to go. */
async function ldLeave() {
  const r = await ldFetch('/leave', '{}', true);
  LD.bad = !r.ok;
  if (!r.ok) { LD.say = 'The server can\'t be reached right now: nothing was deleted. Try again in a while.'; return false; }
  const m = ldMemo();
  m.send = {}; m.no = ldNow();
  for (const b of Object.values(m.boards)) { b.me = null; b.at = 0; }
  LD.full = {}; LD.fullAt = {};
  ldStanding({ on: false });
  LD.say = 'You have left the leaderboards. Your name and your times are deleted.';
  return true;
}

/* ------------------------------------------------------------------ now and then */

/** From the page's own tick (polish3Tick): something to tell the player, the menu's reading, times waiting to go, the end screen after a sign-in. */
function ldTick() {
  const now = ldNow();
  if (Math.abs(now - LD.at) < 1000) return; // (either way: the device's clock may be set back)
  LD.at = now;
  if (LD.wait - now > LD_WAIT[3]) { LD.wait = 0; LD.clock = false; ldPaint(); } // (the clock was put right)
  if (LD.tell && !UI.briefing) { if (UI.inGame && !RP.on) toast(LD.tell, 'warn'); LD.tell = ''; } // (a toast is under the briefing)
  if (LD.over && LD.over.state === 'could' && !$('screen-over').hidden && LD.over.painted !== ldOverKey()) { if (ldOn() === null && ldUp()) ldAskMe(); else if (ldOn()) ldSend(LD.over.id); else ldOverPaint(); }
  if (UI.inGame || document.hidden || !ldMay() || now < LD.wait) return;
  if (!$('screen-leaders').hidden) { // (the board in view once a minute; all of them if one hasn't been read yet: your place on each is in the card)
    const all = Object.values(ldTabs()), id = ldTabs()[LD.tab];
    if (now - (LD.fullAt[id] || 0) > LD_OPEN || all.some((k) => !LD.fullAt[k])) ldRead(all.some((k) => !LD.fullAt[k]) ? all : [id], false);
    return;
  }
  if ($('screen-menu').hidden || UI.menuView !== 'home' || topScreen() !== $('screen-menu') || performance.now() < 4000) return;
  const m = ldMemo(), t = ldTabs(), ids = [t.day, t.week];
  if (ldOn() && ldThere() && now - (m.meAt || 0) > 7 * 864e5) { ldAskMe(); return; }
  if (ldOn()) for (const id in m.send) if (ldMine(m.send[id]) && now - m.send[id].at > 5000) { m.send[id].at = now + 10 * 60e3; ldSend(id); return; } // (one that didn't get through: again every ten minutes)
  if (ids.some((id) => !m.boards[id] || now - m.boards[id].at > LD_MENU)) ldRead(ids, true);
}

/** Everything that shows a board, up to date. */
function ldPaint() {
  ldMenu();
  if (!$('screen-leaders').hidden) ldRender();
}

/** The menu's planets: under each, its board in a line; and the way in. */
function ldMenu() {
  const there = ldThere(), t = ldTabs(), m = ldMemo();
  for (const [el, id] of [['m-daily-board', t.day], ['m-weekly-board', t.week]]) {
    const b = there ? m.boards[id] : null, e = $(el);
    const text = !b ? '' : !b.n ? 'No times on the board yet' : ldOn() && b.me && b.me.place ? `${b.me.place === 1 && b.n > 1 ? 'You lead, ' : ''}${ldOrd(b.me.place)} of ${b.n}${b.best && b.me.place > 1 ? ' · 1st ' + ldTime(b.best.t) : ''}` : b.best ? `Fastest of ${b.n}: ${ldTime(b.best.t)}` : '';
    if (e.textContent !== text) e.textContent = text;
  }
  for (const id of ['m-leaders', 'm-leaders-row']) $(id).hidden = !there;
}

/* ------------------------------------------------------------------ the end screen */

const LD_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3.5 20.5v-7h5v7M8.5 20.5V6h7v14.5M15.5 20.5v-10h5v10M2 20.5h20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>';
const LD_TICK = '<svg class="lb-ok" viewBox="0 0 24 24" width="15" height="15" role="img" aria-label="Checked"><title>Checked: this game was played again from its orders, and won in this time</title><path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function ldOverKey() { return [LD.over.state, !!acctMe(), ldOn(), ldUp(), ldMemo().no && !LD.over.ask ? 1 : 0].join(); }

/** The rows of `top` around place `at` (from 1), for a small board: at most `n`, `mine` drawn in where it stands or would. */
function ldAround(top, at, n) {
  const from = Math.max(0, Math.min(at - 1 - Math.floor(n / 2), top.length - n));
  return top.slice(from, from + n).map((x, i) => ({ ...x, place: from + i + 1 }));
}

/** The choice itself, once: what it means, a name, yes or no. (The screen's and the end screen's.) */
function ldJoinHtml(name) {
  return `<label class="lb-name"><span>Your name on the boards</span><input type="text" id="lb-in" maxlength="16" autocomplete="off" spellcheck="false" placeholder="2 to 16 letters" value="${esc(name || '')}"></label>`;
}
const LD_TERMS = 'Everyone can see your <b>name</b>, your <b>place</b> and your <b>best time</b> on each planet, and nothing else about you: not your Google name, not your email. The orders of the game go with the time, to check it; the best ten games of a board can be watched once it is over. You can leave at any time, and your name and times are deleted. <a href="privacy.html" target="_blank" rel="noopener">Privacy notice</a>';
/** When board `id` closes, in words: "06:00 UTC on December 27". */
function ldCloses(id) {
  const B = ldBoard(id), d = new Date(B.closes - 1), day = d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' });
  return B.kind === 'w' ? `the end of Monday, ${day} (UTC)` : `06:00 UTC on ${day}`;
}

function ldOverPaint() {
  const o = LD.over, box = $('o-board');
  if (!o || !box || o.s !== S) return;
  // (typing a name isn't interrupted by a repaint of the same thing)
  if (o.painted === ldOverKey() && o.state === 'could') return;
  o.painted = ldOverKey();
  const whose = ldWhose(o.id), full = LD.full[o.id], board = full || { n: 0, top: [] };
  const head = (t, x) => `<header class="ob-head">${LD_SVG}<span><b>${t}</b><small>${x}</small></span></header>`;
  const open = '<button type="button" class="btn small" data-a="open">Leaderboards</button>';
  let html = '';
  if (o.state === 'no' || o.state === 'refused') {
    const why = o.state === 'no' ? (o.no === 'off' ? 'this account can\'t be on the leaderboards' : LD_WHY[o.no] || 'it doesn\'t count') : { closed: 'it had closed', clock: 'the time doesn\'t fit the clock since the game began', time: 'a win counts from 30 seconds to 12 hours', aside: 'played again from its orders, this game didn\'t come out the same', old: 'the game was begun on a page older than the site', big: 'the game was too long to send', used: 'this game was sent already' }[o.why] || 'the server couldn\'t read the game\'s recording';
    html = `<p class="ob-line">${LD_SVG}<span>Not on ${whose}: ${why}.</span></p>`;
  } else if (o.state === 'wait') html = `<p class="ob-line">${LD_SVG}<span>${ldOn() === false ? 'Looking at' : 'Sending your time to'} ${whose}…</span></p>`;
  else if (o.state === 'later') html = `<p class="ob-line">${LD_SVG}<span>The server can't take your time right now. It is kept on this device and sent to ${whose} later, if that is by ${ldCloses(o.id)}.</span></p>`;
  else if (o.state === 'waits') html = `<p class="ob-line">${LD_SVG}<span>Your time of ${ldTime(o.best)} is sent. It shows on ${whose} once the game has been checked, usually within six hours.</span></p><div class="ob-acts">${open}</div>`;
  else if (o.state === 'on') {
    const rows = ldAround(board.top, o.place, 3), first = o.place === 1;
    const say = !o.better ? `Your best stays ${ldTime(o.best)}` : first ? (o.n > 1 ? 'The fastest so far' : 'The first time on it') : `${ldBehind(board.top[0] ? board.top[0].t : o.t, o.t)} behind the fastest`;
    html = `<div class="ob-on${first ? ' first' : ''}"><div class="ob-place"><b>${ldOrd(o.place)}</b><small>of ${o.n} on ${whose}</small><em>${say}</em></div>
      ${rows.length > 1 ? `<ol class="ob-rows">${rows.map((x) => `<li${x.place === o.place ? ' class="me"' : ''}><i>${x.place}</i><span>${esc(x.name)}</span><b>${ldTime(x.t)}</b></li>`).join('')}</ol>` : ''}</div><div class="ob-acts">${open}</div>`;
  } else {
    const better = board.top.filter((x) => x.t < o.t).length + 1, known = full && (better <= board.top.length || board.n <= board.top.length);
    const would = !full ? '' : !board.n ? `the first on ${whose}` : known ? `${ldOrd(better)} of ${board.n + 1} on ${whose}` : `one of ${board.n + 1} on ${whose}`;
    const lead = would ? `${ldTime(o.t)} would be ${would}` : `${ldTime(o.t)} could be on ${whose}`;
    // (asked once: going on without an answer is one. On this end screen the question stays, through a sign-in too)
    if (ldUp() && !ldMemo().no) { o.ask = true; ldMemo().no = ldNow(); ldKeep(); o.painted = ldOverKey(); }
    if (!ldUp()) html = `<p class="ob-line">${LD_SVG}<span>The leaderboards can't be reached right now. ${ldTime(o.t)} is kept on this device: join them from the main menu by ${ldCloses(o.id)} to put it on ${whose}.</span></p>`;
    else if (!o.ask) html = `<p class="ob-line">${LD_SVG}<span>${lead}. You are not on the leaderboards.</span></p><div class="ob-acts">${open}</div>`;
    else if (!acctMe()) html = head('Put your times on the leaderboards?', lead) + `<p class="ob-terms">Sign in with Google first, so your times stay yours. Then you pick a name for the boards. Only that name and your best times are shown, and you can leave at any time.</p>
      <div class="ob-acts"><button type="button" class="btn small primary" data-a="sign">Sign in</button><button type="button" class="btn small ghost" data-a="no">Not now</button></div>`;
    else html = head('Put your times on the leaderboards?', lead) + `<p class="ob-terms">${LD_TERMS}</p>${ldJoinHtml('')}<p class="lb-say" id="ob-say" role="status"></p>
      <div class="ob-acts"><button type="button" class="btn small primary" data-a="join">Join the boards</button><button type="button" class="btn small ghost" data-a="no">Not now</button></div>`;
  }
  box.innerHTML = html;
  box.classList.toggle('ask', o.state === 'could' && !!o.ask && ldUp());
  box.hidden = false;
  const inp = box.querySelector('#lb-in');
  let going = false; // (Enter pressed twice asks once)
  const go = async () => {
    if (going) return;
    going = true;
    for (const b of box.querySelectorAll('button')) b.disabled = true;
    const ok = await ldJoin(inp.value);
    if (ok) { sfx('place'); ldSend(o.id); return; }
    going = false;
    for (const b of box.querySelectorAll('button')) b.disabled = false;
    ldSay(); inp.focus();
  };
  if (inp) inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(); } };
  for (const b of box.querySelectorAll('button[data-a]')) b.onclick = () => {
    sfx('click');
    if (b.dataset.a === 'no') { o.ask = false; ldOverPaint(); }
    else if (b.dataset.a === 'sign') openAccount();
    else if (b.dataset.a === 'join') go();
    else { const t = ldTabs(), k = Object.keys(t).find((x) => t[x] === o.id); openLeaders(k || 'day'); }
  };
}
function ldSay() { for (const id of ['ob-say', 'lb-say']) { const e = $(id); if (e) { e.textContent = LD.say; e.classList.toggle('bad', LD.bad); } } }

/* ------------------------------------------------------------------ the Leaderboards screen */

function openLeaders(tab) {
  if (tab && LD_NAMES[tab]) LD.tab = tab;
  LD.say = ''; LD.bad = false; LD.edit = false; LD.leave = false; LD.painted = '';
  $('screen-leaders').hidden = false;
  ldRender();
  const id = ldTabs()[LD.tab];
  if (ldOn() === null) ldAskMe();
  if (ldMay() && ldNow() - (LD.fullAt[id] || 0) > 5000) ldRead(Object.values(ldTabs()), false); // (all four at once: one asking, and your places on each)
}
function closeLeaders() { $('screen-leaders').hidden = true; if (LD.over && !$('screen-over').hidden) ldOverPaint(); }

function ldTab(k) {
  if (LD.tab === k) return;
  LD.tab = k; LD.say = ''; LD.edit = false; LD.leave = false;
  ldRender();
  $('lb-list').scrollTop = 0;
  const id = ldTabs()[k];
  if (ldMay() && ldNow() - (LD.fullAt[id] || 0) > LD_OPEN) ldRead([id], false);
}

/** How long a board has, or that it's over, in words. */
function ldLeft(id) {
  const B = ldBoard(id), now = ldNow();
  if (B.kind === 'w' && now < B.ends) return weeklyLeft(B.date)[0].toUpperCase() + weeklyLeft(B.date).slice(1);
  if (now < B.ends) { const m = Math.max(1, Math.floor((B.ends - now) / 6e4)); return m >= 120 ? `${Math.floor(m / 60)} hours left` : m >= 60 ? '1 hour left' : `${m} minute${m > 1 ? 's' : ''} left`; }
  return now < B.closes ? 'Over. The last games begun on it are still coming in' : 'Over';
}

function ldRender() {
  const scr = $('screen-leaders'), t = ldTabs();
  if (!t[LD.tab]) LD.tab = 'day';
  const id = t[LD.tab], B = ldBoard(id), m = ldMemo(), may = ldMay(), on = ldOn(), had = LD.full[id], b = had && !on ? { ...had, me: null } : had; // (signed out: nobody's own row)
  for (const e of $('lb-tabs').children) { const is = e.dataset.k === LD.tab; e.classList.toggle('on', is); e.hidden = !t[e.dataset.k]; e.setAttribute('aria-selected', is); e.tabIndex = is ? 0 : -1; }
  // The planet the board is for.
  const o = ldSetup(id), bio = planetBiome(o), now = ldNow(), live = now < B.ends;
  if (LD.painted !== id) {
    LD.painted = id;
    const pic = regionPic(bio || 'lunar');
    for (const e of [scr, $('lb-planet')]) if (pic) e.style.setProperty('--pic', `url('${pic}')`);
    $('lb-map').textContent = weeklyMap(o);
    $('lb-kind').textContent = B.kind === 'w' ? `Weekly Planet · ${weeklyNice(B.date)}` : `Daily Planet · ${dailyNice(B.date)}`;
    const facts = [bio ? BIOMES[bio].name : '', SIZE_PRESETS[o.size].name, B.kind === 'w' ? weeklyRivals(o) : o.players > 2 ? `Two ${DIFFICULTY[o.difficulty].label}s` : `${DIFFICULTY[o.difficulty].label} rival`, ...weeklyTwists(o)].filter(Boolean);
    $('lb-facts').innerHTML = facts.map((f) => `<li>${esc(f)}</li>`).join('');
    const cv = $('lb-cv');
    try { drawShapeThumb(cv, SHAPE_PRESETS[liveShape(o.shape)]); } catch (e) { /* no picture of it */ }
    setTimeout(() => { if (LD.painted === id && !scr.hidden) drawMissionMap({ ...o, id: 'lb:' + id, mode: 'versus' }, cv); }, 60);
  }
  $('lb-left').textContent = ldLeft(id);
  const play = $('lb-play');
  play.hidden = !live || UI.inGame;
  play.querySelector('span').textContent = B.kind === 'w' ? 'Play this week\'s planet' : 'Play today\'s planet';
  // The board.
  const list = $('lb-list'), pod = $('lb-pod'), none = $('lb-none'), you = $('lb-you'), at = list.scrollTop;
  const mine = b && b.me && b.me.place ? b.me : null, first = b && b.top[0] ? b.top[0].t : 0, last = b && b.top.length ? b.top[b.top.length - 1].t : 0;
  $('lb-count').textContent = !b ? '' : !b.n ? '' : `${b.n} ${b.n === 1 ? 'commander' : 'commanders'}${b.n > b.top.length ? `, the best ${b.top.length} shown` : ''}`;
  const watch = (x) => (x.r && /^[0-9a-f]{32}$/.test(x.r) ? `<button type="button" class="lb-watch" data-r="${x.r}" title="Watch this game, played again from its orders"><svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>Watch</button>` : '');
  const gap = (x) => (x.t > first ? '+' + ldBehind(first, x.t) : '');
  const cell = (x, k) => { const p = k + 1, me = mine && mine.place === p;
    return `<li class="p${p}${me ? ' me' : ''}"><i>${p}</i><div><b><span>${esc(x.name)}</span>${x.c ? LD_TICK : ''}</b><strong>${ldTime(x.t)}</strong><small>${p === 1 ? 'Fastest' : gap(x)}${me ? ' · you' : ''}</small></div>${watch(x)}</li>`; };
  const open = (p) => `<li class="p${p} open"><i>${p}</i><div><b>${live ? 'Open' : 'Nobody'}</b><strong>--:--</strong><small>${live ? 'Not taken yet' : ''}</small></div></li>`;
  const row = (x, k) => { const p = k + 1, me = mine && mine.place === p; // (the bar: how far behind the fastest, against the last one shown)
    return `<li${me ? ' class="me"' : ''}><i>${p}</i><b><span>${esc(x.name)}</span>${x.c ? LD_TICK : ''}${me ? '<em>you</em>' : ''}</b><span class="lb-bar" aria-hidden="true"><u style="width:${(last > first ? 4 + 96 * (x.t - first) / (last - first) : 4).toFixed(1)}%"></u></span><small>${gap(x)}</small><strong>${ldTime(x.t)}</strong>${watch(x) || '<s></s>'}</li>`; };
  const some = !!(b && b.top.length);
  pod.hidden = list.hidden = !some;
  if (some) {
    const html = [0, 1, 2].map((k) => (b.top[k] ? cell(b.top[k], k) : open(k + 1))).join(''), rest = b.top.slice(3).map((x, k) => row(x, k + 3)).join('');
    if (pod._h !== html) pod.innerHTML = pod._h = html;
    if (list._h !== rest) { list.innerHTML = list._h = rest; list.scrollTop = at; }
    list.hidden = !rest;
  }
  none.hidden = some;
  if (!some) {
    const say = !may ? navigator.onLine === false ? ['You are offline', 'The leaderboards need the internet. You can still play both planets: your best times are kept on this device.'] : ['No leaderboards', 'This copy of the game has no leaderboards. Your best times are kept on this device.']
      : !b && (LD.busy || (LD.wait < now && !LD.fullAt[id])) ? ['Reading the board…', '']
        : !b && LD.clock ? ['The boards can\'t be read', 'The date or time on this device looks wrong. Set it right, then open the leaderboards again. You can still play both planets: your best times are kept on this device.']
        : !b ? ['The boards can\'t be reached', 'The server isn\'t answering. You can still play both planets: your best times are kept on this device.']
          : live ? ['No times yet', B.kind === 'w' ? 'Nobody has a time on this week\'s planet. The first win takes first place.' : 'Nobody has a time on today\'s planet. The first win takes first place.']
            : ['No times', 'Nobody put a time on this planet.'];
    const html = `<div class="lb-radar" aria-hidden="true"><i></i></div><h3>${say[0]}</h3>${say[1] ? `<p>${say[1]}</p>` : ''}`;
    if (none._h !== html) none.innerHTML = none._h = html;
  }
  // Your own row, always in sight.
  const ahead = mine && mine.place > 1 && b.top[mine.place - 2];
  const yhtml = b && b.me && b.me.aside ? `<i>–</i><b>${esc(m.name)}</b><small class="wide">Your time of ${ldTime(b.me.t)} was set aside: played again from its orders, the game didn't come out the same. A new time shows once it has been checked.</small>`
    : b && b.me && b.me.waits ? `<i>–</i><b>${esc(m.name)}</b><small class="wide">Your time of ${ldTime(b.me.t)} shows here once the game has been checked, usually within six hours.</small>`
    : mine ? `<i>${mine.place}</i><b><span>${esc(m.name)}</span><em>you</em>${mine.c ? LD_TICK : ''}</b><small class="wide">${mine.place === 1 ? (b.n > 1 ? `Ahead of ${b.n - 1 === 1 ? 'the only other' : 'all ' + (b.n - 1)}` : 'The only time so far') : ahead ? `${ldBehind(ahead.t, mine.t)} behind ${esc(ahead.name)}` : `${ldOrd(mine.place)} of ${b.n}`}</small><strong>${ldTime(mine.t)}</strong>` : '';
  you.hidden = !yhtml;
  if (you._h !== yhtml) you.innerHTML = you._h = yhtml;
  list.classList.toggle('w', some && b.top.some((x) => x.r));
  ldRenderMe(on, may, id, live);
  for (const e of scr.querySelectorAll('.lb-watch')) e.onclick = () => { sfx('click'); ldWatch(id, e.dataset.r, e); };
}

/** What a board counts, in three lines, under the card at the side. */
const ldHow = () => `<ul class="lb-how"><li>${LD_TICK}<span>This time was checked: the game was played again from its orders, and won.</span></li>${[['M12 3v18M5 10l7-7 7 7', 'Only your best win on each planet counts.'], ['M5 5l14 14M19 5L5 19', 'Games with Boosts or Unlimited resources don\'t count.']]
  .map(([d, t]) => `<li><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${t}</span></li>`).join('')}</ul>`;

/** The card at the side: on the boards (another name, leave), the choice to join, or to sign in first. */
function ldRenderMe(on, may, id, live) {
  const el = $('lb-me'), m = ldMemo(), waits = Object.keys(m.send).filter((k) => ldBoard(k) && ldMine(m.send[k]) && ldNow() < ldBoard(k).closes), rec = (ldBoard(id).kind === 'w' ? weeklyRecords() : dailyRecords())[ldBoard(id).date];
  const own = rec && rec.best != null ? fmtTime(rec.best) : '';
  // (your places on the four of them, as last read)
  const t = ldTabs(), places = Object.keys(t).map((k) => { const b = m.boards[t[k]], me = b && b.me; return `<li${k === LD.tab ? ' class="on"' : ''}><span>${LD_NAMES[k][0]}</span>${me && me.place ? `<b>${ldOrd(me.place)}</b><small>of ${b.n}</small><strong>${ldTime(me.t)}</strong>` : `<small class="no">${me && me.aside ? 'set aside' : me && me.waits ? 'being checked' : b && b.at ? 'no time' : ''}</small>`}</li>`; }).join('');
  const key = [on, may, m.name, m.off, LD.edit, LD.leave, !!acctMe(), waits.join(), own, live, on ? places : ''].join('|');
  if (el._k !== key) {
    el._k = key;
    const local = own ? `<p class="lb-own">Your best on this device: <b>${own}</b></p>` : '';
    el.innerHTML = !may ? `<h3>Your times</h3>${local}<p>${on ? 'New times are added when the boards can be reached.' : 'Your best times are kept on this device.'}</p>`
      : !acctMe() ? `<h3>Add your times</h3><p>Anyone can look. To add your own times, sign in with Google and pick a name for the boards. Your Google name and email are never shown.</p>${local}<div class="lb-acts"><button type="button" class="btn primary" data-a="sign">Sign in</button></div>${ldHow()}`
        : m.off && on === false ? '<h3>Not on the boards</h3><p>This account can\'t be on the leaderboards. If you think that\'s a mistake, tell us with Feedback on the main menu.</p>'
          : on === null ? '<h3>Your times</h3><p>Asking the server…</p>'
            : !on ? `<h3>Join the leaderboards?</h3><p>${LD_TERMS}</p>${ldJoinHtml('')}<div class="lb-acts"><button type="button" class="btn primary" data-a="join">Join the boards</button></div>${waits.length ? `<p class="lb-own">Your time of <b>${ldTime(m.send[waits[0]].t)}</b> on ${ldWhose(waits[0])} is added when you join.</p>` : local}${ldHow()}`
              : LD.leave ? '<h3>Leave the leaderboards?</h3><p>Your name and every time you have on a board are deleted for good, today\'s and this week\'s too. Your best times on this device stay, and you can join again later.</p><div class="lb-acts"><button type="button" class="btn danger" data-a="gone">Leave and delete</button><button type="button" class="btn ghost" data-a="stay">Stay</button></div>'
                : LD.edit ? `<h3>Change your name</h3><p>The new name replaces the old one on every board.</p>${ldJoinHtml(m.name)}<div class="lb-acts"><button type="button" class="btn primary" data-a="join">Save</button><button type="button" class="btn ghost" data-a="stay">Cancel</button></div>`
                  : `<h3>You are on the boards</h3><p class="lb-as">${LD_SVG}<b>${esc(m.name)}</b></p><ul class="lb-places" aria-label="Your places">${places}</ul><p class="lb-win">Win ${live ? (ldBoard(id).kind === 'w' ? 'this week\'s planet' : 'today\'s planet') : 'a Daily or a Weekly Planet'} and your best time is added automatically.</p>${waits.length ? `<p class="lb-own">A time is waiting to be sent.</p>` : ''}${ldHow()}<div class="lb-acts two"><button type="button" class="btn small" data-a="edit">Change name</button><button type="button" class="btn small ghost" data-a="leave">Leave</button></div>`;
    el.insertAdjacentHTML('beforeend', '<p class="lb-say" id="lb-say" role="status"></p>');
    const inp = el.querySelector('#lb-in');
    const acts = {
      sign: () => openAccount(), edit: () => { LD.edit = true; LD.say = ''; ldRender(); el.querySelector('#lb-in').focus(); }, leave: () => { LD.leave = true; LD.say = ''; ldRender(); }, stay: () => { LD.edit = LD.leave = false; LD.say = ''; ldRender(); },
      gone: async () => { hold(true); await ldLeave(); LD.leave = false; el._k = ''; ldRender(); ldMenu(); const k = ldTabs()[LD.tab]; ldRead([k], false, true); },
      join: async () => {
        if (held) return; // (Enter pressed twice)
        hold(true);
        const ok = await ldJoin(inp.value);
        if (!ok) { hold(false); ldSay(); if (inp.isConnected) inp.focus(); return; }
        sfx('place'); LD.edit = false; el._k = ''; ldRender();
        for (const k of Object.keys(ldMemo().send)) await ldSend(k);
        ldRead([ldTabs()[LD.tab]], false, true);
      },
    };
    let held = false;
    const hold = (v) => { held = v; for (const b of el.querySelectorAll('button')) b.disabled = v; };
    for (const b of el.querySelectorAll('button[data-a]')) b.onclick = () => { sfx('click'); acts[b.dataset.a](); };
    if (inp) inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); acts.join(); } };
    if (document.activeElement === document.body && topScreen() === $('screen-leaders')) $('screen-leaders').focus({ preventScroll: true }); // (the button that was pressed is gone)
  }
  ldSay();
}

/* ------------------------------------------------------------------ watching a board's game */

/** Watch recording `rid` of board `id` as a replay (js/replay.js): its start is made here, from the planet's date, and the orders are given again. */
async function ldWatch(id, rid, btn) {
  const was = btn.innerHTML;
  btn.disabled = true; btn.textContent = 'Loading';
  try {
    const r = await fetch(acctBaseUrl().replace(/\/account$/, '/leaders') + '/run/' + rid, { credentials: 'omit' });
    if (!r.ok) throw new Error('gone');
    const run = JSON.parse(await gunzBytes(new Uint8Array(await r.arrayBuffer()))), int = Number.isInteger;
    if (!run || run.board !== id || !int(run.end) || !Array.isArray(run.orders) || !Array.isArray(run.hashes) || !run.orders.every((x) => Array.isArray(x) && int(x[0]) && x[1] === 0 && typeof x[2] === 'string' && Array.isArray(x[3])) || !run.hashes.every((h) => Array.isArray(h) && int(h[0]) && int(h[1]))) throw new Error('damaged');
    const prev = S;
    let start;
    try { newGame({ ...ldSetup(id), scars: scarsOk(run.scars) ? run.scars : 'full' }); start = await gzBytes(serializeGame()); } finally { S = prev; }
    audioUnlock();
    const same = run.build === ldBuild() && !run.mixed; // (played in this version throughout; if not, the bar says it may go another way)
    await rpOpen({ meta: { me: 0, ver: same ? recVersion() : 'another', time0: 0 }, t0: 0, h0: null, endTick: run.end, orders: run.orders, hashes: run.hashes, marks: [], cps: [], start, grow: true });
    $('screen-leaders').hidden = true;
  } catch (e) {
    console.warn(e);
    btn.disabled = false; btn.innerHTML = was;
    toast('That game couldn\'t be opened.', 'warn');
  }
}

function initLeaders() {
  if (typeof document === 'undefined' || !$('screen-leaders')) return;
  for (const id of ['m-leaders', 'm-leaders-row']) $(id).onclick = () => { sfx('click'); openLeaders('day'); };
  $('lb-close').onclick = () => { sfx('click'); closeLeaders(); };
  $('lb-play').onclick = () => { const w = ldBoard(ldTabs()[LD.tab]).kind === 'w'; $('screen-leaders').hidden = true; if (w) startWeekly(); else startDaily(); };
  for (const e of $('lb-tabs').children) e.onclick = () => { sfx('click'); ldTab(e.dataset.k); };
  $('lb-tabs').onkeydown = (e) => {
    const k = Object.keys(ldTabs()), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    ldTab(k[(k.indexOf(LD.tab) + d + k.length) % k.length]);
    $('lb-tabs').querySelector('.on').focus();
  };
  window.addEventListener('pagehide', ldFar);
  // (on the window: a button that was pressed may be gone, and the focus with it)
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('screen-leaders').hidden && topScreen() === $('screen-leaders')) { e.preventDefault(); e.stopPropagation(); closeLeaders(); } }, true);
  ldMenu();
}
initLeaders();

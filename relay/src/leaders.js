/*
 * Leaderboards for the Daily and the Weekly Planet (the page's half: js/leaders.js). A signed-in player who has chosen to be
 * on them, under a name picked for it, has one time on each planet's board: their best. Nobody is on a board who didn't
 * ask to be, and leaving deletes everything.
 *
 *   GET  /leaders?b=<board>[,<board>..][&top=<n>][&me=<pid>][&fresh=1]
 *                          → 200 { ok, now, boards: { <board>: { n, top: [{ name, t, c, r }], me?: { place, t, c } } } }
 *   POST /leaders/start    body { board, build } (as text/plain, so the browser needs no preflight)
 *                          → 200 { ok, stamp } or { ok, old: true } (a page of an older version: refresh it)
 *   POST /leaders/me       Authorization: Bearer <session token, accounts.js>  → 200 { ok, on, name, pid }
 *   POST /leaders/join     Authorization; body { name }                        → 200 { ok, name, pid } (again: a new name)
 *   POST /leaders/finish   Authorization; body: the recording, gzipped (below) → 200 { ok, better, place, n, t }, or in place of
 *                          `place` waits: 1 (shown once it has been checked) or aside: 1 (it was, and didn't come out)
 *   POST /leaders/leave    Authorization                                       → 200 { ok } (the name and every time deleted;
 *                          kept: true if the owner keeps them off: the scrambled number stays)
 *   GET  /leaders/run/<r>  a recording, gzipped, of a board that is over       → 200, or 404 { why: 'none' }
 *   POST /leaders/admin    Authorization: Bearer <BOARDS_KEY>; body { op, … }  the owner's and the check's (below)
 *   Any other answer is JSON { ok: false, why }, as /account's; CORS as there (terrafall.app, localhost).
 *
 *   board   'd:<date>', a Daily Planet, or 'w:<its Monday>', a Weekly; UTC. A game counts for it if it began within that
 *           day or week and its win reaches here by 06:00 UTC the next day, or, the Weekly's, by the end of the next Monday.
 *   t       the time, in the game's ticks (30 a second).   c  1: checked, 0: not yet.   r  the recording's name, once it can be watched.
 *   pid     a second scrambled form of their number, told to nobody else: a page asks for its own place by it, with no sign-in checked.
 *   stamp   <board>.<ms>.<build>.<nonce>.<signature>: when the try began, by this clock. Signed, so nothing is stored for
 *           a try that is never finished; good for one finish.
 *
 * What keeps a board fair, in the order it's met:
 *   1. The clock. A time is taken only with a stamp, and only if that much game fits in the real time since (at 3×, the
 *      fastest the game goes: 2.55 of its seconds in one), with some leeway for a stamp that came late.
 *   2. The version. A try is begun in the version terrafall.app serves (build.txt there, written by pages.yml): `builds` has
 *      each one that was seen there and since when it was last put up, so an older page can't bring back a rule that has been
 *      mended. The one being served counts, an older one put back up too.
 *   3. The recording. A time comes with the orders of the whole game: { v, board, stamp, build, scars, end, orders:
 *      [[tick, 0, name, args]], hashes: [[tick, fingerprint]], parts?: [[n, tick, build]] (each time it was saved and taken up
 *      again: after how many orders, when, by which version) }. One that isn't whole, isn't this try's, gives orders for the
 *      rivals, holds words of the player's own (an army's name) or uses what doesn't count (Boosts, a lower level:
 *      NOT_ALLOWED) is refused here. What is kept of it is written anew from those fields, without the stamp; its parts are
 *      kept beside it, for the check alone (who watches it is told `mixed`: 1, when more than one version played it).
 *   4. The check. A Worker has no room to run the game, so the orders are played again elsewhere: every few hours a GitHub
 *      Action (tools/boards-check.js, .github/workflows/boards.yml) plays the best few of each board and says here whether
 *      the game is won, at that tick. If it isn't, the time is set aside: off the board, and its player's page says so. From
 *      then on, while a time of theirs is set aside, what that player sends among a board's best waits for the check before
 *      anyone sees it (and for the rest of the day if that time is gone: they left and joined again, or sent a slow one, past
 *      the best ten, in its place: `caught`).
 *   5. The rest of the players. When a board is over, its best RECS recordings can be watched by anyone. Not before, or the
 *      winning game could be copied order for order.
 *   6. The owner (admin): list, take an entry off, or keep a person off.
 *
 *   7. No one person can use up the day, which the free plan shares out: how much is taken a day from a `lot` of players.
 *
 * What is kept (one Durable Object, Leaders: binding LEADERS, migration v6 in wrangler.toml), of someone who joined: the
 * name they picked; a scrambled form of Google's number for their account (an HMAC with a key made and kept here), which is
 * how their times are found again and how one person has one entry; pid (another of it); when they joined and last sent a win
 * (forgotten 400 days after). For each board: their best time, when it came, the page's build, where it stands (`state`), and,
 * for the best `recs` of a board, the recording. Boards go `keep` after they end. Of someone kept off by the owner: the
 * scrambled number, for `keptOff`. PRIVACY.HTML SAYS THIS WORD FOR WORD, and players were promised it (`state` alone isn't in
 * its words: the tick everyone sees): nothing more of a person may be kept here, or told to GitHub (no name but when asked for,
 * never the scrambled number), without its words changing first. So a stamp's nonce is remembered without whose it was, why a
 * time was set aside is only on the check's own page, and how often a person asks today is counted in memory only (`today`).
 * What outlasts the memory is counted by lot: one of LOTS, many players to each, which says nothing of any of them, till midnight.
 *
 * Reads are the many: a board is read from the object at most once a minute at each place Cloudflare runs this (`seen`),
 * the browser may keep an answer a minute, and the page itself asks from the menu at most every quarter of an hour.
 */

import { corsFor } from './saves.js';
import { boardName } from './names.js';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const LEAD = {
  top: 100, recs: 10,            // rows of a board anyone sees; recordings kept of each
  tick: 30, rate: 2.55,          // the game's ticks a second; the most of its seconds in a real one (3× at the game's pace)
  slack: 90,                     // seconds of leeway for the clock, at most: the stamp may come a little after the game's first moment. (A quarter of a short time, so that none is taken at once.)
  least: 30, most: 12 * 3600,    // seconds: a win faster than this isn't one (four Warbots at the rival's Command Base can take 1:48), a longer one isn't taken
  dayGrace: 6 * HOUR, weekGrace: DAY,
  keep: 21 * DAY, idle: 400 * DAY, keptOff: 365 * DAY,
  body: 320 << 10, open: 6 << 20, orders: 20000, hashes: 2000, parts: 400, // a recording: packed, unpacked (as sent and as kept), and what's in it
  lists: 250e3, names: 120e3, items: 800e3, // the same by its lists and objects, the names in those, and everything in them (each takes room here, and a small file can hold millions)
  line: 24,                      // recordings waiting to be opened, one at a time and one a person (the object has 128 MB for everything)
  oldFor: 30 * MIN, unsure: HOUR, builds: 200, // a version counts this long after the next one is out; how long to wait for the site to name one we don't know; versions remembered
  finishes: 30, joins: 6,        // a person, a day (as far as the memory goes)
  time: { lot: 100, all: 4000 }, // times taken a day, from one lot of players and from everyone: the free plan's writes (a time is about a dozen rows of its 100,000)
  name: { lot: 80, all: 2000 },  // the same for names (a new name is written on each board its player is on)
  cache: MIN, boards: 4,
};
const LOTS = 64;
/** The lot a player is in, from their scrambled number. */
const lotOf = (who) => parseInt(who.slice(0, 8), 16) % LOTS;
const HEX32 = /^[0-9a-f]{32}$/, BUILD = /^[0-9a-z]{1,12}$/, TOKEN = /^([0-9A-Za-z_-]{1,64})\.([0-9a-f]{32})$/;
/** Orders and notes a game on a board can't hold: they make it another game (js/replay.js's '~' notes: Boosts, bans, Keep playing). */
const NOT_ALLOWED = /^(~|rivalDifficulty$|paint$)/;
/** An order that holds words of the player's own, which nobody asked to see: the page leaves it out (js/leaders.js), as the game plays the same without. */
const WORDS = 'agName', WORD = /^[\w:|.-]{0,40}$/;
/** Is an order's argument what the game sends: numbers, yes or no, the game's own words, lists and small objects of them? */
const plain = (v, deep = 0) => (v === null || typeof v === 'boolean' || Number.isFinite(v) ? true : typeof v === 'string' ? WORD.test(v) : deep > 4 ? false
  : Array.isArray(v) ? v.every((x) => plain(x, deep + 1)) : Object.entries(v).every(([k, x]) => WORD.test(k) && plain(x, deep + 1)));
const PLAIN = { 'content-type': 'application/json', 'x-content-type-options': 'nosniff' };
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(16)));

function reply(status, body, cors, cache) { return new Response(JSON.stringify(body), { status, headers: { ...PLAIN, 'cache-control': cache || 'no-store', ...(cors || {}) } }); }
const no = (status, why, more) => reply(status, { ok: false, why, ...more });

/** A board's name → { kind, from, ends, closes } (ms; `closes`: the last moment a win is taken), or null if there's no such board. */
export function boardOf(id) {
  const m = /^([dw]):(20\d\d-\d\d-\d\d)$/.exec(String(id));
  const from = m ? Date.parse(m[2]) : NaN;
  if (!Number.isFinite(from) || new Date(from).toISOString().slice(0, 10) !== m[2]) return null;
  if (m[1] === 'w' && new Date(from).getUTCDay() !== 1) return null;
  const ends = from + (m[1] === 'w' ? 7 * DAY : DAY);
  return { kind: m[1], from, ends, closes: ends + (m[1] === 'w' ? LEAD.weekGrace : LEAD.dayGrace) };
}

/** The next nightly sweep: soon after midnight UTC, when boards end, so that one goes on the day it should. */
const sweepAt = (now) => (Math.floor(now / DAY) + 1) * DAY + 5 * MIN;

async function sha(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function mac(key, s) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(s))).slice(0, 32);
}

/** A stream into bytes, or null past `max`. */
async function capped(stream, max) {
  const reader = stream.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return all;
}
async function bodyOf(request, max) {
  if (+(request.headers.get('content-length') || 0) > max) return null;
  return request.body ? capped(request.body, max) : new Uint8Array(0);
}

/* ------------------------------------------------------------------ the Worker's side */

const seen = new Map(); // board → { at, data }: what this isolate last read of it
let signKey = '';       // the object's key, for stamps (asked for once in an isolate's life)
const live = { at: 0, builds: null }; // when the site was last asked what it serves; the versions seen there, oldest first: [[build, since]]
/** Forget all of that (tests: another object, another day). */
export function forgetLeaders() { seen.clear(); signKey = ''; Object.assign(live, { at: 0, builds: null }); }

const SITE_BUILD = 'https://terrafall.app/build.txt'; // (written by .github/workflows/pages.yml)
/**
 * Ask the site which version it serves, at most every five minutes (20 s when a page or a time is of one not known: `soon`), and
 * have it noted. GitHub's own copies of the file can lag up to ten minutes behind a new version, or a page behind them.
 */
async function askSite(now, env, ask, soon) {
  if (now - live.at < (soon ? 20e3 : 5 * MIN)) return;
  live.at = now;
  let b = '';
  try { const r = await fetch(env.SITE_BUILD || SITE_BUILD, { cf: { cacheTtl: 0 } }); if (r.ok) b = (await r.text()).trim().split(/\s/)[0]; } catch (e) { /* the site is away */ }
  const L = live.builds;
  if (BUILD.test(b) && !(L && L.length && L[L.length - 1][0] === b)) live.builds = (await (await ask('build', { build: b })).json()).builds;
}
/** Version `build` at time t, as `builds` has it: 'live' (the last one put up, or the one after it came less than half an hour before t), 'old', or '' (never seen; or none ever was: 'live'). */
function standing(builds, build, t) {
  if (!builds || !builds.length) return 'live'; // (no build.txt: every page counts, and the recording says which version it was)
  const k = builds.findIndex((x) => x[0] === build), next = builds[k + 1];
  return k < 0 ? '' : !next || t < next[1] + LEAD.oldFor ? 'live' : 'old';
}

/** The relay's /leaders routes (index.js sends them here). */
export async function handleLeaders(request, env) {
  const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '').slice('/leaders'.length), now = Date.now();
  const store = () => env.LEADERS.get(env.LEADERS.idFromName('leaders'));
  const ask = (op, body, headers) => store().fetch('https://leaders/' + op, { method: 'POST', headers, body: body instanceof Uint8Array ? body : JSON.stringify(body || {}) });

  // The owner's: from a script or a GitHub Action, never a page.
  if (path === '/admin') {
    if (request.method !== 'POST') return no(405, 'method');
    const key = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!env.BOARDS_KEY || !env.LEADERS) return no(503, 'off');
    if (!key || (await sha(key)) !== (await sha(env.BOARDS_KEY))) return no(403, 'key');
    const b = await bodyOf(request, 4 << 10);
    if (!b) return no(413, 'big');
    seen.clear(); // (what it changes shows at once, here at least)
    return ask('admin', b);
  }

  const cors = corsFor(request.headers.get('origin'));
  if (!cors) return no(403, 'origin');
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } });
  }
  const rec = /^\/run\/([0-9a-f]{32})$/.exec(path);
  const want = path === '' || rec ? 'GET' : ['/start', '/me', '/join', '/finish', '/leave'].includes(path) ? 'POST' : '';
  if (!want) return reply(404, { ok: false, why: 'path' }, cors);
  if (request.method !== want) return reply(405, { ok: false, why: 'method' }, cors);
  if (!env.LEADERS || !env.ACCOUNTS) return reply(503, { ok: false, why: 'off' }, cors);
  const pass = async (r) => reply(r.status, await r.json().catch(() => ({ ok: false, why: 'store' })), cors);

  if (path === '') return read(url, now, ask, cors);
  if (rec) {
    const r = await ask('run', { rid: rec[1] });
    if (r.status !== 200) return pass(r);
    return new Response(r.body, { headers: { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=3600', ...cors } });
  }

  if (path === '/start') {
    const b = await bodyOf(request, 1 << 10);
    let o = null;
    try { o = JSON.parse(new TextDecoder().decode(b)); } catch (e) { o = null; }
    const B = o && boardOf(o.board), build = o && String(o.build || '').split(/\s/)[0];
    if (!B || !BUILD.test(build)) return reply(400, { ok: false, why: 'body' }, cors);
    if (now < B.from || now >= B.ends) return reply(409, { ok: false, why: 'closed' }, cors);
    if (!signKey) { const r = await (await ask('key')).json(); signKey = r.key; live.builds = r.builds; }
    await askSite(now, env, ask, false);
    if (standing(live.builds, build, now) !== 'live') await askSite(now, env, ask, true);
    // (one never seen gets its stamp: most likely it's newer than the copy of build.txt we were given. The finish asks again.)
    if (standing(live.builds, build, now) === 'old') return reply(200, { ok: true, old: true }, cors);
    const s = `${o.board}.${now}.${build}.${random().slice(0, 16)}`;
    return reply(200, { ok: true, stamp: s + '.' + (await mac(signKey, 'stamp ' + s)) }, cors);
  }

  // Everything else is a signed-in player's own: their session is asked of their account.
  const m = TOKEN.exec((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim());
  if (!m) return reply(401, { ok: false, why: 'session' }, cors);
  const body = await bodyOf(request, path === '/finish' ? LEAD.body : 1 << 10);
  if (!body) return reply(413, { ok: false, why: 'big' }, cors);
  const key = await sha(m[2]), account = () => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('google:' + m[1])).fetch('https://account/who', { method: 'POST', headers: { 'x-key': key } });
  const who = await account();
  if (who.status !== 200) return pass(who);
  if (path === '/finish') await askSite(now, env, ask, true);
  const r = await ask(path.slice(1), body, { 'x-sub': m[1] });
  // (joined just as another device of theirs deleted the account: then nothing of them may stay here. handleAccount has the other half)
  if (path === '/join' && r.status === 200) { const still = await account(); if (still.status === 401) { await ask('leave', {}, { 'x-sub': m[1] }); return pass(still); } }
  if (r.status === 200 && path !== '/me') seen.clear();
  return pass(r);
}

/** Boards, for anyone: the best `top` of each, how many are on it, and the asker's own place (`me`: their pid). */
async function read(url, now, ask, cors) {
  const ids = [...new Set((url.searchParams.get('b') || '').split(','))].slice(0, LEAD.boards), pid = url.searchParams.get('me') || '';
  const top = Math.max(1, Math.min(LEAD.top, Math.floor(+url.searchParams.get('top')) || LEAD.top)), fresh = url.searchParams.get('fresh') === '1';
  for (const id of ids) {
    const B = boardOf(id);
    if (!B || now < B.from || now >= B.ends + LEAD.keep) return reply(400, { ok: false, why: 'board' }, cors);
  }
  const stale = ids.filter((id) => { const s = seen.get(id); return !s || now - s.at > (fresh ? 5e3 : LEAD.cache); });
  if (stale.length) {
    const r = await (await ask('read', { boards: stale })).json();
    if (seen.size > 200) seen.clear();
    for (const id of stale) seen.set(id, { at: now, data: r.boards[id] });
  }
  const boards = {}, far = [];
  for (const id of ids) {
    const d = seen.get(id).data, at = pid ? d.top.findIndex((x) => x.p === pid) : -1;
    boards[id] = { n: d.n, top: d.top.slice(0, top).map(({ p, ...x }) => x) };
    if (at >= 0) boards[id].me = { place: at + 1, t: d.top[at].t, c: d.top[at].c };
    else if (HEX32.test(pid)) far.push(id);
  }
  // (their own row isn't among the best 100: asked for, unless every row there is has been looked through)
  const deep = far.filter((id) => seen.get(id).data.n > LEAD.top || seen.get(id).data.aside);
  if (deep.length) { const r = await (await ask('place', { pid, boards: deep })).json(); for (const id of deep) if (r.places[id]) boards[id].me = r.places[id]; }
  return reply(200, { ok: true, now, boards }, cors, 'private, max-age=60');
}

/* ------------------------------------------------------------------ the object */

/** A recording's bytes → { run: { board, stamp, build, end, parts }, keep } or { why }: whole, one game's, its orders the player's own, in order, and none that don't count. `keep`: what everyone may watch of it, written anew, to be kept; `parts`: as text, '' when it was played in one go. */
export async function readRun(bytes) {
  let o;
  try {
    const raw = await capped(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip')), LEAD.open);
    if (!raw) return { why: 'big' };
    const n = new Uint32Array(256);
    for (const c of raw) n[c]++;
    if (n[91] + n[123] > LEAD.lists || n[58] > LEAD.names || n[44] > LEAD.items) return { why: 'big' }; // (its [ and {, its : and its commas, counted before anything is made of them)
    o = JSON.parse(new TextDecoder().decode(raw));
  } catch (e) { return { why: 'body' }; }
  const int = Number.isInteger, tick = (t) => int(t) && t >= 0 && t <= o.end;
  if (!o || typeof o !== 'object' || o.v !== 1 || typeof o.board !== 'string' || typeof o.stamp !== 'string' || !int(o.end) || o.end < 1 || !/^[a-z]{1,12}$/.test(o.scars)) return { why: 'body' };
  if (!Array.isArray(o.orders) || !Array.isArray(o.hashes) || o.orders.length > LEAD.orders || o.hashes.length > LEAD.hashes) return { why: 'body' };
  let last = 0;
  for (const e of o.orders) {
    if (!Array.isArray(e) || e.length !== 4 || !tick(e[0]) || e[0] < last || e[1] !== 0 || typeof e[2] !== 'string' || !/^~?[A-Za-z0-9]{1,32}$/.test(e[2]) || !Array.isArray(e[3])) return { why: 'body' };
    if (NOT_ALLOWED.test(e[2])) return { why: 'counts' };
    if (e[2] === WORDS || !plain(e[3])) return { why: 'body' };
    last = e[0];
  }
  const parts = o.parts === undefined ? [] : o.parts;
  if (!Array.isArray(parts) || parts.length > LEAD.parts) return { why: 'body' };
  last = 0;
  let had = 0;
  for (const q of parts) {
    if (!Array.isArray(q) || q.length !== 3 || !int(q[0]) || q[0] < had || q[0] > o.orders.length || !tick(q[1]) || q[1] < last || typeof q[2] !== 'string' || !BUILD.test(q[2])) return { why: 'body' };
    had = q[0]; last = q[1];
  }
  last = -1;
  for (const h of o.hashes) { if (!Array.isArray(h) || h.length !== 2 || !tick(h[0]) || h[0] <= last || !int(h[1])) return { why: 'body' }; last = h[0]; }
  // (a game with nobody giving orders, or without the fingerprints on the way, isn't one that was played)
  if (!o.orders.length || o.hashes.length < Math.floor(o.end / 1800) - 1) return { why: 'body' };
  const { v, board, stamp, build, scars, end, orders, hashes } = o, keep = JSON.stringify({ v, board, build, scars, end, orders, hashes, ...(parts.some((q) => q[2] !== build) ? { mixed: 1 } : {}) });
  if (keep.length > LEAD.open) return { why: 'big' }; // (written anew it can be longer: 1e20 is 21 characters. What is kept is what the check has to open)
  return { run: { board, stamp, build, end, parts: parts.length ? JSON.stringify(parts) : '' }, keep }; // (not the orders themselves: they'd stay in memory as long as this does)
}
const packed = async (text) => new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());

export class Leaders {
  constructor(state) {
    this.state = state;
    this.sql = state.storage.sql;
    this.today = { day: 0, n: new Map() }; // how often each person joined and sent today (in memory: not kept, so gone when the object rests)
    this.line = new Map(); // who has a recording waiting to be opened, or open now → done with it
    this.init();
  }

  init() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS members (who TEXT PRIMARY KEY, name TEXT, fold TEXT UNIQUE, pid TEXT UNIQUE, at INTEGER NOT NULL, used INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0)');
    // state: 0 not checked yet, 1 checked, 2 set aside, 3 waits for the check (2 and 3: off the board)
    this.sql.exec('CREATE TABLE IF NOT EXISTS entries (board TEXT NOT NULL, who TEXT NOT NULL, t INTEGER NOT NULL, at INTEGER NOT NULL, rid TEXT NOT NULL UNIQUE, state INTEGER NOT NULL, build TEXT, PRIMARY KEY (board, who))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS entries_t ON entries (board, t, at)');
    // (a board as it's read: how many are on it, how many off it (`aside`), its best rows; one row to read, not hundreds)
    this.sql.exec('CREATE TABLE IF NOT EXISTS boards (board TEXT PRIMARY KEY, n INTEGER NOT NULL, aside INTEGER NOT NULL, top TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS runs (rid TEXT PRIMARY KEY, b BLOB NOT NULL, parts TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS used (nonce TEXT PRIMARY KEY, until INTEGER NOT NULL)');
    // k: 'time:<lot>', 'name:<lot>': how many were taken from it today; 'caught:<lot>': somebody of it had a time set aside that is gone
    this.sql.exec('CREATE TABLE IF NOT EXISTS counts (k TEXT NOT NULL, day INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (k, day))');
  }

  all(q, ...a) { return this.sql.exec(q, ...a).toArray(); }
  one(q, ...a) { return this.all(q, ...a)[0]; }

  /** The object's own key (stamps, scrambled account numbers), made the first time it's needed. */
  key() {
    if (!this._key) {
      const r = this.one("SELECT v FROM meta WHERE k = 'key'");
      this._key = r ? r.v : random() + random();
      if (!r) this.sql.exec("INSERT INTO meta (k, v) VALUES ('key', ?)", this._key);
    }
    return this._key;
  }

  /** One more of `k`, a person's, today: false past `limit`. */
  often(k, limit, now) {
    const day = Math.floor(now / DAY), T = this.today;
    if (T.day !== day) { T.day = day; T.n.clear(); }
    const n = T.n.get(k) || 0;
    if (n < limit) T.n.set(k, n + 1);
    return n < limit;
  }
  /** One more 'time' or 'name' taken today, from this player's lot: '' or, past the lot's limit or everyone's, why not. */
  count(what, who, now) {
    const day = Math.floor(now / DAY), L = this.all('SELECT k, n FROM counts WHERE day = ?', day).filter((x) => x.k.startsWith(what + ':')), k = what + ':' + lotOf(who), mine = L.find((x) => x.k === k);
    if (mine && mine.n >= LEAD[what].lot) return 'often';
    if (L.reduce((n, x) => n + x.n, 0) >= LEAD[what].all) return 'full';
    this.tally(k, day);
    return '';
  }
  tally(k, day) { this.sql.exec('INSERT INTO counts (k, day, n) VALUES (?, ?, 1) ON CONFLICT (k, day) DO UPDATE SET n = n + 1', k, day); }
  /** The mark of a time set aside goes with that time: for the rest of the day, whoever is in this player's lot has their best times wait for the check. */
  caught(who, now) { this.tally('caught:' + lotOf(who), Math.floor(now / DAY)); }

  /**
   * A recording opened and packed anew (readRun) → { run, bytes } or { why }. One at a time, whoever sends them: a file of a few
   * kilobytes may open to 6 MB and take several times that while it's read, and the object has 128 MB. One a person, so that nobody
   * holds up the rest; and past LEAD.line of them, `busy`: the page sends its time again later.
   */
  async open(bytes, who) {
    if (this.line.has(who) || this.line.size >= LEAD.line) return { why: 'busy' };
    const before = [...this.line.values()].pop();
    let done;
    this.line.set(who, new Promise((ok) => { done = ok; }));
    try {
      await before;
      const { run, keep, why } = await readRun(bytes);
      return run ? { run, bytes: await packed(keep) } : { why };
    } finally { this.line.delete(who); done(); }
  }

  /** The versions the site has served, by when each was last put up: [[build, since]] (`b`: the one it serves now). */
  builds(b, now) {
    const r = this.one("SELECT v FROM meta WHERE k = 'builds'"), L = r ? JSON.parse(r.v) : [];
    if (b && !(L.length && L[L.length - 1][0] === b)) { const k = L.findIndex((x) => x[0] === b); if (k >= 0) L.splice(k, 1); L.push([b, now]); L.splice(0, L.length - LEAD.builds); this.sql.exec("INSERT INTO meta (k, v) VALUES ('builds', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", JSON.stringify(L)); }
    return L;
  }

  async fetch(request) {
    const op = new URL(request.url).pathname.slice(1), now = Date.now();
    if (op === 'finish') return this.finish(new Uint8Array(await request.arrayBuffer()), await this.who(request), now);
    let o;
    try { o = JSON.parse((await request.text()) || '{}') || {}; } catch (e) { return no(400, 'body'); }
    if (op === 'key') return reply(200, { key: this.key(), builds: this.builds() });
    if (op === 'build') return reply(200, { builds: this.builds(BUILD.test(o.build) ? o.build : '', now) });
    if (op === 'read') return reply(200, { boards: Object.fromEntries(o.boards.map((id) => [id, this.board(id, now)])) });
    if (op === 'place') return reply(200, { places: this.places(o.pid, o.boards) });
    if (op === 'run') return this.run(o.rid, now);
    if (op === 'me') return this.me(await this.who(request));
    if (op === 'join') return this.join(await this.who(request), o.name, now);
    if (op === 'leave') return this.leave(await this.who(request), now);
    if (op === 'admin') return this.admin(o, now);
    return no(404, 'path');
  }

  /** The asker (handleLeaders has checked their session): a scrambled form of their account's number, all that's kept of it. */
  async who(request) { return mac(this.key(), 'who ' + (request.headers.get('x-sub') || '')); }

  /** The nightly sweep, set whenever there is something to sweep. */
  async wake(now) { if ((await this.state.storage.getAlarm()) == null) await this.state.storage.setAlarm(sweepAt(now)); }

  board(id, now) {
    const b = this.one('SELECT n, aside, top FROM boards WHERE board = ?', id), over = now >= boardOf(id).closes;
    return { n: b ? b.n : 0, aside: b ? b.aside : 0, top: b ? JSON.parse(b.top).map((x) => (over ? x : { ...x, r: '' })) : [] };
  }

  /** A board changed: `n` more on it, `aside` more off it (set aside, or waiting); and, unless it happened below the rows shown (`low`), its best rows anew. */
  changed(id, n, aside, low) {
    const b = this.one('SELECT n, aside, top FROM boards WHERE board = ?', id) || { n: 0, aside: 0, top: '[]' };
    const top = low ? b.top : JSON.stringify(this.all('SELECT m.name AS name, m.pid AS p, e.t AS t, e.state AS c, COALESCE(r.rid, \'\') AS r FROM entries e JOIN members m ON m.who = e.who LEFT JOIN runs r ON r.rid = e.rid WHERE e.board = ? AND e.state < 2 ORDER BY e.t, e.at LIMIT ?', id, LEAD.top));
    this.sql.exec('INSERT INTO boards (board, n, aside, top) VALUES (?, ?, ?, ?) ON CONFLICT (board) DO UPDATE SET n = excluded.n, aside = excluded.aside, top = excluded.top', id, Math.max(0, b.n + n), Math.max(0, b.aside + aside), top);
  }

  /** Where an entry stands on its board, from 1; `all`: with those that wait for the check, too (which recordings are kept goes by that). */
  placeOf(e, all) { return 1 + this.one(`SELECT COUNT(*) AS n FROM entries WHERE board = ? AND ${all ? 'state != 2' : 'state < 2'} AND (t < ? OR (t = ? AND at < ?))`, e.board, e.t, e.t, e.at).n; }

  /** A player's entries, looked up board by board (there are a few dozen at most; `entries` has no index by player, which would cost a row a time). */
  mine(who) { return this.all('SELECT e.board AS board, e.rid AS rid, e.t AS t, e.at AS at, e.state AS state FROM boards b CROSS JOIN entries e ON e.board = b.board AND e.who = ?', who); }

  /**
   * Recordings are kept of a board's ten best alone. One that waited for the check and is past them can't be checked any more: it
   * goes on the board, like the others down there. → how many did. (Before `changed`, which writes down whose can be watched.)
   */
  trim(board) {
    let freed = 0;
    for (const x of this.all('SELECT rid, who, state FROM entries WHERE board = ? AND state != 2 ORDER BY t, at LIMIT 5 OFFSET ?', board, LEAD.recs)) {
      this.sql.exec('DELETE FROM runs WHERE rid = ?', x.rid);
      if (x.state === 3) { this.sql.exec('UPDATE entries SET state = 0 WHERE rid = ?', x.rid); this.caught(x.who, Date.now()); freed++; }
    }
    return freed;
  }
  /** Entry `e` to another state, and its board with it. */
  move(e, state) {
    this.sql.exec('UPDATE entries SET state = ? WHERE rid = ?', state, e.rid);
    const off = +(state >= 2) - +(e.state >= 2) - this.trim(e.board);
    this.changed(e.board, -off, off);
  }

  places(pid, boards) {
    const m = this.one('SELECT who FROM members WHERE pid = ?', String(pid)), out = {};
    for (const id of m ? boards : []) {
      const e = this.one('SELECT board, t, at, state FROM entries WHERE board = ? AND who = ?', id, m.who);
      if (e) out[id] = e.state === 2 ? { aside: 1, t: e.t } : e.state === 3 ? { waits: 1, t: e.t } : { place: this.placeOf(e), t: e.t, c: e.state };
    }
    return out;
  }

  /** The member, if they are one (or were, and are kept off). */
  member(who) { return this.one('SELECT name, pid, used, off FROM members WHERE who = ?', who); }
  /** They join, or send a win: noted, at most hourly. (Looking at a board isn't.) */
  here(m, who, now) { if (now - m.used > HOUR) this.sql.exec('UPDATE members SET used = ? WHERE who = ?', now, who); }

  me(who) {
    const m = this.member(who);
    return reply(200, m && !m.off ? { ok: true, on: true, name: m.name, pid: m.pid } : { ok: true, on: false, ...(m ? { off: true } : {}) });
  }

  async join(who, name, now) {
    const { name: s, fold, why } = boardName(name);
    if (why) return no(400, why);
    const mine = await mac(this.key(), 'pid ' + who), m = this.member(who);
    if (m && m.off) return no(403, 'off-board');
    if (m && m.name === s) return reply(200, { ok: true, name: s, pid: m.pid });
    if (!this.often('join ' + who, LEAD.joins, now)) return no(429, 'often');
    const other = this.one('SELECT who FROM members WHERE fold = ?', fold); // (names that look alike are the same name: names.js)
    if (other && other.who !== who) return no(409, 'taken');
    const full = this.count('name', who, now);
    if (full) return no(full === 'often' ? 429 : 503, full);
    const pid = m ? m.pid : mine;
    if (m) {
      this.here(m, who, now);
      this.sql.exec('UPDATE members SET name = ?, fold = ? WHERE who = ?', s, fold, who);
      for (const e of this.mine(who)) if (e.state < 2) this.changed(e.board, 0, 0);
    }
    else this.sql.exec('INSERT INTO members (who, name, fold, pid, at, used) VALUES (?, ?, ?, ?, ?, ?)', who, s, fold, pid, now, now);
    await this.wake(now);
    return reply(200, { ok: true, name: s, pid });
  }

  /** One time deleted, with its recording. */
  drop(rid) {
    const e = this.one('SELECT board, state FROM entries WHERE rid = ?', rid);
    if (!e) return;
    this.sql.exec('DELETE FROM runs WHERE rid = ?', rid);
    this.sql.exec('DELETE FROM entries WHERE rid = ?', rid);
    this.changed(e.board, e.state >= 2 ? 0 : -1, e.state >= 2 ? -1 : 0);
  }

  /** Off every board: the name, the times, the recordings. (Someone the owner keeps off stays known by the scrambled number alone.) */
  leave(who, now) {
    const mine = this.mine(who), m = this.member(who);
    // (leaving isn't a way around the check: whoever comes back today, from this lot of players, has their best times wait for it)
    if (now && mine.some((e) => e.state >= 2)) this.caught(who, now);
    for (const e of mine) this.drop(e.rid);
    this.sql.exec('DELETE FROM members WHERE who = ? AND off = 0', who);
    return reply(200, { ok: true, ...(m && m.off ? { kept: true } : {}) });
  }

  async finish(bytes, who, now) {
    let m = this.member(who);
    if (!m || m.off) return no(403, m ? 'off-board' : 'join');
    if (!this.often('finish ' + who, LEAD.finishes, now)) return no(429, 'often');
    const { run, bytes: kept, why } = await this.open(bytes, who);
    if (!run) return no(why === 'busy' ? 503 : why === 'big' ? 413 : 400, why);
    // The stamp: ours, this board's and this version's, not used before.
    const [board, ms, build, nonce, sig] = run.stamp.split('.'), B = boardOf(board), began = +ms;
    if (!B || !nonce || sig !== (await mac(this.key(), `stamp ${board}.${ms}.${build}.${nonce}`)) || board !== run.board || build !== run.build) return no(400, 'stamp');
    // (one win, one name for its recording, so the same win sent again is known without keeping whose it was. Nothing is waited
    // for between here and the entry being written, but the alarm: another request may be let in at any other wait.)
    const rid = await mac(this.key(), 'run ' + nonce);
    m = this.member(who);
    if (!m || m.off) return no(403, m ? 'off-board' : 'join'); // (left meanwhile)
    const was = this.one('SELECT until FROM used WHERE nonce = ?', nonce);
    const mine = this.mine(who), old = mine.find((e) => e.board === board);
    const says = (e, better, place) => reply(200, { ok: true, better, board, ...(e.state === 2 ? { aside: 1 } : e.state === 3 ? { waits: 1 } : { place: place || this.placeOf(e) }), t: e.t, n: this.one('SELECT n FROM boards WHERE board = ?', board).n });
    if (was) return old && (old.rid === rid || (old.state !== 2 && old.t <= run.end)) ? says(old, false) : no(409, 'used'); // (the same win sent again: its answer was lost on the way)
    if (now > B.closes) return no(409, 'closed');
    const as = standing(this.builds(), build, began);
    if (as !== 'live') return as === '' && now - began < LEAD.unsure ? no(503, 'version') : no(409, 'old'); // (never seen yet: perhaps the site's word of it is late, so the page sends it again in a while)
    const secs = run.end / LEAD.tick, real = (now - began) / 1000;
    if (secs < LEAD.least || secs > LEAD.most) return no(400, 'time');
    if (secs > (real + Math.min(LEAD.slack, secs / 4)) * LEAD.rate) return no(400, 'clock');
    const full = this.count('time', who, now);
    if (full) return no(full === 'often' ? 429 : 503, full);
    this.sql.exec('INSERT INTO used (nonce, until) VALUES (?, ?)', nonce, B.closes);
    this.here(m, who, now);
    await this.wake(now);
    if (old && old.state !== 2 && old.t <= run.end) return says(old, false);
    const e = { board, t: run.end, at: now, rid, state: 0 }, best = this.placeOf(e, true) <= LEAD.recs; // (its recording is kept, so it can be checked)
    if (best && (mine.some((x) => x.state >= 2) || this.one('SELECT n FROM counts WHERE k = ? AND day = ?', 'caught:' + lotOf(who), Math.floor(now / DAY)))) e.state = 3;
    if (old) this.sql.exec('DELETE FROM runs WHERE rid = ?', old.rid);
    this.sql.exec('INSERT INTO entries (board, who, t, at, rid, state, build) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (board, who) DO UPDATE SET t = excluded.t, at = excluded.at, rid = excluded.rid, state = excluded.state, build = excluded.build', board, who, e.t, now, e.rid, e.state, build);
    if (old && old.state === 2 && !e.state) this.caught(who, now); // (a slow time isn't a way around the check either: it takes the one set aside, and its mark, off the board)
    if (best) this.sql.exec('INSERT INTO runs (rid, b, parts) VALUES (?, ?, ?)', e.rid, kept, run.parts);
    const place = this.placeOf(e), on = (x) => +(!!x && x.state < 2), off = (x) => +(!!x && x.state >= 2), freed = best ? this.trim(board) : 0;
    // (a better time leaves a worse place, perhaps one of those shown: only a first time can be sure to be below them)
    this.changed(board, on(e) - on(old) + freed, off(e) - off(old) - freed, !old && place > LEAD.top);
    return says(e, true, place);
  }

  /** A recording, for anyone, once its board is over. */
  run(rid, now) {
    const e = this.one('SELECT board, state FROM entries WHERE rid = ?', String(rid));
    if (!e || e.state >= 2 || now < boardOf(e.board).closes) return no(404, 'none');
    return this.bytes(rid);
  }
  bytes(rid) {
    const r = this.one('SELECT b FROM runs WHERE rid = ?', String(rid));
    return r ? new Response(new Uint8Array(r.b), { headers: { 'content-type': 'application/octet-stream' } }) : no(404, 'none');
  }

  /**
   * The owner's and the check's (POST /leaders/admin). op:
   *   list { board, n, names }  a board as it stands, set aside too: [{ place, rid, t, state, build, run }], and each one's
   *                       name and when it came (at) if `names` (a script on GitHub never asks: privacy.html)
   *   todo { n }          what to check: { rows: [{ board, place, rid, t, build, run, parts }] }: of each board, any among the
   *                       best n that hasn't been (run: 0, its recording isn't kept any more: it was past the best ten once), and
   *                       those that wait for the check (place 0)
   *   run { rid }         that recording
   *   checked { rid } · aside { rid } (its recording deleted: not one of the best any more) · back { rid } (on the board
   *                       again, as checked; its game can't be watched)
   *   remove { rid }      this one time deleted      off { rid }  that person's name and times deleted, and kept off
   *   offs                who is kept off, a number each, and since when      on { n }  number n may join again
   */
  admin(o, now) {
    const row = (id, where, n) => this.all(`SELECT e.rid AS rid, m.name AS name, e.t AS t, e.state AS state, e.build AS build, e.at AS at, r.rid IS NOT NULL AS run, r.parts AS parts FROM entries e JOIN members m ON m.who = e.who LEFT JOIN runs r ON r.rid = e.rid WHERE e.board = ? AND ${where} ORDER BY e.state >= 2, e.t, e.at LIMIT ?`, id, n)
      .map((x, i) => ({ board: id, place: x.state >= 2 ? 0 : i + 1, ...x }));
    if (o.op === 'list') return boardOf(o.board) ? reply(200, { ok: true, rows: row(o.board, '1', Math.min(1000, +o.n || LEAD.top)).map(({ name, at, parts, ...x }) => (o.names ? { ...x, name, at } : x)) }) : no(400, 'board');
    if (o.op === 'todo') { // (the orders and the time, and what it takes to play them again, are all the check gets)
      const ids = this.all('SELECT board FROM boards').map((x) => x.board), n = Math.max(1, Math.min(LEAD.recs, +o.n || 3));
      const rows = ids.flatMap((id) => row(id, 'e.state < 2', n).filter((x) => x.state === 0)).concat(ids.flatMap((id) => row(id, 'e.state = 3', LEAD.recs)));
      return reply(200, { ok: true, rows: rows.map(({ board, place, rid, t, build, run, parts }) => ({ board, place, rid, t, build, run, ...(parts ? { parts: JSON.parse(parts) } : {}) })) });
    }
    if (o.op === 'offs') return reply(200, { ok: true, rows: this.all('SELECT rowid AS n, used FROM members WHERE off = 1') }); // (a number of the list's own: the scrambled one never leaves here)
    if (o.op === 'on') return this.one('SELECT off FROM members WHERE rowid = ? AND off = 1', +o.n || 0) ? (this.sql.exec('DELETE FROM members WHERE rowid = ? AND off = 1', +o.n), reply(200, { ok: true })) : no(404, 'none');
    const e = this.one('SELECT who, rid, board, state FROM entries WHERE rid = ?', String(o.rid));
    if (!e) return no(404, 'none');
    if (o.op === 'run') return this.bytes(e.rid);
    if (o.op === 'checked' || o.op === 'back') this.move(e, 1); // (back among the best, it could leave one more than ten recordings: trim)
    else if (o.op === 'aside') { this.sql.exec('DELETE FROM runs WHERE rid = ?', e.rid); this.move(e, 2); }
    else if (o.op === 'remove') this.drop(e.rid);
    else if (o.op === 'off') { this.leave(e.who); this.sql.exec('INSERT INTO members (who, at, used, off) VALUES (?, ?, ?, 1)', e.who, now, now); }
    else return no(400, 'op');
    return reply(200, { ok: true });
  }

  /** Once a day: boards past their time, used stamps, yesterday's counts, people not here for 400 days. Set again while anything is left. */
  async alarm() {
    const now = Date.now();
    for (const { board } of this.all('SELECT board FROM boards')) {
      const B = boardOf(board);
      if (B && now < B.ends + LEAD.keep) continue;
      this.sql.exec('DELETE FROM runs WHERE rid IN (SELECT rid FROM entries WHERE board = ?)', board);
      this.sql.exec('DELETE FROM entries WHERE board = ?', board);
      this.sql.exec('DELETE FROM boards WHERE board = ?', board);
    }
    this.sql.exec('DELETE FROM used WHERE until < ?', now);
    this.sql.exec('DELETE FROM counts WHERE day < ?', Math.floor(now / DAY));
    this.sql.exec('DELETE FROM members WHERE off = 1 AND used < ?', now - LEAD.keptOff);
    for (const { who } of this.all('SELECT who FROM members WHERE off = 0 AND used < ?', now - LEAD.idle)) this.leave(who);
    if (this.one('SELECT who FROM members LIMIT 1') || this.one('SELECT rid FROM entries LIMIT 1') || this.one('SELECT nonce FROM used LIMIT 1') || this.one('SELECT k FROM counts LIMIT 1')) await this.state.storage.setAlarm(sweepAt(now));
  }
}

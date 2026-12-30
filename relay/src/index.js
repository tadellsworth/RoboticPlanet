/*
 * Terrafall relay: a Cloudflare Worker that passes multiplayer messages between the players of a game.
 *
 * Each game is a room with a short code (ABCDE). A room is one Durable Object: one place, one copy, so every
 * message in it gets a number (seq) in a single order and goes to every player in that order (the sender too).
 * That shared order is all the game needs from the relay (see js/lockstep.js): the game itself runs on every
 * player's device. The room also seats the players (up to four), keeps the lobby (names, the host's settings),
 * and keeps a log of the game's messages, so a device whose connection drops picks up where it left off.
 *
 * A device connects with a WebSocket to  /room/<CODE>?id=<device id>&name=<name>&v=<game version>[&create=1][&since=<seq>][&fresh=1][&open=1][&dev=<token>]
 *   create  start a new room with this code (refused if it's in use)
 *   since   reconnecting: send me the log after this message
 *   fresh   reconnecting with nothing (a reloaded page): skip the log, I'll ask for the game
 *   place, rid  the place this device had in a game being resumed from the host's restore point, and that game's id
 *           (shown in the lobby's seats, so the host seats it there again; in a game under way, it takes that place if
 *           the host's start left it open)
 *   open    from the list of open games: only while the room is public and has a place left
 *   dev     a token this device makes for this one room (js/online.js), so a player the host removed can't walk back in, and
 *           a second Join from the same device takes over the seat its first one has (sameDevice)
 *
 * From the relay:  hello {seat, code, host, started, seq, caps}   lobby {seats, host, settings, pub, shut}   error {why}
 *                  note {why} (a word to one player)
 *                  start {settings, players (null: a computer's colony)}   and every game message, with seq and by
 *                  (the sender's seat).
 * To the relay:    in the lobby: name, icon {ic, card, key, fk}, friend {seat}, leave, ping, prefs {ready, color} and chat, and from the host settings, start,
 *                  public {on, code} and kick {seat};
 *                  in a game: the lockstep's messages (js/lockstep.js), each only when a page that plays straight could say it
 *                  just then, and stamped with who really sent it: play.js decides, and has the list. And a cursor, ping
 *                  or chat line (cur, mark, chat), which goes to the others unnumbered and isn't logged (to: [players]
 *                  narrows it to those players: a team's chat).
 *
 *                  (fk: their Friends ticket, shown to nobody; friend: a request to be friends, answered by friend {seat, ok, why}: friends.js)
 *
 * caps (in hello) lists what this relay does beyond the first version: 'chat' (lobby chat, and chat, pings and cursors
 * unnumbered and routed by `to`), 'prefs' (each seat's ready and colour, in the lobby's seats), 'resume' (a game resumed
 * from the host's restore point: the start's `open` places, kept for their people to take once the game is under way,
 * and in a game the lobby's `players`, the seat playing each place), 'kick' (the host can remove a player), 'icon' (the medal beside a
 * player's name, `ic` in the lobby's seats: medals.js), 'card' (the record on a
 * player's card, sent with the icon and shown in the lobby's seats: cardOf in medals.js), 'friend' (Add friend) and 'open' (the
 * host can make the game public, and there's a list of those: below). A game that finds no
 * caps is on an older relay: it hides lobby chat and Ready, and its chat in a game goes as a numbered message instead.
 *
 * Public games. A room is private (only people with its code) until its host says otherwise, and that is the start every
 * time: `public` {on} switches it, up to the start. A public room tells the Board (board.js, one object for everyone) what
 * the list of open games shows of it, whenever that changes, and that it's off the list as soon as it fills, starts,
 * empties or turns private (listing, tellBoard). How many it's for is the host's settings.places. A Contingency campaign
 * (settings.cg) and a resumed game (settings.resume) are never public. In a public lobby someone whose connection drops
 * keeps their seat AWAY_MS, no longer, so strangers who close the page don't fill it. Pages reach the Board at /online.
 * While a game is public its code is there for all to see. So anyone new counts as from the list then, open=1 or not: one
 * address has at most MAX_SEATS_PER_IP seats in it and waits in only so many public games at once (board.js; `busy` with
 * `seats`). And once it's private again nobody new gets in by the code (`private`; the lobby says `shut`) until the host
 * says so (public {on: false, code: true}) or makes it public again. Those who are in stay, and come back by their id, the last
 * few whose seat went while their line was down too (lost: ids their pages made up for this one room, forgotten with it, and
 * at the start).
 *
 * Ready is a yes to the game as it stands. When the host's settings change it (rulesOf: anything but the words that sum it up
 * and what follows from who is here), or it's someone else's game now, nobody's is on any more.
 *
 * Remove and the word filter. The host's `kick` empties a seat and shuts its device out of this room, by its address (the
 * second time only if someone else here shares it, and never the host's own: a household) and its token; the room forgets
 * both with everything else. Names and chat go through a modest word filter (words.js), settings with markup or absurd
 * numbers in them are refused (sane), and a room that has ever been public takes no campaign's or resumed game's settings: what a stranger
 * sends ends up on every player's page. An address is a place (addr.js): of an IPv6 one, its /64.
 *
 * It also takes players' feedback: POST /feedback (see feedback.js), keeps cloud saves: /save (see saves.js), and keeps
 * signed-in players' settings, progress and saves with their Google account: /account (see accounts.js, google.js). And it
 * keeps the leaderboards of the Daily and the Weekly Planet, for signed-in players who ask to be on them: /leaders (see
 * leaders.js). A page that doesn't know them never asks; without the binding LEADERS, or with BOARDS_OFF set
 * (wrangler.toml), that path isn't there at all.
 *
 * Sleeping rooms. A room takes its sockets with the WebSocket Hibernation API (ctx.acceptWebSocket), so Cloudflare can
 * put a quiet room to sleep (out of memory, its sockets still open, not billed) and wake it for the next message. What a
 * room must remember is therefore kept where a sleep can't wipe it: each socket's seat in the socket itself
 * (serializeAttachment), and the room (code, seats, lobby, the start, play.js's few numbers) in the object's storage, written
 * only when it has changed: the start at once, small changes gathered (saveSoon, SOON_MS), and in a game once every
 * SEQ_SAVE_MS, message count and all. A timer runs while anything of it isn't stored, and an object doesn't sleep while one
 * does, so a room never sleeps with old numbers (a restart can still lose the last minute's: play.js). Only the game's message log lives in
 * memory alone: a room only sleeps when nobody has sent anything for a while, and one that wakes without it numbers on
 * from SEQ_SKIP higher, so nobody takes an old number for a new message. The game's keepalive (every 4 s, js/net.js
 * netPingText) is the bare AUTO_PING in a lobby, answered by the runtime without waking the room, so a lobby sleeps;
 * in a game it carries a field ({"t":"ping","g":1}; older games send {"t":"ping","at":…}), which the room answers
 * itself, so a game stays awake and keeps its log; one that has stood paused for two minutes with everyone connected
 * has nothing left to catch up on, and there the pages send the bare one, so it sleeps. A room nobody is
 * connected to is wiped ROOM_EMPTY_MS later (an alarm), as the old in-memory room vanished when it was let go.
 * A stored room always has an alarm (plan), so a restart nobody comes back from leaves nothing behind: it is wiped within
 * QUIET_MS + ROOM_EMPTY_MS (a lobby) or QUIET_GAME_MS + ROOM_EMPTY_MS (a game). The same alarm lets go of sockets that
 * have gone quiet, by when the runtime last answered their ping. The addresses and device codes of the people in a room are
 * for who may come in: they go from storage when the game starts.
 *
 * A restart (a deploy) in a game cuts every line and loses the log, and what one player had heard and another hadn't can't
 * be sent again from here. The pages send their latest turns again, which mostly does it; if not, the room compares what each
 * says it had last (since), and whoever differs from the first player starts again from that player's game, as a reloaded page
 * does (mend).
 *
 * Limits per address (CF-Connecting-IP), to keep one script from using up the free plan's day: new room connections and
 * room creations a minute (Cloudflare's Rate Limiting bindings in wrangler.toml, checked here before the room is woken),
 * open sockets from one address in a room, and per socket a message and byte budget well above real play (the game sends
 * about 10 messages a second), and a small one in a lobby (inTurn); pages' sockets to the Board a minute and at once. Feedback, sign-in and the save and account calls have per-minute limits too. Over a
 * limit: a new connection gets the error 'busy' (a reconnect in a game is refused with 429 and simply tries again; the same,
 * with `day` and 503, when the free day is used up and Cloudflare won't run the rooms), a
 * socket that floods is closed (1008), and an HTTP call gets 429 { ok: false, why: 'often' }.
 */

const MAX_SEATS = 4;
const MAX_SLOTS = 8;         // places in a game: up to four colonies, then (co-op) the people sharing one
const MAX_MSG = 1 << 20;     // bytes a message: bigger ones are dropped. (The game cuts anything over 200,000 characters,
                             // a whole game, into pieces: js/net.js NET_PIECE; a piece's JSON escaping can nearly double it.)
const MAX_LOG = 48 << 20;    // bytes of log kept (the oldest pieces of whole games go first)
const CODE = /^[A-Z2-9]{4,8}$/;
const CAPS = ['chat', 'prefs', 'resume', 'kick', 'icon', 'card']; // (and 'open', with a Board)
const CHAT_MAX = 200;        // characters in a chat line
const CHAT_RATE = [6, 5000]; // chat lines a seat may send in that many ms
const SETTINGS_MAX = 64 << 10; // characters of the host's settings (real ones are well under 1 KB; more is ignored)

// Sleeping rooms (see the top of this file).
const ROOM_EMPTY_MS = 5 * 60e3; // a room nobody is connected to is wiped this long after the last one left
const SEQ_SAVE_MS = 60e3;    // in a game, the message count is stored at most this often (one storage write)
const SEQ_SKIP = 1e6;        // a room that wakes without its log numbers on from this much past the stored count
const AWAY_MS = 30e3;        // in a public lobby, how long the seat of someone whose connection dropped is kept
const STILL_MS = 8e3;        // ...and how long it may stand still then before whoever has missed something is given the whole game
const BACK_MS = 20e3;        // after a restart, how long a game waits for its players before it looks who has missed something
const QUIET_MS = 4 * 60e3;   // in a lobby, a socket not heard from for this long is dead (a page there pings every few seconds)
const QUIET_GAME_MS = 10 * 60e3; // ...and in a game (a hidden page from before this never pings there: it's cut, and is back by itself)
const SOON_MS = [5e3, 20e3, 60e3]; // small changes are stored at most this often: the first 20 of a room, the next 40, the rest
const JUST_MS = 15e3;        // someone who goes this soon after coming into a public lobby, without a word, never really came
const TWICE_MS = 10e3;       // the same device joining again within this long: a double click, not a second person
const TELL_BURST = 8, TELL_MS = [10e3, 60e3]; // a room's words to the Board: that many at once, then one every so often (less once it has said 40)
const BANNED_MAX = 64;       // addresses and tokens a room keeps out
const LOST_MAX = 8;          // people whose seat went with their line, who may come back though the code is shut
const AUTO_PING = '{"t":"ping"}', AUTO_PONG = '{"t":"pong"}'; // answered without waking the room (a ping with no time)

// Limits per address and per socket. The per-minute ones for a whole address are Rate Limiting bindings, set in
// wrangler.toml (limit and period live there; the names here are the bindings):
//   RL_CONNECT   20 room connections a minute (a dropped player retries at most every 4 s: 15 a minute)
//   RL_CREATE     6 new rooms a minute (the game picks another code when one is taken)
//   RL_OPEN       8 joins of public games a minute (so one script can't fill every game with ghosts): checked here for a page
//                 that says open=1, and in the room for one that doesn't
//   RL_ONLINE    20 pages a minute (each page holds one socket to the Board; a refused one tries again later)
//   RL_FEEDBACK   3 feedback reports a minute (feedback.js's Gate then allows 5 an hour, 20 a day)
//   RL_SIGNIN    10 sign-ins a minute
//   RL_API      120 cloud save and account calls a minute (syncs, saves, loads)
//   RL_LEADERS   60 leaderboard calls a minute (a page asks a few times an hour)
// Without the bindings (the unit tests) nothing is limited here; the room's own limits below always apply.
const MAX_SEATS_PER_IP = 2;   // seats in a public game one address may take (but the host's own; a private one's code lets in more)
const MAX_SOCKETS_PER_IP = 6; // open sockets from one address in one room (four seats, plus ones still closing)
const MSG_RATE = 40;         // messages a second a socket may keep up (the game sends about 10, plus cursors and pings)
const MSG_BURST = 1200;      // ...and in a burst (a reconnect sends what it kept meanwhile at once)
const BYTE_RATE = 1 << 20;   // bytes a second a socket may keep up
const BYTE_BURST = 64 << 20; // ...and in a burst (a whole big game, in pieces)
const LOBBY_RATE = 2, LOBBY_BURST = 30; // in a lobby: messages a second, and at once. What's over waits (the latest of each kind)
const LOBBY_OVER = 200;      // ...and a socket that far over is closed
const SPARK_MAX = 400;       // characters in a cursor or a ping

import { handleFeedback, Gate } from './feedback.js';
import { handleSaves, Saves } from './saves.js';
import { handleAccount, Accounts, TOKEN, sha } from './accounts.js';
import { FREE, OWNED, cardOf } from './medals.js';
import { Board } from './board.js';
import { Play } from './play.js';
import { handleLeaders, Leaders } from './leaders.js';
import { handleFriends, Friends, askFriends, tellBoard } from './friends.js';
import { cleanText, badName } from './words.js';
import { place as placeIn } from './addr.js';
export { Gate, Saves, Accounts, Board, Leaders, Friends };

/** Is this address within the binding's limit? (No binding, or the limiter failing: yes.) */
async function allowed(limiter, key) {
  if (!limiter) return true;
  try { return (await limiter.limit({ key })).success !== false; } catch (e) { return true; }
}

const TOO_OFTEN = () => new Response(JSON.stringify({ ok: false, why: 'often' }), {
  status: 429, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'retry-after': '60' },
});

/**
 * A room connection turned away here: over the limit, or (day) the free day is used up. A new one hears 'busy', a word
 * every page knows, and `day` for those that have better ones; a reconnect in a game is refused and tries again by itself.
 */
function busy(url, day) {
  if (url.searchParams.has('since')) return day ? LATER() : new Response('Too many connections: try again in a minute', { status: 429, headers: { 'retry-after': '60' } });
  const [client, ws] = Object.values(new WebSocketPair());
  ws.accept();
  send(ws, { t: 'error', why: 'busy', ...(day ? { day: true } : {}) });
  ws.close(1000, 'busy');
  return new Response(null, { status: 101, webSocket: client });
}

const LATER = () => new Response('The multiplayer server is not answering: try again later', { status: 503, headers: { 'retry-after': '60' } });
/**
 * An object didn't answer: is the free plan's day used up? (Cloudflare then fails every call to one until 00:00 UTC, with
 * an error that speaks of the free tier.) Anything else, a room restarted by a deploy say, is over in a moment: 503, and
 * the page tries again by itself.
 */
function dayOver(e) { return /free (tier|plan)|daily/i.test(String((e && e.message) || e)); }

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ip = placeIn(request);
    const counted = request.method !== 'OPTIONS'; // (a browser's CORS preflight isn't a call)
    // Player feedback from the game's form (see feedback.js).
    if (url.pathname === '/feedback') {
      if (counted && !(await allowed(env.RL_FEEDBACK, ip))) return TOO_OFTEN();
      return handleFeedback(request, env);
    }
    // Cloud saves: a game moved between devices by a code (see saves.js).
    if (url.pathname === '/save' || url.pathname.startsWith('/save/')) {
      if (counted && !(await allowed(env.RL_API, ip))) return TOO_OFTEN();
      return handleSaves(request, env);
    }
    // Sign in with Google: a player's settings, progress and saves on every device (see accounts.js).
    if (url.pathname === '/account' || url.pathname.startsWith('/account/')) {
      const signin = url.pathname.replace(/\/+$/, '') === '/account/signin';
      if (counted && !(await allowed(signin ? env.RL_SIGNIN : env.RL_API, ip))) return TOO_OFTEN();
      return handleAccount(request, env);
    }
    // Leaderboards: the Daily and the Weekly Planet's best times (see leaders.js). (An object that doesn't answer, the free
    // day used up say: 503, and the page goes on without them.)
    if (env.LEADERS && !env.BOARDS_OFF && (url.pathname === '/leaders' || url.pathname.startsWith('/leaders/'))) {
      if (counted && !(await allowed(env.RL_LEADERS, ip))) return TOO_OFTEN();
      try { return await handleLeaders(request, env); } catch (e) { return LATER(); }
    }
    // Friends (see friends.js).
    if (env.FRIENDS && !env.FRIENDS_OFF && (url.pathname === '/friends' || url.pathname.startsWith('/friends/'))) {
      if (counted && !(await allowed(env.RL_FRIENDS, ip))) return TOO_OFTEN();
      try { return await handleFriends(request, env); } catch (e) { return LATER(); }
    }
    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response('Terrafall relay: ok', { headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*' } });
    }
    // Every open page's line to the Board: how many are online, and the public games (see board.js).
    if (url.pathname === '/online' && env.BOARD) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      if (!(await allowed(env.RL_ONLINE, ip))) return TOO_OFTEN();
      try { return await env.BOARD.get(env.BOARD.idFromName('board')).fetch(request); } catch (e) { return LATER(); }
    }
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]+)$/);
    if (!m || !CODE.test(m[1].toUpperCase())) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    // (checked here, before the room is woken: a refused connection costs the room nothing)
    if (!(await allowed(env.RL_CONNECT, ip))) return busy(url);
    if (url.searchParams.get('create') === '1' && !(await allowed(env.RL_CREATE, ip))) return busy(url);
    if (url.searchParams.get('open') === '1' && !(await allowed(env.RL_OPEN, ip))) return busy(url);
    try { return await env.ROOMS.get(env.ROOMS.idFromName(m[1].toUpperCase())).fetch(request); } catch (e) { return dayOver(e) ? busy(url, true) : LATER(); }
  },
};

/** What a socket carries through a room's sleep: its seat (-1: refused, closing), device id and address. */
function tag(ws) { try { return ws.deserializeAttachment() || null; } catch (e) { return null; } }

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.blank();
    this.budget = new WeakMap(); // socket → its message and byte budget (forgotten in a sleep: a fresh budget then)
    this.stored = false;         // is anything of this room in storage?
    this.savedAt = 0;            // when it was last stored,
    this.savedSeq = -1;          // ...with how many messages
    this.alarmAt = 0;            // when its alarm is due (0: none set)
    try { if (typeof WebSocketRequestResponsePair === 'function') ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(AUTO_PING, AUTO_PONG)); } catch (e) { /* not on this runtime */ }
    this.ready = ctx.blockConcurrencyWhile ? ctx.blockConcurrencyWhile(() => this.load()) : this.load();
  }

  blank() {
    this.code = '';
    this.seats = [];        // seat → { id, name, ws, on, ... } (null: an empty seat)
    this.started = false;
    this.empty = 0;         // since when nobody has been connected (0: someone is)
    this.players = [];      // once started: the seats playing, in player order
    this.settings = null;   // the host's settings
    this.startMsg = null;
    this.seq = 0;
    this.log = [];          // [seq, text] of the game's messages (memory only)
    this.logBytes = 0;
    this.open = new Map();  // a resumed game: place → { name, rid }, kept for the person who played it (see start's `open`)
    this.pub = false;       // public: on the list of open games (until the start)
    this.pubAt = 0;         // since when
    this.wasPub = false;    // has it been public at any time?
    this.pubBy = -1;        // which host made it so (their seat's n)
    this.banned = [];       // the addresses and tokens of the people the host removed
    this.door = false;      // private again after being public: may new people come in by the code? (the host's say)
    this.lost = [];         // the ids of people whose seat went while their line was down: they had a place here, so they may come back
    this.led = null;        // whose game it was when everyone was last told (their seat's n)
    this.said = -1;         // the host as everyone last heard it
    this.play = null;       // a game under way: what each player may say (play.js)
    this.back = null;       // ...after a restart: who has come back, and with which message as their last (mend)
    this.base = 0;          // the number the log starts after
    this.least = 0;         // before that, at least this many messages had gone (after a sleep)
    this.past = null;       // after a restart, { base, had }: of the messages up to base, the game as it stands has those up to had
    this.told = 'null';     // what the Board last heard of this room (JSON; '?': not sure)
    if (this.tell) clearTimeout(this.tell.timer);
    this.tell = { n: TELL_BURST, at: 0, timer: 0, tries: 0, sent: 0 };
    clearTimeout(this.saveT);
    this.saveT = 0;         // a change waiting to be stored,
    this.saveDue = 0;       // ...and when it will be
    this.small = 0;         // how many small changes have been
  }

  /** Waking up (or new): the room from storage, and its seats' sockets from their tags. */
  async load() {
    const saved = await this.ctx.storage.get('room');
    if (!saved) return;
    const live = this.ctx.getWebSockets().filter((w) => { const a = tag(w); return a && a.seat >= 0 && !a.old; });
    this.stored = true;
    this.code = saved.code || '';
    this.started = !!saved.started;
    this.players = saved.players || [];
    this.settings = saved.settings ?? null;
    this.startMsg = saved.startMsg || null;
    this.open = new Map(saved.open || []);
    this.pub = !!saved.pub; this.pubAt = saved.pubAt || 0; this.wasPub = !!saved.wasPub; this.pubBy = saved.pubBy ?? -1; this.banned = saved.banned || []; this.lost = saved.lost || [];
    this.door = !!saved.door; this.led = saved.led ?? null;
    if (this.pub || saved.listed) this.told = '?';
    this.seats = (saved.seats || []).map((s) => (s ? { ...s, ws: null, on: false, chat: [] } : null));
    if (this.started) this.play = this.rules(saved.play || null, false, !live.length);
    // (the log went with the sleep: number on well past anything sent since the count was stored)
    this.least = saved.seq || 0;
    this.past = saved.past || null;
    this.seq = this.base = (saved.seq || 0) + (this.started ? SEQ_SKIP : 0);
    for (const w of live) {
      const a = tag(w), S = this.seats[a.seat];
      if (S && S.id === a.id) { S.ws = w; S.on = true; }
    }
    // (a seat whose person dropped out while the room slept, or by the restart itself: away from now, and that is stored,
    // or every waking would start their time again and a public game would wait for them for good)
    if (!this.started && this.seats.some((s) => s && !s.ws && !s.away)) {
      for (const s of this.seats) if (s && !s.ws && !s.away) s.away = Date.now();
      this.save();
    }
    // (nobody connected, and nobody seen to leave: a restart, as every deploy is, cuts everyone's line at once. They have
    // ROOM_EMPTY_MS from now, however long ago the room last stored anything, as in a quiet lobby or a paused game.)
    if (this.started && !this.play.cg && !live.length) this.back = { at: Date.now(), since: new Map() };
    this.empty = saved.empty || 0;
    this.alarmAt = (await this.ctx.storage.getAlarm()) || 0;
    this.checkEmpty();
    this.plan();
  }

  /** The rules of the game under way (play.js), from what was stored of them, or new. */
  rules(kept, fresh, restart) {
    const st = this.settings || {}, places = this.players.map((k, p) => (k >= 0 ? true : this.open.has(p) ? false : null));
    const G = fresh ? new Play(places, { open: this.wasPub, resume: st.resume ? { me: Number.isInteger(st.resume.me) ? st.resume.me : this.players.indexOf(this.host()) } : null }) : Play.from(kept, places, this.wasPub, restart);
    G.cg = !!st.cg;
    G.here = (p) => { const S = this.seats[this.players[p]]; return !!S && !!S.ws; };
    return G;
  }

  /** Keep the room in storage (anything but the log and the sockets), now. */
  save() {
    clearTimeout(this.saveT);
    this.saveT = 0;
    this.stored = true;
    this.savedAt = Date.now();
    this.savedSeq = this.seq;
    const seats = this.seats.map((s) => (s ? { id: s.id, name: s.name, v: s.v, ready: !!s.ready, color: s.color, ic: s.ic || '', ...(s.card ? { card: s.card } : {}), ...(s.fk ? { fk: s.fk } : {}), place: s.place, rid: s.rid, ip: s.ip, dev: s.dev, away: s.away || 0, n: s.n } : null));
    try {
      const p = this.ctx.storage.put('room', { code: this.code, started: this.started, players: this.players, settings: this.settings, startMsg: this.startMsg, open: [...this.open], seq: this.seq, seats, pub: this.pub, pubAt: this.pubAt, wasPub: this.wasPub, pubBy: this.pubBy, door: this.door, led: this.led, banned: this.banned, lost: this.lost.length ? this.lost : undefined, empty: this.empty, listed: this.told !== 'null', past: this.past || undefined, play: this.play && !this.play.cg ? this.play.keep() : null, at: Date.now() });
      if (p && p.catch) p.catch(() => {}); // storage refused: the room still works while it's awake
    } catch (e) { /* the same */ }
  }

  /**
   * ...soon: the first time at once, and changes that follow on each other's heels together, at most every SOON_MS (rarer
   * the more there have been), so nobody can use up the free plan's day of writes by pressing Ready. A room doesn't sleep
   * while a timer runs, so only a restart in those seconds can lose one.
   */
  saveSoon() { this.saveIn(this.savedAt + SOON_MS[this.small < 20 ? 0 : this.small < 60 ? 1 : 2] - Date.now(), true); }

  /**
   * ...this long from now, or with a change that is to be stored sooner. So while anything isn't stored a timer runs, and a room
   * never sleeps with old turn numbers: the turns after a pause, say, which a stranger could make up otherwise (play.js SLACK).
   */
  saveIn(wait, small) {
    const due = Date.now() + Math.max(0, wait), go = () => { if (small) this.small++; this.save(); };
    if (this.saveT && this.saveDue <= due) return;
    clearTimeout(this.saveT);
    this.saveT = 0;
    if (wait <= 0) { go(); return; }
    this.saveDue = due;
    this.saveT = setTimeout(go, wait);
    if (this.saveT.unref) this.saveT.unref(); // (Node, in the tests)
  }

  /** Is anyone connected? If not, the room is wiped ROOM_EMPTY_MS after the last one went (unless someone's back by then). */
  checkEmpty() {
    if (this.seats.some((s) => s && s.ws)) { this.empty = 0; return; }
    if (!this.stored || this.empty) return;
    this.empty = Date.now();
    this.save();
    this.plan();
  }

  /** When a socket was last heard from: its last message (to the minute: heard), or the last ping the runtime answered for us. */
  lastHeard(ws) {
    let at = (tag(ws) || {}).at || 0;
    try { at = Math.max(at, +this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0); } catch (e) { /* stand-in */ }
    return at;
  }
  heard(ws, a) { const now = Date.now(); if (now - (a.at || 0) > 60e3) { try { ws.serializeAttachment({ ...a, at: now }); } catch (e) { /* stand-in */ } } }
  quietMs() { return this.started ? QUIET_GAME_MS : QUIET_MS; }

  /** Sockets gone quiet are let go: a closed laptop, a phone out of range, whose line never said goodbye. */
  letQuiet() {
    const now = Date.now();
    for (const s of this.seats) if (s && s.ws && now - this.lastHeard(s.ws) > this.quietMs()) { const w = s.ws; try { w.close(1001, 'quiet'); } catch (e) { /* closed */ } this.bye(w); }
  }

  /**
   * A room that is stored always has an alarm set, or a restart in which nobody comes back would leave it, with its players'
   * names and addresses, for good. It's for whatever comes first: an empty room's end, someone away long enough (awayDue), or
   * the first moment a socket could have been quiet too long. That last one is put off only when it rings, so a room costs one
   * alarm (a request and a row) every QUIET_MS while people wait in it, and six an hour in a game.
   */
  plan() {
    if (!this.stored) return;
    const now = Date.now(), on = this.seats.filter((s) => s && s.ws);
    const t = !on.length ? (this.empty || now) + ROOM_EMPTY_MS : Math.max(now + 1000, Math.min(this.awayDue(now), Math.max(now + 30e3, Math.min(...on.map((s) => this.lastHeard(s.ws))) + this.quietMs())));
    if (this.alarmAt && this.alarmAt <= t && this.alarmAt > now - 60e3) return;
    this.alarmAt = Math.max(now + 1000, t);
    try { const p = this.ctx.storage.setAlarm(this.alarmAt); if (p && p.catch) p.catch(() => { this.alarmAt = 0; }); } catch (e) { this.alarmAt = 0; }
  }

  async alarm() {
    await this.ready;
    this.alarmAt = 0;
    this.letQuiet();
    if (this.seats.some((s) => s && s.ws)) {
      if (!this.started) { const freed = this.freeAway(); if (freed) this.saveSoon(); if (freed || this.host() !== this.said) this.presence(); }
      this.plan();
      return;
    }
    // (an alarm set for something else, or the last one has only just gone: not yet)
    if (this.empty && Date.now() < this.empty + ROOM_EMPTY_MS - 1000) { this.plan(); return; }
    if (this.told !== 'null') { this.pub = false; await this.tellBoard(); } // (it was told when the last one left; this is in case it never heard)
    await this.ctx.storage.deleteAll();
    if (this.ctx.storage.deleteAlarm) await this.ctx.storage.deleteAlarm();
    this.blank();
    this.stored = false;
    this.alarmAt = 0;
  }

  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    // (from the Board: the Worker passes on nothing but /room/CODE)
    if (url.pathname === '/listing') return this.stillThere();
    if (url.pathname === '/off') return this.offList();
    const q = url.searchParams;
    this.code = this.code || url.pathname.split('/').pop().toUpperCase();
    const ip = placeIn(request);
    const dev = (q.get('dev') || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
    const id = (q.get('id') || '').slice(0, 40), name = clean(q.get('name')) || 'Player', v = (q.get('v') || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
    // (asked before anything else is looked at, as other messages come in while we wait)
    const enough = id && this.stranger(id, dev, ip) ? await this.enough(ip, q.get('open') === '1') : false;
    const pair = new WebSocketPair();
    const [client, ws] = Object.values(pair);
    this.ctx.acceptWebSocket(ws);
    const fail = (why, more) => {
      try { ws.serializeAttachment({ seat: -1, ip }); } catch (e) { /* stand-in */ }
      send(ws, { t: 'error', why, ...more }); try { ws.close(1000, why); } catch (e) { /* closed */ }
      return new Response(null, { status: 101, webSocket: client });
    };
    if (!id) return fail('bad');
    let seat = this.seats.findIndex((s) => s && s.id === id);
    const again = seat < 0 && q.get('create') !== '1' && !this.shutOut(ip, dev) ? this.sameDevice(dev) : -1;
    if (again >= 0) seat = again;
    // (one address's open sockets in this room, but the one this device is replacing)
    const mine = this.ctx.getWebSockets().filter((w) => { const a = tag(w); return w !== ws && a && a.ip === ip && !(seat >= 0 && a.seat === seat && !a.old); }).length;
    if (mine >= MAX_SOCKETS_PER_IP) return fail('busy');
    const empty = !this.seats.some((s) => s);
    if (q.get('create') === '1' && seat < 0 && !empty) return fail('taken');
    if (q.get('create') !== '1' && empty) return fail('none');
    if (empty) { this.pub = false; this.wasPub = false; this.door = false; this.banned = []; this.lost = []; this.led = null; } // (made again by its code: a new room, private as every one)
    if (seat < 0 && this.shutOut(ip, dev)) return fail('removed');
    if (seat < 0 && this.freeAway()) { this.saveSoon(); this.presence(); }
    if (seat < 0 && !this.started) {
      // Someone new. While a game is public its code is on the list for all to see, so whoever comes counts as from the list,
      // whatever their page says; and once it's private again only those already in it know the code by right (and those whose
      // seat went as their line dropped: lost), until the host lets others in by it (public {on: false, code: true}) or makes
      // it public again.
      if (this.pub) {
        if (!this.listing()) return fail('full');
        if (enough) return fail('busy', { seats: true });
        if (ip !== this.hostIp() && this.seats.filter((s) => s && s.ip === ip).length >= MAX_SEATS_PER_IP) return fail('busy', { seats: true });
      } else if (q.get('open') === '1' || (this.wasPub && !this.door && !this.lost.includes(id))) return fail('private');
    }
    const place = /^\d$/.test(q.get('place') || '') ? +q.get('place') : -1, rid = String(q.get('rid') || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
    let into = -1;
    if (seat < 0 && this.started) {
      // A resumed game's open place: its own person (the place and game they had), or one by the name that played it.
      const mine = this.open.get(place);
      if (mine && rid && mine.rid === rid) into = place;
      else for (const [k, o] of this.open) if (into < 0 && o.name && o.name === (clean(q.get('name')) || '')) into = k;
      if (into < 0) return fail('started');
    }
    let changed = false;
    if (seat < 0) {
      seat = this.seats.findIndex((s) => !s);
      if (seat < 0) seat = this.seats.length;
      if (seat >= MAX_SEATS) return fail('full');
      this.seats[seat] = { id, name, v, ws: null, on: false, ready: false, color: -1, chat: [], place: place >= 0 && rid ? place : -1, rid, ip, dev, came: Date.now(), n: 1 + Math.max(-1, ...this.seats.map((s, k) => (s ? s.n ?? k : -1))) };
      if (into >= 0) {
        this.open.delete(into);
        this.players[into] = seat;
        this.startMsg.players[into] = { seat, name };
        if (this.play) this.play.P[into].play = true; // (the computer's until they're back in: play.js)
      }
      changed = true;
      this.lost = this.lost.filter((x) => x !== id);
      if (empty) this.led = this.seats[seat].n;
    }
    const S = this.seats[seat];
    if (again >= 0) { S.id = id; S.ready = false; changed = true; }
    const old = S.ws;
    S.ws = ws; S.on = true; // (before the old line is closed: its going is nobody's leaving)
    if (old && old !== ws) {
      try { old.serializeAttachment({ ...tag(old), old: true }); } catch (e) { /* stand-in */ }
      try { old.close(1000, 'replaced'); } catch (e) { /* gone already */ }
    }
    try { ws.serializeAttachment({ seat, id, ip, at: Date.now() }); } catch (e) { /* stand-in */ }
    if (!this.started || this.open.size) S.ip = ip; // (a game under way has no more use for it: start)
    if (this.empty) { this.empty = 0; changed = true; }
    if (S.away) { S.away = 0; changed = true; } // (stored, or after a restart they'd be taken for gone all that time)
    if (!this.started && name && S.name !== name) { S.name = name; changed = true; }
    if (v && S.v !== v) { S.v = v; changed = true; }
    if (!this.stored || into >= 0) this.save(); else if (changed) this.saveSoon();
    this.plan();
    send(ws, { t: 'hello', seat, code: this.code, host: this.host(), started: this.started, seq: this.seq, caps: [...CAPS, ...(this.env && this.env.BOARD ? ['open'] : []), ...(this.env && this.env.FRIENDS && !this.env.FRIENDS_OFF ? ['friend'] : [])] });
    if (this.started) {
      // Back in a game: the start, then (unless it has nothing to catch up from) the log since its last message.
      send(ws, this.startMsg);
      if (q.get('fresh') !== '1') { const since = +q.get('since') || 0; for (const [s, text] of this.log) if (s > since) ws.send(text); }
    }
    this.presence();
    if (this.started) this.play.came(this.players.indexOf(seat), Date.now(), q.get('fresh') === '1' && !+q.get('since') ? this.seq : 0);
    if (this.started && !this.play.cg && this.players.includes(seat)) {
      const p = this.players.indexOf(seat), since = +q.get('since') || 0;
      if (q.get('fresh') === '1') { if (this.back) this.back.since.delete(p); } // (nothing to compare: it asks for the game itself)
      else if (this.back) { this.back.since.set(p, since); this.mend(); } else if ((this.missed(since) || this.play.P[p].anew) && this.play.mayAgain(p)) this.restart(this.play.again([p]));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * After a restart in a game (a deploy cuts every line at once, and the log is gone): once everyone still playing is back, or
   * the rest have had their time, is the game still the same for all of them? A message one had and another didn't can't be sent
   * again by the room. Mostly it was a turn, and the pages send their latest again when the game stands still (js/lockstep.js
   * mpAgain): whoever is well past the turns of that moment has had them all. If the game goes on standing still instead, or
   * without some, or is paused (nobody sends any turns then), whoever stood elsewhere in the stream than the first player is to
   * start again from that player's game, as a reloaded page does: play.js mend.
   */
  mend() {
    const B = this.back, G = this.play, now = Date.now();
    if (now - B.at <= BACK_MS && G.live().some((p) => !B.since.has(p))) return;
    const first = G.live().find((p) => B.since.has(p));
    if (first === undefined) return; // (nobody still playing is back)
    const top = B.since.get(first);
    for (const p of B.since.keys()) if (G.past(p)) B.since.set(p, top);
    if (!B.ready) B.ready = now;
    const still = now - Math.max(B.ready, G.moved, G.run) > STILL_MS, on = G.live().some((p) => G.past(p, 40));
    if (!G.paused && !still && !on && [...B.since.values()].some((s) => s !== top)) return;
    this.back = null; this.past = { base: this.base, had: top };
    this.restart(G.mend(B.since).say);
  }
  restart(say) { for (const m of say) this.pass({ ...m, by: this.players[m.p] }); this.saveSoon(); }

  /** Back in a game with message `since` as their last: has something gone by meanwhile that the log hasn't got (any more)? */
  missed(since) {
    if (this.past && since < this.past.base ? since !== this.past.had : since < this.base && since < this.least) return true;
    return this.log.length > 0 && this.log[0][0] > Math.max(since, this.base) + 1;
  }

  /** Did the host remove this address or device? */
  shutOut(ip, dev) { return this.banned.includes('ip:' + ip) || (!!dev && this.banned.includes('dev:' + dev)); }
  hostIp() { const H = this.seats[this.host()]; return (H && H.ip) || ''; }

  /**
   * (a lobby) The seat this same device has here already, under another id: a page loaded again, or Join pressed twice. Its
   * first line has gone, or is about to (it came only seconds ago; the host's seat is never taken from under them). -1: none.
   */
  sameDevice(dev) {
    if (!dev || this.started) return -1;
    const h = this.host();
    return this.seats.findIndex((s, k) => s && s.dev === dev && (!s.ws || (k !== h && Date.now() - (s.came || 0) < TWICE_MS)));
  }

  /** Is this someone new, coming into a public lobby with a place left, and not from the host's own house? */
  stranger(id, dev, ip) {
    return this.pub && !this.started && !this.seats.some((s) => s && s.id === id) && !this.shutOut(ip, dev) && this.sameDevice(dev) < 0 && ip !== this.hostIp() && !!this.listing();
  }

  /**
   * Has this address enough seats in public games already: too many joins a minute (counted here for a page that didn't say
   * it comes from the list), or it sits waiting in several other games (the Board knows: one request a join)?
   */
  async enough(ip, counted) {
    if (!counted && !(await allowed(this.env && this.env.RL_OPEN, ip))) return true;
    if (!this.env || !this.env.BOARD) return false;
    try {
      const a = await (await this.env.BOARD.get(this.env.BOARD.idFromName('board')).fetch('http://board/seat', { method: 'POST', body: JSON.stringify({ code: this.code, ip }) })).json();
      return a.ok === false;
    } catch (e) { return false; }
  }

  // The Hibernation API's handlers (the room may have just woken up: the constructor has loaded it by now).
  webSocketMessage(ws, data) {
    const a = tag(ws);
    if (!a || a.seat < 0 || a.old) return;
    this.heard(ws, a);
    if (!this.spend(ws, typeof data === 'string' ? data.length : data.byteLength || 0)) {
      try { ws.close(1008, 'too many messages'); } catch (e) { /* closed */ }
      this.bye(ws);
      return;
    }
    this.onMessage(a.seat, ws, data);
  }

  webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 || !code ? 1000 : code, 'bye'); } catch (e) { /* closed already */ }
    this.bye(ws);
  }

  webSocketError(ws) { this.bye(ws); }

  /** A socket's gone: its seat is offline (if it was still that seat's socket). */
  bye(ws) {
    const a = tag(ws), S = a && a.seat >= 0 ? this.seats[a.seat] : null;
    if (S && S.ws === ws) {
      S.ws = null; S.on = false; S.later = null;
      if (this.play) this.play.gone(this.players.indexOf(a.seat));
      if (!this.started) {
        // (in and out again without a word: nobody was ever there, and the place is free at once)
        if (this.pub && S.came && !S.said && Date.now() - S.came < JUST_MS && a.seat !== this.host()) this.seats[a.seat] = null;
        else S.away = Date.now();
        this.saveSoon();
      }
      this.presence();
    }
    this.checkEmpty();
    this.plan();
  }

  /**
   * (a lobby) When the first to have dropped out has been gone AWAY_MS (an empty room has its own time: checkEmpty): a
   * public one then frees their seat, and in any the host's part passes on. By when they left, not from now: a lobby that
   * keeps waking up would put it off for ever.
   */
  awayDue(now) {
    if (this.started) return Infinity;
    return Math.min(Infinity, ...this.seats.map((s) => (s && !s.ws && s.away && (this.pub || now - s.away < AWAY_MS) ? s.away + AWAY_MS : Infinity)));
  }

  /**
   * (a public lobby) Seats whose people have been gone too long are free again. True: some were. (Not when nobody is here at
   * all: that room has its own time, checkEmpty, and its host may be back any moment.)
   */
  freeAway() {
    if (!this.pub || this.started || !this.seats.some((s) => s && s.on)) return false;
    const now = Date.now(), gone = this.seats.filter((s) => s && !s.on && s.away && now - s.away >= AWAY_MS);
    if (!gone.length) return false;
    this.seats = this.seats.map((s) => (gone.includes(s) ? null : s));
    this.lost = [...this.lost, ...gone.map((s) => s.id)].slice(-LOST_MAX);
    return true;
  }

  /* ---- a public game: what the list of open games shows of it, and telling the Board (board.js) ---- */

  /** What the list shows, or null: private, started, full, nobody here, or not a game that can be public. */
  listing() {
    const st = this.settings, H = this.seats[this.host()];
    if (!this.pub || this.started || !H || !st || !publicOK(st) || !this.seats.some((s) => s && s.on)) return null;
    const places = Number.isInteger(st.places) ? Math.min(MAX_SEATS, Math.max(2, st.places)) : MAX_SEATS, taken = this.seats.filter(Boolean).length;
    return taken >= places ? null : { code: this.code, host: H.name, ...(H.ic ? { ic: H.ic } : {}), v: H.v, at: this.pubAt, taken, places, ...card(st) };
  }

  /** For the Board: what the list shows, and the addresses of the people waiting here, which count while the game is public. */
  word() {
    const game = this.listing(), waits = this.pub && !this.started && publicOK(this.settings) && this.seats.some((s) => s && s.on), ip = this.hostIp();
    return waits ? { game, full: !game, who: [...new Set(this.seats.filter((s) => s && s.ip && s.ip !== ip).map((s) => s.ip))].sort() } : null;
  }

  /**
   * Tell the Board what's changed, if anything has (called whenever anyone here is told: presence). A lobby can only say
   * so much: a host flicking the switch is heard again a little later, as it stands then.
   */
  tellBoard() {
    if (!this.env || !this.env.BOARD) return null;
    const word = this.word(), key = JSON.stringify(word), T = this.tell, now = Date.now(), gap = TELL_MS[T.sent < 40 ? 0 : 1];
    if (key === this.told) return null;
    T.n = Math.min(TELL_BURST, T.n + (now - T.at) / gap); T.at = now;
    if (T.n < 1 && !this.started) {
      if (!T.timer) { T.timer = setTimeout(() => { T.timer = 0; this.tellBoard(); }, gap); if (T.timer.unref) T.timer.unref(); }
      return null;
    }
    T.n--; T.sent++;
    const was = this.told === 'null';
    this.told = key;
    if (was !== (key === 'null')) this.saveSoon(); // (on the list or off it: remembered through a sleep)
    const body = JSON.stringify({ code: this.code, game: word && word.game, ...(word && word.full ? { full: true } : {}), ...(word ? { who: word.who } : {}), ip: this.hostIp() });
    const p = (this.telling = (this.telling || Promise.resolve()).then(async () => {
      try {
        const a = await (await this.env.BOARD.get(this.env.BOARD.idFromName('board')).fetch('http://board/room', { method: 'POST', body })).json();
        T.tries = 0;
        if (!a.ok && word) this.offList(a.why); // (no room on the list)
      } catch (e) {
        this.told = '?';
        if (++T.tries < 4) setTimeout(() => this.tellBoard(), 2000 * T.tries); // (and the Board checks for itself now and then)
      }
    }));
    if (this.ctx.waitUntil) this.ctx.waitUntil(p);
    return p;
  }

  /** The Board has no place for this game (any more): it's private again, and the host hears why. */
  offList(why) {
    if (this.pub) {
      this.told = 'null'; this.pub = false; this.saveSoon();
      this.presence();
      const h = this.seats[this.host()];
      if (h && h.ws) send(h.ws, { t: 'note', why: why || 'many' }); // (after the lobby, which redraws the line the page says it on)
    }
    return new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } });
  }

  /** The Board, checking: is this game still waiting? (Sockets gone quiet are let go first: a closed laptop.) */
  stillThere() {
    if (this.pub && !this.started) this.letQuiet();
    const word = this.word();
    this.told = JSON.stringify(word);
    return new Response(JSON.stringify(word || { game: null }), { headers: { 'content-type': 'application/json' } });
  }

  /** Take a message's cost from the socket's budget (refilled over time); false when it's spent. */
  spend(ws, bytes) {
    const now = Date.now();
    let b = this.budget.get(ws);
    if (!b) { b = { m: MSG_BURST, b: BYTE_BURST, at: now }; this.budget.set(ws, b); }
    const dt = (now - b.at) / 1000;
    b.at = now;
    b.m = Math.min(MSG_BURST, b.m + dt * MSG_RATE) - 1;
    b.b = Math.min(BYTE_BURST, b.b + dt * BYTE_RATE) - bytes;
    return b.m >= 0 && b.b >= 0;
  }

  /**
   * (a lobby) May this socket's message count now? What people do in a lobby is a few clicks, and each goes to everyone and
   * into storage, so it has a small budget of its own. One that's over waits: the latest of its kind is taken a moment
   * later (a host dragging through maps), and a socket that goes on and on is closed.
   */
  inTurn(ws, S, msg) {
    const now = Date.now(), b = this.budget.get(ws);
    b.l = Math.min(LOBBY_BURST, (b.l ?? LOBBY_BURST) + ((now - (b.lat || now)) / 1000) * LOBBY_RATE); b.lat = now;
    if (b.l >= LOBBY_BURST / 2) b.over = 0;
    if (b.l >= 1) { b.l--; return true; }
    b.over = (b.over || 0) + 1;
    if (b.over > LOBBY_OVER) { try { ws.close(1008, 'too many messages'); } catch (e) { /* closed */ } this.bye(ws); return false; }
    if (['name', 'icon', 'prefs', 'settings', 'public'].includes(msg.t)) {
      S.later = { ...S.later, [msg.t]: msg.t === 'prefs' && S.later && S.later.prefs ? { ...S.later.prefs, ...msg } : msg };
      if (!S.laterT) { S.laterT = setTimeout(() => { S.laterT = 0; this.takeLater(ws, S); }, 1000); if (S.laterT.unref) S.laterT.unref(); }
    }
    return false;
  }
  takeLater(ws, S) {
    const k = this.seats.indexOf(S), L = S.later;
    S.later = null;
    if (L && k >= 0 && S.ws === ws) for (const t of ['name', 'icon', 'prefs', 'settings', 'public']) if (L[t]) this.onMessage(k, ws, JSON.stringify(L[t]));
  }

  /** The medal beside a player's name. */
  wear(S, ic) { if (S.ic === ic) return; S.ic = ic; this.saveSoon(); this.presence(); }
  /** Was medal `ic` given to the account whose session token this is? (A few tries a seat.) */
  async owned(ic, key, S) {
    const m = TOKEN.exec(String(key || ''));
    if (!m || !this.env.ACCOUNTS || (S.asked = (S.asked || 0) + 1) > 12) return false;
    try {
      const r = await this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('google:' + m[1])).fetch('https://account/medals', { method: 'POST', headers: { 'x-key': await sha(m[2]) } });
      return r.status === 200 && (await r.json()).medals.includes(ic);
    } catch (e) { return false; }
  }

  /** (a lobby) S asks to be friends with whoever has that seat: Friends takes it from there, by the tickets the two brought. */
  async friend(ws, S, seat) {
    const T = Number.isInteger(seat) ? this.seats[seat] : null, tell = (o) => { if (S.ws === ws) send(ws, { t: 'friend', seat, ...o }); };
    if (!T || T === S || !this.env.FRIENDS || this.env.FRIENDS_OFF) return;
    if (!S.fk) { tell({ ok: false, why: 'off' }); return; }
    if (!T.fk) { tell({ ok: false, why: 'none' }); return; }
    if ((S.pals = (S.pals || 0) + 1) > 12) { tell({ ok: false, why: 'often' }); return; }
    try {
      const { body: { tell: news, ...o } } = await askFriends(this.env, 'seat', { a: S.fk, b: T.fk, say: T.name });
      tell(o);
      await tellBoard(this.env, news);
    } catch (e) { tell({ ok: false, why: 'later' }); }
  }

  /** Nobody's Ready for a game that isn't the one they said it to: the map or the rules have changed, or whose game it is. */
  unready(who) { this.seats.forEach((s, k) => { if (s && (!who || who(k))) s.ready = false; }); }

  /**
   * The host (it sets the game up, starts it and can remove people): of the seats connected, the one taken longest ago (`n`),
   * so a stranger who takes the seat of a host who left isn't put over the people already waiting. (-1: nobody's here.)
   * In a lobby a host whose line has only just dropped is the host still, for AWAY_MS: a reloaded page must not hand the
   * game, and Start and Remove with it, to someone else meanwhile.
   */
  host() {
    let h = -1;
    const now = Date.now(), here = (s) => s && (s.on || (!this.started && s.away && now - s.away < AWAY_MS));
    this.seats.forEach((s, k) => { if (here(s) && (h < 0 || this.since(k) < this.since(h))) h = k; });
    return h;
  }
  /** How long ago seat k was taken: lower is longer. (One stored before seats had an `n`: by its place.) */
  since(k) { return this.seats[k].n ?? k; }

  /** Everyone's told who's here (the lobby, or who's connected in a game). */
  presence() {
    // (a game is public by its host's own choice, whose name goes on the list. When that host is gone it's private again,
    // and the next one is told, and may choose for themselves.)
    const h = this.host(), passed = this.pub && !this.started && h >= 0 && this.since(h) !== this.pubBy;
    if (passed) { this.pub = false; this.door = false; this.saveSoon(); }
    if (!this.started && h >= 0 && this.since(h) !== this.led) { if (this.led !== null) this.unready(); this.led = this.since(h); this.saveSoon(); }
    this.said = h;
    const seats = this.seats.map((s, k) => (s ? { seat: k, name: s.name, ...(s.ic ? { ic: s.ic } : {}), ...(s.card ? { card: s.card } : {}), on: s.on, v: s.v, ready: !!s.ready, color: Number.isInteger(s.color) ? s.color : -1, ...(s.place >= 0 ? { place: s.place, rid: s.rid } : {}) } : null)).filter(Boolean)
      .sort((a, b) => (b.seat === h) - (a.seat === h)); // (the host first, whichever seat it is: a page from before this deals the places in this order)
    const msg = { t: 'lobby', code: this.code, host: this.host(), started: this.started, seats, settings: this.settings, pub: this.pub };
    if (!this.started && !this.pub && this.wasPub && !this.door) msg.shut = true; // (nobody new gets in by the code)
    if (this.started) msg.players = this.players.slice();
    this.broadcast(msg);
    if (passed && this.seats[h].ws) send(this.seats[h].ws, { t: 'note', why: 'left' });
    this.tellBoard();
  }

  onMessage(seat, ws, data) {
    if (typeof data !== 'string' || data.length > MAX_MSG) return;
    let msg;
    try { msg = JSON.parse(data); } catch (e) { return; }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    const S = this.seats[seat];
    if (!S || S.ws !== ws) return;
    if (msg.t === 'ping') { send(ws, { t: 'pong', at: msg.at }); return; }
    if (!this.started) {
      // The lobby.
      if (msg.t !== 'start' && msg.t !== 'leave' && !this.inTurn(ws, S, msg)) return;
      S.said = true;
      if (msg.t === 'name') { const n = clean(msg.name); if (n && n !== S.name) { S.name = n; this.saveSoon(); this.presence(); } return; }
      if (msg.t === 'icon') { // (the medal beside the name: medals.js. The session that comes with an owned one goes no further than its account)
        S.want = msg.ic;
        const fk = typeof msg.fk === 'string' && msg.fk.length < 200 ? msg.fk : ''; // (their Friends ticket, for whoever asks to add them: it goes to nobody here)
        if (fk !== (S.fk || '')) { S.fk = fk; this.saveSoon(); }
        const c = cardOf(msg.card); // (the player card's record: none when they hide it)
        if (JSON.stringify(c) !== JSON.stringify(S.card || null)) { S.card = c; this.saveSoon(); this.presence(); }
        if (FREE.includes(msg.ic)) this.wear(S, msg.ic);
        else if (OWNED.includes(msg.ic) && S.ic !== msg.ic) this.owned(msg.ic, msg.key, S).then((ok) => { if (ok && S.want === msg.ic && this.seats.includes(S)) this.wear(S, msg.ic); });
        return;
      }
      if (msg.t === 'prefs') {
        const was = [!!S.ready, S.color].join();
        if (typeof msg.ready === 'boolean') S.ready = msg.ready;
        if (Number.isInteger(msg.color) && msg.color >= -1 && msg.color < 8) S.color = msg.color;
        if ([!!S.ready, S.color].join() !== was) { this.saveSoon(); this.presence(); }
        return;
      }
      if (msg.t === 'friend') { this.friend(ws, S, msg.seat); return; }
      if (msg.t === 'chat') { const c = this.chat(S, seat, msg); if (c) this.broadcast(c, ws); return; }
      if (msg.t === 'leave') { this.seats[seat] = null; S.later = null; this.saveSoon(); try { ws.serializeAttachment({ ...tag(ws), old: true }); ws.close(1000, 'left'); } catch (e) { /* closed */ } this.presence(); this.checkEmpty(); this.plan(); return; }
      if (seat !== this.host()) return;
      if (msg.settings !== undefined) {
        // (a room that has ever been public has strangers in it: it can't turn into a campaign's or a resumed game's)
        if (JSON.stringify(msg.settings).length > SETTINGS_MAX || !sane(msg.settings) || (this.wasPub && !publicOK(msg.settings))) return;
      }
      if (msg.t === 'settings') {
        const was = this.settings, now = msg.settings || null;
        if (JSON.stringify(was) === JSON.stringify(now)) return;
        this.settings = now;
        if (rulesOf(was) !== rulesOf(now)) this.unready(); else this.unready((k) => moved(was, now, k));
        if (!publicOK(now)) this.pub = false;
        this.saveSoon();
        this.presence();
        return;
      }
      if (msg.t === 'public') {
        // (on: on the list. code: private, but anyone with the code may come in again, who knew it from the list too)
        const on = msg.on === true && publicOK(this.settings) && !!(this.env && this.env.BOARD), door = !on && (msg.on === false && msg.code === true);
        if (on !== this.pub || door !== this.door || (on && this.pubBy !== this.since(seat))) {
          if (on && !this.pub) this.pubAt = Date.now();
          if (on) { this.wasPub = true; this.pubBy = this.since(seat); }
          this.pub = on; this.door = door;
          this.freeAway();
          this.saveSoon();
        }
        this.presence();
        this.plan();
        return;
      }
      if (msg.t === 'kick') { this.kick(msg.seat, seat); return; }
      if (msg.t === 'start') {
        const on = this.seats.map((s, k) => (s && s.on ? k : -1)).filter((k) => k >= 0).sort((a, b) => (b === seat) - (a === seat));
        if (!on.length) return;
        // Who plays which colony: the host, then the seats in order, or (teams, co-op) the host's arrangement, -1 for a computer's colony.
        // In co-op the places after the colonies are the people sharing one (the game knows whose from its settings).
        let slots = on;
        // (a resumed game: `open`, the places kept for people not here yet; then a person here may be left out, and goes)
        const resume = Array.isArray(msg.open) && Array.isArray(msg.slots) && !!(msg.settings && msg.settings.resume);
        if (Array.isArray(msg.slots) && msg.slots.length <= MAX_SLOTS) {
          const sl = msg.slots.map((k) => (Number.isInteger(k) && k >= 0 ? k : -1)), used = sl.filter((k) => k >= 0);
          if (new Set(used).size === used.length && (resume ? used.length && used.every((k) => on.includes(k)) && used.includes(seat) : used.length === on.length && on.every((k) => used.includes(k)))) slots = sl;
          else if (resume) return;
        }
        this.open = new Map();
        const rid = String((msg.settings && msg.settings.resume && msg.settings.resume.gid) || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
        if (resume) for (const o of msg.open.slice(0, MAX_SLOTS)) if (Number.isInteger(o && o.place) && slots[o.place] === -1) this.open.set(o.place, { name: clean(o.name), rid });
        this.players = slots;
        this.started = true;
        this.pub = false;
        this.settings = msg.settings || this.settings;
        this.startMsg = { t: 'start', settings: this.settings, players: slots.map((k) => (k >= 0 ? { seat: k, name: this.seats[k].name } : null)) };
        // (seats nobody took up are let go: no-one new joins a game under way)
        const gone = this.seats.filter((s, k) => s && s.ws && !this.players.includes(k)).map((s) => s.ws);
        this.seats = this.seats.map((s, k) => (this.players.includes(k) ? s : null));
        for (const w of gone) { try { w.serializeAttachment({ ...tag(w), old: true }); } catch (e) { /* stand-in */ } }
        for (const s of this.seats) if (s) s.later = null;
        this.play = this.rules(null, true);
        // (addresses and device codes were for who may come in. Nobody new does now, unless a resumed game keeps places)
        this.lost = [];
        if (!this.open.size) { this.banned = []; for (const s of this.seats) if (s) { s.ip = ''; s.dev = ''; } }
        this.save();
        this.plan();
        this.broadcast(this.startMsg);
        this.presence();
      }
      return;
    }
    // A game under way: is it something this player may say now (play.js)? Then it's stamped and passed on to everyone, in order.
    const me = this.players.indexOf(seat);
    if (me < 0) return;
    msg.by = seat;
    // A cursor, ping or chat line: passed straight on to the others (or, with `to`, those players only), unnumbered
    // and not kept (it isn't part of the game).
    if (msg.t === 'cur' || msg.t === 'mark' || msg.t === 'chat') {
      let out = msg;
      if (msg.t === 'chat') { out = this.chat(S, seat, msg); if (!out) return; } else if (data.length > SPARK_MAX || !this.play.spark(msg, me)) return;
      out.p = me;
      const to = Array.isArray(msg.to) ? msg.to.filter((p) => Number.isInteger(p)).map((p) => this.players[p]) : null;
      const text = plain(JSON.stringify(out));
      this.seats.forEach((s, k) => { if (s && s.ws && s.ws !== ws && (!to || to.includes(k))) { try { s.ws.send(text); } catch (e) { /* closing */ } } });
      return;
    }
    if (this.back) this.mend();
    const r = msg.t === 'part' ? this.play.part(msg, me, seat + '.' + (this.seq + 1)) : this.play.take(msg, me);
    if (!r) return;
    if (r.note) { send(ws, { t: 'note', why: r.note }); return; }
    if (r.instead) {
      // (not while it's being seen who has missed something: they may have, and then the whole game comes to them. See mend)
      if (!this.back || !this.players.some((k) => k !== seat && this.seats[k] && this.seats[k].ws)) this.pass({ ...r.instead, by: seat });
      return;
    }
    this.pass(msg);
    if (r.then) this.pass({ ...r.then, by: seat });
    if (r.save) this.saveSoon();
    if (this.seq !== this.savedSeq) this.saveIn(this.savedAt + SEQ_SAVE_MS - Date.now());
  }

  /** A game's message to everyone, numbered, and into the log. */
  pass(msg) {
    msg.seq = ++this.seq;
    let text = JSON.stringify(msg);
    if (!BULK.includes(msg.t)) text = plain(text); // (nor markup in an order)
    this.log.push([msg.seq, text]);
    this.logBytes += text.length;
    // (a long game: the oldest big pieces go first, then the oldest of anything)
    while (this.logBytes > MAX_LOG && this.log.length > 1) { const [, t] = this.log.shift(); this.logBytes -= t.length; }
    for (const s of this.seats) if (s && s.ws) { try { s.ws.send(text); } catch (e) { /* closing */ } }
  }

  /** The host removes someone from the lobby: their seat is free, and they can't come back to this room. */
  kick(k, by) {
    const s = Number.isInteger(k) && k !== by ? this.seats[k] : null;
    if (!s) return;
    // (the host before this one, whose line dropped a while ago: their empty seat may go, but they aren't shut out)
    const first = this.since(k) < this.since(by);
    if (first && s.on) return;
    this.seats[k] = null;
    // (the host's own address is never shut out, and one someone else here has only the second time: two players in one
    // house, but not one person with two seats who comes back and back; a reloaded page's old, empty seat doesn't count)
    const H = this.seats[by];
    if (!first) for (const f of ['ip', 'dev']) {
      const x = f + ':' + s[f], shared = this.seats.some((o) => o && o[f] === s[f]);
      if (!s[f] || H[f] === s[f] || this.banned.includes(x) || (shared && !s.ws)) continue;
      this.banned.push(shared && !this.banned.includes('once ' + x) ? 'once ' + x : x);
    }
    this.banned = this.banned.slice(-BANNED_MAX);
    this.saveSoon();
    if (s.ws) {
      send(s.ws, { t: 'error', why: 'removed' });
      try { s.ws.serializeAttachment({ ...tag(s.ws), old: true }); s.ws.close(1000, 'removed'); } catch (e) { /* closed */ }
    }
    this.presence();
  }

  broadcast(msg, but) {
    const text = JSON.stringify(msg);
    for (const s of this.seats) if (s && s.ws && s.ws !== but) { try { s.ws.send(text); } catch (e) { /* closing */ } }
  }

  /** A chat line from seat S, cleaned and rate-limited: what goes round, or null (nothing to say, or too many). */
  chat(S, seat, msg) {
    const text = cleanText(String(msg.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, CHAT_MAX));
    if (!text) return null;
    const now = Date.now();
    S.chat = (S.chat || []).filter((t) => now - t < CHAT_RATE[1]);
    if (S.chat.length >= CHAT_RATE[0]) return null;
    S.chat.push(now);
    const out = { t: 'chat', by: seat, name: S.name, text, team: !!msg.team, id: String(msg.id || '').slice(0, 24) };
    if (Array.isArray(msg.to)) out.to = msg.to.filter((p) => Number.isInteger(p)).slice(0, 8);
    return out;
  }
}

function send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch (e) { /* closed */ } }
/** A name made safe to show: letters, digits and a few signs, 16 at most, and no word nobody should have to read. */
function clean(s) { const n = String(s || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16); return n && badName(n) ? 'Player' : n; }

// The games players send each other in pieces (each device checks one before it loads: checkSave), and a campaign's own messages.
const BULK = ['part', 'snap', 'roll', 'cg'];
/**
 * Can these be a game's settings? Every player's page shows them, and the host may be a stranger: no < > or " in any of
 * their words (the game's own have none, and its pages take out what a person typed: js/net.js netTame), so nothing in
 * them can be markup, and no more players or colonies than a game has (a page draws a card for each). Nor a __proto__, by which
 * a page that copies them could be given a campaign's settings that nothing here has seen.
 */
function sane(st) {
  const text = (x) => (typeof x === 'string' ? !/[<>"]/.test(x) : !x || typeof x !== 'object' || Object.entries(x).every(([k, v]) => k !== '__proto__' && text(k) && text(v)));
  return !st || (typeof st === 'object' && text(st) && ['players', 'cols', 'slotsN'].every((k) => st[k] === undefined || st[k] === null || (Number.isInteger(st[k]) && st[k] >= 0 && st[k] <= MAX_SLOTS)));
}

/** Text with no markup in it. */
function plain(text) { return /[<>]/.test(text) ? text.replace(/[<>]/g, '') : text; }

/**
 * What a player says Ready to: the host's settings, but for the words that sum them up and what follows from who is here
 * (the seats' teams and shared colonies, a resumed game's list of who is back: js/mpui.js mpMenuSettings, js/mprestore.js).
 */
function rulesOf(st) {
  if (!st || typeof st !== 'object') return '';
  const { sum, coop, teamOf, places, horde, cg, ...o } = st;
  return JSON.stringify({ ...o, places: Number.isInteger(places) ? places : 0, horde: horde && typeof horde === 'object' ? { ...horde, pair: 0, crew: 0 } : horde, cg: cg && typeof cg === 'object' ? { ...cg, off: 0 } : cg });
}
/** ...and has seat k's own part in it changed: whose colony they share, or whose side they're on? (Not: dealt one at last.) */
function moved(was, now, k) {
  const shares = (st) => !!(st && Array.isArray(st.coop) && st.coop.includes(k)), side = (st) => (st && st.teamOf ? st.teamOf[k] : undefined);
  return shares(was) !== shares(now) || (side(was) !== undefined && side(was) !== side(now));
}

/** Can a game with these settings be public? Not a Contingency campaign, nor a game brought back from a restore point. */
function publicOK(st) { return !(st && (st.cg || st.resume)); }

/** What the list of open games shows of the host's settings: short words and small numbers only, never the host's own text. */
function card(st) {
  const word = (x) => (typeof x === 'string' && /^[a-z0-9_-]{1,24}$/i.test(x) ? x : undefined), num = (x) => (Number.isInteger(x) && x >= 0 && x < 1000 ? x : undefined);
  const scen = st.scen && typeof st.scen === 'object' ? st.scen : {}, horde = st.horde && typeof st.horde === 'object' ? st.horde : null;
  return { mode: word(st.mode), scen: word(scen.id), horde: horde ? word(horde.level) || true : undefined, teams: st.teams ? true : undefined, coop: Array.isArray(st.coop) && st.coop.length ? true : undefined,
    shape: num(st.shape), any: st.shapeRnd ? true : undefined, biome: word(st.biome), anyBiome: st.biomeRnd ? true : undefined, size: num(st.size), diff: word(st.diff), victory: word(st.victory) };
}

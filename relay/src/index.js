/*
 * Terrafall relay: a Cloudflare Worker that passes multiplayer messages between the players of a game.
 *
 * Each game is a room with a short code (ABCDE). A room is one Durable Object: one place, one copy, so every
 * message in it gets a number (seq) in a single order and goes to every player in that order (the sender too).
 * That shared order is all the game needs from the relay (see js/lockstep.js): the game itself runs on every
 * player's device. The room also seats the players (up to four), keeps the lobby (names, the host's settings),
 * and keeps a log of the game's messages, so a device whose connection drops picks up where it left off.
 *
 * A device connects with a WebSocket to  /room/<CODE>?id=<device id>&name=<name>&v=<game version>[&create=1][&since=<seq>][&fresh=1]
 *   create  start a new room with this code (refused if it's in use)
 *   since   reconnecting: send me the log after this message
 *   fresh   reconnecting with nothing (a reloaded page): skip the log, I'll ask for the game
 *   place, rid  the place this device had in a game being resumed from the host's restore point, and that game's id
 *           (shown in the lobby's seats, so the host seats it there again; in a game under way, it takes that place if
 *           the host's start left it open)
 *
 * From the relay:  hello {seat, code, host, started, seq, caps}   lobby {seats, host, settings}   error {why}
 *                  start {settings, players (null: a computer's colony)}   and every game message, with seq and by
 *                  (the sender's seat).
 * To the relay:    in the lobby: name, settings and start (the host), leave, ping, prefs {ready, color} and chat;
 *                  in a game: anything (passed on), but a cursor, ping or chat line (cur, mark, chat), which goes to
 *                  the others unnumbered and isn't logged (to: [players] narrows it to those players: a team's chat).
 *
 * caps (in hello) lists what this relay does beyond the first version: 'chat' (lobby chat, and chat, pings and cursors
 * unnumbered and routed by `to`), 'prefs' (each seat's ready and colour, in the lobby's seats), 'resume' (a game resumed
 * from the host's restore point: the start's `open` places, kept for their people to take once the game is under way,
 * and in a game the lobby's `players`, the seat playing each place). A game that finds no
 * caps is on an older relay: it hides lobby chat and Ready, and its chat in a game goes as a numbered message instead.
 *
 * It also takes players' feedback: POST /feedback (see feedback.js), keeps cloud saves: /save (see saves.js), and keeps
 * signed-in players' settings, progress and saves with their Google account: /account (see accounts.js, google.js).
 *
 * Sleeping rooms. A room takes its sockets with the WebSocket Hibernation API (ctx.acceptWebSocket), so Cloudflare can
 * put a quiet room to sleep (out of memory, its sockets still open, not billed) and wake it for the next message. What a
 * room must remember is therefore kept where a sleep can't wipe it: each socket's seat in the socket itself
 * (serializeAttachment), and the room (code, seats, lobby, the start) in the object's storage, written when it changes
 * (the lobby, a join, the start) and the message count every SEQ_SAVE_MS of a game. Only the game's message log lives in
 * memory alone: a room only sleeps when nobody has sent anything for a while, and one that wakes without it numbers on
 * from SEQ_SKIP higher, so nobody takes an old number for a new message. The game's keepalive (every 4 s, js/net.js
 * netPingText) is the bare AUTO_PING in a lobby, answered by the runtime without waking the room, so a lobby sleeps;
 * in a game it carries a field ({"t":"ping","g":1}; older games send {"t":"ping","at":…}), which the room answers
 * itself, so a game stays awake (and keeps its log) through a pause. A room nobody is
 * connected to is wiped ROOM_EMPTY_MS later (an alarm), as the old in-memory room vanished when it was let go.
 *
 * Limits per address (CF-Connecting-IP), to keep one script from using up the free plan's day: new room connections and
 * room creations a minute (Cloudflare's Rate Limiting bindings in wrangler.toml, checked here before the room is woken),
 * open sockets from one address in a room, and per socket a message and byte budget well above real play (the game sends
 * about 10 messages a second). Feedback, sign-in and the save and account calls have per-minute limits too. Over a
 * limit: a new connection gets the error 'busy' (a reconnect in a game is refused with 429 and simply tries again), a
 * socket that floods is closed (1008), and an HTTP call gets 429 { ok: false, why: 'often' }.
 */

const MAX_SEATS = 4;
const MAX_SLOTS = 8;         // places in a game: up to four colonies, then (co-op) the people sharing one
const MAX_MSG = 1 << 20;     // bytes a message: bigger ones are dropped. (The game cuts anything over 200,000 characters,
                             // a whole game, into pieces: js/net.js NET_PIECE; a piece's JSON escaping can nearly double it.)
const MAX_LOG = 48 << 20;    // bytes of log kept (the oldest pieces of whole games go first)
const CODE = /^[A-Z2-9]{4,8}$/;
const CAPS = ['chat', 'prefs', 'resume'];
const CHAT_MAX = 200;        // characters in a chat line
const CHAT_RATE = [6, 5000]; // chat lines a seat may send in that many ms
const SETTINGS_MAX = 64 << 10; // characters of the host's settings (real ones are well under 1 KB; more is ignored)

// Sleeping rooms (see the top of this file).
const ROOM_EMPTY_MS = 5 * 60e3; // a room nobody is connected to is wiped this long after the last one left
const SEQ_SAVE_MS = 60e3;    // in a game, the message count is stored at most this often (one storage write)
const SEQ_SKIP = 1e6;        // a room that wakes without its log numbers on from this much past the stored count
const AUTO_PING = '{"t":"ping"}', AUTO_PONG = '{"t":"pong"}'; // answered without waking the room (a ping with no time)

// Limits per address and per socket. The per-minute ones for a whole address are Rate Limiting bindings, set in
// wrangler.toml (limit and period live there; the names here are the bindings):
//   RL_CONNECT   20 room connections a minute (a dropped player retries at most every 4 s: 15 a minute)
//   RL_CREATE     6 new rooms a minute (the game picks another code when one is taken)
//   RL_FEEDBACK   3 feedback reports a minute (feedback.js's Gate then allows 5 an hour, 20 a day)
//   RL_SIGNIN    10 sign-ins a minute
//   RL_API      120 cloud save and account calls a minute (syncs, saves, loads)
// Without the bindings (the unit tests) nothing is limited here; the room's own limits below always apply.
const MAX_SOCKETS_PER_IP = 6; // open sockets from one address in one room (four seats, plus ones still closing)
const MSG_RATE = 40;         // messages a second a socket may keep up (the game sends about 10, plus cursors and pings)
const MSG_BURST = 1200;      // ...and in a burst (a reconnect sends what it kept meanwhile at once)
const BYTE_RATE = 1 << 20;   // bytes a second a socket may keep up
const BYTE_BURST = 64 << 20; // ...and in a burst (a whole big game, in pieces)

import { handleFeedback, Gate } from './feedback.js';
import { handleSaves, Saves } from './saves.js';
import { handleAccount, Accounts } from './accounts.js';
export { Gate, Saves, Accounts };

/** Is this address within the binding's limit? (No binding, or the limiter failing: yes.) */
async function allowed(limiter, key) {
  if (!limiter) return true;
  try { return (await limiter.limit({ key })).success !== false; } catch (e) { return true; }
}

const TOO_OFTEN = () => new Response(JSON.stringify({ ok: false, why: 'often' }), {
  status: 429, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'retry-after': '60' },
});

/** A room connection over the limit: a new one hears 'busy' (shown as "try again"); a reconnect in a game just retries. */
function busy(url) {
  if (url.searchParams.has('since')) return new Response('Too many connections: try again in a minute', { status: 429, headers: { 'retry-after': '60' } });
  const [client, ws] = Object.values(new WebSocketPair());
  ws.accept();
  send(ws, { t: 'error', why: 'busy' });
  ws.close(1000, 'busy');
  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ip = request.headers.get('cf-connecting-ip') || 'local';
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
    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response('Terrafall relay: ok', { headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*' } });
    }
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]+)$/);
    if (!m || !CODE.test(m[1].toUpperCase())) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    // (checked here, before the room is woken: a refused connection costs the room nothing)
    if (!(await allowed(env.RL_CONNECT, ip))) return busy(url);
    if (url.searchParams.get('create') === '1' && !(await allowed(env.RL_CREATE, ip))) return busy(url);
    const room = env.ROOMS.get(env.ROOMS.idFromName(m[1].toUpperCase()));
    return room.fetch(request);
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
    this.seqSaved = 0;           // when the message count was last stored
    try { if (typeof WebSocketRequestResponsePair === 'function') ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(AUTO_PING, AUTO_PONG)); } catch (e) { /* not on this runtime */ }
    this.ready = ctx.blockConcurrencyWhile ? ctx.blockConcurrencyWhile(() => this.load()) : this.load();
  }

  blank() {
    this.code = '';
    this.seats = [];        // seat → { id, name, ws, on, ... } (null: an empty seat)
    this.started = false;
    this.players = [];      // once started: the seats playing, in player order
    this.settings = null;   // the host's settings
    this.startMsg = null;
    this.seq = 0;
    this.log = [];          // [seq, text] of the game's messages (memory only)
    this.logBytes = 0;
    this.open = new Map();  // a resumed game: place → { name, rid }, kept for the person who played it (see start's `open`)
  }

  /** Waking up (or new): the room from storage, and its seats' sockets from their tags. */
  async load() {
    const saved = await this.ctx.storage.get('room');
    if (!saved) return;
    const live = this.ctx.getWebSockets().filter((w) => { const a = tag(w); return a && a.seat >= 0 && !a.old; });
    if (!live.length && Date.now() - (saved.at || 0) > ROOM_EMPTY_MS) { await this.ctx.storage.deleteAll(); return; }
    this.stored = true;
    this.code = saved.code || '';
    this.started = !!saved.started;
    this.players = saved.players || [];
    this.settings = saved.settings ?? null;
    this.startMsg = saved.startMsg || null;
    this.open = new Map(saved.open || []);
    this.seats = (saved.seats || []).map((s) => (s ? { ...s, ws: null, on: false, chat: [] } : null));
    // (the log went with the sleep: number on well past anything sent since the count was stored)
    this.seq = (saved.seq || 0) + (this.started ? SEQ_SKIP : 0);
    for (const w of live) {
      const a = tag(w), S = this.seats[a.seat];
      if (S && S.id === a.id) { S.ws = w; S.on = true; }
    }
  }

  /** Keep the room in storage (anything but the log and the sockets). */
  save() {
    this.stored = true;
    this.seqSaved = Date.now();
    const seats = this.seats.map((s) => (s ? { id: s.id, name: s.name, v: s.v, ready: !!s.ready, color: s.color, place: s.place, rid: s.rid } : null));
    try {
      this.ctx.storage.put('room', { code: this.code, started: this.started, players: this.players, settings: this.settings, startMsg: this.startMsg, open: [...this.open], seq: this.seq, seats, at: Date.now() });
    } catch (e) { /* storage refused: the room still works while it's awake */ }
  }

  /** Is anyone connected? If not, the room is wiped ROOM_EMPTY_MS from now (unless someone's back by then). */
  checkEmpty() {
    if (this.seats.some((s) => s && s.ws)) return;
    if (this.stored) { try { this.ctx.storage.setAlarm(Date.now() + ROOM_EMPTY_MS); } catch (e) { /* no alarms here */ } }
  }

  async alarm() {
    const live = this.ctx.getWebSockets().some((w) => { const a = tag(w); return a && a.seat >= 0 && !a.old; });
    if (live) return;
    await this.ctx.storage.deleteAll();
    this.blank();
    this.stored = false;
  }

  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    const q = url.searchParams;
    this.code = this.code || url.pathname.split('/').pop().toUpperCase();
    const ip = request.headers.get('cf-connecting-ip') || 'local';
    const pair = new WebSocketPair();
    const [client, ws] = Object.values(pair);
    this.ctx.acceptWebSocket(ws);
    const id = (q.get('id') || '').slice(0, 40), name = clean(q.get('name')) || 'Player', v = (q.get('v') || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
    const fail = (why) => {
      try { ws.serializeAttachment({ seat: -1, ip }); } catch (e) { /* stand-in */ }
      send(ws, { t: 'error', why }); try { ws.close(1000, why); } catch (e) { /* closed */ }
      return new Response(null, { status: 101, webSocket: client });
    };
    if (!id) return fail('bad');
    // (one address's open sockets in this room, but the one this device is replacing)
    const mine = this.ctx.getWebSockets().filter((w) => { const a = tag(w); return w !== ws && a && a.ip === ip && !(a.id === id && !a.old); }).length;
    if (mine >= MAX_SOCKETS_PER_IP) return fail('busy');
    let seat = this.seats.findIndex((s) => s && s.id === id);
    const empty = !this.seats.some((s) => s);
    if (q.get('create') === '1' && seat < 0 && !empty) return fail('taken');
    if (q.get('create') !== '1' && empty) return fail('none');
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
      this.seats[seat] = { id, name, v, ws: null, on: false, ready: false, color: -1, chat: [], place: place >= 0 && rid ? place : -1, rid };
      if (into >= 0) {
        this.open.delete(into);
        this.players[into] = seat;
        this.startMsg.players[into] = { seat, name };
      }
      changed = true;
    }
    const S = this.seats[seat];
    if (S.ws && S.ws !== ws) {
      const old = S.ws;
      try { old.serializeAttachment({ ...tag(old), old: true }); } catch (e) { /* stand-in */ }
      try { old.close(1000, 'replaced'); } catch (e) { /* gone already */ }
    }
    try { ws.serializeAttachment({ seat, id, ip }); } catch (e) { /* stand-in */ }
    S.ws = ws; S.on = true;
    if (!this.started && name && S.name !== name) { S.name = name; changed = true; }
    if (v && S.v !== v) { S.v = v; changed = true; }
    if (changed) this.save();
    send(ws, { t: 'hello', seat, code: this.code, host: this.host(), started: this.started, seq: this.seq, caps: CAPS });
    if (this.started) {
      // Back in a game: the start, then (unless it has nothing to catch up from) the log since its last message.
      send(ws, this.startMsg);
      if (q.get('fresh') !== '1') { const since = +q.get('since') || 0; for (const [s, text] of this.log) if (s > since) ws.send(text); }
    }
    this.presence();
    return new Response(null, { status: 101, webSocket: client });
  }

  // The Hibernation API's handlers (the room may have just woken up: the constructor has loaded it by now).
  webSocketMessage(ws, data) {
    const a = tag(ws);
    if (!a || a.seat < 0 || a.old) return;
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
    if (S && S.ws === ws) { S.ws = null; S.on = false; this.presence(); }
    this.checkEmpty();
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

  /** The host: the first seat that's connected (it sets the game up, and starts it). */
  host() { const k = this.seats.findIndex((s) => s && s.on); return k; }

  /** Everyone's told who's here (the lobby, or who's connected in a game). */
  presence() {
    const seats = this.seats.map((s, k) => (s ? { seat: k, name: s.name, on: s.on, v: s.v, ready: !!s.ready, color: Number.isInteger(s.color) ? s.color : -1, ...(s.place >= 0 ? { place: s.place, rid: s.rid } : {}) } : null)).filter(Boolean);
    const msg = { t: 'lobby', code: this.code, host: this.host(), started: this.started, seats, settings: this.settings };
    if (this.started) msg.players = this.players.slice();
    this.broadcast(msg);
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
      if (msg.t === 'name') { S.name = clean(msg.name) || S.name; this.save(); this.presence(); return; }
      if (msg.t === 'prefs') {
        if (typeof msg.ready === 'boolean') S.ready = msg.ready;
        if (Number.isInteger(msg.color) && msg.color >= -1 && msg.color < 8) S.color = msg.color;
        this.save();
        this.presence();
        return;
      }
      if (msg.t === 'chat') { const c = this.chat(S, seat, msg); if (c) this.broadcast(c, ws); return; }
      if (msg.t === 'leave') { this.seats[seat] = null; this.save(); try { ws.serializeAttachment({ ...tag(ws), old: true }); ws.close(1000, 'left'); } catch (e) { /* closed */ } this.presence(); this.checkEmpty(); return; }
      if (seat !== this.host()) return;
      if (msg.settings !== undefined && JSON.stringify(msg.settings).length > SETTINGS_MAX) return;
      if (msg.t === 'settings') { this.settings = msg.settings || null; this.save(); this.presence(); return; }
      if (msg.t === 'start') {
        const on = this.seats.map((s, k) => (s && s.on ? k : -1)).filter((k) => k >= 0);
        if (!on.length) return;
        // Who plays which colony: the seats in order, or (teams, co-op) the host's arrangement, -1 for a computer's colony.
        // In co-op the places after the colonies are the people sharing one (the game knows whose from its settings).
        let slots = on;
        // (a resumed game: `open`, the places kept for people not here yet; then a person here may be left out, and goes)
        const resume = Array.isArray(msg.open) && Array.isArray(msg.slots);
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
        this.settings = msg.settings || this.settings;
        this.startMsg = { t: 'start', settings: this.settings, players: slots.map((k) => (k >= 0 ? { seat: k, name: this.seats[k].name } : null)) };
        // (seats nobody took up are let go: no-one new joins a game under way)
        const gone = this.seats.filter((s, k) => s && s.ws && !this.players.includes(k)).map((s) => s.ws);
        this.seats = this.seats.map((s, k) => (this.players.includes(k) ? s : null));
        for (const w of gone) { try { w.serializeAttachment({ ...tag(w), old: true }); } catch (e) { /* stand-in */ } }
        this.save();
        this.broadcast(this.startMsg);
        this.presence();
      }
      return;
    }
    // A game under way: stamp it and pass it on to everyone, in order. A player only speaks for itself.
    const me = this.players.indexOf(seat);
    if (me < 0) return;
    if (msg.t === 'turn' || msg.t === 'want' || msg.t === 'rejoin' || msg.t === 'cur' || msg.t === 'mark') msg.p = me;
    msg.by = seat;
    // A cursor, ping or chat line: passed straight on to the others (or, with `to`, those players only), unnumbered
    // and not kept (it isn't part of the game).
    if (msg.t === 'cur' || msg.t === 'mark' || msg.t === 'chat') {
      let out = msg;
      if (msg.t === 'chat') { out = this.chat(S, seat, msg); if (!out) return; out.p = me; }
      const to = Array.isArray(msg.to) ? msg.to.filter((p) => Number.isInteger(p)).map((p) => this.players[p]) : null;
      const text = JSON.stringify(out);
      this.seats.forEach((s, k) => { if (s && s.ws && s.ws !== ws && (!to || to.includes(k))) { try { s.ws.send(text); } catch (e) { /* closing */ } } });
      return;
    }
    msg.seq = ++this.seq;
    const text = JSON.stringify(msg);
    this.log.push([msg.seq, text]);
    this.logBytes += text.length;
    // (a long game: the oldest big pieces go first, then the oldest of anything)
    while (this.logBytes > MAX_LOG && this.log.length > 1) { const [, t] = this.log.shift(); this.logBytes -= t.length; }
    for (const s of this.seats) if (s && s.ws) { try { s.ws.send(text); } catch (e) { /* closing */ } }
    if (Date.now() - this.seqSaved > SEQ_SAVE_MS) this.save();
  }

  broadcast(msg, but) {
    const text = JSON.stringify(msg);
    for (const s of this.seats) if (s && s.ws && s.ws !== but) { try { s.ws.send(text); } catch (e) { /* closing */ } }
  }

  /** A chat line from seat S, cleaned and rate-limited: what goes round, or null (nothing to say, or too many). */
  chat(S, seat, msg) {
    const text = String(msg.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, CHAT_MAX);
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
function clean(s) { return String(s || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16); }

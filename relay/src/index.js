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
 */

const MAX_SEATS = 4;
const MAX_SLOTS = 8;         // places in a game: up to four colonies, then (co-op) the people sharing one
const MAX_MSG = 1 << 20;     // bytes: bigger messages (a whole game) come in pieces
const MAX_LOG = 48 << 20;    // bytes of log kept (the oldest pieces of whole games go first)
const CODE = /^[A-Z2-9]{4,8}$/;
const CAPS = ['chat', 'prefs', 'resume'];
const CHAT_MAX = 200;        // characters in a chat line
const CHAT_RATE = [6, 5000]; // chat lines a seat may send in that many ms

import { handleFeedback, Gate } from './feedback.js';
import { handleSaves, Saves } from './saves.js';
import { handleAccount, Accounts } from './accounts.js';
export { Gate, Saves, Accounts };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Player feedback from the game's form (see feedback.js).
    if (url.pathname === '/feedback') return handleFeedback(request, env);
    // Cloud saves: a game moved between devices by a code (see saves.js).
    if (url.pathname === '/save' || url.pathname.startsWith('/save/')) return handleSaves(request, env);
    // Sign in with Google: a player's settings, progress and saves on every device (see accounts.js).
    if (url.pathname === '/account' || url.pathname.startsWith('/account/')) return handleAccount(request, env);
    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response('Terrafall relay: ok', { headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*' } });
    }
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]+)$/);
    if (!m || !CODE.test(m[1].toUpperCase())) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const room = env.ROOMS.get(env.ROOMS.idFromName(m[1].toUpperCase()));
    return room.fetch(request);
  },
};

export class Room {
  constructor(state, env) {
    this.state = state;
    this.code = '';
    this.seats = [];        // seat → { id, name, ws, on } (null: an empty seat)
    this.started = false;
    this.players = [];      // once started: the seats playing, in player order
    this.settings = null;   // the host's settings
    this.seq = 0;
    this.log = [];          // [seq, text] of the game's messages
    this.logBytes = 0;
    this.open = new Map();  // a resumed game: place → { name, rid }, kept for the person who played it (see start's `open`)
  }

  async fetch(request) {
    const url = new URL(request.url);
    const q = url.searchParams;
    this.code = this.code || url.pathname.split('/').pop().toUpperCase();
    const pair = new WebSocketPair();
    const [client, ws] = Object.values(pair);
    ws.accept();
    const id = (q.get('id') || '').slice(0, 40), name = clean(q.get('name')) || 'Player', v = (q.get('v') || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
    const fail = (why) => { send(ws, { t: 'error', why }); ws.close(1000, why); return new Response(null, { status: 101, webSocket: client }); };
    if (!id) return fail('bad');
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
    }
    const S = this.seats[seat];
    if (S.ws && S.ws !== ws) { try { S.ws.close(1000, 'replaced'); } catch (e) { /* gone already */ } }
    S.ws = ws; S.on = true;
    if (!this.started && name) S.name = name;
    S.v = v || S.v;
    ws.addEventListener('message', (e) => this.onMessage(seat, ws, e.data));
    const bye = () => { if (S.ws === ws) { S.ws = null; S.on = false; this.presence(); } };
    ws.addEventListener('close', bye);
    ws.addEventListener('error', bye);
    send(ws, { t: 'hello', seat, code: this.code, host: this.host(), started: this.started, seq: this.seq, caps: CAPS });
    if (this.started) {
      // Back in a game: the start, then (unless it has nothing to catch up from) the log since its last message.
      send(ws, this.startMsg);
      if (q.get('fresh') !== '1') { const since = +q.get('since') || 0; for (const [s, text] of this.log) if (s > since) ws.send(text); }
    }
    this.presence();
    return new Response(null, { status: 101, webSocket: client });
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
      if (msg.t === 'name') { S.name = clean(msg.name) || S.name; this.presence(); return; }
      if (msg.t === 'prefs') {
        if (typeof msg.ready === 'boolean') S.ready = msg.ready;
        if (Number.isInteger(msg.color) && msg.color >= -1 && msg.color < 8) S.color = msg.color;
        this.presence();
        return;
      }
      if (msg.t === 'chat') { const c = this.chat(S, seat, msg); if (c) this.broadcast(c, ws); return; }
      if (msg.t === 'leave') { this.seats[seat] = null; try { ws.close(1000, 'left'); } catch (e) { /* closed */ } this.presence(); return; }
      if (seat !== this.host()) return;
      if (msg.t === 'settings') { this.settings = msg.settings || null; this.presence(); return; }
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
        this.seats = this.seats.map((s, k) => (this.players.includes(k) ? s : null));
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

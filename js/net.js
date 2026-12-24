'use strict';
/*
 * Terrafall — the connection to the multiplayer relay (relay/ in the repository: a small Cloudflare Worker). It makes
 * and joins rooms (a five-letter code), keeps the lobby, and carries the game's messages (lockstep.js) both ways.
 * A dropped connection (a phone locked for a moment, a train going into a tunnel) comes back by itself and picks up
 * the messages it missed; a reloaded page rejoins the game it was in (see netRejoinInfo) and asks for the game.
 * The screens (ui.js, the Multiplayer section) hang their hooks on NET.on*.
 */

/**
 * The relay's address (deployed by .github/workflows/relay.yml; see README, Multiplayer). Sign-in, cloud saves and
 * feedback go to it as well, so on the real site nothing overrides it: ?relay=<address> in the page link (or a
 * `terrafall.relay` set by hand in localStorage) counts only where the page is served from this computer (localhost,
 * 127.0.0.1 or a file), for testing with a local relay. A link's address is never saved (a crafted link could
 * otherwise send a player's sign-in to someone else's server), and an old saved one is cleared on any other host.
 */
const RELAY_DEFAULT = 'wss://terrafall-relay.tadellsworth.workers.dev';

/** Is the page served from this computer (where a test relay may stand in for the real one)? */
function relayLocalPage() {
  try {
    if (location.protocol === 'file:') return true;
    return /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
  } catch (e) { return false; }
}

const NET = {
  url: '', ws: null, state: 'off', // off | connecting | lobby | game
  code: '', id: '', name: '', me: -1, seat: -1, host: -1, seats: [], settings: null, started: false,
  players: null,     // once started: the seat playing each place (the relay's word; a resumed game's empty places fill up)
  place: -1, gid: '', // (a resumed game: the place this device played in it, and that game's id: js/mprestore.js)
  seq: 0,            // the latest relay message taken in
  outbox: [],        // game messages waiting for the connection to come back
  tries: 0, timer: 0, lastIn: 0, pingT: 0, ping: 0, error: '', fresh: false, startMsg: null,
  pingSent: 0,       // when the latest keepalive went (performance.now(), this device's own clock); 0: answered
  parts: new Map(),  // big messages coming in pieces: id → parts
  partId: 0,
  caps: [],          // what the relay does beyond its first version (hello's caps: 'chat', 'prefs'); [] on an older relay
  onLobby: null, onStart: null, onError: null, onLink: null, onChat: null,
};
const NET_PIECE = 200000; // characters a piece, for messages bigger than that (a whole game)
const NET_CODES = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // (no I, L, O, 0 or 1: easy to read out)

/** The relay's address (wss://...), or '' if multiplayer isn't set up. */
function relayUrl() {
  let u = '';
  if (relayLocalPage()) {
    try { u = new URLSearchParams(location.search).get('relay') || ''; } catch (e) { /* no address bar */ }
    try { u = u || localStorage.getItem('terrafall.relay') || ''; } catch (e) { /* storage blocked */ }
  } else {
    try { localStorage.removeItem('terrafall.relay'); } catch (e) { /* storage blocked */ } // (one an older version saved from a link)
  }
  u = (u || RELAY_DEFAULT).trim().replace(/\/+$/, '');
  if (!u) return '';
  if (!/^wss?:\/\//.test(u)) u = u.replace(/^https?:\/\//, (m) => (m === 'http://' ? 'ws://' : 'wss://'));
  if (!/^wss?:\/\//.test(u)) u = 'wss://' + u;
  return u;
}

/**
 * This copy of the game, as a short fingerprint of the code that plays it (devices with different versions would play
 * different games): shown in the lobby, so everyone can make sure they have the same one.
 */
function gameVersion() {
  if (NET.ver) return NET.ver;
  const src = [simStep, newGame, aiSearchSpot, applyOrder, hashState, serializeGame, deserializeGame, mpBeginTurn].map(String).join('|') + Object.keys(ORDERS).join(',') + JSON.stringify([ORDER_ARGS, ORDER_WORK]) + JSON.stringify(BDEFS).length + JSON.stringify(BOTS).length + JSON.stringify(SIZE_PRESETS) + JSON.stringify(TECHS) + JSON.stringify(REFITS) + (typeof cgmVersion === 'function' ? cgmVersion() : ''); // (the upgrade tables: builds that differ in them refuse to pair; and Contingency's rules)
  let h = 2166136261;
  for (let k = 0; k < src.length; k++) h = Math.imul(h ^ src.charCodeAt(k), 16777619);
  NET.ver = (h >>> 0).toString(36);
  return NET.ver;
}

function netRandomCode() { let s = ''; for (let k = 0; k < 5; k++) s += NET_CODES[Math.floor(Math.random() * NET_CODES.length)]; return s; }
function netRandomId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

/** This device's player name (remembered). */
function netName() { try { return localStorage.getItem('terrafall.name') || ''; } catch (e) { return ''; } }
function netSetName(n) { try { localStorage.setItem('terrafall.name', n); } catch (e) { /* storage blocked */ } }

/** The game this device was in (room code, id, when), for rejoining after the page reloads. */
function netRejoinInfo() {
  try {
    const o = JSON.parse(sessionStorage.getItem('terrafall.mp') || localStorage.getItem('terrafall.mp') || 'null');
    return o && o.code && o.id && Date.now() - o.at < 3 * 3600e3 ? o : null;
  } catch (e) { return null; }
}
function netRemember(on) {
  try {
    if (!on) { sessionStorage.removeItem('terrafall.mp'); localStorage.removeItem('terrafall.mp'); return; }
    const gid = NET.startMsg && NET.startMsg.settings && NET.startMsg.settings.gid;
    const o = JSON.stringify({ code: NET.code, id: NET.id, at: Date.now(), place: NET.me, gid: typeof gid === 'string' ? gid : '' });
    sessionStorage.setItem('terrafall.mp', o); localStorage.setItem('terrafall.mp', o);
  } catch (e) { /* storage blocked */ }
}

/** Start a new room (create) or join one by its code. fresh: rejoining a game with nothing (a reloaded page). */
function netConnect(code, opts) {
  netClose(true);
  const o = opts || {};
  Object.assign(NET, {
    url: relayUrl(), code: String(code || '').toUpperCase(), id: o.id || netRandomId(), name: o.name || netName() || 'Player',
    state: 'connecting', me: -1, seat: -1, host: -1, seats: [], settings: null, started: false, seq: 0, outbox: [],
    tries: 0, error: '', fresh: !!o.fresh, create: !!o.create, joined: false, startMsg: null, parts: new Map(), caps: [],
    players: null, place: Number.isInteger(o.place) ? o.place : -1, gid: typeof o.gid === 'string' ? o.gid.slice(0, 24) : '',
  });
  if (!NET.url) { NET.state = 'off'; NET.error = 'norelay'; if (NET.onError) NET.onError('norelay'); return; }
  netOpen();
}

function netOpen() {
  clearTimeout(NET.timer);
  const q = new URLSearchParams({ id: NET.id, name: NET.name, v: gameVersion() });
  if (NET.create && !NET.joined) q.set('create', '1'); // (only the first time: after that the room is there, or gone)
  if (NET.seq) q.set('since', String(NET.seq));
  if (NET.fresh && !NET.seq) q.set('fresh', '1');
  if (NET.place >= 0 && NET.gid) { q.set('place', String(NET.place)); q.set('rid', NET.gid); } // (the place this device had in a game being resumed)
  let ws;
  try { ws = new WebSocket(`${NET.url}/room/${NET.code}?${q}`); } catch (e) { netRetry(); return; }
  NET.ws = ws;
  // (a new socket gets its full quiet time to say hello: netTick closed one that opened before its first message
  // when the last thing heard was long ago, or never, as on a fresh page, and after four of those gave up as unreachable)
  NET.lastIn = Date.now();
  ws.onmessage = (e) => { if (NET.ws === ws) netIn(e.data); };
  ws.onclose = () => { if (NET.ws === ws) { NET.ws = null; netLink(); netRetry(); } };
  ws.onerror = () => { /* (onclose follows) */ };
}

/** The connection dropped: try again soon (a little longer each time, up to 4 s), unless we've left. */
function netRetry() {
  if (NET.state === 'off') return;
  NET.tries++;
  // Never got in at all after a few tries: the relay can't be reached from here.
  if (!NET.joined && NET.tries >= 4) { netClose(true); NET.error = 'unreachable'; if (NET.onError) NET.onError('unreachable'); return; }
  clearTimeout(NET.timer);
  NET.timer = setTimeout(() => { if (NET.state !== 'off' && !NET.ws) netOpen(); }, Math.min(4000, 300 * NET.tries));
}

/** Leave the room (quietly: no message). */
function netClose(quiet) {
  clearTimeout(NET.timer);
  const ws = NET.ws;
  NET.ws = null; NET.state = 'off';
  if (ws) { try { ws.close(1000, 'bye'); } catch (e) { /* closed */ } }
  if (!quiet) netLink();
}

function netRaw(text) { if (NET.ws && NET.ws.readyState === 1) { NET.ws.send(text); return true; } return false; }

/** Send a message: in the lobby straight away (or not at all); in a game, kept until the connection's back. */
function netSend(msg) {
  const text = JSON.stringify(msg);
  if (text.length > NET_PIECE) {
    const id = NET.seat + '.' + ++NET.partId, n = Math.ceil(text.length / NET_PIECE);
    for (let k = 0; k < n; k++) {
      const part = { t: 'part', id, k, n, s: text.slice(k * NET_PIECE, (k + 1) * NET_PIECE) };
      netSendFrame(JSON.stringify(part));
    }
    return;
  }
  netSendFrame(text);
}

// Send an already framed message. A part's JSON framing can exceed the split threshold.
function netSendFrame(text) {
  if (NET.state === 'game') { if (NET.outbox.length || !netRaw(text)) NET.outbox.push(text); } else netRaw(text);
}

/** The lobby: my name, and (the host) the game's settings and the start. */
function netLobbySend(msg) { netRaw(JSON.stringify(msg)); }

/** Does the relay do this (hello's caps: 'chat', 'prefs')? An older relay does none of them. */
function netCan(cap) { return NET.caps.includes(cap); }

/** Is the relay getting through (connected, and something heard lately)? */
function netLinkOK() { return !!NET.ws && NET.ws.readyState === 1 && Date.now() - NET.lastIn < 4000; }
function netLink() { MP.linkOK = netLinkOK(); if (NET.onLink) NET.onLink(MP.linkOK); }

/**
 * The host's settings as they come in, made safe to show: they are another person's words, and the relay passes them on
 * unread. No text keeps the signs that would end a word in our HTML or a url(), and no count is one a loop could hang on.
 * (Everyone, the host too, gets them this way, so all devices play by the same.)
 */
const NET_MOST = { players: 4, cols: 8, slotsN: 8 };
function netTame(x, depth) {
  if (typeof x === 'string') return x.replace(/[<>"]/g, '');
  if (!x || typeof x !== 'object') return x;
  if ((depth | 0) > 12) return null;
  if (Array.isArray(x)) return x.map((v) => netTame(v, (depth | 0) + 1));
  const o = {};
  for (const k of Object.keys(x)) {
    if (k === '__proto__') continue;
    const v = netTame(x[k], (depth | 0) + 1);
    o[k] = NET_MOST[k] && typeof v === 'number' ? Math.min(Math.max(0, v | 0), NET_MOST[k]) : v;
  }
  return o;
}

function netIn(text) {
  NET.lastIn = Date.now();
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  switch (m.t) {
    case 'hello':
      NET.seat = m.seat; NET.host = m.host; NET.started = m.started; NET.tries = 0; NET.joined = true;
      NET.caps = Array.isArray(m.caps) ? m.caps : [];
      if (!m.started) NET.state = 'lobby';
      else {
        NET.state = 'game';
        if (NET.fresh && !NET.seq) NET.seq = m.seq; // (a reloaded page: the game comes as a snap, not from the log)
        while (NET.outbox.length && netRaw(NET.outbox[0])) NET.outbox.shift();
      }
      netLink();
      return;
    case 'lobby':
      NET.seats = m.seats || []; NET.host = m.host; NET.settings = netTame(m.settings); NET.started = m.started;
      if (Array.isArray(m.players)) NET.players = m.players;
      if (NET.onLobby) NET.onLobby();
      return;
    case 'error':
      NET.error = m.why;
      netClose(true);
      if (NET.onError) NET.onError(m.why);
      return;
    case 'start':
      m.settings = netTame(m.settings);
      NET.state = 'game'; NET.started = true; NET.startMsg = m;
      NET.players = m.players.map((P) => (P ? P.seat : -1));
      NET.me = m.players.findIndex((p) => p && p.seat === NET.seat);
      netRemember(true);
      if (NET.onStart) NET.onStart(m);
      return;
    case 'pong':
      // (the round trip, timed here: the relay's answer carries no clock, and an old one's echoed `at` isn't needed)
      if (NET.pingSent) { NET.ping = Math.round(netClock() - NET.pingSent); NET.pingSent = 0; }
      return;
    default:
  }
  // The game's messages, in the relay's order (once each: a reconnect can bring some again).
  if (m.seq) { if (m.seq <= NET.seq) return; if (NET.seq && m.seq > NET.seq + 1) NET.gaps = (NET.gaps | 0) + 1; NET.seq = m.seq; } // (gaps: what the relay no longer had after a long drop)
  // A chat line (js/polish3.js): never part of the game. (An older relay numbers and logs one sent in a game.)
  if (m.t === 'chat') { if (NET.onChat) NET.onChat(m); return; }
  if (m.t === 'part') {
    if (!NET.parts.has(m.id)) NET.parts.set(m.id, []);
    const ps = NET.parts.get(m.id);
    ps[m.k] = m.s;
    if (ps.filter((x) => x !== undefined).length < m.n) return;
    NET.parts.delete(m.id);
    try { m = { ...JSON.parse(ps.join('')), seq: m.seq, by: m.by }; } catch (e) { return; }
  }
  // (a restore point's question, votes and rollback: the relay says whose seat sent it, so nobody speaks for another)
  if ((m.t === 'rq' || m.t === 'rv' || m.t === 'rx' || m.t === 'roll') && Number.isInteger(m.by) && Array.isArray(NET.players)) m.p = NET.players.indexOf(m.by);
  if (m.t === 'cg') { if (typeof cgmNetIn === 'function') cgmNetIn(m); return; } // (a Contingency campaign: js/contingency-mp-ui.js)
  if ((m.t === 'cur' || m.t === 'mark') && typeof cgmPerson === 'function') m.p = cgmPerson(m.p); // (in a campaign's battle people are numbered by it: js/contingency-mp-play.js)
  if (typeof mpLaunchHold === 'function' && mpLaunchHold(m)) return; // (the start's countdown: held till our game begins)
  if (typeof mpIn === 'function') mpIn(m);
}

/** This device's clock for timing a round trip (ms; steady, unlike Date.now, which a clock change can jump). */
function netClock() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }

/**
 * The keepalive. In the lobby (and on the way in) it's exactly `{"t":"ping"}`, which the relay's runtime answers with
 * `{"t":"pong"}` without waking the room (relay/src/index.js AUTO_PING), so a lobby where nobody does anything sleeps.
 * In a game it carries a field, so the room itself answers it and stays awake through a pause: its message log lives
 * only in memory, for a dropped device to catch up from. (The game's own messages keep it awake the rest of the time.
 * An older relay answers both forms itself.)
 */
function netPingText() { return NET.started ? '{"t":"ping","g":1}' : '{"t":"ping"}'; }

/** Every frame: keep the link alive (a ping now and then), and tell the game whether it's getting through. */
function netTick() {
  if (NET.state === 'off') return;
  const now = Date.now();
  // (a long frame or a page in the background: what came in meanwhile is still queued, so give it a few seconds before
  // calling the socket quiet, rather than drop a good connection after a slow map bake)
  if (now - (NET.tickAt || now) > 2000) NET.lastIn = Math.max(NET.lastIn, now - 8000);
  NET.tickAt = now;
  if (now - NET.pingT > 4000) { NET.pingT = now; NET.pingSent = netClock(); netRaw(netPingText()); }
  // (a socket that went quiet without closing, as a phone's can: start again)
  if (NET.ws && NET.ws.readyState === 1 && now - NET.lastIn > 12000) { const ws = NET.ws; NET.ws = null; try { ws.close(); } catch (e) { /* gone */ } netRetry(); }
  if (MP.on) MP.linkOK = netLinkOK();
}

// Back from the background (a phone unlocked): reconnect at once rather than wait for the retry.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && NET.state !== 'off' && (!NET.ws || NET.ws.readyState > 1)) { NET.tries = 0; NET.ws = null; netOpen(); }
  });
}

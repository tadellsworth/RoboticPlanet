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
  pub: false,        // the lobby is public: on the list of open games (js/online.js)
  shut: false,       // ...it was, and is private again: the code lets nobody new in until the host says so
  open: false,       // joining from that list
  place: -1, gid: '', // (a resumed game: the place this device played in it, and that game's id: js/mprestore.js)
  seq: 0,            // the latest relay message taken in
  outbox: [],        // game messages waiting for the connection to come back
  said: [],          // my own chat lines not sure to have got through (netSay)
  hi: null,          // the socket the relay has said hello on
  tries: 0, timer: 0, lastIn: 0, pingT: 0, ping: 0, error: '', fresh: false, startMsg: null,
  pingSent: 0,       // when the latest keepalive went (performance.now(), this device's own clock); 0: answered
  heard: 0,          // when anything last came from the relay (Date.now(); unlike lastIn, never moved on)
  asked: null,       // the socket being asked whether it's dead (netQuiet)
  overAt: 0,         // when this device saw the game end (netResting)
  lost: false,       // back after so long that what we missed is gone: the game itself is asked for (netCatchUp)
  parts: new Map(),  // big messages coming in pieces: id → { at, ps }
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
  const src = [simStep, typeof ugRock === 'function' ? ugRock : 0, dispatch, nextPaveTile, ropeEndBlocked, newGame, aiSearchSpot, applyOrder, hashState, serializeGame, deserializeGame, mpBeginTurn].map(String).join('|') + Object.keys(ORDERS).join(',') + JSON.stringify([ORDER_ARGS, ORDER_WORK]) + JSON.stringify(BDEFS).length + JSON.stringify(BOTS).length + JSON.stringify(SIZE_PRESETS) + JSON.stringify(TECHS) + JSON.stringify(REFITS) + (typeof cgmVersion === 'function' ? cgmVersion() : '') + (typeof tiVersion === 'function' ? tiVersion() : '') + (typeof ucVersion === 'function' ? ucVersion() : '') + (typeof BROCK === 'object' ? JSON.stringify([BROCK, BTRUCK]) : ''); // (the upgrade tables: builds that differ in them refuse to pair; Contingency's rules; where Titanium lies; the Underway; and Blackrock)
  let h = 2166136261;
  for (let k = 0; k < src.length; k++) h = Math.imul(h ^ src.charCodeAt(k), 16777619);
  NET.ver = (h >>> 0).toString(36);
  return NET.ver;
}

function netRandomCode() { let s = ''; for (let k = 0; k < 5; k++) s += NET_CODES[Math.floor(Math.random() * NET_CODES.length)]; return s; }
function netRandomId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

/**
 * A token of this device for this one room, so a player the host removed can't walk straight back in (relay, kick):
 * made up at random and kept for the last few rooms, so nobody can tell from two of them that they're one device.
 */
function netRoomToken() {
  try {
    const all = JSON.parse(localStorage.getItem('terrafall.rooms') || '[]').filter(Array.isArray), had = all.find((x) => x[0] === NET.code);
    const token = had ? String(had[1]) : netRandomId() + netRandomId();
    localStorage.setItem('terrafall.rooms', JSON.stringify([[NET.code, token], ...all.filter((x) => x !== had)].slice(0, 20)));
    return token;
  } catch (e) { return ''; } // (storage blocked)
}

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
    state: 'connecting', me: -1, seat: -1, host: -1, seats: [], settings: null, started: false, seq: 0, outbox: [], said: [], hi: null,
    tries: 0, downAt: 0, error: '', fresh: !!o.fresh, create: !!o.create, open: !!o.open, pub: false, shut: false, joined: false, startMsg: null, parts: new Map(), caps: [],
    overAt: 0, heard: 0, lost: false,
    players: null, place: Number.isInteger(o.place) ? o.place : -1, gid: typeof o.gid === 'string' ? o.gid.slice(0, 24) : '',
  });
  MP.gap = false;
  if (!NET.url) { NET.state = 'off'; NET.error = 'norelay'; if (NET.onError) NET.onError('norelay'); return; }
  netOpen();
}

function netOpen() {
  clearTimeout(NET.timer);
  const q = new URLSearchParams({ id: NET.id, name: NET.name, v: gameVersion() });
  if (NET.create && !NET.joined) q.set('create', '1'); // (only the first time: after that the room is there, or gone)
  if (NET.open && !NET.joined) q.set('open', '1'); // (from the list of open games: only if it still has a place)
  q.set('dev', netRoomToken());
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
  setTimeout(() => { if (NET.ws === ws && ws.readyState === 0) netQuiet(ws); }, NET_TRY);
}

const NET_TRY = 10e3; // a try to connect that hasn't got through by now hangs: it's let go, and the next one begins (never two at once)
/**
 * The connection dropped: try again soon (a little longer each time, up to 4 s), unless we've left. After NET_SOON of
 * that the server is down or out of reach, not a blip: every half a minute then, and after ten minutes every two (a page
 * left open all day must not knock every 4 s). Looking at the page again, or the network coming back, tries at once.
 */
const NET_SOON = 120e3;
function netWait() {
  const down = NET.downAt ? Date.now() - NET.downAt : 0;
  return down > 600e3 ? 120e3 : down > NET_SOON ? 30e3 : Math.min(4000, 300 * NET.tries);
}
function netRetry() {
  if (NET.state === 'off') return;
  NET.tries++;
  if (!NET.downAt) NET.downAt = Date.now();
  // Never got in at all after a few tries: the relay can't be reached from here.
  if (!NET.joined && NET.tries >= 4) { netClose(true); NET.error = 'unreachable'; if (NET.onError) NET.onError('unreachable'); return; }
  clearTimeout(NET.timer);
  NET.timer = setTimeout(() => { if (NET.state !== 'off' && !NET.ws) netOpen(); }, netWait());
}

/** Leave the room (quietly: no message). */
function netClose(quiet) {
  clearTimeout(NET.timer);
  const ws = NET.ws, early = NET.state === 'connecting' && !NET.fresh;
  NET.ws = null; NET.state = 'off';
  if (ws && early && ws.readyState < 2) netBye(ws);
  else if (ws) { try { ws.close(1000, 'bye'); } catch (e) { /* closed */ } }
  if (!quiet) netLink();
}
/**
 * Given up before the relay had answered (Back while joining): it may have a seat for us by now, and a line just cut would
 * leave it standing empty in the lobby. So this line stays until the relay says hello, says we're leaving, and closes.
 */
function netBye(ws) {
  const end = () => { clearTimeout(late); ws.onmessage = ws.onclose = null; try { ws.close(1000, 'bye'); } catch (e) { /* closed */ } };
  const late = setTimeout(end, 8000);
  ws.onclose = end;
  ws.onmessage = (e) => {
    let m = null;
    try { m = JSON.parse(e.data); } catch (x) { return; }
    if (!m || (m.t !== 'hello' && m.t !== 'error')) return;
    if (m.t === 'hello' && !m.started) { try { ws.send('{"t":"leave"}'); } catch (x) { /* closed */ } }
    end();
  };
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

/**
 * Send a chat message (js/polish3.js; it has an id). The relay hands it on but doesn't keep it, and a connection that dies without
 * closing is noticed only after a while (netTick): what was said into it would be lost without a word. So it's kept (NET.said)
 * until something has come over the same socket well after it; after the next hello those not sure to have got through go again
 * (whoever has one already shows it once: chatIn), no faster than the relay takes them. Not in NET.outbox: when a silence ends
 * by itself, with no hello, the orders after it would wait there too.
 */
const NET_SURE = 4000, NET_SAYS = [5, 6000]; // (ms: a line slower than that counts as down, netLinkOK; and lines in that many ms. The relay drops a seventh in 5 s without a word, by when they reach it, so there is a second over for a slow way there)
function netSay(msg) {
  const x = { text: JSON.stringify(msg), ws: null, at: 0 };
  NET.said.push(x);
  netSaid();
  return x;
}
/** Has the relay said hello on the line there is now? */
function netUp() { return !!NET.ws && NET.hi === NET.ws && NET.ws.readyState === 1; }
/** Does my chat line x wait for the connection? */
function netSayWaits(x) { return !netUp() && NET.said.includes(x); }
/** Send the chat lines that haven't gone over this line yet, and forget the ones that got through. */
function netSaid() {
  if (!NET.said.length || !netUp()) return;
  const now = Date.now();
  NET.said = NET.said.filter((x) => x.ws !== NET.ws || x.at > NET.heard - NET_SURE);
  NET.saidAt = (NET.saidAt || []).filter((t) => t <= now && now - t < NET_SAYS[1]);
  for (const x of NET.said) if (x.ws !== NET.ws) {
    if (NET.saidAt.length >= NET_SAYS[0] || !netRaw(x.text)) return;
    x.ws = NET.ws; x.at = now; NET.saidAt.push(now);
  }
}

/** The lobby: my name, and (the host) the game's settings and the start. */
function netLobbySend(msg) { netRaw(JSON.stringify(msg.settings ? { ...msg, settings: netTame(msg.settings) } : msg)); }

/** Does the relay do this (hello's caps: 'chat', 'prefs')? An older relay does none of them. */
function netCan(cap) { return NET.caps.includes(cap); }

/** Is the relay getting through (connected, and something heard lately)? */
function netLinkOK() { return !!NET.ws && NET.ws.readyState === 1 && Date.now() - NET.lastIn < 4000; }
function netLink() { MP.linkOK = netLinkOK(); if (NET.onLink) NET.onLink(MP.linkOK); }

/**
 * The host's settings as they come in (and go out), made safe to show: they are another person's words. (The relay refuses
 * any with markup in them; an older one passes them on unread.) No text keeps the signs that would end a word in our HTML or a url(), and no count is one a loop could hang on.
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

/** ...and nothing in them this version of the game doesn't have (js/mpui.js mpKnown): a name off a list, a count, a map. */
function netSettings(st) { st = netTame(st); return typeof mpKnown === 'function' ? mpKnown(st) : st; }

const NET_OWN = ['hello', 'lobby', 'error', 'start', 'pong', 'note', 'friend'];
const NET_PART_MS = 180e3; // a big message none of whose pieces has come for this long isn't coming any more
function netIn(text) {
  const quiet = NET.heard ? Date.now() - NET.heard : 0; // (how long nothing had come)
  NET.lastIn = NET.heard = Date.now();
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  // (the relay's own words carry no seat: one that does is another player's, passed on by an older relay)
  if (!m || (NET_OWN.includes(m.t) && m.by !== undefined)) return;
  switch (m.t) {
    case 'hello':
      NET.lost = !!m.started && NET.seq > 0 && m.seq - NET.seq >= NET_SKIP && quiet > NET_REST - 20e3 && netMine();
      NET.seat = m.seat; NET.host = m.host; NET.started = m.started; NET.tries = 0; NET.downAt = 0; NET.joined = true;
      NET.hi = NET.ws;
      NET.hosted = false; // (back in the lobby: whoever stood in as host may have set it otherwise: renderLobby)
      NET.caps = Array.isArray(m.caps) ? m.caps : [];
      if (!m.started) NET.state = 'lobby';
      else {
        NET.state = 'game';
        if (NET.fresh && !NET.seq) NET.seq = m.seq; // (a reloaded page: the game comes as a snap, not from the log)
        while (NET.outbox.length && netRaw(NET.outbox[0])) NET.outbox.shift();
      }
      if (!m.started && typeof medalSend === 'function') medalSend(); // (js/medals.js)
      netSaid();
      netLink();
      return;
    case 'lobby':
      // (the host first, then by seat: everything that deals places and colours goes by this order, and the host may have
      // any seat: when one leaves, whoever has waited longest takes over)
      NET.seats = (m.seats || []).slice().sort((a, b) => (b.seat === m.host) - (a.seat === m.host)); NET.host = m.host; NET.settings = netSettings(m.settings); NET.started = m.started; NET.pub = !!m.pub; NET.shut = !!m.shut;
      if (Array.isArray(m.players)) NET.players = m.players;
      if (NET.onLobby) NET.onLobby();
      netCatchUp();
      return;
    case 'error': { // (day: the server's free day is used up; seats: enough people from this connection in public games. An older page hears 'busy')
      const why = m.day ? 'day' : m.seats ? 'seats' : m.why;
      NET.error = why; NET.state = 'off'; // (refused: there's no seat to give back)
      netClose(true);
      if (NET.onError) NET.onError(why);
      return;
    }
    case 'start':
      m.settings = netSettings(m.settings);
      NET.state = 'game'; NET.started = true; NET.startMsg = m;
      NET.players = m.players.map((P) => (P ? P.seat : -1));
      NET.me = m.players.findIndex((p) => p && p.seat === NET.seat);
      netRemember(!(MP.on && S && S.winner >= 0 && !S.contingency)); // (the line back on the end screen: that game is over, nothing to rejoin)
      if (NET.onStart) NET.onStart(m);
      return;
    case 'friend': if (typeof frSeat === 'function') frSeat(m); return; // (Add friend, answered: js/friends.js)
    case 'pong':
      // (the round trip, timed here: the relay's answer carries no clock, and an old one's echoed `at` isn't needed)
      if (NET.pingSent) { NET.ping = Math.round(netClock() - NET.pingSent); NET.pingSent = 0; }
      return;
    case 'note': // (the host's game couldn't go on the list of open games; or it's ours now, and private again: js/online.js)
      if (m.why === 'left') { if (typeof onlineLeft === 'function') onlineLeft(); return; }
      if (m.why === 'pauses') { if (typeof toast === 'function' && NET.state === 'game') toast('You\'ve paused too often in a short time: you can pause again in a minute.', 'warn'); return; } // (the relay didn't pass it on)
      if (m.why === 'away') { if (typeof toast === 'function' && NET.state === 'game') toast('The game can’t go back right now: every player has to agree, and one of them is not at the game. Ask again once they’re back.', 'warn'); return; }
      if (NET.shut && typeof onlineLeft === 'function') onlineLeft('off');
      if (typeof mpMsg === 'function' && NET.state === 'lobby') mpMsg('Private: there are too many public games right now, or too many from your connection. Try again in a while.');
      return;
    default:
  }
  // The game's messages, in the relay's order (once each: a reconnect can bring some again).
  if (m.seq) { if (m.seq <= NET.seq) return; if (NET.seq && m.seq > NET.seq + 1) { NET.gaps = (NET.gaps | 0) + 1; MP.gap = true; } NET.seq = m.seq; } // (gaps: what the relay no longer had after a long drop, or a restart)
  // A chat line (js/polish3.js): never part of the game. (An older relay numbers and logs one sent in a game.)
  if (m.t === 'chat') { if (NET.onChat) NET.onChat(m); return; }
  if (m.t === 'part') { // (pieces numbered as netSend numbers them: anything else would be walked through for ever)
    if (!Number.isInteger(m.n) || m.n < 1 || m.n > 1000 || !Number.isInteger(m.k) || m.k < 0 || m.k >= m.n || typeof m.s !== 'string') return;
    if (!NET.parts.has(m.id)) {
      for (const [id, o] of NET.parts) if (NET.lastIn - o.at > NET_PART_MS) NET.parts.delete(id); // (its sender's line broke halfway, or the relay kept the rest)
      NET.parts.set(m.id, { at: 0, ps: [] });
    }
    const o = NET.parts.get(m.id), ps = o.ps;
    o.at = NET.lastIn;
    ps[m.k] = m.s;
    if (ps.filter((x) => x !== undefined).length < m.n) return;
    NET.parts.delete(m.id);
    try { m = { ...JSON.parse(ps.join('')), seq: m.seq, by: m.by }; } catch (e) { return; }
    if (m.t === 'drop' || m.t === 'pause') return; // (never that long: in pieces only to get past an older relay)
    // (in pieces the relay couldn't read it: nobody gives another's orders this way either)
    if ((m.t === 'turn' || m.t === 'want' || m.t === 'rejoin') && Array.isArray(NET.players)) m.p = NET.players.indexOf(m.by);
  }
  if (m.t === 'snap' && Number.isInteger(m.by) && Array.isArray(NET.players)) m.from = NET.players.indexOf(m.by); // (nor sends a game in another's name)
  // (a restore point's question, votes and rollback: the relay says whose seat sent it, so nobody speaks for another)
  if ((m.t === 'rq' || m.t === 'rv' || m.t === 'rx' || m.t === 'roll') && Number.isInteger(m.by) && Array.isArray(NET.players)) m.p = NET.players.indexOf(m.by);
  if (m.t === 'cg') { if (typeof cgmNetIn === 'function') cgmNetIn(m); return; } // (a Contingency campaign: js/contingency-mp-ui.js)
  if ((m.t === 'cur' || m.t === 'mark') && typeof cgmPerson === 'function') m.p = cgmPerson(m.p); // (in a campaign's battle people are numbered by it: js/contingency-mp-play.js)
  if (typeof mpLaunchHold === 'function' && mpLaunchHold(m)) return; // (the start's countdown: held till our game begins)
  if (typeof mpIn === 'function') mpIn(m);
  if (m.t === 'want') netAnswer(m.p);
}

/* ---- a game at rest (netResting) lets the room sleep, and with it goes what a player away has missed ---- */

const NET_SKIP = 5e5; // (a room that wakes without its messages numbers on a million higher: relay/src/index.js SEQ_SKIP)
/** Is an ordinary game under way here (not a Contingency campaign's, whose own messages say how it stands)? */
function netMine() { return MP.on && !!S && !S.contingency && !(NET.startMsg && NET.startMsg.settings && NET.startMsg.settings.cg); }
/** Is another player of this game connected (by place, or anyone)? */
function netHere(p) { const L = NET.players || []; return NET.seats.some((s) => s.on && s.seat !== NET.seat && (p === undefined ? L.includes(s.seat) : L[p] === s.seat)); }
/** Has the player at place p gone: their page closed, or their line? */
function netGone(p) { return netMine() && NET.seats.length > 0 && !netHere(p); }

/**
 * Back in a game whose messages are gone (NET.lost): take it as a reloaded page does, whole, from a player who has it
 * (lockstep.js mpAsk). With nobody else here the game on this screen is all there is, and whoever comes next asks for it.
 */
function netCatchUp() {
  if (MP.on && MPJ.on && !netHere() && netMine()) mpGiveUp(); // (they went before they could send it: on with what we have)
  if (!NET.lost) return;
  NET.lost = false;
  if (!netMine() || MPJ.on || S.winner >= 0 || NET.me < 0) return; // (over: nothing more to know)
  if (netHere()) { mpAsk(); return; }
  // Alone, so this game goes on. My last few turns may have been lost with the line, and never come back now: said again
  // (whoever comes gets them with the game), and taken as said, or my own game would wait for me for ever. And whether
  // it's paused, and whose my colony is: I may have missed that, and the relay must know it as I do.
  if (!mpAINow(MP.me)) netSend({ t: 'rejoin', p: MP.me });
  if (!mpAINow(MP.me)) for (let T = MP.turn; T <= MP.sentTo; T++) if (!(MP.packets.get(T) && MP.packets.get(T).has(MP.me))) {
    const m = MP.mine.get(T) || { t: 'turn', p: MP.me, turn: T, d: MP.d, e: MP.epoch, o: [] };
    netSend(m); mpIn({ ...m });
  }
  mpPause(MP.paused, MP.pausedIdle);
}

/**
 * Player p has asked for the game. The lockstep answers in one that runs, and in a paused one if the first player in line
 * is here to do it (and in one that an error has stopped for everyone: mpBroken); a game that is over stands still, so there
 * it's this: the first of us who is connected sends it.
 */
function netAnswer(p) {
  if (!netMine() || MPJ.on || p === MP.me || !(MP.paused || S.winner >= 0 || mpBroken() === 'all')) return;
  const live = mpLive().filter((q) => q !== p), first = [...live, ...MP.humans.filter((q) => q !== p)].find((q) => q === MP.me || netHere(q));
  if (first === MP.me && (S.winner >= 0 || live[0] !== MP.me)) mpSendSnapshot(MP.turn, [p], true, hashState());
}

/** This device's clock for timing a round trip (ms; steady, unlike Date.now, which a clock change can jump). */
function netClock() { return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(); }

/**
 * The keepalive. In the lobby (and on the way in) it's exactly `{"t":"ping"}`, which the relay's runtime answers with
 * `{"t":"pong"}` without waking the room (relay/src/index.js AUTO_PING), so a lobby where nobody does anything sleeps.
 * In a game it carries a field, so the room itself answers it and stays awake: its message log lives only in memory,
 * for a dropped device to catch up from. (The game's own messages keep it awake the rest of the time. An older relay
 * answers both forms itself.) But a game that has stood still for NET_REST, paused, over or stopped by an error, has nothing new to say, so
 * there the room may sleep too: a paused game or an end screen left open overnight costs nothing. A player who is away
 * needs no log either if their page is as new as this one: back after that long it asks for the game itself (netCatchUp),
 * and their coming back wakes the room and reaches this page as any message does. (An older page can't: for one of those
 * the pings keep the room awake until it's back. So they do for a Contingency campaign's battle.)
 */
const NET_REST = 120e3;
function netPingText() { return NET.started && !netResting() ? '{"t":"ping","g":1}' : '{"t":"ping"}'; }
function netResting() {
  if (!MP.on || S.contingency || (typeof MPJ === 'object' && MPJ.on)) return false;
  if (!(S.winner >= 0)) NET.overAt = 0; else if (!NET.overAt) NET.overAt = Date.now();
  const since = NET.overAt || (MP.paused ? MP.pausedAt : mpBroken() ? MP.brokeAt : 0);
  return since > 0 && Date.now() - since > NET_REST && NET.seats.length > 0 && NET.seats.every((s) => s.on || s.v === gameVersion());
}

/**
 * Socket `ws` has been quiet for long: is it dead, or has the page had no time to read it? With slow frames and somebody typing
 * a browser puts off everything else, for a minute and more. So the page first posts a message to itself, which waits behind
 * what the line has brought: if something was heard by the time it's read, the line is good (tools/net-busy-e2e.js). So for a
 * try that seems to hang (netOpen): it may have got through while the page was busy.
 */
function netQuiet(ws) {
  if (NET.asked === ws) return;
  const heard = NET.heard, trying = ws.readyState === 0, end = () => {
    if (NET.asked === ws) NET.asked = null;
    if (NET.ws !== ws || NET.heard !== heard || (trying && ws.readyState === 1)) return; // (through after all)
    NET.ws = null;
    try { ws.close(); } catch (e) { /* gone */ }
    netLink(); netRetry();
  };
  if (typeof MessageChannel === 'undefined') { end(); return; }
  const C = new MessageChannel();
  NET.asked = ws;
  C.port1.onmessage = () => { C.port1.close(); end(); };
  C.port2.postMessage(0);
}

/** Every frame: keep the link alive (a ping now and then), and tell the game whether it's getting through. */
function netTick() {
  if (NET.state === 'off') return;
  const now = Date.now();
  // (a long frame or a page in the background: what came in meanwhile is still queued, so give it a few seconds before
  // calling the socket quiet, rather than drop a good connection after a slow map bake)
  if (now - (NET.tickAt || now) > 2000) NET.lastIn = Math.max(NET.lastIn, now - 8000);
  NET.tickAt = now;
  netSaid();
  if (now - NET.pingT > 4000) { NET.pingT = now; NET.pingSent = netClock(); netRaw(netPingText()); }
  // (a socket that went quiet without closing, as a phone's can: start again)
  if (NET.ws && NET.ws.readyState === 1 && now - NET.lastIn > 12000) netQuiet(NET.ws);
  if (MP.on) MP.linkOK = netLinkOK();
}

// Back from the background (a phone unlocked): reconnect at once rather than wait for the retry.
function netAgain() { if (NET.state !== 'off' && (!NET.ws || NET.ws.readyState > 1)) { NET.tries = 0; NET.ws = null; netOpen(); } }
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') netAgain();
  });
  window.addEventListener('online', netAgain); // (the network is back)
}

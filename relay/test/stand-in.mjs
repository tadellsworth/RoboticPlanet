// Stand-ins for the Cloudflare runtime a relay room (src/index.js, Room) runs in, for tests in Node: the room's state
// (ctx: storage, alarms, the Hibernation API's sockets and their tags) and a device's connection to it.
//   const ctx = roomState(); const room = new Room(ctx, {});
//   const A = await connect(room, { id: 'a', name: 'Tad', create: '1' });  A.say({ t: 'ping' }); A.last('pong')
//   (opts: code, the room's code; ip, the device's address; out, a list that gets each message's text too; linger, a
//   socket the room closes stays open, as one whose closing handshake hasn't finished)
//   const woken = await sleep(room)   the same room after a sleep: a new object on the same storage and sockets
//   const W = world()   a Board and rooms that can reach each other (board.js); W.room(code) makes or finds one,
//   await W.page({ ip, list }) is an open page's line to the Board (list: one showing the list, which asks for it each time it
//   has changed, as js/online.js does), W.settle() lets what's under way finish
globalThis.Response = class { constructor(body, o) { this.body = body; this.status = (o && o.status) || 200; } async json() { return JSON.parse(this.body); } };

export function roomState() {
  const data = new Map(), sockets = [];
  return {
    sockets, data, alarm: null,
    storage: {
      async get(k) { return data.has(k) ? structuredClone(data.get(k)) : undefined; },
      put(k, v) { data.set(k, structuredClone(v)); return Promise.resolve(); },
      async deleteAll() { data.clear(); },
      async delete(k) { return data.delete(k); },
      async getAlarm() { return this.owner ? this.owner.alarm : null; },
      setAlarm(t) { this.owner.alarm = t; return Promise.resolve(); },
    },
    acceptWebSocket(ws, tags) { ws.tags = tags || []; sockets.push(ws); },
    getWebSockets(t) { return sockets.filter((w) => !w.closed && (!t || w.tags.includes(t))); },
    blockConcurrencyWhile(f) { return f(); },
    setWebSocketAutoResponse() {},
    getWebSocketAutoResponseTimestamp() { return new Date(Date.now()); }, // (every page still here pings: a test of a line gone dead says otherwise)
  };
}

/** A page's or a device's end of a socket as the object sees it, and a way to speak to it (host: { room } the object now). */
function line(host, got, opts = {}) {
  const server = {
    closed: false, att: null, code: 0, host,
    get room() { return host.room; }, set room(r) { host.room = r; },
    send(t) { if (this.closed) return; got.push(JSON.parse(t)); if (opts.out) opts.out.push(t); },
    close(c) { if (this.closed || this.closing) return; this.code = c || 1000; if (opts.linger) { this.closing = true; return; } this.closed = true; server.room.webSocketClose(server, c || 1000); },
    serializeAttachment(a) { this.att = structuredClone(a); },
    deserializeAttachment() { return this.att && structuredClone(this.att); },
  };
  return server;
}

/** A device's connection: what the room sends it (got; out too, as text, when given), and a way to speak to it. */
export async function connect(room, q, opts = {}) {
  const got = [], code = opts.code || 'ABCDE';
  const server = line({ room }, got, opts);
  room.ctx.storage.owner = room.ctx;
  globalThis.WebSocketPair = function () { return { 0: {}, 1: server }; };
  const headers = { upgrade: 'websocket', 'cf-connecting-ip': opts.ip || '10.0.0.1' };
  await room.fetch({ url: `http://relay/room/${code}?` + new URLSearchParams(q), headers: { get: (k) => headers[k.toLowerCase()] ?? null } });
  return {
    server, got,
    sayText: (t) => server.room.webSocketMessage(server, t),
    say: (m) => server.room.webSocketMessage(server, JSON.stringify(m)),
    drop: () => server.close(1006),
    last: (t) => [...got].reverse().find((m) => m.t === t),
    all: (t) => got.filter((m) => m.t === t),
  };
}

/**
 * The room after a sleep: a new object, rebuilt from storage and the sockets' tags; the sockets now speak to it. (Nothing
 * sleeps while a timer runs, so a change waiting to be stored is stored first. crash: a restart, which waits for nothing.)
 */
export async function sleep(room, crash) {
  if (room.saveT && !crash) room.save();
  if (room.saveT) { clearTimeout(room.saveT); room.saveT = 0; room.save = () => {}; }
  const woken = new room.constructor(room.ctx, room.env);
  await woken.ready;
  for (const w of room.ctx.sockets) w.room = woken;
  return woken;
}

/**
 * A Board and the rooms that report to it, each able to reach the other as Durable Objects do (env.BOARD, env.ROOMS).
 * Room, Board: the classes. page() is the other end of an open page's socket; calls: what the rooms told the Board; asks: what
 * they asked it (/seat).
 */
export function world(Room, Board) {
  const rooms = new Map(), W = { calls: [], asks: [] }, stub = (o) => ({ fetch: async (u, i) => { await null; return o().fetch({ url: u.url || u, headers: { get: () => null }, json: async () => JSON.parse(i.body) }); } });
  const env = { ROOMS: { idFromName: (c) => c, get: (c) => stub(() => W.room(c)) }, BOARD: { idFromName: (c) => c, get: () => { const s = stub(() => W.board); return { fetch: (u, i) => { (String(u).endsWith('/seat') ? W.asks : W.calls).push(JSON.parse(i.body)); if (W.down) throw new Error('down'); return s.fetch(u, i); } }; } } };
  const make = (C) => { const ctx = roomState(); ctx.storage.owner = ctx; return new C(ctx, env); };
  W.board = make(Board);
  W.room = (code) => { if (!rooms.has(code)) rooms.set(code, make(Room)); return rooms.get(code); };
  // (for tests in real time: rings each object's alarm when it's due; returns a way to stop)
  W.run = () => { const t = setInterval(() => { for (const o of [W.board, ...rooms.values()]) if (o.ctx.alarm && o.ctx.alarm <= Date.now()) { o.ctx.alarm = null; o.alarm(); } }, 100); return () => clearInterval(t); };
  W.sleepRoom = async (code, crash) => { const r = await sleep(W.room(code), crash); rooms.set(code, r); return r; };
  W.sleepBoard = async () => { W.board = await sleep(W.board); };
  W.settle = async () => { for (let k = 0; k < 12; k++) await new Promise((r) => setImmediate(r)); };
  W.page = async (o = {}) => {
    const got = [];
    let held = -1;
    if (o.list) got.push = (m) => { Array.prototype.push.call(got, m); if (m.t === 'games') held = m.v; else if (m.t === 'gone' && m.v === held + 1) held = m.v; else if (m.v !== held) server.room.webSocketMessage(server, '{"t":"list"}'); };
    const server = line({ room: W.board }, got, o), headers = { upgrade: 'websocket', 'cf-connecting-ip': o.ip || '10.1.0.' + (W.pages = (W.pages || 0) + 1) };
    globalThis.WebSocketPair = function () { return { 0: {}, 1: server }; };
    const r = await W.board.fetch({ url: 'http://relay/online', headers: { get: (k) => headers[k.toLowerCase()] ?? null } });
    return { server, got, status: r.status, say: (m) => server.room.webSocketMessage(server, JSON.stringify(m)), drop: () => server.close(1006), last: (t) => [...got].reverse().find((m) => m.t === t), all: (t) => got.filter((m) => m.t === t) };
  };
  return W;
}

// Stand-ins for the Cloudflare runtime a relay room (src/index.js, Room) runs in, for tests in Node: the room's state
// (ctx: storage, alarms, the Hibernation API's sockets and their tags) and a device's connection to it.
//   const ctx = roomState(); const room = new Room(ctx, {});
//   const A = await connect(room, { id: 'a', name: 'Tad', create: '1' });  A.say({ t: 'ping' }); A.last('pong')
//   (opts: code, the room's code; ip, the device's address; out, a list that gets each message's text too; linger, a
//   socket the room closes stays open, as one whose closing handshake hasn't finished)
//   const woken = await sleep(room)   the same room after a sleep: a new object on the same storage and sockets
globalThis.Response = class { constructor(body, o) { this.status = o && o.status; } };

export function roomState() {
  const data = new Map(), sockets = [];
  return {
    sockets, data, alarm: null,
    storage: {
      async get(k) { return data.has(k) ? structuredClone(data.get(k)) : undefined; },
      put(k, v) { data.set(k, structuredClone(v)); return Promise.resolve(); },
      async deleteAll() { data.clear(); },
      setAlarm(t) { this.owner.alarm = t; return Promise.resolve(); },
    },
    acceptWebSocket(ws) { sockets.push(ws); },
    getWebSockets() { return sockets.filter((w) => !w.closed); },
    blockConcurrencyWhile(f) { return f(); },
    setWebSocketAutoResponse() {},
  };
}

/** A device's connection: what the room sends it (got; out too, as text, when given), and a way to speak to it. */
export async function connect(room, q, opts = {}) {
  const got = [], code = opts.code || 'ABCDE';
  const server = {
    closed: false, att: null, code: 0,
    send(t) { if (this.closed) return; got.push(JSON.parse(t)); if (opts.out) opts.out.push(t); },
    close(c) { if (this.closed || this.closing) return; this.code = c || 1000; if (opts.linger) { this.closing = true; return; } this.closed = true; server.room.webSocketClose(server, c || 1000); },
    serializeAttachment(a) { this.att = structuredClone(a); },
    deserializeAttachment() { return this.att && structuredClone(this.att); },
  };
  server.room = room;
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

/** The room after a sleep: a new object, rebuilt from storage and the sockets' tags; the sockets now speak to it. */
export async function sleep(room) {
  const woken = new room.constructor(room.ctx, room.env);
  await woken.ready;
  for (const w of room.ctx.sockets) w.room = woken;
  return woken;
}

// Whole games between make-believe devices, for tests in Node: each runs the page's real js/net.js and js/lockstep.js (in a
// vm, over a stand-in for the game itself: a few numbers that orders and time change) against the relay's real Room, on a
// clock of the test's own, with lines that are slow, uneven, break and lose what was on its way.
//   const G = await game(Room, { people: 3, page: folder with js/, relay: ..., seed })   a lobby, started
//   await G.run(60)     a minute goes by
//   G.D[0]              a device: .eval('MP.turn'), .cut(ms) its line goes dead both ways, .close() it closes, .reload(),
//                       .leave(), .hide(true) its page stops running
//   await pass(60e3)    the same clock for a test without a game: a minute goes by (virtual() first)
//   G.refused           what the rules (src/play.js) didn't pass on: [{ p, m }]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { roomState, sleep } from './stand-in.mjs';

const real = { now: Date.now, set: globalThis.setTimeout, clear: globalThis.clearTimeout };
let clock = 0, queue = [], ids = 0;
const START = 1.8e12;
function at(ms, f) { const e = { t: clock + Math.max(0, ms), id: ++ids, f }; let k = queue.length; while (k && (queue[k - 1].t > e.t)) k--; queue.splice(k, 0, e); return e.id; }
const cancel = (id) => { queue = queue.filter((e) => e.id !== id); };
/** From here on the clock is the test's (and back: real()). */
export function virtual(on = true) {
  if (on) { Date.now = () => START + clock; globalThis.setTimeout = (f, ms) => at(ms || 0, f); globalThis.clearTimeout = cancel; } else { Date.now = real.now; globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; queue = []; }
}
const breathe = () => new Promise((r) => setImmediate(r));

/** A while goes by on the test's clock, in steps, and what was waiting for it happens (each: called after every step). */
export async function pass(ms, step = 1000, each = null) {
  const end = clock + ms;
  while (clock < end) {
    const stop = Math.min(end, clock + step);
    while (queue.length && queue[0].t <= stop) { const e = queue.shift(); clock = Math.max(clock, e.t); await e.f(); }
    clock = stop;
    if (each) await each();
  }
  await breathe();
}

const GAME = `
  var SIM_STEP = 1 / 30, GAME_PACE = 0.85, ME = 0, S = null, PAD = '';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function allies() { return false; }
  function newGame(n) { S = { players: Array.from({ length: n }, (_, id) => ({ id, ai: false, out: false, x: id })), tick: 0, time: 0, winner: -1, sum: 1, msgs: [], pad: PAD }; }
  function simStep(dt) { S.tick++; S.time += dt; for (const P of S.players) P.x = (Math.imul(P.x, 31) + (P.ai ? 7 : 1)) | 0; }
  function applyOrder(c, name, args, by) { const P = S.players[c]; if (!P) return { ok: false }; P.x = (Math.imul(P.x, 33) + args[0]) | 0; S.sum = (Math.imul(S.sum, 65599) + args[0] + c * 7 + (by | 0)) | 0; return { ok: true }; }
  const ORDER_WORK = { room: 900, turn: 25 }; function orderCost() { return 1; } // (what orders cost: js/orders.js, which js/lockstep.js counts by)
  function hashState() { let h = S.sum ^ S.tick; for (const P of S.players) h = (Math.imul(h, 16777619) + P.x + (P.ai ? 3 : 0)) | 0; return h; }
  function serializeGame() { return JSON.stringify(S); }
  function deserializeGame(t) { const o = JSON.parse(t); if (o.bad) throw new Error('Unsupported save'); S = o; }
`;
const code = new Map();
const script = (file) => { if (!code.has(file)) code.set(file, new vm.Script(readFileSync(file, 'utf8'), { filename: file })); return code.get(file); };

function rng(seed) { let s = seed | 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; let t = s ^ (s >>> 12); t = Math.imul(t, 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; }; }

export async function game(Room, { people = 2, page, seed = 1, lag = [30, 90], pad = 0, settings = { mode: 'versus' }, env = {}, name = 'GAMES', Play = null, open = false } = {}) {
  const R = rng(seed), ctx = roomState(), G = { D: [], refused: [], ctx, R, seen: new Map(), odd: [], room: new Room(ctx, env) };
  ctx.storage.owner = ctx;
  if (Play) for (const f of ['take', 'part']) {
    const was = Play.prototype[f].plain || Play.prototype[f];
    Play.prototype[f] = function (m, p, ...x) { const copy = JSON.stringify(m), r = was.call(this, m, p, ...x); if ((!r || r.note) && !(f === 'take' && this.inPart)) G.refused.push({ p, at: clock, m: JSON.parse(copy) }); return r; };
    Play.prototype[f].plain = was;
  }
  const device = (k) => {
    const D = { k, id: 'dev' + k, deadTill: 0, lag: lag[0] + R() * (lag[1] - lag[0]), hidden: false, sock: null, orders: 0 };
    const boot = (opts) => {
      const c = D.c = vm.createContext({ console, URLSearchParams, JSON, Math, performance: { now: () => clock }, setTimeout: (f, ms) => at(ms || 0, f), clearTimeout: cancel, Date: { now: () => START + clock }, out: (x) => x });
      c.location = { protocol: 'https:', hostname: 'game.test', search: '' };
      c.WebSocket = class {
        constructor(url) {
          this.readyState = 0; this.way = { up: [], down: [] }; D.sock = this;
          const me = this;
          me.server = {
            closed: false, att: null,
            send(t) { if (!this.closed) me.come(() => { if (me.onmessage) me.onmessage({ data: t }); }); },
            close(c0) { if (this.closed) return; this.closed = true; G.room.webSocketClose(this, c0 || 1000); me.come(() => me.end()); },
            serializeAttachment(a) { this.att = structuredClone(a); }, deserializeAttachment() { return this.att && structuredClone(this.att); },
          };
          me.go(async () => {
            globalThis.WebSocketPair = function () { return { 0: {}, 1: me.server }; };
            me.readyState = 1;
            await G.room.fetch({ url: url.replace(/^wss/, 'https'), headers: { get: (h) => ({ upgrade: 'websocket', 'cf-connecting-ip': '10.0.1.' + k })[h.toLowerCase()] ?? null } });
          });
        }
        // (one after another each way, as on a real line. A dead line holds them up, and what it holds goes down with the
        // socket if the page gives up on it: neither side can tell)
        push(way, f) {
          const L = this.way[way], pump = () => { if (!L.length) return; if (D.deadTill > clock) { at(D.deadTill - clock, pump); return; } const x = L[0](); L.shift(); if (L.length) at(Math.max(0, L[0].t - clock), pump); return x; };
          f.t = Math.max(L.length ? L[L.length - 1].t : 0, clock + D.lag * (0.7 + R() * 0.8));
          L.push(f);
          if (L.length === 1) at(f.t - clock, pump);
        }
        go(f) { this.push('up', () => { if (!this.lost) return f(); }); }
        come(f) { this.push('down', () => { if (D.sock === this && this.readyState < 3) f(); }); }
        send(t) { this.go(() => { if (!this.server.closed) G.room.webSocketMessage(this.server, t); }); }
        end() { if (this.readyState === 3) return; this.readyState = 3; this.lost = true; if (this.onclose) this.onclose({}); }
        close() { if (this.readyState === 3) return; if (D.deadTill > clock) this.lost = true; this.readyState = 3; this.go(() => { if (!this.server.closed) { this.server.closed = true; G.room.webSocketClose(this.server, 1000); } }); }
      };
      vm.runInContext(GAME, c);
      for (const f of ['net.js', 'lockstep.js']) script(path.join(page, 'js', f)).runInContext(c);
      c.odd = (x) => G.odd.push([k, ...x]);
      c.point = (T, e, h) => { const key = e + ':' + T, was = G.seen.get(key); if (was === undefined) G.seen.set(key, h); else if (was !== h) G.odd.push([k, 'differs', key]); };
      vm.runInContext(`
        NET.ver = 'v'; PAD = 'x'.repeat(${pad});
        NET.onStart = (m) => {
          if (MP.on || MPJ.on) return;
          const me = NET.me, humans = m.players.map((x, p) => (x ? p : -1)).filter((p) => p >= 0), n = Math.max(2, m.players.length);
          MP.onPoint = (T) => { point(T, MP.epoch, hashState()); POINTS.push([S.time, serializeGame()]); if (POINTS.length > 40) POINTS.shift(); };
          MP.onEvent = (k, x) => { if (k === 'desync') odd([k, x.turn]); };
          newGame(n);
          if (NET.fresh) mpJoin({ me, send: netSend }); else mpStart({ me, humans, send: netSend });
        };
        var POINTS = [];
      `, c);
      c.opts = opts;
      vm.runInContext(`netConnect('${name}', opts)`, c);
    };
    D.eval = (t) => vm.runInContext(t, D.c);
    D.boot = boot;
    D.cut = (ms) => { D.deadTill = clock + ms; };
    D.close = () => { const s = D.sock; if (s && s.readyState < 2) { if (!s.server.closed) { s.server.closed = true; G.room.webSocketClose(s.server, 1006); } s.end(); } };
    D.reload = () => { if (D.sock) D.sock.close(); D.sock = null; boot({ id: D.id, name: 'P' + k, fresh: true }); };
    D.leave = () => { D.eval('mpLeave(); netClose();'); D.gone = true; };
    D.hide = (on) => { D.hidden = on; };
    D.raw = (m) => D.sock && D.sock.send(JSON.stringify(m));
    D.order = (n) => D.eval(`MP.order('x', [${n}])`);
    return D;
  };
  let last = 0;
  G.frame = () => {
    for (const D of G.D) if (!D.gone && !D.hidden) { const dt = Math.min(0.1, (clock - (D.at || clock)) / 1000); D.at = clock; D.eval(`netTick(); if (MP.on || MPJ.on) mpFrame(${dt});`); } else D.at = clock;
  };
  G.run = async (s, each) => {
    const end = clock + s * 1000;
    while (clock < end) {
      const stop = Math.min(end, last + 33);
      while (queue.length && queue[0].t <= stop) { const e = queue.shift(); clock = Math.max(clock, e.t); const r = e.f(); if (r && r.then) await breathe(); }
      clock = stop;
      if (clock >= last + 33) { last = clock; G.frame(); if (each) each(); }
    }
    await breathe();
  };
  // (the relay's room asleep and awake again; crash: restarted, as a deploy does, all lines cut)
  G.sleep = async (crash) => { if (crash) { for (const D of G.D) D.close(); for (const w of ctx.sockets) w.closed = true; } G.room = await sleep(G.room, crash); };
  G.now = () => clock;
  last = clock;
  for (let k = 0; k < people; k++) { const D = device(k); G.D.push(D); D.boot({ id: D.id, name: 'P' + k, create: k === 0 }); await G.run(0.6); }
  if (open) { G.room.wasPub = true; }
  G.D[0].raw({ t: 'start', settings });
  await G.run(0.5);
  G.turns = () => G.D.map((D) => (D.gone ? -1 : D.eval('MP.turn')));
  G.info = () => G.D.map((D) => (D.gone ? null : D.eval(`({ on: MP.on, turn: MP.turn, ai: MP.humans.filter(mpAINow), last: MP.last.slice(), wait: MP.waitFor.slice(), stalled: +MP.stalled.toFixed(1), paused: MP.paused, e: MP.epoch, join: MPJ.on, link: MP.linkOK, sent: MP.sentTo, desyncs: MP.desyncs, snaps: MP.snaps })`)));
  return G;
}

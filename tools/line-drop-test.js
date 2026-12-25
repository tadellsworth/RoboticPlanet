#!/usr/bin/env node
// A multiplayer game whose line drops, headless: whatever a cut loses on its way, the game goes on and stays in step.
// The real code all through: each device runs the simulation, js/lockstep.js and js/net.js; the relay is its own room
// (relay/src/index.js, Room) on the stand-in its tests use. Only the lines between are made up: each device has its own
// distance from the relay, messages take their time, and when a line is cut what's on it is lost, both ways, and so is
// what a device goes on sending until it notices. Time is made up too (a list of what happens when), so a run is the
// same every time and doesn't depend on how fast the computer is.
//
// Each game: people in a lobby, a start, and then trouble a few times, at moments picked by the game's number:
//   none     nothing at all (to see that a game with whole lines goes on, whatever the code)
//   one      one player's line is cut (noticed at once, up to three seconds later, or not till the page wonders at the quiet)
//   all      everyone's at the same moment
//   restart  the server restarts, as each deploy of it does: every line, and the relay's memory of the messages
//   again    a line cut, and cut again as it comes back
//   long     a line gone for longer than the others wait: the computer takes the colony over, and gives it back
//   away     a line gone that long, and the server restarted meanwhile: what the others sent is gone, so it takes their game
//   unheard  the server restarted at the very moment the computer took a colony over: its person never hears of it
//   gone     cut, back for a moment, and then gone for good: the others play on, that colony the computer's
//   reload   cut, and the page reloaded: it gets the game from the others
//   pause    cut around a pause and its end
//   roll     cut around everyone's going back to a restore point
//   astray   cut as a device that differs is sent the host's game
//   late     as the host is about to send its game its page goes to the background, and wakes long after it's been dropped
//   word     the host's line cut with its last word on going back to a restore point on it: the point itself, or never mind
//   odd      a page somebody changed sends a packet for a turn that isn't a number, or a half, and leaves
//   far      the line cut, and slow afterwards (or slow, and then quick again)
// with two, three and four players, two people sharing a colony (co-op), and a battle of a Contingency campaign (its
// messages inside the campaign's: cgmWire and cgmWired, js/contingency-mp-play.js).
//
// A game passes when after each trouble every device still there plays on, everybody has their own colony back, no two
// fingerprints of the same second differ (where one went its own way for a while: they're the same again in the end), no
// question about going back is left open, and (where nobody was dropped) every order given was carried out once.
//
// Usage: node tools/line-drop-test.js [options]
//   --only one,restart    only these troubles          --who 2|3|4|coop|battle    only these games
//   --games 200           that many games (default: each trouble once for each sort of game)      --from 1000   first number
//   --js DIR              every device runs the js/ in DIR (another version of the game)
//   --mix DIR             the devices take turns: this version, the js/ in DIR, this version...   --mix1: the other way round
//   --relay DIR           the relay/ in DIR                                       -v  a line for each game
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { pathToFileURL } = require('url');
const arg = (k, d) => { const a = process.argv.indexOf('--' + k); return a < 0 ? d : process.argv[a + 1]; }, has = (k) => process.argv.includes(k);
const HERE = path.join(__dirname, '..'), V = has('-v');

/* ------------------------------------------------------------------ time, and what happens when */

let now = 0; // (ms)
const T0 = 1.7e12, later = [];
let order = 0;
/** f happens at time t (those at the same moment, in the order they were asked for). */
function at(t, f) {
  const e = { t: Math.max(now, t), n: order++, f, off: false };
  let i = later.length;
  later.push(e);
  while (i > 0) { const p = (i - 1) >> 1; if (later[p].t < e.t || (later[p].t === e.t && later[p].n < e.n)) break; later[i] = later[p]; i = p; }
  later[i] = e;
  return e;
}
function next() {
  const top = later[0], e = later.pop();
  if (!later.length || e === top) return top;
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= later.length) break;
    if (c + 1 < later.length && (later[c + 1].t < later[c].t || (later[c + 1].t === later[c].t && later[c + 1].n < later[c].n))) c++;
    if (later[c].t > e.t || (later[c].t === e.t && later[c].n > e.n)) break;
    later[i] = later[c]; i = c;
  }
  later[i] = e;
  return top;
}
/** Run until `done` (asked every tenth of a second) or for `ms`: was it? */
async function run(ms, done) {
  const end = now + ms;
  for (let ask = now; now < end;) {
    if (now >= ask) { if (done && done()) return true; ask = now + 100; }
    const e = later.length ? next() : null;
    if (!e) return false;
    now = e.t;
    if (!e.off) { const r = e.f(); if (r && r.then) await r; }
  }
  return !!(done && done());
}
Date.now = () => T0 + Math.floor(now); // (the relay's clock)
let seed = 1;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const between = (a, b) => a + rnd() * (b - a), pick = (L) => L[Math.floor(rnd() * L.length)];

/* ------------------------------------------------------------------ a device */

const FILES = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders', 'lockstep', 'scenarios', 'net'];
const text = new Map();
function source(root) {
  if (text.has(root)) return text.get(root);
  const read = (f) => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8');
  const grab = (src, head) => { const a = src.indexOf(head); if (a < 0) throw new Error('not found: ' + head); return src.slice(a, src.indexOf('\n}\n', a) + 3); };
  const war = read('contingency-mp-play'), wire = war.split('\n').find((l) => l.startsWith('function cgmWire('));
  const s = 'function sfx() {} const CGW = { b: 0, e: 0, people: [] };\n' + FILES.map(read).join('\n') + '\n' + wire + '\n' + grab(war, 'function cgmWired(') + `
  function cgmNetIn(m) { m.p = NET.players.indexOf(m.by); if (m.k === 'bm') cgmWired(m); }
  gameVersion();
  { const h = hashState; hashState = () => (globalThis.lastHash = h()); }
  globalThis.api = { MP, MPJ, NET, CGW, mpFrame, netTick, getS: () => S, run: (c) => eval(c) };`;
  text.set(root, s);
  return s;
}
const spare = new Map(); // (a page's code, kept for the next game: making one takes a while)
/** A page: its own copy of the game. */
function page(root) {
  const L = spare.get(root) || [];
  spare.set(root, L);
  if (L.length) return L.pop();
  const store = new Map(), localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const P = { root, dev: null };
  const c = {
    console: { log() {}, warn(...a) { console.log('  warned:', ...a); }, error(...a) { console.log('  error:', ...a); } }, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array,
    URLSearchParams, localStorage, sessionStorage: localStorage, location: { search: '?relay=ws://localhost', hostname: 'localhost', protocol: 'http:' },
    performance: { now: () => now }, Date: { now: Date.now },
    setTimeout: (f, ms) => at(now + (ms || 0), f), clearTimeout: (e) => { if (e) e.off = true; },
    WebSocket: class { constructor(url) { return new Line(P.dev, url); } },
  };
  vm.createContext(c);
  vm.runInContext(source(root), c, { filename: 'terrafall.js' });
  P.c = c; P.api = c.api;
  return P;
}

/** One end of a line to the relay, as the page's WebSocket. What's on it when it's cut is lost. */
class Line {
  constructor(d, url) {
    Object.assign(this, { d, readyState: 0, cut: false, S: null, upAt: 0, downAt: 0 });
    d.line = this;
    const u = new URL(url);
    at(now + d.way() * 3, async () => { // (there and back to open it, and there with the first word)
      if (this.cut || d.unplugged) { this.lost(0); return; }
      if (!G.room) { this.lost(d.way()); return; }
      this.S = await G.connect(G.room, Object.fromEntries(u.searchParams), { code: G.code, ip: '10.0.0.' + (d.k + 1), out: { push: (t) => this.down(t) } });
    });
  }
  /** A message from the relay. */
  down(t) {
    if (this.cut) return;
    this.downAt = Math.max(this.downAt, now + this.d.way());
    at(this.downAt, () => { if (this.cut || this.readyState > 1) return; if (this.readyState === 0) this.readyState = 1; if (this.onmessage) this.onmessage({ data: t }); });
  }
  send(t) {
    if (this.readyState !== 1 || this.cut) return; // (cut and not noticed yet: gone, and nobody's told)
    if (this.trap && this.trap.test(t)) { this.trap = null; cut(this.d, between(0, 3000), between(0, 3000)); return; } // (cut with this on it)
    this.upAt = Math.max(this.upAt, now + this.d.way());
    at(this.upAt, () => { if (!this.cut && this.S && !this.S.server.closed) this.S.sayText(t); });
  }
  close() { if (this.readyState > 1) return; this.readyState = 3; at(this.upAt, () => { if (this.S && !this.cut) this.S.drop(); }); }
  /** The page notices, in `ms`. */
  lost(ms) { this.cut = true; at(now + ms, () => { if (this.readyState > 1) return; this.readyState = 3; if (this.onclose) this.onclose({ code: 1006 }); }); }
}
/** Device d's line breaks: the page notices in `mine` ms, the relay in `theirs`. */
function cut(d, mine, theirs) {
  const L = d.line;
  if (!L || L.cut || L.readyState > 1) return;
  if (ROOTS.length > 1) G.hit.add(d.root === HERE ? 'this version' : 'the other');
  L.lost(mine);
  if (L.S) at(now + theirs, () => { if (!L.S.server.closed) L.S.drop(); });
}

/** A device in the game: k, its seat. */
function device(k, root) {
  const d = { k, id: 'device' + k, live: true, root, prints: new Map(), events: [], far: between(8, 130), slow: 0, given: [], stood: 0 };
  d.way = () => d.far + d.slow + rnd() * d.far * 0.25;
  board(d);
  return d;
}
/** Its page (a new one, after a reload): what js/main.js, js/mpui.js do about multiplayer. */
function board(d) {
  const P = page(d.root), A = P.api, { MP, NET } = A;
  P.dev = d; d.P = P; d.A = A; d.MP = MP; d.NET = NET;
  A.run('mpStop(); netClose(true)');
  Object.assign(NET, { onLobby: null, onError: (why) => d.events.push('error ' + why), gaps: 0 });
  MP.onSnap = null; MP.onEvent = (what, x) => d.events.push(`${what}${x && x.p !== undefined ? ' ' + x.p : ''}@${MP.turn}`);
  MP.onPoint = (T) => { if (d.P !== P) return; d.prints.set(MP.epoch + ':' + T, P.c.lastHash); if (d.point) d.point(T); };
  NET.onStart = (m) => {
    if (MP.on || A.MPJ.on) return; // (back on a new line)
    const W = G.how, me = W.people.indexOf(d.k), send = W.battle ? 'cgmWire' : 'netSend';
    if (me < 0) return; // (on the globe, while the others fight)
    if (W.battle) Object.assign(A.CGW, { b: 7, e: 1, people: W.people });
    if (NET.fresh) { A.run(`mpJoin({ me: ${me}, send: ${send}, speed: 1 })`); return; }
    A.run(`newGame(${JSON.stringify(W.opts)})`);
    if (W.crew) A.getS().crew = JSON.parse(JSON.stringify(W.crew));
    A.run(`mpStart({ me: ${me}, humans: ${JSON.stringify(W.people.map((s, p) => p))}, send: ${send}, speed: 1 })`);
  };
  let last = now;
  const beat = () => {
    if (d.P !== P || !d.live) return;
    if (d.asleep) { last = now; at(now + 50, beat); return; } // (in the background: no frames)
    A.netTick();
    A.mpFrame(Math.min(0.25, (now - last) / 1000));
    if (!MP.on || MP.turn !== d.at || MP.paused) { d.at = MP.turn; d.since = now; } else d.stood = Math.max(d.stood, now - d.since);
    last = now;
    at(now + between(28, 38), beat);
  };
  at(now + between(0, 30), beat);
}
function leave(d) { d.live = false; const L = d.line; if (L) L.close(); d.A.run('mpStop(); netClose(true)'); const P = d.P; d.P = null; spare.get(P.root).push(P); }
function reload(d) {
  const P = d.P, code = d.NET.code;
  d.line.close(); P.api.run('mpStop(); netClose(true)'); d.P = null;
  at(now + between(300, 2500), () => { board(d); d.given = []; d.A.run(`netConnect('${code}', { id: '${d.id}', fresh: true, name: 'P${d.k}' })`); });
  spare.get(P.root).push(P);
}

/* ------------------------------------------------------------------ a game */

let G = null; // { room, connect, code, how, D: the devices, down }
const INFO = { players: 2, seed: 5, difficulty: 'normal', mode: 'versus', size: 0, rough: 1, rich: 1, shape: 0, biome: 'desert', murmur: 'off', events: false };
const WHO = {
  2: { n: 2, people: [0, 1] },
  3: { n: 3, people: [0, 1, 2] },
  4: { n: 4, people: [0, 1, 2, 3] },
  // (two people run colony 0, a third colony 1: the places after the colonies are the people sharing one)
  coop: { n: 3, people: [0, 1, 2], colonies: 2, crew: [{ n: 'Ada', c: 0 }, { n: 'Bo', c: 1 }, { n: 'Cy', c: 0 }] },
  // (three in the campaign's room, two of them in this battle, in the battle's own order)
  battle: { n: 3, people: [2, 0], battle: true },
};
const TROUBLE = {
  none: [2, 'battle'],
  one: [2, 3, 4, 'coop', 'battle'], all: [2, 3, 4, 'coop', 'battle'], restart: [2, 3, 4, 'coop', 'battle'], again: [2, 3, 'battle'], long: [2, 3, 'coop'],
  away: [2, 3, 4, 'coop', 'battle'], unheard: [2, 3, 'battle'], late: [2, 3], word: [2, 3], odd: [2, 3],
  gone: [2, 3, 4, 'coop'], reload: [2, 3, 'battle'], pause: [2, 3], roll: [2, 3], astray: [2, 3], far: [2, 4],
};
const playing = () => G.D.filter((d) => d.live && G.how.people.includes(d.k));
const top = () => Math.max(...playing().map((d) => (d.MP.on ? d.MP.turn : 0)));
/** Does every device play on past turn T, each with everybody's own colony back? */
const on = (T) => playing().every((d) => d.P && d.MP.on && !d.A.MPJ.on && d.MP.turn > T && playing().every((q) => !d.A.run(`mpAINow(${G.how.people.indexOf(q.k)})`)));
const stand = () => playing().map((d) => (d.P ? `P${d.k}: ${d.A.MPJ.on ? 'asking for the game' : `turn ${d.MP.turn}, waits for ${d.MP.on ? d.A.run('mpMissing(MP.turn)').join() || 'nobody' : '?'}`}${d.MP.linkOK ? '' : ' (no line)'}, last ${d.MP.last}, ${d.events.slice(-5).join(' ')}` : `P${d.k}: loading`)).join(' | ');

/** Orders now and then from each device: goods' priorities and roads, enough to tell a lost one by. */
function orders(d) {
  const go = () => {
    if (!d.live) return;
    if (d.P && d.MP.on && !d.A.MPJ.on && !d.MP.paused) {
      const S = d.A.getS(), me = d.A.run('ME'), b = pick(S.buildings.filter((x) => x && !x.dead && x.owner === me)), o = { at: now, n: 0 };
      d.given.push(o);
      d.MP.order('prio', [b ? b.id : 0, ['low', 'normal', 'high'][Math.floor(rnd() * 3)]], () => { o.n++; });
    }
    at(now + between(150, 900), go);
  };
  at(now + 500, go);
}

async function trouble(kind) {
  const P = playing(), d = pick(P), notice = () => { const x = rnd(); return x < 0.35 ? between(0, 60) : x < 0.93 ? between(60, 3000) : 1e9; }, theirs = () => (rnd() < 0.3 ? 20000 : between(0, 3000));
  const one = (x = d) => cut(x, notice(), theirs());
  const off = (x, ms) => { x.unplugged = true; at(now + ms, () => { x.unplugged = false; }); }; // (no line to be had for a while)
  switch (kind) {
    case 'none': break;
    case 'one': one(); break;
    case 'all': for (const x of G.D) if (x.live) one(x); break;
    case 'restart': await restart(rnd() < 0.5 ? 0 : between(0, 4000)); break;
    case 'again': one(); await run(20000, () => d.line && d.line.readyState === 1 && !d.line.cut); await run(between(0, 700)); one(); if (rnd() < 0.5) { await run(between(100, 2500)); one(pick(P)); } break;
    case 'long': one(); off(d, between(13000, 26000)); await run(27000); break;
    case 'away': {
      const gone = between(14000, 30000), end = now + gone;
      cut(d, 40, 300); off(d, gone); G.dropped = G.astray = true;
      await run(between(200, gone)); await restart(rnd() < 0.5 ? 0 : between(0, 4000)); await run(Math.max(1, end - now));
      break;
    }
    case 'unheard': {
      cut(d, 40, 300); d.unplugged = true; G.dropped = G.astray = true;
      await run(40000, () => P.every((x) => x === d || x.A.run(`mpAINow(${G.how.people.indexOf(d.k)})`)));
      await restart(0); d.unplugged = false;
      break;
    }
    case 'late': {
      const H = P.find((x) => x.A.run('mpIsHost()')) || P[0];
      spoil(P.find((x) => x !== H));
      if (!await run(15000, () => H.MP.snapAt > H.MP.turn)) break;
      H.asleep = true; G.dropped = true;
      const T = H.MP.turn;
      await run(60000, () => top() > T + 135); H.asleep = false;
      break;
    }
    case 'word': {
      const H = P.find((x) => x.A.run('mpIsHost()')) || P[0], was = H.MP.rolls, back = rnd() < 0.6;
      G.dropped = true;
      if (!G.point) await run(5000, () => G.point);
      H.P.c.json = G.point[0]; H.A.run(`mpRollAsk(json, ${G.point[1]})`);
      if (!await run(5000, () => P.every((x) => x.MP.vote))) break;
      H.line.trap = back ? /"t\\*":\\*"roll/ : /"t":"rx"/;
      if (back) for (const x of P) { if (x !== H) x.A.run('mpRollVote(true)'); } else H.A.run("mpRollCancel('host')");
      if (!await run(75000, () => P.every((x) => !x.MP.vote && x.MP.rolls === was + (back ? 1 : 0)))) G.bad = back ? 'everyone agreed, and the game never went back' : 'called off, and the question stays open';
      break;
    }
    case 'odd': {
      const T = d.MP.last[G.how.people.indexOf(d.k)] + 1, v = pick([T + 0.5, T + 0.5, 'x', 'x', undefined, null, String(T), [T], 1e9]);
      d.line.send(JSON.stringify({ t: 'turn', p: G.how.people.indexOf(d.k), turn: v, d: 3, e: d.MP.epoch, o: [] }));
      G.dropped = true; leave(d);
      break;
    }
    case 'gone': one(); await run(20000, () => d.line && d.line.readyState === 1 && !d.line.cut); await run(between(0, 500)); G.dropped = true; leave(d); break;
    case 'reload': if (rnd() < 0.7) one(); await run(between(0, 1500)); G.dropped = true; reload(d); await run(3000); break;
    case 'pause': {
      const say = (x, yes) => { if (x.MP.on) x.A.run(`mpPause(${yes})`); };
      at(now + between(0, 400), () => say(P[0], true)); await run(between(0, 500)); one();
      // (a Pause or Continue lost with the line is pressed again)
      await run(between(1500, 6000)); if (!P.every((x) => x.MP.paused)) { await run(6000); say(P[0], true); await run(2000); }
      if (rnd() < 0.5) one(pick(P));
      for (let k = 0; k < 20 && P.some((x) => x.MP.paused); k++) { if (P[k % P.length].MP.paused) say(P[k % P.length], false); await run(1500); }
      break;
    }
    case 'roll': {
      const H = P.find((x) => x.A.run('mpIsHost()')) || P[0], when = between(0, 900);
      if (!G.point) await run(5000, () => G.point);
      at(now + between(0, 900), () => one(pick(P)));
      for (let k = 0, was = H.MP.rolls; k < 12 && H.MP.rolls === was; k++) {
        const [json, time] = G.point;
        if (!H.MP.vote) { H.P.c.json = json; H.A.run(`mpRollAsk(json, ${time})`); }
        await run(when + 400);
        for (const x of P) if (x !== H) { if (x.MP.vote) x.MP.vote.mine = false; x.A.run('mpRollVote(true)'); } // (a vote lost with the line is cast again)
        if (k === 0 && rnd() < 0.5) one(pick(P));
        await run(3000);
      }
      G.dropped = true; // (orders on their way when everyone goes back are let go)
      break;
    }
    case 'astray': {
      // (its game made to differ, as a fault in the simulation would: the host's game puts it right)
      const x = P.find((q) => !q.A.run('mpIsHost()')) || P[1];
      spoil(x); await run(between(200, 1800)); one(rnd() < 0.7 ? x : P[0]);
      break;
    }
    case 'far': d.slow = d.slow ? 0 : between(150, 500); one(); break;
    default: throw new Error('no such trouble: ' + kind);
  }
}
/** Device d's game made to differ from the others'. */
function spoil(d) {
  const S = d.A.getS();
  S.players[0].money = (S.players[0].money || 0) + 5; S.rng = ((S.rng || 0) ^ 5) >>> 0;
  for (const e of S.bots.slice(0, 3)) e.hp = Math.max(1, e.hp - 1);
  G.astray = true;
}
/** The server restarts: every line cut, whatever it had in memory gone, the room as it was stored; away for `ms`. */
async function restart(ms) {
  const r = G.room;
  G.room = null;
  for (const d of G.D) if (d.live) cut(d, between(0, 250), 1e9);
  for (const w of r.ctx.sockets) w.closed = true;
  r.ctx.sockets.length = 0;
  at(now + ms, async () => { G.room = await G.sleep(r); });
}

/** Game number `n`: who's in it, and what happens to it. { ok, why, slow: the longest it stood still, prints: how many fingerprints were compared } */
async function game(n, kind, who, mods) {
  seed = n * 7919 + 13; later.length = 0; now = Math.ceil(now / 1000) * 1000 + 1e6;
  const W = { ...WHO[who] }, code = 'ABCDE', { Room, roomState, connect, sleep } = mods;
  W.opts = { ...INFO, seed: 5 + (n % 7), players: W.colonies || W.people.length, humans: Array.from({ length: W.colonies || W.people.length }, (_, k) => k) };
  G = { room: new Room(roomState(), {}), connect, sleep, code, how: W, D: [], dropped: false, astray: false, point: null, bad: '', hit: new Set() };
  for (let k = 0; k < W.n; k++) G.D.push(device(k, ROOTS[k % ROOTS.length]));
  const D = G.D, bad = (why) => ({ ok: false, why: why + ' :: ' + stand() });
  try {
    D[0].A.run(`netConnect('${code}', { create: true, id: 'device0', name: 'P0' })`);
    if (!await run(9000, () => D[0].NET.state === 'lobby')) return bad('no lobby');
    for (let k = 1; k < W.n; k++) { D[k].A.run(`netConnect('${code}', { id: 'device${k}', name: 'P${k}' })`); if (!await run(9000, () => D[k].NET.state === 'lobby')) return bad('no lobby'); }
    D[0].A.run(`netLobbySend({ t: 'start', settings: { mode: 'versus'${G.how.battle ? ', cg: {}' : ''} } })`);
    if (!await run(9000, () => playing().every((d) => d.MP.on && d.MP.turn > 6))) return bad('never started');
    for (const d of playing()) orders(d);
    if (kind === 'roll' || kind === 'word') D[0].point = () => { G.point = G.next; G.next = [D[0].A.run('serializeGame()'), D[0].A.getS().time]; };
    for (const d of playing()) d.stood = 0;
    for (let r = 0; r < (kind === 'gone' || kind === 'odd' ? 1 : 3); r++) {
      await run(between(800, 3500));
      const T = top();
      await trouble(kind);
      if (G.bad) return bad(`${kind} ${r + 1}: ${G.bad}`);
      const back = kind === 'roll' || kind === 'word' ? Math.min(...playing().map((d) => d.MP.turn)) : T;
      if (!await run(75000, () => on(back + 45))) return bad(`${kind} ${r + 1}: the game never went on from turn ${T}`);
    }
    await run(4500);
    // The same world everywhere, every second of it.
    const P = playing();
    let n1 = 0;
    for (const [k, h] of P[0].prints) for (const d of P.slice(1)) if (d.prints.has(k)) { n1++; if (d.prints.get(k) !== h && !G.astray) return bad(`the games differ at ${k}`); }
    if (P.length > 1 && n1 < 10) return bad(`only ${n1} fingerprints to compare`);
    const des = Math.max(...P.map((d) => d.MP.desyncs));
    if (des && !G.astray) return bad(`${des} desyncs`);
    if (G.astray) { const L = P.map((d) => [...d.prints].slice(-1)[0]), k = [...P[0].prints.keys()].filter((x) => P.every((d) => d.prints.has(x))).pop(); if (!L.length || P.some((d) => d.prints.get(k) !== P[0].prints.get(k))) return bad('never put right'); }
    // Every order carried out, once. (One given while the computer had the colony, or just before, is let go; a device
    // that took the host's game isn't told how those in the turns it skipped came out.)
    if (!G.dropped && !G.astray && !P.some((d) => d.events.some((e) => /^drop/.test(e)))) for (const d of P) {
      const old = d.given.filter((o) => o.at < now - 6000), lost = old.filter((o) => o.n !== 1);
      if (lost.length) return bad(`${lost.length} of P${d.k}'s ${old.length} orders were not carried out`);
    }
    // Nothing kept that isn't needed any more.
    const kept = Math.max(...P.map((d) => (d.MP.mine ? d.MP.mine.size : 0)));
    if (kept > 60) return bad(`${kept} packets kept`);
    return { ok: true, slow: Math.max(...P.map((d) => d.stood)) / 1000, prints: n1 };
  } catch (e) { return { ok: false, why: e.stack }; } finally { for (const d of D) if (d.live && d.P) leave(d); }
}

/* ------------------------------------------------------------------ */

let ROOTS = [HERE];
(async () => {
  const other = arg('mix') || arg('mix1');
  if (arg('js')) ROOTS = [path.resolve(arg('js'))];
  else if (other) ROOTS = arg('mix') ? [HERE, path.resolve(other)] : [path.resolve(other), HERE];
  const R = path.resolve(arg('relay', path.join(HERE, 'relay'))), load = (f) => import(pathToFileURL(path.join(R, f)).href);
  const { Room } = await load('src/index.js'), mods = { Room, ...await load('test/stand-in.mjs') };
  const only = arg('only') && arg('only').split(','), whos = arg('who') && arg('who').split(','), plan = [];
  for (const k of Object.keys(TROUBLE)) if (!only || only.includes(k)) for (const w of TROUBLE[k]) if (!whos || whos.includes(String(w))) plan.push([k, w]);
  const N = +arg('games', plan.length), from = +arg('from', 1), t0 = process.hrtime.bigint(), sum = {};
  let failed = 0;
  for (let n = 0; n < N; n++) {
    const [kind, who] = plan[n % plan.length], r = await game(from + n, kind, who, mods), key = kind + (G.hit.size ? ` (lines of ${[...G.hit].sort().join(' and ')})` : ''), s = sum[key] || (sum[key] = { n: 0, bad: 0, slow: 0 });
    s.n++; if (!r.ok) { s.bad++; failed++; } else s.slow = Math.max(s.slow, r.slow);
    if (V || !r.ok) console.log(`${r.ok ? 'ok  ' : 'FAIL'} game ${from + n}: ${kind}, ${who}${r.ok ? `: stood still ${r.slow.toFixed(1)} s at most, ${r.prints} fingerprints alike` : ': ' + r.why}`);
  }
  for (const [k, s] of Object.entries(sum)) console.log(`${k.padEnd(8)} ${s.n - s.bad} of ${s.n} games went on, in step${s.n > s.bad ? ` (the longest standstill ${s.slow.toFixed(1)} s)` : ''}`);
  console.log(`${failed ? 'FAILED: ' + failed + ' of ' : 'ok: all '}${N} games${failed ? '' : ' went on'} (${(Number(process.hrtime.bigint() - t0) / 1e9).toFixed(0)} s)`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

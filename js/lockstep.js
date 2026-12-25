'use strict';
/*
 * Terrafall — lockstep multiplayer. Every device runs the whole game; only the players' orders (orders.js) travel.
 * Time is cut into turns of LS.TURN ticks (a tenth of a second). An order given now is put off a few turns and sent
 * to everyone in a packet for that turn; a turn starts only once every player's packet for it is in, and then the
 * orders in them are carried out, player by player, on every device at the same tick. So every device plays the
 * same game, as long as the game itself always does the same thing given the same orders (no Math.random, no
 * clocks, exact maths: see util.js).
 *
 * A packet can be lost: one on its way when a player's line breaks, or when the relay restarts. So each device keeps its
 * latest ones and, when the game stands waiting, sends them again (mpAgain); and a player's packets count one after
 * another (mpNext), so there's never a hole that nobody can fill any more. A device that missed what nobody sends again
 * (its line down for longer, and the relay restarted meanwhile) asks for the whole game, as a reloaded page does (mpAsk).
 *
 * Messages go through a relay (relay/, and net.js here) that hands every one to every device in the same order, the
 * sender's included, numbered (seq). That shared order settles who goes first whenever it matters: a player dropped
 * as their last packet arrives, say, is dropped from the same turn everywhere. mpReceive(msg) takes them in.
 *
 *   turn    { t, p, turn, d, o: [[name, args, seq]...], h: [turn, hash] }  a player's orders for a turn
 *   drop    { t, p }        the computer runs the player's colony, from the turn after their last packet (gone
 *                           quiet, or left)
 *   rejoin  { t, p }        the player is back: theirs again, from the turn after anyone's latest packet
 *   want    { t, p }        a device with no game (a reloaded page) asks for it
 *   snap    { t, to, turn, data, hash, full }  a game, at the start of a turn: to the devices that went astray (or
 *                           asked for it); a full one carries the players' state and the packets for the turns ahead
 *   pause   { t, on, p, idle? }    everyone stops (or goes on) together (idle: nobody was there)
 *   rq      { t, p, id, who, time, ago }  the host asks to go back to a restore point (who: the people who vote)
 *   rv      { t, p, id, yes }  a vote on it
 *   rx      { t, p, id, why }  the host calls it off (no answer in time, or cancelled)
 *   roll    { t, p, id, e, data }  everyone agreed: every device loads the host's restore point here, in the relay's
 *                           order, and the lockstep starts again from it as epoch e (see mpApplyRoll)
 *   cur     { t, p, x, y }  (co-op) a person's cursor on the map, a few times a second: shown to their partner only
 *   mark    { t, p, x, y }  (co-op) a ping: a spot marked for everyone on the colony. Neither is a game message: the
 *                           relay passes them on unnumbered and unlogged, and the game never sees them
 *
 * In a public game some of these may come from a stranger with a changed page. The relay knows who sent what and who is
 * here, and passes on only what a page that plays straight could have said just then (relay/src/play.js, which mirrors
 * this file: a new message here, or a new rule about one, needs its line there, and the relay deployed first). What it
 * can't see is looked after here: who has to agree before everyone goes back to a restore point (each device works that
 * out for itself).
 *
 * Once a second (every LS.HASH_EVERY turns, on a tick that's a whole second) each device works out a fingerprint of
 * the game (hashState) and sends it with its next packet. If they differ, the host sends its game at the start of the
 * next such turn, and everyone carries on from there. A player whose packets stop coming for LS.STALL_S seconds is
 * dropped, and their colony is run by the computer, on every device from the same turn, until they're back.
 *
 * Shared colony co-op: two people can run one colony. Each device is still one of the lockstep's players (p, MP.me:
 * its own packets, drops, rejoins and fingerprints), but a player is a person, and the colony a person runs is
 * mpCol(p) (S.crew[p].c; without S.crew, colony p). Their orders are carried out for that colony, with the person who
 * gave them noted (applyOrder's `by`); the colony is the computer's only once every person running it is gone.
 */
const LS = { TURN: 3, DELAY: 3, DELAY_MAX: 15, HASH_EVERY: 10, STALL_S: 12, KEEP: 120, MAX_STEPS: 30, CATCH_STEPS: 240, CATCH_MS: 24, VOTE_S: 30 };

const MP = {
  on: false, me: 0, humans: [], send: null, speed: 1,
  t0: 0,            // the turn the game started (or was resumed) on: the first LS.DELAY turns need no packets
  turn: 0,          // the next turn to start
  begun: -1,        // the turn whose ticks are running
  acc: 0,           // seconds of game time owed
  stalled: 0,       // seconds spent waiting for a packet
  waitFor: [],      // who we're waiting for (when stalled)
  letGo: [],        // ...and whose colony I've asked to be handed to the computer meanwhile
  q: [],            // my orders not sent yet: [name, args, seq]
  seq: 0, cbs: new Map(), // my orders' callbacks, by seq
  packets: new Map(), // turn → Map(player → orders)
  last: [],         // per player: the latest turn a packet has come in for
  hashes: new Map(), // turn → Map(player → hash)
  sentTo: -1,       // the latest turn I've sent a packet for
  ctl: new Map(),   // player → [{ from, ai }]: from which turn the computer runs their colony (ai), or they do again
  seen: 0,          // the latest relay message (seq) taken in
  d: LS.DELAY,      // how many turns ahead I send my orders: long enough for them to reach everyone in time (see mpAdapt)
  clock: 0,         // real seconds since the start (for timing the relay)
  sentAt: new Map(), // turn → when I sent my packet for it
  mine: new Map(),  // turn → my packet for it, kept as long as anybody may still want it (see mpAgain)
  againT: -99,      // when I last sent them again
  downT: -99,       // when my line was last down
  pastT: -99,       // when a packet last showed someone well past the turn I'm at,
  gap: false,       // ...whether the relay has lost messages I never got (net.js),
  odd: 0,           // ...how many fingerprints in a row mine has differed from everyone's,
  askT: -99,        // ...and when I last asked for the whole game (see mpAsk)
  rtt: 0,           // how long my packets take to come back from the relay (seconds, smoothed)
  peerD: [],        // each player's delay, from their packets
  paused: false, pausedBy: -1, desyncs: 0, snapAt: -1, snapTo: null, snapTurn: -1, snaps: 0,
  pausedAt: 0,      // when it was paused (this device's clock, ms)
  pausedIdle: false, // ...because nobody was there (js/mpui.js mpIdleTick)
  away: false,      // nobody has touched this device for a while: said in my turn packets (z), never an order
  still: [],        // ...and whose packets say so
  linkOK: true,     // (the transport: is the relay getting through? a device that's cut off drops nobody)
  onSnap: null,     // (the screens' hook: the game was replaced)
  onEvent: null,    // (the screens' hook: a player dropped or back, a pause, a mismatch)
  onOrder: null,    // (the screens' hook: an order was carried out: who gave it, for which colony; co-op notes it)
  onPeer: null,     // (the screens' hook: a co-op partner's cursor or ping, which never touches the game)
  // Host restore points (js/mprestore.js): the host asks to go back, the people vote, and on a yes from all of them every
  // device loads the same game and the lockstep starts again from it. Each start is an epoch: a packet, snap or stall
  // drop from an earlier one (still on its way when the switch came) is let go.
  epoch: 0,         // which start of the lockstep this is (0, then one more for each rollback)
  vote: null,       // the vote under way: { id, p, who, yes: [], time, ago, at, ok, sent }
  rollData: null,   // (the host) the restore point asked for, sent once everyone agrees
  rolls: 0,         // rollbacks taken
  broke: null,      // the game (S) that threw while it was run here, and so stands still (mpNet),
  brokeT: -1,       // ...in which turn,
  brokeAt: 0,       // ...when (this device's clock, ms),
  goneT: 0,         // ...and since when (MP.clock) somebody still playing has had their page closed (mpStopped)
  at: [],           // per player: the latest turn their packets show they had begun
  onPoint: null,    // (the screens' hook: the start of a whole-second turn, where the host keeps a restore point)
  onVote: null,     // (the screens' hook: a vote asked, cast, refused, timed out, or the game gone back)
};

/**
 * Start a multiplayer game, once every device has made the same new game (same settings and seed). me: this device's
 * player; humans: the players people play (the rest are the computer's); send(msg): the transport.
 */
function mpStart(opts) {
  const n = Math.max(S.players.length, ...opts.humans.map((p) => p + 1)); // (people beyond the colonies: co-op partners)
  Object.assign(MP, {
    on: true, me: opts.me, humans: opts.humans.slice().sort((a, b) => a - b), send: opts.send, speed: opts.speed || 1,
    turn: S.tick / LS.TURN | 0, begun: -1, acc: 0, stalled: 0, waitFor: [], letGo: [], q: [], seq: 0, cbs: new Map(),
    packets: new Map(), last: Array.from({ length: n }, () => -1), hashes: new Map(), sentTo: -1, ctl: new Map(), seen: 0,
    paused: false, pausedBy: -1, pausedAt: 0, pausedIdle: false, away: false, still: [], desyncs: 0, snapAt: -1, snapTo: null, snapFull: false, snapTurn: -1, snaps: 0, linkOK: true, rejoinT: -99,
    d: LS.DELAY, clock: 0, sentAt: new Map(), mine: new Map(), againT: -99, downT: -99, pastT: -99, odd: 0, askT: -99, rtt: 0, adaptT: 0, peerD: Array.from({ length: n }, () => LS.DELAY),
    epoch: 0, vote: null, rollData: null, rolls: 0, at: [],
  });
  MP.t0 = MP.turn;
  ME = mpCol(opts.me);
  const run = MP.humans.map(mpCol);
  for (const P of S.players) P.ai = !P.absent && !run.includes(P.id); // (the Murmur's slot is nobody's: see murmurStart)
  // The first LS.DELAY turns have no orders: nobody could have given any yet.
  MP.sentTo = MP.turn + LS.DELAY - 1;
}

/**
 * Join a game from a full snapshot. A paused sender may have already started the current turn.
 * The relay's messages after msg.seen are taken in next.
 */
function mpStartFrom(msg, opts) {
  const had = MP.on;
  if (had) mpTake(msg.data); // (I had a game: mpAsk)
  else {
    deserializeGame(msg.data);
    S.msgs = [];
    delete S.groups; delete S.bgroups; // (the sender's control groups and building number keys are the sender's)
  }
  mpStart({ ...opts, humans: msg.humans });
  MP.turn = msg.turn;
  MP.t0 = msg.t0 ?? msg.turn;
  MP.begun = msg.begun ?? -1;
  MP.ctl = new Map(msg.ctl.map(([p, list]) => [p, list.map((e) => ({ ...e }))]));
  MP.last = msg.last.slice();
  MP.peerD = msg.peerD.slice();
  MP.seen = msg.seen;
  MP.paused = !!msg.paused;
  MP.pausedBy = MP.paused ? (msg.pausedBy ?? -1) : -1;
  MP.pausedIdle = MP.paused && !!msg.pausedIdle; MP.pausedAt = MP.paused ? Date.now() : 0;
  MP.snapTurn = msg.turn; MP.snaps = 1;
  MP.epoch = msg.e | 0;
  MP.vote = msg.vote ? { ...msg.vote, yes: msg.vote.yes.slice(), at: MP.clock } : null;
  MP.packets = new Map(msg.packets.map(([T, list]) => [T, new Map(list)]));
  MP.askT = 0; // (one that turns out to be behind too: not asked again at once)
  MP.sentTo = MP.last[MP.me]; // (the server ran turn - 1 with my packets: everything after the last that reached it goes out from here)
  mpSetAI(MP.paused && MP.begun >= 0 ? MP.begun : MP.turn);
  // (it has stopped for everyone: not a step of it here either. In the turn it is at, that is: a changed page can say any)
  if (Number.isInteger(msg.broke) && Math.abs(msg.broke - S.tick / LS.TURN) <= 1) Object.assign(MP, { broke: S, brokeT: msg.broke, brokeAt: Date.now(), goneT: MP.clock });
  if (had && S.winner >= 0 && S.players[ME]) S.players[ME].ai = false; // (it ended while I was away: my colony all the same, for the end screen and the stats)
}

/** The game in `data` in place of mine, but for what in it is mine alone. */
function mpTake(data) {
  const was = S, groups = was && was.groups, bgroups = was && was.bgroups;
  // (the narrator's first nightfall is said on each device by its interface, not the simulation: the sender's game
  // doesn't know we've had it, so it's kept, or it would be said again: see nightfallLine)
  const night = was && was.lore ? was.lore['n.night.' + ME] : undefined;
  deserializeGame(data);
  if (typeof frontsKeep === 'function') frontsKeep(was); // (and my fronts: js/fronts.js)
  S.msgs = []; // (the sender's messages were for the sender)
  if (night !== undefined) (S.lore || (S.lore = {}))['n.night.' + ME] = night;
  if (groups) S.groups = groups; else delete S.groups; // (my own control groups stay mine)
  if (bgroups) S.bgroups = bgroups; else delete S.bgroups; // (and the buildings on my number keys)
}

function mpStop() { MP.on = false; MP.send = null; MP.q = []; MP.cbs.clear(); MPJ.on = false; MPJ.held = []; MP.vote = null; MP.rollData = null; }

/**
 * A device with no game joining one under way (a reloaded page): it asks for the game (want), holds on to the relay's
 * messages until a full snap for it comes, starts from that, then takes in the messages the snap didn't cover.
 */
const MPJ = { on: false, opts: null, held: [], t: 0 };
function mpJoin(opts) {
  Object.assign(MPJ, { on: true, opts, held: [], t: 0 });
  MP.gap = false; // (whatever was lost up to now, the game that comes has it)
  opts.send({ t: 'want', p: opts.me });
}

/**
 * Have I missed something nobody sends again? The others are well past the turn I stand waiting at; or my fingerprint goes
 * on differing from everyone's, whatever the host sends (who plays each colony differs, say). The host's own game is the one
 * that counts, so false fingerprints can't make it ask a stranger for theirs: one that never heard it was dropped is told so
 * by the relay (relay/src/play.js turn). An older relay (it can't 'kick', nor has it public games) tells nobody, and in a
 * campaign's battle, all friends, the relay doesn't read what goes round: there the host asks too, if messages were lost (a
 * little later, so two such devices don't ask each other).
 */
function mpLost() {
  if (MP.clock - MP.askT <= 15) return false;
  if (MP.stalled > 3 && MP.clock - MP.pastT < 1 && mpMissing(MP.turn).length > 0) return true;
  return MP.odd > 3 && (!mpIsHost() || (typeof netMine === 'function' && !(netMine() && netCan('kick')) && MP.gap && MP.odd > 5));
}
/** So I ask for the whole game, as a reloaded page does. (Nobody answers: on with my own, see mpFrame.) */
function mpAsk() {
  MP.askT = MP.clock;
  mpJoin({ me: MP.me, send: MP.send, speed: MP.speed });
}

/** Nobody sends it: on with my own game. */
function mpGiveUp() { MPJ.on = false; for (const m of MPJ.held.splice(0)) mpReceive(m); }

/** Every message from the relay comes in here. */
function mpIn(msg) {
  if (!msg) return;
  if (msg.t === 'turn') msg = mpPlain(msg);
  // A co-op partner's cursor or ping: drawn on this device only, never part of the game (nor of its fingerprint).
  if (msg.t === 'cur' || msg.t === 'mark') { if (MP.on && !MPJ.on && MP.onPeer) MP.onPeer(msg); return; }
  if (MPJ.on) {
    if (msg.t === 'snap' && msg.full && msg.to && msg.to.includes(MPJ.opts.me)) {
      MPJ.on = false;
      mpStartFrom(msg, MPJ.opts);
      for (const m of MPJ.held) if ((m.seq || 0) > msg.seen && m !== msg) mpReceive(m);
      MPJ.held = [];
      if (MP.onSnap) MP.onSnap(msg);
    } else MPJ.held.push(msg);
    return;
  }
  // (asked for in my name while I have a game: the relay restarted, and I've missed something the others had. It has the whole
  // game sent to me: relay/src/play.js again)
  if (msg.t === 'want' && msg.p === MP.me && MP.on) { MP.askT = MP.clock; Object.assign(MPJ, { on: true, opts: { me: MP.me, send: MP.send, speed: MP.speed }, held: [msg], t: 0 }); MP.gap = false; return; }
  mpReceive(msg);
}

/** The colony person p runs: their own (p), or in co-op the one they share (S.crew). */
function mpCol(p) { const c = S && S.crew && S.crew[p]; return c ? c.c : p; }
/**
 * The colony person p's orders go to: their own (mpCol), or, while it's down and a standing teammate lets them help
 * command theirs (ORDERS.lend: P.help, FALLEN), that teammate's. The same on every device (it's all in the game).
 */
function mpOrderCol(p) {
  const c = mpCol(p), P = S && S.players[c], h = P && P.out && P.down ? P.help : undefined;
  return Number.isInteger(h) && S.players[h] && !S.players[h].out && allies(h, c) ? h : c;
}
/** The people running colony c (in co-op, more than one). */
function mpCrewOf(c) { return MP.humans.filter((q) => mpCol(q) === c); }

/** Does the computer run player p's colony at turn T (they're a person's, but dropped then)? */
function mpAI(p, T) {
  const list = MP.ctl.get(p);
  if (!list) return false;
  let ai = false;
  for (const e of list) if (e.from <= T) ai = e.ai;
  return ai;
}
/** ...and as things stand now (the latest word on it)? */
function mpAINow(p) { const list = MP.ctl.get(p); return !!list && list.length > 0 && list[list.length - 1].ai; }
/** The people still playing (not handed to the computer). */
function mpLive() { return MP.humans.filter((p) => !mpAINow(p)); }
/** The host: the first player still playing. It sends its game when a device goes astray. */
function mpHost() { return mpLive()[0] ?? -1; }
function mpIsHost() { return mpHost() === MP.me; }
/** Am I watching (my colony run by the computer: dropped, or out of the game)? */
function mpWatching() { return !MP.on || mpAINow(MP.me) || !!(S.players[ME] && S.players[ME].out); }

/**
 * Every player's colony: the computer's or theirs, as at turn T (the same turn on every device). A shared colony is
 * the computer's only when everyone running it is gone.
 */
function mpSetAI(T) {
  for (const p of MP.humans) { const c = mpCol(p); if (S.players[c]) S.players[c].ai = mpCrewOf(c).every((q) => mpAI(q, T)); }
}

/** An order of mine (see act in ui.js): sent with my next packet, carried out a few turns later. */
MP.order = (name, args, cb) => {
  if (!MP.on || mpAINow(MP.me)) return; // (watching: the computer runs my colony)
  const seq = ++MP.seq;
  MP.q.push([name, args, seq]);
  if (cb) MP.cbs.set(seq, cb);
};

function mpSend(msg) {
  if (msg.t === 'turn') {
    MP.mine.set(msg.turn, msg);
    for (const k of MP.mine.keys()) if (k < msg.turn - 2 * LS.DELAY_MAX) MP.mine.delete(k); // (it's for a turn at most LS.DELAY_MAX on from mine)
  }
  if (MP.send) MP.send(msg);
}

/** The turn player p's next packet is for: the one after their last. (The first LS.DELAY turns need none.) */
function mpNext(p) { return Math.max(MP.last[p] + 1, MP.t0 + LS.DELAY); }

/**
 * A turn's packet with only what an honest page can say in it. A turn that is no whole number counts for nothing: with one of
 * "x" its sender's colony was to be the computer's from a turn that never comes, and everybody waited there for ever. A
 * delay or a fingerprint's turn that can't be is left out: a delay of -1,000,000 had the others race after its sender.
 */
function mpPlain(m) {
  const h = m.h, whole = Number.isInteger;
  if (!whole(m.turn) || m.turn < 0) return { seq: m.seq };
  if (!(whole(m.d) && m.d > 0 && m.d <= LS.DELAY_MAX)) m.d = undefined;
  if (!(Array.isArray(h) && whole(h[0]) && h[0] >= 0 && h[0] <= m.turn && h[0] >= m.turn - LS.DELAY_MAX)) m.h = undefined;
  return m;
}

/** A message from the relay (mine too), in the relay's order. */
function mpReceive(msg) {
  if (!MP.on || !msg) return;
  if (msg.seq) MP.seen = Math.max(MP.seen, msg.seq);
  switch (msg.t) {
    case 'turn': {
      const p = msg.p, T = msg.turn;
      // (they've gone back to a restore point without me, or are at a turn so far past mine that nobody's mpAgain reaches back to
      // it, nor does the relay let anyone say so while it waits for me: see mpLost)
      if (p !== MP.me && ((msg.e | 0) > MP.epoch || T - (msg.d || LS.DELAY) > MP.turn + 2 * LS.DELAY_MAX)) MP.pastT = MP.clock;
      if ((msg.e | 0) !== MP.epoch) return; // (sent before a rollback: that game is gone)
      if (!MP.humans.includes(p) || mpAI(p, T)) return; // (too late: run by the computer then)
      if (!Number.isInteger(T) || T > mpNext(p)) return; // (one before it was lost on the way: it counts when it comes again after that one. Or p, gone for good, would be dropped from after the gap, and everyone wait there for ever)
      if (!MP.packets.has(T)) MP.packets.set(T, new Map());
      const m = MP.packets.get(T);
      if (m.has(p)) return; // (the first packet for a turn is the one: a second, from a reloaded page say, is ignored everywhere)
      m.set(p, Array.isArray(msg.o) ? msg.o : []);
      MP.last[p] = Math.max(MP.last[p], T);
      if (p === MP.me) MP.sentTo = Math.max(MP.sentTo, T); // (mine went out already)
      if (msg.d) MP.peerD[p] = msg.d;
      MP.at[p] = Math.max(MP.at[p] ?? -1, T - (msg.d || LS.DELAY)); // (whoever sends turn T has begun the one their delay before it)
      MP.still[p] = !!msg.z;
      if (p === MP.me && MP.sentAt.has(T)) {
        // My own packet back from the relay: how long the trip took (the others' copies take about as long).
        const rtt = MP.clock - MP.sentAt.get(T);
        MP.sentAt.delete(T);
        MP.rtt = !MP.rtt ? rtt : rtt > MP.rtt ? MP.rtt * 0.5 + rtt * 0.5 : MP.rtt * 0.97 + rtt * 0.03; // (quick to grow, slow to shrink)
      }
      if (msg.h && p !== MP.me) mpHash(msg.h[0], p, msg.h[1]); // (mine went in when I worked it out)
      return;
    }
    case 'drop':
      if (msg.e !== undefined && msg.e !== MP.epoch) return; // (a stall from before a rollback)
      mpDrop(msg.p);
      return;
    case 'rejoin': {
      const p = msg.p;
      if (!MP.humans.includes(p) || !mpAINow(p)) return;
      // From the turn after anyone's latest packet (no device can have got there yet): theirs again from then.
      let from = MP.t0 + LS.DELAY;
      for (const q of MP.humans) from = Math.max(from, MP.last[q] + 1);
      MP.ctl.get(p).push({ from, ai: false });
      MP.last[p] = from - 1;
      if (p === MP.me) { MP.sentTo = from - 1; MP.q = []; MP.mine.clear(); }
      if (MP.onEvent) MP.onEvent('rejoin', { p, from });
      return;
    }
    case 'want': {
      // A device with no game (a reloaded page): its colony is the computer's until it's caught up and back (rejoin),
      // and the first player still playing (but the one asking) sends it the game, at the next whole second.
      mpDrop(msg.p);
      const server = mpLive().find((q) => q !== msg.p);
      if (server !== MP.me) return;
      // (a campaign's battle that has stopped isn't sent: it has no restore point, and nobody answering, it begins again: cgmFightBeat)
      if ((mpBroken() === 'all' ? !S.contingency : MP.paused) && S.winner < 0) {
        // Send the frozen tick and its order cursor without running any simulation to make a snapshot.
        mpSendSnapshot(MP.turn, [msg.p], true, hashState());
        return;
      }
      MP.snapTo = (MP.snapTo || []).concat(msg.p);
      MP.snapFull = true;
      if (MP.snapAt < MP.turn) MP.snapAt = Math.ceil((MP.turn + 1) / LS.HASH_EVERY) * LS.HASH_EVERY;
      return;
    }
    case 'snap': {
      if (msg.full && msg.paused) return; // A paused join snapshot is for a freshly loaded page only.
      if ((msg.e | 0) !== MP.epoch) return; // (made before a rollback)
      if (msg.from === MP.me || (msg.to && !msg.to.includes(MP.me))) return;
      if (msg.from !== mpHost()) return; // (only the first player still playing puts others right. from: the relay's word, js/net.js)
      if (!msg.full && msg.turn < MP.turn - LS.KEEP) return; // (a host's from long ago, sent as its page woke: nobody has the packets from there on any more)
      mpTake(msg.data);
      MP.snapTurn = msg.turn;
      MP.turn = msg.turn; MP.begun = -1; MP.acc = 0; MP.stalled = 0; MP.snaps++;
      if (msg.full) for (const [T, list] of msg.packets) { if (!MP.packets.has(T)) MP.packets.set(T, new Map()); for (const [p, o] of list) MP.packets.get(T).set(p, o); }
      mpSetAI(msg.turn);
      for (const T of [...MP.hashes.keys()]) if (T < msg.turn) MP.hashes.delete(T);
      // (packets already sent for the turns ahead are in the relay's stream: they're used again from here)
      if (!mpAINow(MP.me)) MP.sentTo = Math.max(MP.sentTo, MP.turn + LS.DELAY - 1);
      if (MP.onSnap) MP.onSnap(msg);
      return;
    }
    case 'pause':
      MP.paused = !!msg.on;
      MP.pausedBy = msg.on ? msg.p : -1;
      MP.pausedIdle = !!(msg.on && msg.idle); MP.pausedAt = msg.on ? Date.now() : 0;
      if (!msg.on) MP.still = []; // (someone's there: who isn't, their next packets say)
      if (MP.onEvent) MP.onEvent('pause', { on: MP.paused, p: msg.p });
      return;
    case 'rq': case 'rv': case 'rx': case 'roll':
      mpVoteIn(msg);
      return;
    default:
  }
}

/* ------------------------------------------------------------------ host restore points: the vote and the rollback */

function mpVoteEvent(kind, x) { if (MP.onVote) { try { MP.onVote(kind, MP.vote, x || {}); } catch (e) { if (typeof console !== 'undefined') console.warn('Vote hook failed:', e && e.message); } } }

/**
 * (the host) Ask everyone to go back to a restore point: `data` is the saved game (kept here, sent once they agree),
 * `time` its game time. The people who vote are the others still playing (not the computer's colonies). Every device works
 * that out for itself, so nobody can be left out of the asking; one whose colony is out of the game and who only watches
 * says yes by itself. False if this device can't ask now.
 */
function mpRollAsk(data, time) {
  if (!MP.on || MPJ.on || !mpIsHost() || MP.vote || typeof data !== 'string' || !S) return false;
  const who = mpLive().filter((q) => q !== MP.me);
  const id = MP.me + '.' + Math.floor(MP.clock * 1000) + '.' + MP.rolls;
  MP.rollData = { id, data };
  mpSend({ t: 'rq', p: MP.me, id, who, time, ago: Math.max(0, Math.round((S.time - time) / 60)) });
  return true;
}
/** Is person q only watching: their colony out of the game for good (not a fallen ally who can be retaken)? */
function mpSpectator(q) { const P = S && S.players[mpCol(q)]; return !!(P && P.out && !P.down); }
/** My vote on the open question. */
function mpRollVote(yes) {
  const v = MP.vote;
  if (!MP.on || !v || v.ok || !v.who.includes(MP.me) || v.yes.includes(MP.me) || v.mine) return false;
  v.mine = true;
  mpSend({ t: 'rv', p: MP.me, id: v.id, yes: !!yes });
  return true;
}
/** (the host) Call the question off (why: 'time', no answer in time; 'host', cancelled). */
function mpRollCancel(why) {
  const v = MP.vote;
  if (!v || v.p !== MP.me || v.sent) return false;
  mpVoteSay(v, { t: 'rx', p: MP.me, id: v.id, why: why || 'host' });
  return true;
}
/** (the host) The last word on the question, kept until it's back: lost with a line that breaks, it's said again (mpFrame). */
function mpVoteSay(v, msg) { Object.assign(v, { sent: true, word: msg, wordT: MP.clock }); mpSend(msg); }

function mpVoteIn(msg) {
  const v = MP.vote;
  if (msg.t === 'rq') {
    // Only the host asks, one question at a time.
    if (v || msg.p !== mpHost() || typeof msg.id !== 'string') return;
    MP.vote = { id: msg.id, p: msg.p, who: mpLive().filter((q) => q !== msg.p), yes: [], time: +msg.time || 0, ago: msg.ago | 0, at: MP.clock, ok: false, sent: false };
    mpVoteEvent('ask');
    if (mpSpectator(MP.me)) mpRollVote(true);
    mpVoteDone();
    return;
  }
  if (!v || msg.id !== v.id || msg.p === undefined) return;
  if (msg.t === 'rv') {
    if (v.ok || !v.who.includes(msg.p) || v.yes.includes(msg.p)) return;
    if (!msg.yes) { MP.vote = null; if (v.p === MP.me) MP.rollData = null; mpVoteEvent('refused', { p: msg.p, v }); return; }
    v.yes.push(msg.p);
    mpVoteEvent('vote', { p: msg.p });
    mpVoteDone();
  } else if (msg.t === 'rx') {
    if (msg.p !== v.p) return; // (even once all have said yes: the last yes may have crossed this, and then no game follows)
    MP.vote = null;
    if (v.p === MP.me) MP.rollData = null;
    mpVoteEvent(msg.why === 'time' ? 'timeout' : 'cancel', { v });
  } else if (msg.t === 'roll') {
    if (msg.p !== v.p || !v.ok || typeof msg.data !== 'string' || (msg.e | 0) !== MP.epoch + 1) return;
    mpApplyRoll(msg);
  }
}
/** Everyone has agreed: the host sends the game (the others wait for it: it's the relay's order that counts). */
function mpVoteDone() {
  const v = MP.vote;
  if (!v || v.ok || !v.who.every((q) => v.yes.includes(q))) return;
  v.ok = true;
  mpVoteEvent('agreed');
  if (v.p === MP.me && !v.sent && MP.rollData && MP.rollData.id === v.id) {
    mpVoteSay(v, { t: 'roll', p: MP.me, id: v.id, e: MP.epoch + 1, data: MP.rollData.data });
    MP.rollData = null;
  }
}

/**
 * Go back to the host's restore point, on every device at the same place in the relay's stream: the game is replaced
 * (as a snap replaces it), and the lockstep starts again from the restore point's turn as a new epoch, nothing carried
 * over but who is playing and who the computer covers for. The fingerprints are compared again from its first whole
 * second; if a device differs the host sends its game, as always.
 */
function mpApplyRoll(msg) {
  const prev = S;
  try { mpTake(msg.data); } catch (e) { S = prev; MP.vote = null; mpVoteEvent('failed'); return; }
  const T = Math.ceil(S.tick / LS.TURN), ai = MP.humans.filter(mpAINow);
  Object.assign(MP, {
    epoch: msg.e | 0, turn: T, t0: T, begun: -1, acc: 0, stalled: 0, waitFor: [], letGo: [], q: [], packets: new Map(),
    last: MP.last.map(() => -1), hashes: new Map(), ctl: new Map(), snapAt: -1, snapTo: null, snapFull: false, snapTurn: T - 1,
    sentAt: new Map(), mine: new Map(), vote: null, rollData: null, at: [],
  });
  MP.cbs.clear();
  MP.rolls++;
  for (const p of ai) MP.ctl.set(p, [{ from: T, ai: true }]);
  MP.sentTo = T + LS.DELAY - 1;
  mpSetAI(T);
  mpVoteEvent('rolled', { time: S.time, e: MP.epoch });
}

/**
 * Player p's colony is the computer's from the turn after the last packet of theirs that came in before this: the
 * same on every device (they all have the same packets of theirs at this point in the relay's stream), and no device
 * can be past it yet.
 */
function mpDrop(p) {
  if (!MP.humans.includes(p) || mpAINow(p)) return;
  const from = mpNext(p);
  if (!MP.ctl.has(p)) MP.ctl.set(p, []);
  MP.ctl.get(p).push({ from, ai: true });
  for (const [T, m] of MP.hashes) if (T >= from) m.delete(p);
  if (p === MP.me) { MP.snapAt = -1; MP.snapTo = null; MP.snapFull = false; } // (a game I was about to send is the next host's to send)
  // (whoever asked to go back is gone: the question goes with them, or nobody could ever ask again)
  const v = MP.vote;
  if (v && v.p === p) { MP.vote = null; if (p === MP.me) MP.rollData = null; mpVoteEvent('cancel', { v }); }
  if (MP.onEvent) MP.onEvent('drop', { p, from });
}

/** Fingerprints for turn T: once everyone's is in, do they match? The host notes a mismatch, and sends its game. */
function mpHash(T, p, h) {
  if (!MP.hashes.has(T)) MP.hashes.set(T, new Map());
  const m = MP.hashes.get(T);
  m.set(p, h);
  const live = MP.humans.filter((q) => !mpAI(q, T));
  if (!live.every((q) => m.has(q))) return;
  const vals = live.map((q) => m.get(q));
  MP.hashes.delete(T);
  for (const k of MP.hashes.keys()) if (k < T - LS.KEEP) MP.hashes.delete(k);
  if (vals.every((v) => v === vals[0])) { if (T > MP.snapTurn + 5 * LS.HASH_EVERY) MP.odd = 0; return; } // (just after a game was sent they match, whatever's wrong)
  // (a device ahead of the sender may have worked out this one before it took the sender's game: that's already put right)
  if (T <= MP.snapTurn) return;
  MP.desyncs++;
  if (vals.filter((v) => v === m.get(MP.me)).length === 1) MP.odd++;
  if (MP.onEvent) MP.onEvent('desync', { turn: T, hashes: live.map((q, k) => [q, vals[k]]) });
  // The host sends its game (to the devices that differ from it) at the start of the next whole-second turn.
  if (mpIsHost()) {
    const mine = m.get(MP.me) ?? vals[live.indexOf(MP.me)];
    MP.snapTo = (MP.snapTo || []).concat(live.filter((q, k) => q !== MP.me && vals[k] !== mine));
    if (MP.snapAt < MP.turn) MP.snapAt = Math.ceil((MP.turn + 1) / LS.HASH_EVERY) * LS.HASH_EVERY;
  }
}

/** Can turn T start: is every player's packet for it in (or are they run by the computer by then)? Who's missing. */
function mpMissing(T) {
  if (T < MP.t0 + LS.DELAY) return [];
  const m = MP.packets.get(T);
  return MP.humans.filter((p) => !mpAI(p, T) && !(m && m.has(p)));
}

function mpSendSnapshot(turn, to, full, hash) {
  const msg = { t: 'snap', from: MP.me, to, turn, data: serializeGame(), hash, e: MP.epoch };
  if (full) Object.assign(msg, {
    full: true, humans: MP.humans, ctl: [...MP.ctl], last: MP.last, peerD: MP.peerD, seen: MP.seen,
    t0: MP.t0, begun: MP.begun, paused: MP.paused, pausedBy: MP.pausedBy, pausedIdle: MP.pausedIdle,
    vote: MP.vote ? { id: MP.vote.id, p: MP.vote.p, who: MP.vote.who, yes: MP.vote.yes, time: MP.vote.time, ago: MP.vote.ago, ok: MP.vote.ok, sent: true } : null,
    packets: [...MP.packets].filter(([k]) => k >= turn).map(([k, m]) => [k, [...m]]),
    broke: mpBroken() ? MP.brokeT : undefined,
  });
  mpSend(msg);
  MP.snaps++;
}

/**
 * A step of the game (or the start of a turn), with a net under it. One that throws is half done, and does so on every device
 * alike: going on from there would be guesswork. So each stops at that tick, says so (mpBroken: js/mpui.js) and keeps listening:
 * the host's restore point (mpRollAsk) puts another game in S on every device, and that one runs.
 */
function mpNet(f, dt) {
  try { return f(dt); } catch (e) {
    Object.assign(MP, { broke: S, brokeT: f === mpBeginTurn ? MP.turn : MP.begun, brokeAt: Date.now(), goneT: MP.clock });
    throw e; // (js/main.js notes it, as any other error in a frame)
  }
}
/** Has the game stopped for good, here ('here': somebody has gone past that turn, so the others play on) or on every device ('all')? '' if it runs. */
function mpBroken() { return !MP.on || !S || MP.broke !== S ? '' : mpLive().some((p) => p !== MP.me && MP.at[p] > MP.brokeT) ? 'here' : 'all'; }
/**
 * Every frame of a game that stopped that way. Only here: the others needn't wait for me, the computer has my colony until this
 * page is loaded again. On every device: nobody is late any more, so whoever has closed their page would be playing for ever,
 * and everybody has to agree to go back (only the host can ask, and it may be the host). So the computer takes theirs, after as
 * long as in a game that runs. (The relay lets somebody go on the word of one who has sent no fewer turns than they have, and how
 * far ahead that is goes by each one's line. So first everybody sends as many as anyone may.)
 */
function mpStopped() {
  MP.acc = 0;
  if (mpAINow(MP.me)) MP.goneT = MP.clock;
  if (!MP.linkOK || mpAINow(MP.me)) return;
  if (mpBroken() === 'here') { if (MP.clock - MP.goneT > 2) { MP.goneT = MP.clock; mpSend({ t: 'drop', p: MP.me, e: MP.epoch }); } return; }
  const upto = MP.brokeT + LS.DELAY_MAX;
  if (Date.now() - MP.brokeAt > 1000 && upto - MP.sentTo <= 2 * LS.DELAY_MAX) while (MP.sentTo < upto) mpSend({ t: 'turn', p: MP.me, turn: ++MP.sentTo, d: LS.DELAY_MAX, e: MP.epoch, o: [] });
  const gone = typeof netGone === 'function' ? mpLive().filter((p) => p !== MP.me && netGone(p)) : [];
  if (!gone.length) MP.goneT = MP.clock;
  else if (MP.clock - MP.goneT > mpPatience()) { MP.goneT += 5; for (const p of gone) mpSend({ t: 'drop', p, e: MP.epoch }); } // (and again in a while, if that didn't do it)
}

/** Is there room for an order of player p's that costs `w` (ORDER_WORK in js/orders.js)? Then it's theirs to work off. */
function mpAfford(p, w) {
  const at = (S.spent && S.spent[p]) || 0;
  if (at + w > ORDER_WORK.room) return false;
  (S.spent = S.spent || {})[p] = at + w;
  return true;
}
/** The end of a turn: everyone has worked off a little. */
function mpWorkOff() {
  for (const p in S.spent) if ((S.spent[p] -= ORDER_WORK.turn) <= 0) delete S.spent[p];
  if (!Object.keys(S.spent).length) S.spent = undefined; // (not deleted: the browser keeps an object that has lost a property in a slower form, and every step reads S; a save leaves it out)
}
/** At turn T, my packet for turn `upto` about to go: the orders of mine there'll be no room for by then, taken out of MP.q (they go with the next ones). */
function mpPace(T, upto) {
  if (!MP.q.length) return [];
  let at = (S.spent && S.spent[MP.me]) || 0, n = 0;
  for (let k = T; k < upto; k++) { const m = MP.mine.get(k); for (const o of (m && m.o) || []) at += orderCost(o[0], o[1]); at = Math.max(0, at - ORDER_WORK.turn); }
  while (n < MP.q.length && (at += orderCost(MP.q[n][0], MP.q[n][1])) <= ORDER_WORK.room) n++;
  // (the same robots sent somewhere again and again: of the clicks that have to wait only the last counts, so it is never far off)
  const wait = MP.q.splice(n), who = (o) => (o[0] === 'command' && o[1][1] && !o[1][1].queue ? String(o[1][0]) : ''), last = new Map(wait.map((o, k) => [who(o), k]));
  return wait.filter((o, k) => { if (!who(o) || last.get(who(o)) === k) return true; MP.cbs.delete(o[2]); return false; });
}

/** Start turn MP.turn: the fingerprint (on a whole second), my packet for a few turns on, then everyone's orders. */
function mpBeginTurn() {
  const T = MP.turn;
  if (mpMissing(T).length) return false;
  // Who runs each colony from this turn: the same turn on every device.
  mpSetAI(T);
  let h = null;
  if (T % LS.HASH_EVERY === 0) {
    const hv = hashState();
    h = [T, hv];
    if (MP.snapAt === T) {
      mpSendSnapshot(T, MP.snapTo && MP.snapTo.length ? [...new Set(MP.snapTo)] : null, MP.snapFull, hv);
      MP.snapTurn = T; MP.snapTo = null; MP.snapFull = false;
    }
    // (the host's restore point, the game as it stands at the start of this turn: js/mprestore.js)
    if (MP.onPoint) { try { MP.onPoint(T); } catch (e) { if (typeof console !== 'undefined') console.warn('Restore point failed:', e && e.message); } }
  }
  // My packet for turn T + my delay (and any missed on the way: after a jump forward, or when the delay grows).
  const upto = T + MP.d;
  if (!mpAINow(MP.me)) {
    const later = MP.sentTo < upto ? mpPace(T, upto) : [];
    while (MP.sentTo < upto) {
      MP.sentTo++;
      const last = MP.sentTo === upto;
      mpSend({ t: 'turn', p: MP.me, turn: MP.sentTo, d: MP.d, e: MP.epoch, o: last ? MP.q : [], h: last && h ? h : undefined, z: MP.away ? 1 : undefined });
      if (last) { MP.q = []; MP.sentAt.set(upto, MP.clock); }
    }
    MP.q.push(...later);
    for (const k of MP.sentAt.keys()) if (k < T - LS.KEEP) MP.sentAt.delete(k);
  }
  if (h && !mpAI(MP.me, T)) mpHash(h[0], MP.me, h[1]); // (my own, for the comparison)
  // Everyone's orders for this turn, player by player, in the order given.
  const m = MP.packets.get(T);
  if (m) {
    for (const p of [...m.keys()].sort((a, b) => a - b)) {
      if (mpAI(p, T)) continue;
      for (const o of m.get(p)) {
        if (!Array.isArray(o) || !mpAfford(p, orderCost(o[0], o[1]))) continue;
        const c = mpOrderCol(p), r = applyOrder(c, o[0], o[1], p); // (a fallen teammate helping: the colony they help)
        if (MP.onOrder) { try { MP.onOrder(p, c, o[0], o[1], r); } catch (e) { /* (the screens' note of it: never the game's) */ } }
        if (p === MP.me && MP.cbs.has(o[2])) {
          const cb = MP.cbs.get(o[2]);
          MP.cbs.delete(o[2]);
          try { cb(r); } catch (e) { if (typeof console !== 'undefined') console.warn('Order callback failed:', e && e.message); }
        }
      }
    }
  }
  if (S.spent) mpWorkOff();
  // (packets are kept a while: a game sent to put a device right starts a little way back)
  for (const k of MP.packets.keys()) if (k < T - LS.KEEP) MP.packets.delete(k);
  MP.begun = T;
  MP.turn = T + 1;
  return true;
}

/** How far ahead of us the quickest other player is, in turns (we run faster to catch up). */
function mpBehind() {
  let best = -1;
  for (const p of mpLive()) if (p !== MP.me) best = Math.max(best, MP.last[p] - (MP.peerD[p] || LS.DELAY));
  return Math.max(0, best - MP.turn);
}

/**
 * Once a second: my delay, from how long my packets take to come back from the relay. Each device picks its own
 * (a packet says which turn it's for, so nobody else needs to know): long enough for my orders to reach everyone
 * before they get to that turn, with a turn to spare, and no longer (orders feel slow).
 */
function mpAdapt() {
  if (!MP.rtt) return;
  const turnS = (LS.TURN * SIM_STEP) / (GAME_PACE * MP.speed);
  MP.d = clamp(Math.ceil((MP.rtt * 1.15) / turnS) + 1, 2, LS.DELAY_MAX);
}

/** (real milliseconds, for keeping catching up from freezing the screen: any clock will do, it's not in the game) */
function mpNow() { return typeof performance !== 'undefined' ? performance.now() : 0; }

/** How long I wait for a packet before I drop who it's from (seconds): the host goes first, or it may be the host that's gone. */
function mpPatience() { return LS.STALL_S + (mpIsHost() ? 0 : 6); }

/**
 * The game waits, and the line is up: my packets again. One can be lost on its way when a line breaks (the socket had
 * taken it, so it counts as sent), and when the relay restarts, even one that some of the devices have had (its log is
 * gone). So all of them from the first turn anybody can be waiting at: LS.DELAY_MAX behind mine, or I'd have run out of
 * their packets by now. One that's in already is ignored everywhere. A turn I sent none for goes out empty: a snap took
 * me past it, say, or my colony came back from the computer at the very turn I'm at.
 */
function mpAgain() {
  MP.againT = MP.clock;
  MP.sentTo = Math.max(MP.sentTo, MP.turn);
  for (let T = Math.max(MP.t0 + LS.DELAY, Math.min(mpNext(MP.me), MP.turn - LS.DELAY_MAX)); T <= MP.sentTo; T++) {
    mpSend(MP.mine.get(T) || { t: 'turn', p: MP.me, turn: T, d: MP.d, e: MP.epoch, o: [] });
  }
}

/**
 * Called every frame with the real time passed: runs as many ticks as are owed and allowed (a turn can't start until
 * its packets are in). Well behind the others (back from a pause in the background, say) it runs flat out until it's
 * caught up. Waiting on a player for LS.STALL_S seconds, it drops them (the host first; the others a little later,
 * in case it's the host that's gone).
 */
function mpFrame(dt) {
  if (MPJ.on) {
    MPJ.t += dt;
    if (MP.on && MPJ.t > 20) mpGiveUp(); // (nobody has answered)
    else if (!MP.on && MPJ.t > 10) { MPJ.t = 0; MPJ.opts.send({ t: 'want', p: MPJ.opts.me }); } // (asking again)
    return;
  }
  if (!MP.on) return;
  MP.clock += dt;
  if (!MP.linkOK) MP.downT = MP.clock;
  // (the host: a question nobody answered in time is called off; its last word on one, lost with my line, is said again)
  if (MP.vote && MP.vote.p === MP.me && !MP.vote.ok && !MP.vote.sent && MP.clock - MP.vote.at > LS.VOTE_S) mpRollCancel('time');
  // (and a game that never comes round, refused by a relay that restarted and forgot the question, is called off)
  if (MP.vote && MP.vote.word && MP.linkOK) {
    if (MP.downT > MP.vote.wordT) mpVoteSay(MP.vote, MP.vote.word);
    else if (MP.vote.word.t === 'roll' && MP.clock - MP.vote.wordT > LS.VOTE_S) mpVoteSay(MP.vote, { t: 'rx', p: MP.me, id: MP.vote.id, why: 'host' });
  }
  // Back after being dropped (and caught up): take my colony back from the computer.
  if (mpAINow(MP.me) && MP.autoRejoin !== false && mpBroken() !== 'here' && !(S.players[ME] && S.players[ME].out && !S.players[ME].down) && mpBehind() <= 2 && MP.clock - (MP.rejoinT || -99) > 10) {
    MP.rejoinT = MP.clock;
    mpRejoin();
  }
  if (MP.clock - MP.adaptT >= 1) { MP.adaptT = MP.clock; mpAdapt(); }
  if (MP.paused || S.winner >= 0) return;
  if (mpLost()) { mpAsk(); return; }
  const behind = mpBehind(), fast = behind > 6;
  MP.acc += dt * GAME_PACE * MP.speed * (behind > 2 ? 1 + Math.min(1, (behind - 2) / 4) : 1);
  const t0 = mpNow();
  let n = 0;
  for (;;) {
    if (MP.broke === S) { mpStopped(); return; }
    MP.broke = null;
    if (fast ? n >= LS.CATCH_STEPS || (n && mpNow() - t0 > LS.CATCH_MS) || mpBehind() <= 2 : MP.acc < SIM_STEP || n >= LS.MAX_STEPS) break;
    if (S.tick % LS.TURN === 0 && MP.begun !== S.tick / LS.TURN) {
      if (MP.turn !== S.tick / LS.TURN) MP.turn = S.tick / LS.TURN; // (in step with the game's own clock)
      if (!mpNet(mpBeginTurn)) {
        MP.waitFor = mpMissing(MP.turn);
        MP.stalled += dt;
        MP.acc = Math.min(MP.acc, SIM_STEP * LS.TURN);
        if (MP.stalled > 1 && MP.linkOK && !mpAINow(MP.me) && MP.clock - MP.againT > 2) mpAgain();
        // (just back on the line: what I missed is still coming in, so it's not the others who are late)
        if (MP.stalled > mpPatience() && MP.clock - MP.downT > 1 && !mpAINow(MP.me)) {
          for (const p of MP.waitFor) if (p !== MP.me) mpSend({ t: 'drop', p, e: MP.epoch });
          MP.letGo = MP.waitFor;
          MP.stalled = LS.STALL_S / 2; // (and again in a while, if that didn't do it)
        }
        return;
      }
    }
    mpNet(simStep, SIM_STEP);
    if (!fast) MP.acc -= SIM_STEP;
    n++;
  }
  MP.acc = Math.min(MP.acc, SIM_STEP * LS.TURN);
  MP.stalled = 0; MP.waitFor = MP.letGo = [];
}

/** Pause (or go on) for everyone. idle: nobody's there (js/mpui.js mpIdleTick). */
function mpPause(on, idle) { mpSend({ t: 'pause', on: !!on, p: MP.me, idle: on && idle ? 1 : undefined }); }
/** Back after being dropped: take my colony back from the computer (once I've caught up). */
function mpRejoin() { mpSend({ t: 'rejoin', p: MP.me }); }
/** Leave the game: the others' computers run my colony from here on. */
function mpLeave() { mpSend({ t: 'drop', p: MP.me }); mpStop(); }

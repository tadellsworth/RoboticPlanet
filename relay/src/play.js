/*
 * What a player may say in a game under way. The room (index.js) knows who sent each message and who is here, and it is the
 * one place that sees them all in order, so it decides here what goes round, and every device then sees the same.
 *
 * The game itself runs on the players' devices (js/lockstep.js), and a page can be changed by whoever sits at it. With
 * public games that may be a stranger. So the room keeps a small copy of what the lockstep keeps of each player (the last
 * turn they sent, whether the computer covers for them, who asked for the game) and passes on only what a page that plays
 * straight could have said just then. Anything else is dropped without a word: a straight page never notices.
 *
 *   turn    the turn right after their last one, and no further ahead than their own delay (LS.DELAY_MAX) past what the
 *           others have sent: never a gap, never turn 1,000,000,000
 *   drop    themselves (leaving). Somebody else only once the whole game has been waiting for that player for WAIT_MS
 *   rejoin  only someone who is out; in a game that has been public, not over and over (patience)
 *   want    (the whole game, please) a few times, then now and then
 *   snap    (a whole game) only from the player whose job it is, to somebody who asked for one or whose game differs. The
 *           job is the first player's who is still playing; in a game that stands still, the first's who is connected
 *   pause   under the name of whoever pressed it; a few times, then now and then. Going on is always allowed
 *   rq, rv, rx, roll  (back to a restore point) asked by the first player still playing, one question at a time; the game
 *           itself only once everyone asked has said yes. In a public game not while someone is here who can't be asked
 *   part    pieces of a snap or a roll its sender may send now; the last piece waits here until the whole has been read
 *   cur, mark, chat  passed on unnumbered (index.js), a few a second
 *   cg      a Contingency campaign's own messages (never public, friends only): passed on as they are
 *
 * Any other type is dropped, so a player can't speak for the room (hello, lobby, start, error, note). ** A new kind of
 * message in js/lockstep.js needs a line here first, and the relay deployed before the page. **
 *
 * What the numbers rest on (js/lockstep.js LS): a page asks for a drop after 12 seconds' wait, or 18; sends its turns 2 to 15
 * ahead; asks for the game again every 10 seconds, and to come back every 10.
 *
 * Kept with the room: `keep`, a few numbers for each player, no names.
 */

const DELAY = 3, DELAY_MIN = 2, DELAY_MAX = 15, HASH_EVERY = 10; // (LS.DELAY and so on)
const AHEAD = 2;               // turns of leeway on "no further ahead than..."
const WAIT_MS = 9e3;           // the game has to have waited this long for someone before others may drop them
const FIRST_MS = 12e3;         // ...and for someone who hasn't said anything yet (their map is still being made)
const ALONE_MS = 20e3, STILL_MS = 8e3; // someone alone in the game for this long, and it hasn't moved for that long: see turn
// A room sleeps with everything stored (index.js saveIn), so then the turns go on exactly where they were. After a restart what's
// stored may be a minute old, and what the players last heard older still, so for a while (time the game stands paused doesn't
// count) nobody is held to it: a player's first turn may be this many past it, any may be that many before it, and someone
// stored as here may say they're out.
const SLACK = 1300, SHAKY_MS = 90e3;
// Then a turn past what's stored may leave out some the pages never had, and wait for (a gap), and the room can't always tell who
// waits for whom. So it takes a player's word for it that they wait for another, but only this often: a stranger may be
// believed, and put the one she keeps waiting out of the game, but not every time.
const GUESSES = [3, 60e3];
const STUCK_MS = 30e3;         // whoever keeps the others waiting is out long before this: a game that stands so long, the room has wrong
const PACE = [300, 50];        // turns a player may send: that many at once, then one every so many ms (real play: one in 118)
const WANTS = [5, 40e3], WANT_GAP = 8e3; // asking for the whole game
const PAUSES = [4, 40e3];
const ASKS = [2, 45e3];        // questions to go back to a restore point
const MARKS = [10, 1000], CURS = [40, 60];
const OWED_MS = 180e3;         // a game asked for may be on its way this long
const SENDING_MS = 45e3;       // ...and holds up its sender's turns no longer than this
const ORDERS_MAX = 3000;       // orders in one turn (a road drawn right across a big map is a few hundred)
const PIECES_MAX = 160;        // pieces of a game (200,000 characters each: js/net.js NET_PIECE)
// Patience, in a game that has been public: the seconds a player may keep the others waiting. A page that answers every
// ten seconds is never quiet long enough to be dropped, and holds everybody up for good.
const PATIENCE = 60, PATIENCE_MS = 5000; // a second of it back every so many ms
const BACK_NEEDS = 15, BACK_COSTS = 5;   // coming back takes that much of it, and costs that much
// Someone whose page stands still for good (one from before pages could ask for what they missed) asks to come back all the
// same, and everyone waits for them again. So when that has come to nothing twice (put out by the others within this many turns
// of coming back, and their line whole all the while), they wait: 40 seconds, then 80, up to five minutes. Any game: friends' too.
const VAIN_TURNS = 100, VAIN_MS = [10e3, 300e3];

const TYPES = ['turn', 'drop', 'rejoin', 'want', 'snap', 'pause', 'rq', 'rv', 'rx', 'roll'];
const int = (x) => Number.isInteger(x);

/** Take one from a bucket of [size, ms for one more]; false when it's empty. */
function tap(o, k, [size, ms], now) {
  const b = o[k] || (o[k] = { n: size, at: now });
  b.n = Math.min(size, b.n + Math.max(0, now - b.at) / ms); b.at = now;
  if (b.n < 1) return false;
  b.n--;
  return true;
}

export class Play {
  /**
   * places: for each place in the game, true (someone plays it), false (someone may come for it) or null (a computer's).
   * open: a game that is or has been public. st: the settings it starts with.
   */
  constructor(places, { open = false, resume = null, now = Date.now() } = {}) {
    this.e = 0;            // which start of the lockstep this is (a roll begins another)
    this.open = open;
    this.paused = false;
    this.pausedAt = now;
    this.run = now;        // since when the game could have been running (the start, going on after a pause, a roll)
    this.moved = now;      // when anybody's turn last came,
    this.went = 0;         // ...and when somebody was last put out
    this.vote = null;      // the question under way: { id, p, who, yes }
    this.owed = [];        // whole games asked for: { to, by, at }
    this.before = null;    // (for a moment after a roll) how things stood before it
    this.astray = null;    // whose game differs: { by, to: [places], at }
    this.hashes = new Map();
    this.cg = false;
    this.mark = null;      // a turn later than any that was under way when the room woke: see past
    this.shaky = 0;        // until when what's known of the turns may be wrong (after a restart)
    // last: the latest turn they sent (a new game's first three need none); null: not known. top: ...since the room woke. out: the
    // computer covers. bare: a page just loaded, which has no game yet. gap: { last, to }: they went from turn `last` to turn
    // `to`, and until everyone else has played on past that, nobody can tell whether the pages have the turns between.
    // (a game brought back from a restore point starts with the host alone, at a turn only the host's page knows)
    this.P = places.map((here, k) => ({
      play: here !== null, last: resume ? null : DELAY - 1, out: here !== true || (!!resume && k !== resume.me), first: true, held: 0, top: -1, sure: true, gap: null, left: now, pat: { n: PATIENCE, at: now },
    }));
    this.pieces = [];
    this.here = () => true; // is player p connected? (the room says: index.js rules)
    this.wait(now);
  }

  /** What the room stores of it, and back from that (null: a game from before there was any of this, so nothing is known). */
  keep(now = Date.now()) {
    const left = Math.round(this.shaky - (this.paused ? this.pausedAt : now));
    return { e: this.e, open: this.open, paused: this.paused, ...(left > 0 ? { loose: left } : {}), P: this.P.map((q) => [q.play ? 1 : 0, this.low(q), q.out, Math.round(q.pat.n), q.sure && !q.gap ? 1 : 0]) };
  }
  static from(kept, places, open, restart, now = Date.now()) {
    const G = new Play(places, { open, now });
    if (kept) Object.assign(G, { e: kept.e, open: !!kept.open, paused: !!kept.paused });
    else G.e = null;
    if (restart || (kept && kept.loose)) G.shaky = now + (restart ? SHAKY_MS : kept.loose);
    G.P.forEach((q, k) => {
      const s = kept && kept.P[k];
      Object.assign(q, s ? { play: !!s[0], last: s[1], out: s[2], pat: { n: s[3], at: now } } : { last: null, out: q.play ? null : true }, { first: false, sure: !restart && !!s && s[4] === 1 });
    });
    G.wait(now);
    return G;
  }

  /** Is what's known of the turns still not to be relied on, after a restart? */
  loose(now) { return (this.paused ? this.pausedAt : now) < this.shaky; }
  live() { return this.P.map((q, k) => k).filter((k) => this.P[k].play && !this.P[k].out); }
  /** The first of them, other than `but`: whose game the others are given. (Not a page that has just been loaded and has none.) */
  first(but) { const L = this.live().filter((k) => k !== but); return L.find((k) => !this.P[k].bare) ?? L[0] ?? -1; }
  /** The latest turn of theirs that is known to have come after all the ones before it. */
  low(q) { return q.gap ? q.gap.last : q.last; }
  /** The most player k may have sent by now. */
  most(k, now) { const q = this.P[k]; return q.last === null ? Infinity : q.last + (this.loose(now) || !q.sure ? SLACK : 0); }

  /** Whom does everyone wait for, and since when? Someone nobody still playing has sent less than. */
  wait(now, moved = -1) {
    const L = this.live();
    for (const k of L) {
      const q = this.P[k], held = L.length > 1 && q.last !== null && L.every((o) => o === k || this.P[o].last === null || this.low(this.P[o]) >= q.last);
      q.held = !held ? 0 : q.held && k !== moved ? q.held : now;
    }
  }

  goOut(k, now = Date.now()) {
    const q = this.P[k];
    if (!q.out) q.outAt = now;
    if (q.gap) Object.assign(q, { last: q.gap.last, sure: false, gap: null });
    q.out = true; q.held = 0;
    if (this.vote && this.vote.p === k) this.vote = null;
    for (const m of this.hashes.values()) m.delete(k);
  }

  /**
   * A numbered message from the player at place p. null: not passed on. Otherwise { save: worth storing at once; then: a
   * message of the room's own to send right after it }, and msg is stamped with its true sender. { note }: not passed on,
   * and the sender is told why. { instead }: not passed on, but this is.
   */
  take(msg, p, now = Date.now()) {
    const me = this.P[p], t = msg.t;
    if (!me || !me.play) return null;
    if (this.cg) return t === 'cg' ? {} : null;
    if (!TYPES.includes(t)) return null;
    if (t !== 'drop') msg.p = p;
    const r = this[t](msg, p, me, now);
    if (r && t !== 'turn') this.wait(now);
    return r;
  }

  turn(msg, p, me, now) {
    const T = msg.turn, d = msg.d === undefined ? DELAY : msg.d, e = msg.e | 0;
    this.stay(e, p, now);
    // (they don't know they're out: that went by while they were away, and the log with it. So they're told, and ask to come back)
    if (me.out) return e === this.e && now - (me.outAt || 0) > 3e3 && tap(me, 'told', [1, 5e3], now) ? { instead: { t: 'drop', p, e: this.e } } : null;
    if (!int(T) || T < 0 || !int(d) || d < DELAY_MIN || d > DELAY_MAX) return null;
    if (Array.isArray(msg.o) && msg.o.length > ORDERS_MAX) msg.o = msg.o.slice(0, ORDERS_MAX);
    // (after 20 s alone, going on from somewhere else than the room has it: the others left while they were away, and took the
    // later game with them. The one on their own screen is the game now, and whoever comes back gets that. Not a turn that has been
    // passed on already: a page that waits for someone says its last ones again every 2 s, and starting over each time, the wait
    // for whoever is gone would never be long enough for the computer to take over. So too the only one still playing, once nothing
    // has moved for STUCK_MS: someone may have said a far later turn while they were away, and be out by now, but still here)
    // (a start later than the room's own there can only be after a restart)
    const off = this.e !== null && (e === this.e ? me.top < T && !this.fits(T, me, now) : e < this.e || this.loose(now)), still = now - Math.max(this.moved, this.run, this.went);
    if (off && ((this.alone(p, now) && now - this.moved > STILL_MS) || (still > STUCK_MS && !this.paused && this.first(p) < 0))) {
      for (const q of this.P) Object.assign(q, { last: q === me || q.last === null ? T - 1 : Math.min(q.last, T - 1), sure: true, gap: null, held: 0, top: -1, anew: q !== me });
      Object.assign(this, { e, before: null, vote: null, mark: null, astray: null }); this.hashes.clear();
    }
    // (from before a roll: that game is gone, unless it turns out that nobody could load the other one)
    const b = this.before;
    if (b && e === b.e) return !me.out && T === b.last[p] + 1 && tap(me, 'pace', PACE, now) ? (b.last[p] = T, {}) : null;
    if (this.e !== null && e !== this.e) return null;
    const others = this.live().filter((k) => k !== p);
    // (their last ones again, while everything waits: they go round once more. Their own page may have lost them with its line, and
    // waits for itself; and a slow page that hears nothing for a while takes its line for dead, and never says who is gone)
    if (me.top >= T && !this.paused && now - this.moved > 1e3) return tap(me, 'pace', PACE, now) ? {} : null;
    if (!this.fits(T, me, now)) { this.behind(T, me, now); return null; }
    if (T - d > Math.min(Infinity, ...others.map((k) => this.most(k, now))) + AHEAD) return null;
    if (!tap(me, 'pace', PACE, now)) return null;
    if (this.e === null) this.e = e;
    me.bare = false;
    // (passed on since the room woke, and sent again after a restart for whoever missed it. Nothing has moved on by that: whoever
    // everyone waits for has kept them waiting just as long)
    if (me.top >= T) return {};
    this.before = null;
    // (the first word of where a resumed game is: everybody starts from there)
    if (this.P.every((q) => q.last === null)) for (const q of this.P) q.last = T - 1;
    // Kept the others waiting?
    const held = me.held ? (now - Math.max(me.held, this.run)) / 1000 : 0;
    if (me.last !== null && T > me.last + 1) me.gap = { last: this.low(me), to: T };
    Object.assign(me, { last: T, top: T, stand: T - d, sure: true, out: false, at: now });
    // (whoever sends turn T has begun turn T - d, so had everybody's up to there)
    for (const q of this.P) if (q.gap && others.length && this.live().every((k) => this.P[k] === q || (this.P[k].stand ?? -1) >= q.gap.to - 1)) q.gap = null;
    if (this.mark === null) this.mark = T + 4 * DELAY_MAX;
    this.moved = now;
    // (a paused page sends no turns. If all of them do, the game goes on, and the room has missed that: a restart, again)
    if (this.paused && this.live().every((k) => this.P[k].at > this.pausedAt + 3e3)) { this.paused = false; this.run = now; }
    this.fingerprint(msg, p, me, T - d, now);
    this.wait(now, p);
    const was = me.first;
    me.first = false;
    // (nobody is kept waiting while nobody else is here: back from another tab to find the other one gone, they'd be put out too)
    if (this.open && !was && !this.paused && held > 2 && others.some((k) => this.here(k)) && !this.spare(me, held, now)) {
      this.goOut(p, now); this.wait(now);
      return { save: true, then: { t: 'drop', p, e: this.e } };
    }
    return {};
  }

  /** Use up some of a player's patience; false when there's none left. */
  spare(q, s, now) {
    q.pat.n = Math.min(PATIENCE, q.pat.n + Math.max(0, now - q.pat.at) / PATIENCE_MS) - s; q.pat.at = now;
    if (q.pat.n >= 0) return true;
    q.pat.n = 0;
    return false;
  }

  /**
   * The fingerprint that comes with a turn once a second: does everyone still have the same game? (As js/lockstep.js mpHash:
   * the first player still playing then sends theirs.) One whose game has just been put right isn't compared for a while, longer
   * each time, so someone sending false ones can't have the whole game sent every second.
   */
  fingerprint(msg, p, me, T, now) {
    const h = msg.h;
    if (h === undefined) return;
    if (!Array.isArray(h) || h[0] !== T || T % HASH_EVERY || !int(h[1]) || (me.calm && now < me.calm)) { delete msg.h; return; }
    if (!this.hashes.has(T)) this.hashes.set(T, new Map());
    const m = this.hashes.get(T), L = this.live();
    m.set(p, h[1]);
    if (L.every((k) => m.has(k))) {
      this.hashes.delete(T);
      const off = L.filter((k) => m.get(k) !== m.get(L[0]));
      if (off.length) this.astray = { by: L[0], to: [...new Set([...off, ...(this.astray ? this.astray.to : [])])], at: now };
    }
    if (this.hashes.size > 30) this.hashes.delete(this.hashes.keys().next().value);
  }

  /**
   * Player p says something from before the last roll, long after they must have heard of it, in a game that runs, and nobody has
   * started again from it: it came to nothing. (Not what comes in with a line that was down: that was said before they heard.)
   */
  stay(e, p, now) {
    const b = this.before;
    if (!b || e !== b.e || this.paused || now - Math.max(b.at, this.run, this.P[p].came || 0) < 8e3) return;
    this.before = null; this.e = b.e;
    this.P.forEach((q, k) => { q.last = b.last[k]; q.sure = b.sure[k]; q.gap = null; q.held = 0; q.top = -1; });
    this.wait(now);
  }

  /** Can T be their next turn? (Further on only as their first word after a restart: from there they go one by one, as a page does.) */
  fits(T, me, now) {
    const next = me.last === null ? T : me.last + 1, loose = this.loose(now);
    return T === next || (Math.abs(T - next) <= SLACK && (T < next ? loose : !me.sure || (loose && me.top < 0)));
  }

  /**
   * A turn that's too far on. If everyone still playing says so, and nothing moves, then it's the room that is behind (it was put
   * to sleep with something unsaved, which should never be, or couldn't save): as after a restart. One player can't bring it about.
   */
  behind(T, me, now) {
    if (!(T > me.last)) return;
    me.miss = now;
    const L = this.live();
    if (L.length < 2 || now - Math.max(this.moved, this.run) < STILL_MS || !L.every((k) => now - (this.P[k].miss || 0) < 5e3)) return;
    this.shaky = now + SHAKY_MS;
    for (const q of this.P) q.sure = false;
  }

  drop(msg, p, me, now) {
    const k = msg.p, q = int(k) ? this.P[k] : null;
    this.stay(msg.e, p, now);
    if (!q || !q.play || (msg.e !== undefined && this.e !== null && msg.e !== this.e)) return null;
    if (k === p) { // (leaving: js/lockstep.js mpLeave)
      if (me.out) return null;
      this.goOut(p, now);
      return { save: true };
    }
    if (me.out || this.paused) return null;
    // (out already: said again now and then, in case a device missed it)
    if (q.out) return tap(q, 'again', [1, 5e3], now) ? {} : null;
    const since = Math.max(this.run, q.held), long = now - since >= (q.first ? FIRST_MS : WAIT_MS);
    const waited = q.held && long && this.low(me) > q.last;
    // (after a restart the room can't always tell whose turn is missing. Then it takes the word of someone who has sent theirs
    // since, and has stood still for as long: see GUESSES. After STUCK_MS also of someone who hasn't, or of someone who by the room's
    // own count has sent no less than the one they name: it is the room that has it wrong)
    const stood = now - Math.max(this.run, this.went, me.at || 0, me.on || 0);
    const lost = this.loose(now) || this.live().some((x) => !this.P[x].sure || this.P[x].last === null || this.P[x].gap);
    const unsure = () => ((lost && me.sure && me.last !== null && stood >= WAIT_MS && now - (q.at || 0) > 2e3) ||
      (stood >= STUCK_MS && (lost || this.low(me) >= this.low(q)))) && tap(me, 'guess', GUESSES, now);
    // (alone here for a while: whoever they say is gone is)
    if (!waited && !(long && this.alone(p, now)) && !unsure()) return null;
    if (this.open) this.spare(q, WAIT_MS / 1000, now);
    q.vain = q.from !== undefined && q.last - q.from < VAIN_TURNS ? (q.vain || 0) + 1 : 0;
    this.goOut(k, now);
    this.moved = this.went = now; // (it goes on now, without them)
    return { save: true };
  }

  rejoin(msg, p, me, now) {
    if (me.out === false && !(this.loose(now) && now - (me.at || 0) > 5e3)) return null;
    if (me.vain > 1 && now - (me.outAt || 0) < Math.min(VAIN_MS[1], VAIN_MS[0] * 2 ** me.vain)) return null;
    if (this.open) {
      if (this.spare(me, 0, now) && me.pat.n < BACK_NEEDS) return null;
      this.spare(me, BACK_COSTS, now);
    }
    if (!tap(me, 'back', [3, 5e3], now)) return null;
    // Theirs again from the turn after anyone's latest. (As sure as those are: after a sleep they may be a minute old.)
    const all = this.P.filter((q) => q.play), known = all.filter((q) => q.last !== null);
    me.last = known.length ? Math.max(...known.map((q) => this.low(q))) : null;
    me.from = me.last === null ? undefined : me.last;
    me.on = now;
    Object.assign(me, { out: false, sure: known.length === all.length && all.every((q) => q === me || (q.sure && !q.gap)), gap: null, held: 0, top: -1 });
    return { save: true };
  }

  want(msg, p, me, now) {
    // (a page loaded again meanwhile is another page, and may have missed what came between the game it's sent and its own line)
    if (me.asked && now - me.asked < WANT_GAP && !(me.came > me.asked)) return null;
    if (!tap(me, 'wants', WANTS, now)) return null;
    me.asked = now;
    this.goOut(p, now);
    this.owed = this.owed.filter((o) => o.to !== p && now - o.at < OWED_MS);
    this.owed.push({ to: p, by: this.first(p), at: now });
    return { save: true };
  }

  /**
   * After a restart, which cut every line and lost the log: some have missed what others had. `since`: place → the last message
   * each says it has. The first player's game counts (as ever: the host's), and whoever stands elsewhere in the stream is to
   * start again from it, as a reloaded page does. Returns { top: what that player had last, say: the messages that say so }.
   */
  mend(since) {
    const first = this.live().find((k) => since.has(k)), top = since.get(first);
    return first === undefined ? null : { top, say: this.again([...since.keys()].filter((k) => since.get(k) !== top)) };
  }

  /** Has player p's own game gone well past (and by `more` turns) the ones under way when the room restarted? Then it has them all. */
  past(p, more = 0) { return this.mark !== null && this.P[p].stand > this.mark + more; }

  /** May player p be given the whole game now? As often as they may ask for it: somebody can come back every few seconds with an old number. */
  mayAgain(p, now = Date.now()) { return tap(this.P[p], 'wants', WANTS, now); }

  /** These players have missed something for good: they start again from the game of the first of the others. */
  again(late, now = Date.now()) {
    const out = [];
    for (const p of late) if (!this.P[p].out) { this.goOut(p, now); out.push({ t: 'drop', p, e: this.e === null ? undefined : this.e }); }
    const by = this.first();
    for (const p of late) {
      this.goOut(p, now);
      this.P[p].asked = now;
      this.owed = this.owed.filter((o) => o.to !== p);
      this.owed.push({ to: p, by, at: now });
      out.push({ t: 'want', p });
    }
    this.wait(now);
    return out;
  }

  /**
   * Who answers someone who asks for the game while it stands still (paused, or over)? Nobody is dropped then, so the first
   * player may be away: the first who is connected, one still playing before one the computer covers for (js/net.js netAnswer).
   */
  stand(to) { return [...this.live(), ...this.P.keys()].find((k) => k !== to && this.P[k].play && !this.P[k].bare && this.here(k)) ?? -1; }

  /** May player p send player `to` a whole game now? */
  mayServe(p, to, full, now) {
    const o = full && this.owed.find((x) => x.to === to && now - x.at < OWED_MS);
    if (o && (o.by === p || ((this.paused || now - this.moved > WAIT_MS) && this.stand(to) === p))) return true;
    const A = this.astray;
    return !!A && now - A.at < OWED_MS && A.to.includes(to) && (A.by === p || this.first() === p);
  }

  snap(msg, p, me, now) {
    const to = msg.to;
    if (msg.from !== p || !Array.isArray(to) || !to.length || to.length > this.P.length || typeof msg.data !== 'string') return null;
    if ((msg.e | 0) !== (this.e | 0) || !to.every((k) => int(k) && this.mayServe(p, k, msg.full === true, now))) return null;
    // (made for a page that has been loaded again since, which would never hear what came between this and its own line: it asks
    // for itself, and gets the next)
    if (msg.full && to.some((k) => this.P[k].seq > msg.seen)) return null;
    this.owed = this.owed.filter((o) => !to.includes(o.to));
    if (msg.full) for (const k of to) Object.assign(this.P[k], { bare: false, anew: false, vain: 0 });
    if (this.astray) {
      for (const k of to) if (this.astray.to.includes(k)) {
        const q = this.P[k];
        q.fixes = q.calm && now - q.calm < 300e3 ? q.fixes + 1 : 1;
        q.calm = now + Math.min(20e3, 1000 * 2 ** q.fixes);
      }
      this.astray.to = this.astray.to.filter((k) => !to.includes(k));
      if (!this.astray.to.length) this.astray = null;
    }
    return {};
  }

  pause(msg, p, me, now) {
    const on = msg.on === true;
    // (it is already. "Go on" is passed on all the same, now and then: a restart just after a pause may have lost it here, and
    // then nobody could ever go on again)
    if (on === this.paused) return !on && tap(me, 'same', [1, 5e3], now) ? {} : null;
    if (on && !tap(me, 'pauses', PAUSES, now)) return { note: 'pauses' };
    msg.on = on;
    this.paused = on;
    if (on) this.pausedAt = now;
    else { this.run = now; if (this.pausedAt < this.shaky) this.shaky += now - this.pausedAt; }
    return { save: true };
  }

  rq(msg, p, me, now) {
    if (me.out || this.first() !== p || (this.vote && now - this.vote.at < 120e3)) return null;
    if (typeof msg.id !== 'string' || msg.id.length > 60 || !Array.isArray(msg.who)) return null;
    // (someone the computer covers for isn't asked. In a public game one who is still connected, looking at another tab say, is
    // waited for: or a stranger could have the computer take over, and bring them back to a game of the stranger's own making)
    if (this.open && this.P.some((q, k) => k !== p && q.play && q.out && this.here(k))) return tap(me, 'told', [1, 5e3], now) ? { note: 'away' } : null;
    if (!tap(me, 'asks', ASKS, now)) return null;
    msg.who = [...new Set(msg.who.filter((k) => int(k) && k !== p && this.P[k] && this.P[k].play))];
    this.vote = { id: msg.id, p, who: msg.who, yes: [], at: now };
    return {};
  }

  /** Has everyone said yes? (In a public game that is everyone here: someone who came back after the question wasn't asked.) */
  agreed() {
    const v = this.vote;
    return !!v && v.who.every((k) => v.yes.includes(k)) && !(this.open && this.P.some((q, k) => k !== v.p && q.play && !v.who.includes(k) && this.here(k)));
  }

  rv(msg, p) {
    const v = this.vote;
    if (!v || v.id !== msg.id || this.agreed() || !v.who.includes(p) || v.yes.includes(p)) return null;
    if (msg.yes === true) v.yes.push(p); else this.vote = null;
    msg.yes = msg.yes === true;
    return {};
  }

  rx(msg, p, me, now) {
    // (no question known here: a restart may have lost it, and then it would stay open on every page. The pages look whose it was)
    if (!this.vote) return tap(me, 'offs', [2, 20e3], now) ? {} : null;
    if (this.vote.id !== msg.id || this.vote.p !== p) return null;
    this.vote = null;
    return {};
  }

  roll(msg, p, me, now) {
    if (!this.vote || this.vote.id !== msg.id || this.vote.p !== p || !this.agreed() || typeof msg.data !== 'string') return null;
    if (this.e !== null && msg.e !== this.e + 1) return null;
    let tick;
    try { tick = JSON.parse(msg.data).tick; } catch (x) { return null; }
    if (!int(tick) || tick < 0) return null;
    // Everybody starts again from the turn that game stands at (js/lockstep.js mpApplyRoll). (If their pages can't load it
    // they go on as they were, so that is kept until the first turn of the new start: see stay.)
    this.before = { e: this.e, at: now, last: this.P.map((q) => this.low(q)), sure: this.P.map((q) => q.sure && !q.gap) };
    Object.assign(this, { e: msg.e | 0, vote: null, astray: null, run: now, moved: now, hashes: new Map() });
    this.mark = null;
    for (const q of this.P) Object.assign(q, { stand: -1, last: Math.ceil(tick / 3) + DELAY - 1, sure: true, gap: null, held: 0, top: -1 });
    return { save: true };
  }

  /** Player p is connected (again); as a page that has nothing yet, `seq` messages into the game. */
  came(p, now = Date.now(), seq = 0) { if (this.P[p]) Object.assign(this.P[p], { came: now, vain: 0, seq, bare: seq > 0 || !!this.P[p].bare }); }

  /** Player p's line is gone. */
  gone(p, now = Date.now()) { if (this.P[p]) this.P[p].left = now; }
  /** Has nobody else been here for a while? */
  alone(p, now) { return this.P.every((q, k) => k === p || !q.play || (!this.here(k) && now - q.left > ALONE_MS)); }

  /** A cursor or a ping on the map (not part of the game, not numbered): not more than a few a second. */
  spark(msg, p, now = Date.now()) {
    const me = this.P[p];
    return !!me && tap(me, msg.t === 'mark' ? 'marks' : 'curs', msg.t === 'mark' ? MARKS : CURS, now);
  }

  /**
   * A piece of a big message. They go on as they come, under a name of the room's own (nobody can slip a piece into another's
   * game), but the last one only once the whole is here, has been read and may be passed on: without it a page has nothing.
   * Returns as take does.
   */
  part(msg, p, name, now = Date.now()) {
    const { k, n, s } = msg;
    let st = this.pieces[p];
    if (!int(n) || n < 2 || n > PIECES_MAX || !int(k) || typeof s !== 'string') return null;
    if (k === 0) {
      const what = (/^\{"t":"([a-z]+)"/.exec(s) || [])[1];
      const may = this.cg ? what === 'cg' : what === 'snap' ? this.P.some((q, to) => this.mayServe(p, to, true, now)) : what === 'roll' && this.agreed() && this.vote.p === p;
      st = this.pieces[p] = may ? { id: msg.id, name, n, at: now, list: [] } : null;
    }
    if (!st || st.id !== msg.id || st.n !== n || st.list.length !== k) return null;
    st.list.push(s);
    msg.id = st.name;
    if (this.P[p].held && now - st.at < SENDING_MS) this.P[p].held = now; // (sending a game holds up their own turns: they aren't gone)
    if (k < n - 1) return {};
    this.pieces[p] = null;
    let whole;
    try { whole = JSON.parse(st.list.join('')); } catch (x) { return null; }
    if (!whole || typeof whole !== 'object' || !(this.cg ? whole.t === 'cg' : whole.t === 'snap' || whole.t === 'roll')) return null;
    if (whole.t === 'roll' && whole.p !== undefined && whole.p !== p) return null;
    return this.take(whole, p, now);
  }
}

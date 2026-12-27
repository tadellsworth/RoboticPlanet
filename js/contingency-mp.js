'use strict';
/*
 * Terrafall: a Contingency campaign with two to four people on one globe (CONTINGENCY.md, Multiplayer): the room's
 * rules. No screens here (js/contingency-mp-ui.js) and no network (js/net.js): a device is an object G that takes the
 * room's messages in (cgmIn), says its own (G.send), and tells its screens what happened (G.on). So a test can run
 * several devices side by side in Node (tools/contingency-mp-test.js room).
 *
 * The relay hands every message to every device in one order, the sender's included, stamped with who sent it (m.p, the
 * place, which is also that person's side on the globe). Every device takes the same messages in that order through the
 * same rules, so each of them works out the same year. After each step the host's device says what its campaign adds up
 * to (sum); a device that gets another number asks for the campaign (want) and carries on from the copy it's sent
 * (state). The host is only the first device that's connected: when it goes, the next one does its few jobs.
 *
 * A year:
 *   plan     everyone spends and orders on a copy of their own (G.run); what they did is noted (G.mine, CGM_ACTS), and
 *            nobody is sent it. Ready says only that they're ready.
 *   reveal   everyone's ready: every device sends what it did, and once all of it is in, it's done again on the campaign
 *            itself (G.base), one person after the other, a different one first each year. Then the year moves.
 *   battles  every battle with a person in it waits for a word from each of them: auto-resolve it, or play it. It's
 *            auto-resolved if they all say so; if one of them would play it, they all do (js/contingency-mp-play.js), an
 *            ally with a Command Group next door beside them if they like. One battle a year each, unless the host set
 *            every battle; one between people comes first. The rest of the year follows once they're all over.
 *
 * Messages (t: 'cg', k: ...):
 *   ready { y, on }      I'm ready for year y (or not after all)
 *   acts  { y, acts }    what I did in year y, at the reveal
 *   offer { to, kind, on } a 'truce' for side `to`, or an 'alliance' in the last year of one (on false: taken back)
 *   answer { from, kind, yes } what I say to it. A yes is in force at once, on the campaign itself, so orders into each
 *                        other's ground are called off
 *   word  { b, w }       about battle b: 'auto' or 'play'; 'go' (play it now, without waiting for an ally's answer); an
 *                        ally's 'join' or 'no'
 *   quit                 gives its vanguard up for good: a computer's from here on
 *   result { b, e, out } battle b as it was played (contOutcome), from anyone who fought in it: the first one counts
 *   again { b, e }       nobody has the game of battle b any more (their pages all reloaded): from its start again
 *   call  { b }          (the host) everyone in battle b has been away for CGM.hold seconds: it's auto-resolved
 *   bm    { b, e, m }    a message of battle b's own game (js/lockstep.js): not for the rules here
 *   card  { b, c }       battle card c of mine goes to battle b;  crew { b }: a crew hired for it (Contract Crews)
 *   bye   { }            I'm leaving: the computer holds my ground;  back { }: I'm here again
 *   gone  { s }          (the host) side s has been out of touch for CGM.gone seconds: the computer holds its ground
 *   late  { y, n, s }    (the host) time's up: everyone (or side s alone) is taken as ready, or their word as 'auto'
 *   sum   { n, sum }     (the host) what the campaign adds up to after step n
 *   want  { k: try, n }  I need the campaign (a reloaded page, or my number differs); n: the step of the copy I have
 *   state { to, at, .. } the campaign as it stood when message `at` came in
 */

const CGM = {
  clocks: [0, 120, 180, 300],  // the planning clock's choices, in seconds (0: off)
  grace: 9,                    // seconds past the clock before the host calls time for someone
  reveal: 9,                   // seconds the reveal waits for someone who's connected
  gone: 60,                    // seconds out of touch before the computer holds a person's ground
  hold: 240,                   // seconds a battle under way waits for people who are all away
  ask: 4,                      // seconds before asking for the campaign again
  most: 500,                   // things one person can do in a year (a message past that is cut)
};

/** What a person does in a year, on side s: each does it and says whether it was done (js/contingency.js has the rules). */
const CGM_ACTS = {
  group: (run, s, t) => contBuyGroup(run, s, t),
  fort: (run, s, t) => contFortify(run, s, t),
  refit: (run, s, k, pick) => cgmOwn(CONT_REFITS, k) && contBuyRefit(run, s, k, pick),
  card: (run, s, k) => cgmOwn(CONT_CARDS, k) && contBuyCard(run, s, k),
  use: (run, s, k, target) => cgmOwn(CONT_CARDS, k) && contUseCard(run, s, k, target),
  order: (run, s, id, path) => { const g = contGroup(run, id); return !!g && g.side === s && contOrder(run, id, path); },
  aim: (run, s, t, to, mode) => contAim(run, s, t, to, mode),
  keep: (run, s, k) => contKeepOrder(run, s, k),
  call: (run, s, k, target) => cgmOwn(CONT_ORDERS, k) && contOrderUse(run, s, k, target),
  truce: (run, s, rival, price) => contOfferTruce(run, s, rival, price), // ({ yes, line, price }: see cgDo)
  break: (run, s, rival) => contBreakTruce(run, s, rival),
  answer: (run, s, from, kind, yes) => { const k = run.offers.findIndex((O) => O.to === s && O.from === from && O.kind === kind); return k >= 0 && contAnswer(run, k, yes); },
};
function cgmOwn(O, k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(O, k); }
function cgmCopy(x) { return JSON.parse(JSON.stringify(x)); }

/**
 * The code and the numbers that make a year, as text: part of the game's version (gameVersion, js/net.js), as every device
 * works its years out itself. All of Contingency's functions, by name, so that none can be left out.
 */
function cgmVersion() {
  const all = Object.getOwnPropertyNames(globalThis).filter((n) => /^(cont|cgm)[A-Z]/.test(n) && typeof globalThis[n] === 'function').sort();
  return all.map((n) => String(globalThis[n])).join('|') + JSON.stringify([CONT, CONT_PACE, CONT_CALLSIGNS, CONT_CARDS, CONT_REFITS, CONT_EVENTS, CONT_FACTIONS, CONT_ORDERS, CONT_ORDER_AT, CONT_FX, CONT_ODDS, CONT_ANSWER, CONT_AI, CONT_MEGA]);
}

/* ------------------------------------------------------------------ a device in the room */

/**
 * A device in a campaign's room. o: me (its person's place), gid (the campaign's id), cfg ({ clock: seconds a year, each:
 * 'one' | 'all' }), run (the campaign to start from; none: ask the others for it), send(m), on(what, x) (the screens:
 * 'step' the campaign moved on, 'talk' someone's ready or gave a word, 'reveal', 'battle' one begins (x.b), 'joined' it
 * has the campaign), now()
 * (seconds, any steady clock).
 */
function cgmDevice(o) {
  const G = {
    me: o.me, gid: o.gid || '', cfg: { clock: 0, each: 'one', ...(o.cfg || {}) }, send: o.send, on: o.on || (() => {}), now: o.now,
    base: null, run: null, C: null,   // the campaign, my copy of it while planning, and where the year stands (cgmFresh)
    mine: [],                         // what I did this year (CGM_ACTS)
    up: [true, true, true, true], downAt: [0, 0, 0, 0], // who's connected, and since when not (cgmPresence)
    since: 0,                         // when this part of the year began (now(): for the clock)
    playAt: {}, lost: {},             // by battle under way: when it began, and since when everyone in it is away
    held: null, asked: 0, askAt: 0, theirs: new Map(), // waiting for the campaign: messages kept for it, how often I've asked
    said: new Map(), sums: new Map(), // what I've just sent (so it isn't said twice), and what my campaign added up to at each step
    keep: o.keep || null,             // (a copy of this campaign kept on this device: used if nobody else has it)
    seats: o.seats || null, sat: o.sat || '', // brought back in a new room: who's at each vanguard (cgmSeat), and that room's own mark
  };
  if (o.run) cgmSet(G, o.run, null);
  else { G.held = []; cgmAsk(G); }
  return G;
}

/** The people who are here to play: alive, and not covered by the computer. */
function cgmLive(run) { return contPeople(run).filter((s) => run.sides[s].alive && !run.sides[s].away); }
/** Where a year stands, for a campaign that has just moved on. */
function cgmFresh(run) { return { y: run.turn, stage: run.phase === 'over' ? 'over' : run.phase === 'plan' ? 'plan' : 'battles', ready: [], acts: {}, asks: [], word: {}, go: {}, play: {} }; }

/** Take this campaign (and where its year stands) as it is. */
function cgmSet(G, run, C) {
  run.mp.me = G.me; run.mp.gid = G.gid; run.mp.cfg = { ...G.cfg };
  G.base = run; G.C = C || cgmFresh(run); if (!Array.isArray(G.C.asks)) G.C.asks = [];
  G.mine = []; G.since = G.now(); G.said.clear();
  cgmView(G);
}
/** What this device shows: while planning, a copy of the campaign to try things on; else the campaign itself. */
function cgmView(G) { G.run = G.C.stage === 'plan' || G.C.stage === 'reveal' ? cgmCopy(G.base) : G.base; }

/** What a campaign adds up to (the same on every device, whoever's it is; rounded, as browsers may differ in a last digit). */
function cgmSum(run) { return contSum(JSON.stringify(run, (k, v) => (k === 'me' ? undefined : typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(9) : v))); }

/* ------------------------------------------------------------------ messages in */

/** A message from the room (m.p: who sent it; m.seq: its number). */
function cgmIn(G, m) {
  if (!m || !Number.isInteger(m.p) || m.p < 0 || m.p > 3) return;
  if (G.held) {
    if (m.k === 'state' && (m.to === G.me || m.to === -1)) { cgmTake(G, m); return; }
    if (m.k === 'want') G.theirs.set(m.p, m.n | 0);
    G.held.push(m);
    return;
  }
  if (m.k === 'want') { cgmAnswer(G, m); return; }
  if (m.k === 'sum') { if (m.p !== G.me && (G.sums.has(m.n) ? G.sums.get(m.n) !== m.sum : m.n > (G.base.mp.n | 0))) cgmLostTrack(G); return; } // (another number, or a step I haven't taken: something passed me by)
  if (cgmDo(G, m)) cgmStep(G);
}
/** My campaign isn't the others' any more: ask for theirs. */
function cgmLostTrack(G) { if (G.held) return; G.held = []; G.asked = 0; cgmAsk(G); }
/** What a message changes. True if it did. */
function cgmDo(G, m) {
  const R = G.base, C = G.C, s = m.p, S = R.sides[s];
  if (!S || !S.human) return false;
  switch (m.k) {
    case 'ready':
      if (C.stage !== 'plan' || m.y !== C.y || S.away || !S.alive) return false;
      C.ready = C.ready.filter((x) => x !== s).concat(m.on ? [s] : []);
      G.on('talk', { s });
      return true;
    case 'acts':
      if (C.stage !== 'reveal' || m.y !== C.y || C.acts[s] || !Array.isArray(m.acts)) return false;
      C.acts[s] = m.acts.slice(0, CGM.most);
      return true;
    case 'bye': {
      const r = cgmAway(G, s, true);
      cgmDeserted(G, s);
      return r;
    }
    case 'quit':
      if (!R.sides[s].human) return false;
      for (const X of new Set([R, G.run])) cgmGiveUp(X, s);
      C.ready = C.ready.filter((x) => x !== s); C.asks = C.asks.filter((D) => D.from !== s && D.to !== s);
      cgmDeserted(G, s);
      G.on('talk', { s, quit: true });
      return true;
    case 'offer': {
      const D = { from: s, to: m.to, kind: m.kind };
      if (C.stage !== 'plan' || cgmDealWhy(R, s, m.to, m.kind) || cgmAsked(C, D) === !!m.on) return false;
      C.asks = C.asks.filter((x) => !(x.from === s && x.to === m.to));
      if (m.on && cgmAsked(C, { from: m.to, to: s, kind: m.kind })) { cgmAgree(G, D); return false; } // (they had offered it already)
      if (m.on) C.asks.push(D);
      G.on('talk', { s, offer: m.on ? D : null });
      return false;
    }
    case 'answer': {
      const D = { from: m.from, to: s, kind: m.kind };
      if (C.stage !== 'plan' || !cgmAsked(C, D)) return false;
      if (m.yes && !cgmDealWhy(R, m.from, s, m.kind)) { cgmAgree(G, D); return false; }
      C.asks = C.asks.filter((x) => !(x.from === m.from && x.to === s));
      G.on('talk', { s, declined: D });
      return false;
    }
    case 'back': return cgmAway(G, s, false);
    case 'gone': return Number.isInteger(m.s) && m.s !== s && R.sides[m.s] && R.sides[m.s].human ? cgmAway(G, m.s, true) : false;
    case 'late': {
      const who = Number.isInteger(m.s) ? [m.s] : cgmLive(R);
      if (C.stage === 'plan' && m.y === C.y) { C.ready = [...new Set(C.ready.concat(who))]; return true; }
      if (C.stage === 'reveal' && m.y === C.y) { for (const x of who) if (!C.acts[x]) C.acts[x] = []; return true; }
      if (C.stage === 'battles' && m.n === (R.mp.n | 0)) { for (const b of cgmOpen(R)) for (const x of cgmIn1(R, b)) if (who.includes(x)) cgmWordOf(C, b.id)[x] = cgmWordOf(C, b.id)[x] || 'auto'; for (const b of cgmOpen(R)) C.go[b.id] = 1; return true; }
      return false;
    }
    case 'word': {
      const b = cgmOpen(R).find((x) => x.id === m.b);
      if (C.stage !== 'battles' || !b || C.play[b.id]) return false;
      const W = cgmWordOf(C, b.id), in1 = cgmIn1(R, b).includes(s), beside = cgmMates(G, b)[s] !== undefined;
      if (m.w === 'go') { if (!in1 || W[s] !== 'play') return false; C.go[b.id] = 1; }
      else if (in1 ? m.w === 'auto' || (m.w === 'play' && !cgmWhyNotPlay(G, b, s)) : beside && (m.w === 'no' || (m.w === 'join' && !cgmSpent(G, s, b.id)))) W[s] = m.w;
      else return false;
      cgmPurge(G);
      G.on('talk', { s });
      return true;
    }
    case 'result': {
      const P = C.play[m.b], b = cgmOpen(R).find((x) => x.id === m.b), out = P && b && P.who.includes(s) && m.e === P.e ? cgmOutcome(b, m.out) : null;
      if (C.stage !== 'battles' || !out) return false;
      const was = R.phase, turn = R.turn;
      cgmPlayed(G, b.id);
      contOutcomeIn(R, b, out);
      cgmMoved(G, R.phase === was && R.turn === turn, b.id);
      return true;
    }
    case 'again': {
      const P = C.play[m.b];
      if (!P || !P.who.includes(s) || m.e !== P.e) return false;
      P.e++; G.playAt[m.b] = G.now();
      G.on('battle', { b: m.b });
      return true;
    }
    case 'call': return C.play[m.b] && !C.play[m.b].who.some((x) => contHere(R, x)) ? cgmCall(G, m.b) : false;
    case 'card': case 'crew': {
      const b = cgmOpen(R).find((x) => x.id === m.b);
      if (C.stage !== 'battles' || !b || C.play[b.id] || !b.sides.includes(s) || cgmWordOf(C, b.id)[s]) return false;
      const done = m.k === 'crew' ? contHireCrew(R, b, s) : cgmOwn(CONT_CARDS, m.c) && contBattleCard(R, b, s, m.c);
      if (done) G.on('talk', { s });
      return done;
    }
    default: return false;
  }
}
/** The battles still open that have a person in them, and the people here who are in battle b. */
function cgmOpen(run) { return run.phase === 'battles' || run.phase === 'surges' ? run.battles.filter((b) => !b.result && b.human) : []; }
function cgmIn1(run, b) { return b.sides.filter((s) => s !== CONT_MURMUR && contHere(run, s)); }
function cgmWordOf(C, id) { return C.word[id] || (C.word[id] = {}); }

/* ------------------------------------------------------------------ battles played */

/** The battle under way that side s is in (its id), or 0. */
function cgmBusy(C, s) { for (const id in C.play) if (C.play[id].who.includes(s)) return +id; return 0; }
/** The sides that have had their battle this year. */
function cgmHad(run) { const U = run.mp.used; return U && U.y === run.turn ? U.who : []; }
/** With one battle a year each: has side s had its own, or said it would play (or join) another than b? */
function cgmSpent(G, s, b) {
  if (G.cfg.each === 'all') return false;
  return cgmHad(G.base).includes(s) || cgmOpen(G.base).some((x) => x.id !== b && ['play', 'join'].includes((G.C.word[x.id] || {})[s]));
}
/** Can battle b be played: has everyone in it a battle left this year? */
function cgmPlayable(G, b) { return cgmIn1(G.base, b).every((s) => !cgmSpent(G, s, b.id)); }
/**
 * Why side s can't say Play to battle b ('': it can): { k: 'had', s } s has had its battle, or gave its word to another;
 * { k: 'first', b } its battle b with another person comes first.
 */
function cgmWhyNotPlay(G, b, s) {
  const had = [s, ...cgmIn1(G.base, b)].find((x) => cgmSpent(G, x, b.id));
  if (had !== undefined) return { k: 'had', s: had };
  if (G.cfg.each === 'all' || cgmIn1(G.base, b).length > 1) return '';
  const x = cgmOpen(G.base).find((y) => y.id !== b.id && y.sides.includes(s) && cgmIn1(G.base, y).length > 1 && cgmPlayable(G, y));
  return x ? { k: 'first', b: x.id } : '';
}
/** The people who could fight beside someone in battle b: an ally of theirs with a Command Group next door. { side: whose } */
function cgmMates(G, b) {
  const R = G.base, M = {}, P = cgmIn1(R, b);
  if (b.kind === 'hollow') return M;
  for (const s of P) for (const g of contHelpers(R, b, s)) if (contHere(R, g.side) && R.sides[g.side].alive && !(g.side in M)) M[g.side] = s;
  return M;
}
/** Words to play that can't be kept any more (someone in it is off to another battle) are taken back: they choose again. */
function cgmPurge(G) {
  for (const b of cgmOpen(G.base)) {
    if (G.C.play[b.id] || cgmPlayable(G, b)) continue;
    const W = G.C.word[b.id] || {};
    for (const s in W) if (W[s] !== 'auto') delete W[s];
  }
}
/** What battle b comes to once everyone has had their say: 'auto', 'play', or '' (not yet). */
function cgmVerdict(G, b) {
  const C = G.C, P = cgmIn1(G.base, b), W = C.word[b.id] || {};
  if (!P.every((s) => W[s])) return '';
  if (!P.some((s) => W[s] === 'play') || !cgmPlayable(G, b)) return 'auto';
  return cgmUnsaid(G, b).length || [...P, ...cgmJoining(G, b)].some((s) => cgmBusy(C, s)) ? '' : 'play';
}
/** Allies who could join battle b and haven't said (unless someone in it won't wait); those who said they will. */
function cgmUnsaid(G, b) { return G.C.go[b.id] ? [] : Object.keys(cgmMates(G, b)).map(Number).filter((s) => !(G.C.word[b.id] || {})[s] && !cgmSpent(G, s, b.id)); }
function cgmJoining(G, b) { const M = cgmMates(G, b); return Object.keys(M).map(Number).filter((s) => (G.C.word[b.id] || {})[s] === 'join'); }
/**
 * Battle b begins. Kept in the campaign: the order of its seats (the people in it first: b.order), who fights beside
 * whom (b.with: { side: whose }) and who has had their battle this year (run.mp.used).
 */
function cgmBegin(G, b) {
  const R = G.base, P = cgmIn1(R, b), M = cgmMates(G, b), J = cgmJoining(G, b), who = [...P, ...J];
  b.order = [...P, ...b.sides.filter((s) => s !== CONT_MURMUR && !P.includes(s))];
  if (J.length) b.with = Object.fromEntries(J.map((s) => [s, M[s]]));
  R.mp.used = { y: R.turn, who: [...new Set([...cgmHad(R), ...who])].sort((a, c) => a - c) };
  G.C.play[b.id] = { who, e: 0 };
  G.playAt[b.id] = G.now();
  cgmPurge(G);
  G.on('battle', { b: b.id });
}
/** Battle id is over: the clock starts again for what's left to choose. */
function cgmPlayed(G, id) { delete G.C.play[id]; delete G.playAt[id]; delete G.lost[id]; G.since = G.now(); }
/** Side s has left: battles it was in with nobody else there are auto-resolved. */
function cgmDeserted(G, s) { for (const id of Object.keys(G.C.play)) if (G.C.play[id] && G.C.play[id].who.includes(s) && !G.C.play[id].who.some((x) => contHere(G.base, x))) cgmCall(G, +id); }
/** Nobody's there to play battle id: it's auto-resolved. */
function cgmCall(G, id) {
  const R = G.base, b = cgmOpen(R).find((x) => x.id === id), was = R.phase, turn = R.turn;
  cgmPlayed(G, id);
  if (!b) return false;
  contAutoResolve(R, b);
  cgmMoved(G, R.phase === was && R.turn === turn, id);
  return true;
}
/** A battle's outcome as someone sent it, or null if it's none that could be: only what contOutcomeIn takes. */
function cgmOutcome(b, o) {
  const n = (x, hi) => (Number.isFinite(x) ? Math.min(hi, Math.max(0, Math.round(x))) : 0), W = o && o.winner, k = b.order ? b.order.length : 0;
  if (!o || typeof o !== 'object' || !b.sides.includes(W) || !k) return null;
  const lists = (x, f) => Array.isArray(x) && x.length === k && x.every((y) => Array.isArray(y) && y.length <= 40 && y.every(f));
  const cards = lists(o.hands, (c) => c === 'crew' || cgmOwn(CONT_CARDS, c)) && lists(o.used, Number.isInteger) && Array.isArray(o.pre) && o.pre.length === k;
  return {
    winner: W, survivors: { [W]: n(o.survivors && o.survivors[W], 999) }, mega: cgmOwn(CONT_MEGA, o.mega) ? o.mega : null, keepMega: !!o.keepMega, withdrew: !!o.withdrew,
    ...(Number.isInteger(o.forts) && o.forts >= 0 && o.forts <= CONT.maxFort ? { forts: o.forts } : {}), razed: W === CONT_MURMUR ? null : { [W]: n(o.razed && o.razed[W], 999) },
    me: b.order[0], sides: b.order.slice(), hands: cards ? o.hands : null, used: cards ? o.used : null, pre: cards ? o.pre : null,
    logs: Array.isArray(o.logs) && typeof LM_LOGS === 'object' ? o.logs.filter((x) => cgmOwn(LM_LOGS, x)) : [],
  };
}

/** The computer holds side s's ground from here on (away), or its person has it back. */
function cgmAway(G, s, away) {
  const S = G.base.sides[s];
  if (!!S.away === away) return false;
  for (const R of new Set([G.base, G.run])) { if (away) R.sides[s].away = 1; else delete R.sides[s].away; }
  G.C.ready = G.C.ready.filter((x) => x !== s); G.C.asks = G.C.asks.filter((D) => D.from !== s && D.to !== s);
  if (G.C.stage === 'reveal' && !away) G.C.acts[s] = G.C.acts[s] || []; // (back too late for this year)
  G.on('talk', { s, away });
  return true;
}

/* ------------------------------------------------------------------ the year moves on */

/** After every message: as far as the year can go by itself. */
function cgmStep(G) {
  for (let guard = 0; guard < 60; guard++) {
    const R = G.base, C = G.C, live = cgmLive(R);
    if (C.stage === 'plan') {
      if (!live.length || !live.every((s) => C.ready.includes(s))) return;
      C.stage = 'reveal'; C.acts = {}; G.since = G.now(); G.said.clear();
      G.on('reveal');
      if (live.includes(G.me)) G.send({ k: 'acts', y: C.y, acts: G.mine });
      return;
    }
    if (C.stage === 'reveal') {
      if (!live.every((s) => C.acts[s])) return;
      cgmYear(R, C.acts);
      cgmMoved(G);
      continue;
    }
    if (C.stage === 'battles') {
      // (first the battle with the lowest number that everyone in it has had their say on)
      const b = cgmOpen(R).find((x) => !C.play[x.id] && cgmVerdict(G, x));
      if (!b) return;
      if (cgmVerdict(G, b) === 'play') { cgmBegin(G, b); continue; }
      const was = R.phase, turn = R.turn;
      contAutoResolve(R, b);
      cgmMoved(G, R.phase === was && R.turn === turn);
      continue;
    }
    return;
  }
}
/** The campaign took a step: count it, begin the next part of the year (same: still the same battles), and tell the screens. */
function cgmMoved(G, same, b) {
  const R = G.base, turn = G.C.y;
  R.mp.n = (R.mp.n | 0) + 1;
  if (!same) { G.C = cgmFresh(R); G.since = G.now(); G.mine = []; G.said.clear(); }
  cgmView(G);
  G.sums.set(R.mp.n, cgmSum(R)); G.sums.delete(R.mp.n - 40);
  if (cgmHost(G)) G.send({ k: 'sum', n: R.mp.n, sum: G.sums.get(R.mp.n) });
  G.on('step', { year: R.turn !== turn || R.phase === 'over', b: same ? b : 0 });
}

/** The reveal: what everyone did (acts: by side), done on the campaign one person after the other, then the year moves. */
function cgmYear(run, acts) {
  const who = contPeople(run);
  for (let k = 0; k < who.length; k++) { const s = who[(k + run.turn) % who.length]; if (acts[s]) cgmReplay(run, s, acts[s]); }
  contEndTurn(run);
}
/**
 * Side s's year done again on this campaign. A group it readied this year is named by its order (-1 the first), as its
 * number depends on what the others readied. What no longer stands (a wall already down) is passed over.
 */
function cgmReplay(run, s, acts) {
  const bought = [], id = (x) => (x < 0 ? bought[-x - 1] : x);
  for (const a of acts.slice(0, CGM.most)) {
    if (!Array.isArray(a) || !cgmOwn(CGM_ACTS, a[0])) continue;
    const [k, ...v] = a;
    try {
      if (k === 'order') v[0] = id(v[0]);
      if (k === 'use' && v[0] === 'silent') v[1] = id(v[1]);
      if (k === 'truce') { cgmTruce(run, s, v[0], v[1], v[2]); continue; }
      const r = CGM_ACTS[k](run, s, ...v);
      if (k === 'group' && r) bought.push(r.id);
    } catch (e) { /* not a thing that can be done */ }
  }
}
/** A truce with a computer's side, on the terms it agreed to while we planned (what the others did since changes nothing). */
function cgmTruce(run, s, r, pay, fickle) {
  const R = Number.isInteger(r) && run.sides[r], S = run.sides[s], n = Math.max(0, pay | 0);
  if (!R || r === s || R.human || !R.alive || contFriends(run, s, r) || S.reserve < n) return;
  S.reserve -= n; R.reserve += n;
  run.truces.push({ a: s, b: r, left: contPace(run).truce, fickle: !!fickle, since: run.turn });
  contLog(run, `Truce with ${contSideName(run, r)} for ${contPace(run).truce} years${n ? ` (${n} Reserve paid)` : ''}.`, s);
}

/* ------------------------------------------------------------------ deals between people */

/** Is this offer (from, to, kind) open? */
function cgmAsked(C, D) { return C.asks.some((x) => x.from === D.from && x.to === D.to && x.kind === D.kind); }
/** Why side a can't offer side b a truce, or an alliance in the last year of one ('' if it can): both are people's, and here. */
function cgmDealWhy(run, a, b, kind) {
  const A = run.sides[a], B = Number.isInteger(b) && run.sides[b], T = B && contTruce(run, a, b);
  if (!A || !B || a === b || !A.human || !B.human || !A.alive || !B.alive) return 'no';
  if (!contHere(run, a) || !contHere(run, b)) return 'away';
  if (kind === 'truce' && contFriends(run, a, b)) return 'friends';
  if (A.streak >= 1 || B.streak >= 1) return 'win'; // (nobody wins from behind a deal: contTruceNotice)
  if (kind === 'truce') return '';
  if (kind !== 'alliance' || run.mp.teams || contAllies(run, a).length || contAllies(run, b).length) return 'no';
  return T && !T.firm && T.left <= contPace(run).years ? '' : 'early';
}
/** Both have said yes to D: it's in force, and each device's plans are made again on the campaign as it is now (an order into the other's ground no longer stands). */
function cgmAgree(G, D) {
  contAgree(G.base, D);
  G.C.asks = G.C.asks.filter((x) => !(x.from === D.from && x.to === D.to) && !(x.from === D.to && x.to === D.from));
  G.C.asks = G.C.asks.filter((x) => !cgmDealWhy(G.base, x.from, x.to, x.kind)); // (an ally's other offers of an alliance)
  const were = Object.keys(G.run.orders).length;
  G.run = cgmCopy(G.base); cgmReplay(G.run, G.me, G.mine);
  G.on('deal', { ...D, off: Math.max(0, were - Object.keys(G.run.orders).length) });
}
/** Offer side `to` a truce or an alliance, or take the offer back; say yes or no to one of `from`'s. */
function cgmOffer(G, to, kind, on) { if (!G.held && G.C.stage === 'plan') G.send({ k: 'offer', to, kind, on: !!on }); }
function cgmAnswerTo(G, from, kind, yes) { if (!G.held && G.C.stage === 'plan') G.send({ k: 'answer', from, kind, yes: !!yes }); }

/* ------------------------------------------------------------------ what this device's person does */

/** Can I plan now: it's the plan, I'm playing, and I haven't said Ready? */
function cgmPlanning(G) { return !!G && !G.held && G.C.stage === 'plan' && cgmLive(G.base).includes(G.me) && !cgmReadyNow(G); }
/** Have I said Ready (or just now: it's on its way)? */
function cgmReadyNow(G) { const w = G.said.get('ready'); return w ? w.on : G.C.ready.includes(G.me); }
/** Do something this year (CGM_ACTS), on my copy, and note it. What it gives back, or false. */
function cgmAct(G, k, ...v) {
  if (!cgmPlanning(G) || G.mine.length >= CGM.most) return false;
  const next = G.base.nextGroup, r = CGM_ACTS[k](G.run, G.me, ...v), own = (x) => (x >= next ? next - x - 1 : x);
  if (!r || (k === 'truce' && !r.yes)) return r;
  if (k === 'order') { v = [own(v[0]), (v[1] || []).slice()]; G.mine = G.mine.filter((a) => a[0] !== 'order' || a[1] !== v[0]); } // (the last word on where a group goes is the one that counts)
  if (k === 'use' && v[0] === 'silent') v = [v[0], own(v[1])];
  if (k === 'truce') v = [v[0], r.price || 0, !!r.fickle];
  G.mine.push([k, ...v]);
  return r;
}
/** What I'd done before my page was reloaded (kept on this device), done again on my copy. */
function cgmRedo(G, acts) {
  if (G.held || G.C.stage !== 'plan' || !Array.isArray(acts)) return;
  G.mine = acts.filter(Array.isArray).slice(0, CGM.most); G.run = cgmCopy(G.base);
  cgmReplay(G.run, G.me, G.mine);
}
/** I'm ready, or not after all. */
function cgmReady(G, on) {
  if (G.held || G.C.stage !== 'plan' || !cgmLive(G.base).includes(G.me) || cgmReadyNow(G) === !!on) return;
  cgmSay(G, 'ready', { k: 'ready', y: G.C.y, on: !!on });
  G.on('talk', { s: G.me });
}
/** My word on battle b; a card of mine for it; a crew for it. */
function cgmWord(G, b, w) { if (cgmMyWord(G, b) !== w) { cgmSay(G, 'word' + b, { k: 'word', b, w }); G.on('talk', { s: G.me }); } }
function cgmCard(G, b, c) { cgmSay(G, 'card' + b, { k: 'card', b, c }); }
function cgmCrew(G, b) { G.send({ k: 'crew', b }); }
/** My word on battle b, if I've given one (or just now). */
function cgmMyWord(G, b) { const x = cgmSaid(G, 'word' + b) ? G.said.get('word' + b) : null; return (x && x.w !== 'go' && x.w) || (G.C.word[b] || {})[G.me] || ''; }
/** How battle b came out, as my game has it. */
function cgmResult(G, b, e, out) { G.send({ k: 'result', b, e, out }); }
/** I'm leaving the room. */
function cgmBye(G) { G.send({ k: 'bye' }); }

/** Say it, and remember that it's on its way (it counts once the room sends it back). */
function cgmSay(G, key, m) { G.said.set(key, { ...m, t: G.now() }); G.send(m); }
/** Said within the last few seconds? */
function cgmSaid(G, key, secs = 4) { const w = G.said.get(key); return !!w && G.now() - w.t < secs; }

/* ------------------------------------------------------------------ asking for the campaign, and giving it */

function cgmAsk(G) { G.askAt = G.now(); G.send({ k: 'want', tr: G.asked++, n: G.keep ? G.keep.mp.n | 0 : 0 }); }
/** Someone asks for the campaign: the first other device that's connected sends it (at the next asking, the next one). */
function cgmAnswer(G, m) {
  const who = contPeople(G.base).filter((s) => s !== m.p && G.up[s]), left = cgmLeft(G);
  if (!who.length || who[(m.tr | 0) % who.length] !== G.me) return;
  G.send({ k: 'state', to: m.p, at: m.seq, run: G.base, C: G.C, left: left === null ? null : Math.round(left), ages: Object.fromEntries(Object.entries(G.playAt).map(([b, t]) => [b, Math.round(G.now() - t)])) });
}
/** The campaign as someone sent it: from there, the messages that came after it. */
function cgmTake(G, m) {
  if (!contValid(m.run) || !m.run.mp || !m.C || typeof m.C !== 'object') return;
  const held = G.held;
  G.held = null; G.asked = 0; G.theirs.clear(); G.sums.clear();
  cgmSet(G, m.run, m.C);
  if (Number.isFinite(m.left) && G.cfg.clock) G.since = G.now() - (G.cfg.clock - m.left);
  G.lost = {}; G.playAt = {}; for (const b in G.C.play) G.playAt[b] = G.now() - ((m.ages && +m.ages[b]) || 0);
  G.on('joined');
  for (const x of held) if (x.seq > m.at) cgmIn(G, x);
}
/**
 * Nobody has it (everyone reloaded, or the room is new): the device whose kept copy is the furthest on goes on from
 * that, and gives it to the others.
 */
function cgmOwnCopy(G) {
  if (!G.keep || !contValid(G.keep)) return false;
  const n = G.keep.mp.n | 0;
  for (const [s, k] of G.theirs) if (s !== G.me && G.up[s] && (k > n || (k === n && s < G.me))) return false;
  const run = cgmCopy(G.keep), at = G.held.reduce((n, x) => Math.max(n, x.seq | 0), 0);
  if (G.seats && run.mp.sat !== G.sat) { cgmSeat(run, G.seats); run.mp.sat = G.sat; } // (once for each room it's brought back in)
  cgmRewind(run);
  G.held = null; G.asked = 0; G.theirs.clear(); G.sums.clear();
  cgmSet(G, run, null);
  G.send({ k: 'state', to: -1, at, run: G.base, C: G.C, left: null });
  G.on('joined');
  return true;
}

/* ------------------------------------------------------------------ brought back another day: who's at each vanguard */

/** The sides a person can take: those with one, and those a person has given up. */
function cgmPlaces1(run) { return [0, 1, 2, 3].filter((s) => run.sides[s].human || (run.mp.was || []).includes(s)); }
/** Side s's person has given it up for good: the computer's from here on, with a doctrine nobody else has. Its team keeps it. */
function cgmGiveUp(run, s) {
  const S = run.sides[s], used = run.sides.filter((x, k) => k !== s && !x.human).map((x) => x.doctrine), free = CONT_DOCTRINES.filter((d) => !used.includes(d));
  S.human = false; S.doctrine = free[contHash(run.seed, run.turn, s, 77) % free.length];
  delete S.away;
  run.mp.names[s] = null; run.mp.was = [...new Set([...(run.mp.was || []), s])].sort((a, b) => a - b);
  run.pacts = run.pacts.filter((P) => P.a !== s && P.b !== s);
  run.offers = run.offers.filter((O) => O.to !== s && O.from !== s); run.carry = run.carry.filter((O) => O.to !== s && O.from !== s);
}
/** A new room, some other day. seats, by side: the name of who's there, 'ai' in an array (given to the computer), or null (nobody: the computer holds it, if it's a person's). */
function cgmSeat(run, seats) {
  for (const s of cgmPlaces1(run)) {
    const S = run.sides[s], P = seats[s];
    if (typeof P === 'string') {
      if (!S.human) { S.human = true; S.doctrine = null; run.mp.was = run.mp.was.filter((x) => x !== s); }
      delete S.away; run.mp.names[s] = P.slice(0, 16);
    } else if (S.human) { if (P) cgmGiveUp(run, s); else S.away = 1; }
  }
}
/** Battles that were under way when everyone's game went are chosen again (whoever was in one hasn't had theirs). */
function cgmRewind(run) {
  for (const b of run.battles) {
    if (b.result || !b.order) continue;
    if (run.mp.used) run.mp.used.who = run.mp.used.who.filter((s) => !b.order.includes(s) && !(b.with && b.with[s] !== undefined));
    delete b.order; delete b.with;
  }
}

/* ------------------------------------------------------------------ the clock, and the host's few jobs */

/** The host: the first person connected. */
function cgmHost(G) { return !G.held && [0, 1, 2, 3].find((s) => G.base.sides[s].human && G.up[s]) === G.me; }
/** Seconds left on the clock for this part of the year (null: it isn't running, as while anyone's in a battle). */
function cgmLeft(G) { return !G.C || !G.cfg.clock || (G.C.stage !== 'plan' && G.C.stage !== 'battles') || Object.keys(G.C.play).length ? null : G.cfg.clock - (G.now() - G.since); }
/** Who's connected (on: by side). */
function cgmPresence(G, on) {
  for (let s = 0; s < 4; s++) { const u = !!on[s] || s === G.me; if (u !== G.up[s]) { G.up[s] = u; if (!u) G.downAt[s] = G.now(); } }
  G.on('talk', {});
}

/** A few times a second. */
function cgmTick(G) {
  const t = G.now();
  if (G.held) {
    // (a new room: everyone here has said how far their copy is, so there's nobody to wait for)
    if (G.seats && [0, 1, 2, 3].every((s) => s === G.me || !G.up[s] || G.theirs.has(s)) && cgmOwnCopy(G)) return;
    if (t - G.askAt < CGM.ask) return;
    if (G.asked >= 3 && cgmOwnCopy(G)) return;
    cgmAsk(G);
    return;
  }
  const R = G.base, C = G.C, left = cgmLeft(G), live = cgmLive(R);
  if (R.sides[G.me].away && !cgmSaid(G, 'back', 6)) cgmSay(G, 'back', { k: 'back' });
  // time's up: I'm ready, or my battles are auto-resolved
  if (left !== null && left <= 0) {
    if (C.stage === 'plan') cgmReady(G, true);
    if (C.stage === 'battles') for (const b of cgmOpen(R)) if (!C.play[b.id] && cgmIn1(R, b).includes(G.me) && !cgmMyWord(G, b.id)) cgmWord(G, b.id, 'auto');
  }
  // (said, and the room never sent it back: say it again)
  const w = G.said.get('ready');
  if (w && C.stage === 'plan') { if (C.ready.includes(G.me) === w.on) G.said.delete('ready'); else if (t - w.t > 6) cgmSay(G, 'ready', { k: 'ready', y: C.y, on: w.on }); }
  if (C.stage === 'reveal' && live.includes(G.me) && !C.acts[G.me] && t - G.since > 5 && !cgmSaid(G, 'acts', 5)) cgmSay(G, 'acts', { k: 'acts', y: C.y, acts: G.mine });
  if (!cgmHost(G)) return;
  const once = (key, m) => { if (!cgmSaid(G, key, 5)) cgmSay(G, key, m); };
  for (const s of live) if (!G.up[s] && t - G.downAt[s] > CGM.gone) once('gone' + s, { k: 'gone', s });
  for (const id in C.play) {
    if (C.play[id].who.some((s) => contHere(R, s))) { delete G.lost[id]; continue; }
    if (!G.lost[id]) G.lost[id] = t; else if (t - G.lost[id] > CGM.hold) once('call' + id, { k: 'call', b: +id });
  }
  if (left !== null && left < -CGM.grace) once('late', C.stage === 'plan' ? { k: 'late', y: C.y } : { k: 'late', n: R.mp.n | 0 });
  if (C.stage === 'reveal' && t - G.since > CGM.reveal) for (const s of live) if (!C.acts[s] && G.up[s]) once('late' + s, { k: 'late', y: C.y, s });
}

/** What person s is doing, for the bar of names: { text, kind: 'go' done, 'no' still at it, '' }. */
function cgmStatus(G, s) {
  const R = G.base, C = G.C, S = R.sides[s];
  if (!S.alive) return { text: 'Out of the campaign', kind: '' };
  if (!S.human) return { text: PERSONALITIES[S.doctrine || 'balanced'].name, kind: '' };
  if (S.away) return { text: 'Away: computer plays', kind: '' };
  if (!G.up[s]) return { text: 'Reconnecting', kind: 'no' };
  if (C.stage === 'plan') return (s === G.me ? cgmReadyNow(G) : C.ready.includes(s)) ? { text: 'Ready', kind: 'go' } : { text: 'Planning', kind: 'no' };
  if (C.stage === 'reveal') return { text: 'Ready', kind: 'go' };
  if (C.stage === 'battles') {
    const at = cgmBusy(C, s);
    if (at) { const n = Math.max(0, Math.floor(G.now() - (G.playAt[at] || G.now()))); return { text: `In battle ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, kind: 'no', b: at }; }
    const bs = cgmOpen(R).filter((b) => b.sides.includes(s)), open = bs.filter((b) => !(s === G.me ? cgmMyWord(G, b.id) : (C.word[b.id] || {})[s]));
    return open.length ? { text: 'Choosing', kind: 'no' } : { text: 'Waiting', kind: 'go' };
  }
  return { text: '', kind: '' };
}

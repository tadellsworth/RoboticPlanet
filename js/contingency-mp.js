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
 *   battles  every battle with a person in it waits for a word from each of them; the rest of the year follows.
 *
 * Messages (t: 'cg', k: ...):
 *   ready { y, on }      I'm ready for year y (or not after all)
 *   acts  { y, acts }    what I did in year y, at the reveal
 *   word  { b, w }       about battle b: 'auto', auto-resolve it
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

/** The code and the numbers that make a year, as text: part of the game's version (gameVersion, js/net.js), as every device works its years out itself. */
function cgmVersion() {
  return [contNewRun, contEndTurn, contMoves, contAiPlan, contAutoResolve, contOrder, contBuyGroup, contAim, contOrderUse, contIncome, contSum, cgmDo, cgmStep, cgmYear, cgmReplay].map(String).join('|') + JSON.stringify([CONT, CONT_CALLSIGNS, CONT_CARDS, CONT_REFITS, CONT_ORDERS, CONT_FX, CONT_MEGA]);
}

/* ------------------------------------------------------------------ a device in the room */

/**
 * A device in a campaign's room. o: me (its person's place), gid (the campaign's id), cfg ({ clock: seconds a year, each:
 * 'one' | 'all' }), run (the campaign to start from; none: ask the others for it), send(m), on(what, x) (the screens:
 * 'step' the campaign moved on, 'talk' someone's ready or gave a word, 'reveal', 'joined' it has the campaign), now()
 * (seconds, any steady clock).
 */
function cgmDevice(o) {
  const G = {
    me: o.me, gid: o.gid || '', cfg: { clock: 0, each: 'one', ...(o.cfg || {}) }, send: o.send, on: o.on || (() => {}), now: o.now,
    base: null, run: null, C: null,   // the campaign, my copy of it while planning, and where the year stands (cgmFresh)
    mine: [],                         // what I did this year (CGM_ACTS)
    up: [true, true, true, true], downAt: [0, 0, 0, 0], // who's connected, and since when not (cgmPresence)
    since: 0,                         // when this part of the year began (now(): for the clock)
    held: null, asked: 0, askAt: 0, theirs: new Map(), // waiting for the campaign: messages kept for it, how often I've asked
    said: new Map(), sums: new Map(), // what I've just sent (so it isn't said twice), and what my campaign added up to at each step
    keep: o.keep || null,             // (a copy of this campaign kept on this device: used if nobody else has it)
  };
  if (o.run) cgmSet(G, o.run, null);
  else { G.held = []; cgmAsk(G); }
  return G;
}

/** The people who are here to play: alive, and not covered by the computer. */
function cgmLive(run) { return contPeople(run).filter((s) => run.sides[s].alive && !run.sides[s].away); }
/** Where a year stands, for a campaign that has just moved on. */
function cgmFresh(run) { return { y: run.turn, stage: run.phase === 'over' ? 'over' : run.phase === 'plan' ? 'plan' : 'battles', ready: [], acts: {}, word: {} }; }

/** Take this campaign (and where its year stands) as it is. */
function cgmSet(G, run, C) {
  run.mp.me = G.me;
  G.base = run; G.C = C || cgmFresh(run); G.mine = []; G.since = G.now(); G.said.clear();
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
  if (m.k === 'sum') { if (G.sums.has(m.n) && G.sums.get(m.n) !== m.sum && m.p !== G.me) { G.held = []; G.asked = 0; cgmAsk(G); } return; }
  if (cgmDo(G, m)) cgmStep(G);
}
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
    case 'bye': return cgmAway(G, s, true);
    case 'back': return cgmAway(G, s, false);
    case 'gone': return Number.isInteger(m.s) && m.s !== s && R.sides[m.s] && R.sides[m.s].human ? cgmAway(G, m.s, true) : false;
    case 'late': {
      const who = Number.isInteger(m.s) ? [m.s] : cgmLive(R);
      if (C.stage === 'plan' && m.y === C.y) { C.ready = [...new Set(C.ready.concat(who))]; return true; }
      if (C.stage === 'reveal' && m.y === C.y) { for (const x of who) if (!C.acts[x]) C.acts[x] = []; return true; }
      if (C.stage === 'battles' && m.n === (R.mp.n | 0)) { for (const b of cgmOpen(R)) for (const x of cgmIn1(R, b)) if (who.includes(x)) cgmWordOf(C, b.id)[x] = cgmWordOf(C, b.id)[x] || 'auto'; return true; }
      return false;
    }
    case 'word': {
      const b = cgmOpen(R).find((x) => x.id === m.b);
      if (C.stage !== 'battles' || !b || !b.sides.includes(s) || m.w !== 'auto') return false;
      cgmWordOf(C, b.id)[s] = m.w;
      G.on('talk', { s });
      return true;
    }
    case 'card': case 'crew': {
      const b = cgmOpen(R).find((x) => x.id === m.b);
      if (C.stage !== 'battles' || !b || !b.sides.includes(s) || cgmWordOf(C, b.id)[s]) return false;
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

/** The computer holds side s's ground from here on (away), or its person has it back. */
function cgmAway(G, s, away) {
  const S = G.base.sides[s];
  if (!!S.away === away) return false;
  for (const R of new Set([G.base, G.run])) { if (away) R.sides[s].away = 1; else delete R.sides[s].away; }
  G.C.ready = G.C.ready.filter((x) => x !== s);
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
      // (first the battle with the lowest number that everyone in it has given a word on)
      const b = cgmOpen(R).find((x) => cgmIn1(R, x).every((s) => cgmWordOf(C, x.id)[s] === 'auto'));
      if (!b) return;
      const was = R.phase, turn = R.turn;
      contAutoResolve(R, b);
      cgmMoved(G, R.phase === was && R.turn === turn);
      continue;
    }
    return;
  }
}
/** The campaign took a step: count it, begin the next part of the year (same: still the same battles), and tell the screens. */
function cgmMoved(G, same) {
  const R = G.base, turn = G.C.y;
  R.mp.n = (R.mp.n | 0) + 1;
  if (!same) { G.C = cgmFresh(R); G.since = G.now(); G.mine = []; G.said.clear(); }
  cgmView(G);
  G.sums.set(R.mp.n, cgmSum(R)); G.sums.delete(R.mp.n - 40);
  if (cgmHost(G)) G.send({ k: 'sum', n: R.mp.n, sum: G.sums.get(R.mp.n) });
  G.on('step', { year: R.turn !== turn || R.phase === 'over' });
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
  run.truces.push({ a: s, b: r, left: CONT.truceTurns, fickle: !!fickle, since: run.turn });
  contLog(run, `Truce with ${contSideName(run, r)} for ${CONT.truceTurns} years${n ? ` (${n} Reserve paid)` : ''}.`, s);
}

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
function cgmWord(G, b, w) { if (!cgmSaid(G, 'word' + b)) { cgmSay(G, 'word' + b, { k: 'word', b, w }); G.on('talk', { s: G.me }); } }
function cgmCard(G, b, c) { cgmSay(G, 'card' + b, { k: 'card', b, c }); }
function cgmCrew(G, b) { G.send({ k: 'crew', b }); }
/** My word on battle b, if I've given one (or just now). */
function cgmMyWord(G, b) { const w = (G.C.word[b] || {})[G.me], x = G.said.get('word' + b); return w || (x && x.w) || ''; }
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
  G.send({ k: 'state', to: m.p, at: m.seq, run: G.base, C: G.C, left: left === null ? null : Math.round(left) });
}
/** The campaign as someone sent it: from there, the messages that came after it. */
function cgmTake(G, m) {
  if (!contValid(m.run) || !m.run.mp || !m.C || typeof m.C !== 'object') return;
  const held = G.held;
  G.held = null; G.asked = 0; G.theirs.clear(); G.sums.clear();
  cgmSet(G, m.run, m.C);
  if (Number.isFinite(m.left) && G.cfg.clock) G.since = G.now() - (G.cfg.clock - m.left);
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
  G.held = null; G.asked = 0; G.theirs.clear(); G.sums.clear();
  cgmSet(G, run, null);
  G.send({ k: 'state', to: -1, at, run: G.base, C: G.C, left: null });
  G.on('joined');
  return true;
}

/* ------------------------------------------------------------------ the clock, and the host's few jobs */

/** The host: the first person connected. */
function cgmHost(G) { return !G.held && [0, 1, 2, 3].find((s) => G.base.sides[s].human && G.up[s]) === G.me; }
/** Seconds left on the clock for this part of the year (null: it isn't running). */
function cgmLeft(G) { return !G.C || !G.cfg.clock || (G.C.stage !== 'plan' && G.C.stage !== 'battles') ? null : G.cfg.clock - (G.now() - G.since); }
/** Who's connected (on: by side). */
function cgmPresence(G, on) {
  for (let s = 0; s < 4; s++) { const u = !!on[s] || s === G.me; if (u !== G.up[s]) { G.up[s] = u; if (!u) G.downAt[s] = G.now(); } }
  G.on('talk', {});
}

/** A few times a second. */
function cgmTick(G) {
  const t = G.now();
  if (G.held) {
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
    if (C.stage === 'battles') for (const b of cgmOpen(R)) if (cgmIn1(R, b).includes(G.me) && !cgmMyWord(G, b.id)) cgmWord(G, b.id, 'auto');
  }
  // (said, and the room never sent it back: say it again)
  const w = G.said.get('ready');
  if (w && C.stage === 'plan') { if (C.ready.includes(G.me) === w.on) G.said.delete('ready'); else if (t - w.t > 6) cgmSay(G, 'ready', { k: 'ready', y: C.y, on: w.on }); }
  if (C.stage === 'reveal' && live.includes(G.me) && !C.acts[G.me] && t - G.since > 5 && !cgmSaid(G, 'acts', 5)) cgmSay(G, 'acts', { k: 'acts', y: C.y, acts: G.mine });
  if (!cgmHost(G)) return;
  const once = (key, m) => { if (!cgmSaid(G, key, 5)) cgmSay(G, key, m); };
  for (const s of live) if (!G.up[s] && t - G.downAt[s] > CGM.gone) once('gone' + s, { k: 'gone', s });
  if (left !== null && left < -CGM.grace) once('late', C.stage === 'plan' ? { k: 'late', y: C.y } : { k: 'late', n: R.mp.n | 0 });
  if (C.stage === 'reveal' && t - G.since > CGM.reveal) for (const s of live) if (!C.acts[s] && G.up[s]) once('late' + s, { k: 'late', y: C.y, s });
}

/** What person s is doing, for the bar of names: { text, kind: 'go' done, 'no' still at it, '' }. */
function cgmStatus(G, s) {
  const R = G.base, C = G.C, S = R.sides[s];
  if (!S.alive) return { text: 'Carrier dark', kind: '' };
  if (!S.human) return { text: PERSONALITIES[S.doctrine || 'balanced'].name, kind: '' };
  if (S.away) return { text: 'Away: ground held', kind: '' };
  if (!G.up[s]) return { text: 'Reconnecting', kind: 'no' };
  if (C.stage === 'plan') return (s === G.me ? cgmReadyNow(G) : C.ready.includes(s)) ? { text: 'Ready', kind: 'go' } : { text: 'Planning', kind: 'no' };
  if (C.stage === 'reveal') return { text: 'Ready', kind: 'go' };
  if (C.stage === 'battles') {
    const bs = cgmOpen(R).filter((b) => b.sides.includes(s)), open = bs.filter((b) => !(s === G.me ? cgmMyWord(G, b.id) : cgmWordOf(C, b.id)[s]));
    return open.length ? { text: 'Choosing', kind: 'no' } : { text: 'Waiting', kind: 'go' };
  }
  return { text: '', kind: '' };
}

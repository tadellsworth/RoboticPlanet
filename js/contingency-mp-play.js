'use strict';
/*
 * Terrafall: the battles of a Contingency campaign with several people (CONTINGENCY.md, Multiplayer), played. The rules
 * say when one begins and who's in it (js/contingency-mp.js: cgmBegin, the 'battle' event); this makes it a match.
 *
 *  - One person in it: a match on their own device, as alone, with its pause and its save. The page reloaded, it's
 *    carried on with from the save.
 *  - Two or more (against each other, or an ally beside one of them): a lockstep game (js/lockstep.js) among those
 *    devices only. Its messages go through the campaign's room inside the campaign's own (k: 'bm'), so two battles can run
 *    at once and those on the globe hear nothing of either. A reloaded page asks the others for the game, as in any online
 *    match; if nobody has it any more, it's begun again ('again').
 *
 * In the lockstep a person is a number: the seats' people first, in the battle's order (b.order: seat 0, 1...), then those
 * who fight beside one of them, sharing that one's base (S.crew, js/coop.js). CGW.people turns it into their place.
 *
 * It ends as every Contingency battle does, in contBattleOver, which hands it to cgmFightOver: how it came out is said to the
 * room (the first word of it counts), and this device goes back to the globe.
 */

const CGW = { b: 0, e: 0, people: [], k: 0, local: false, joinAt: 0, missed: false }; // the battle this device is in (b: 0 none), its people's places, how many have a seat of their own, since when it's asking for the game, whether a year ended meanwhile
const CGW_SAVE = CONT.saveKey + '.mysave'; // (your own saved game, put aside while a battle of the campaign needs the save)
const CGW_KEPT = CONT.saveKey + '.mpbattle'; // (a battle of a campaign with others, put aside while you're not in that campaign)

/** Am I in one of the campaign's battles, several of us in it? */
function cgmFighting() { return !!CGW.b && !CGW.local && (MP.on || MPJ.on); }

/** Battle id begins, or (back) is carried on with after a reload or a look at the globe. */
function cgmFight(id, back) {
  const G = CGP.G, R = G && G.base, P = G && G.C.play[id], b = R && R.battles.find((x) => x.id === id && !x.result);
  if (!P || !b || !P.who.includes(G.me)) return;
  if (CGW.b === id && CGW.e === P.e && UI.inGame) return; // (in it already)
  const seats = b.order.filter((s) => P.who.includes(s)), people = [...b.order.map((s) => (P.who.includes(s) ? s : -1)), ...P.who.filter((s) => !b.order.includes(s))];
  if (MP.on || MPJ.on) mpStop();
  Object.assign(CGW, { b: id, e: P.e, people, k: seats.length, local: P.who.length === 1, joinAt: 0, missed: false });
  try {
    if (CGW.local) cgmFightAlone(b);
    else if (back) cgmFightJoin();
    else cgmFightTogether(b);
  } catch (e) {
    if (typeof console !== 'undefined') console.error('The battle could not begin:', e);
    CGW.b = 0; mpStop(); if (UI.inGame) toMenu(); cgmReturn(b.at, 'The battle couldn\'t begin on this device.');
  }
}

/** A battle of mine alone: a match on this device, in the save as any game is (your own save waits aside). */
function cgmFightAlone(b) {
  const R = CGP.G.base, its = (x) => !!x && x.run === R.seed && x.battle === b.id && x.at === b.at && !x.slot;
  cgmHush();
  if (!its(contSavedBattle())) {
    const kept = its(contSavedBattle(CGW_KEPT));
    try {
      const own = localStorage.getItem(SAVE_KEY);
      if (own && !cgmSharedSave()) localStorage.setItem(CGW_SAVE, own);
      if (kept) { const j = localStorage.getItem(CGW_KEPT); localStorage.removeItem(CGW_KEPT); localStorage.setItem(SAVE_KEY, j); }
    } catch (e) { /* storage full: that save goes, as a new game takes it */ }
  }
  if (its(contSavedBattle())) { continueGame(); if (UI.inGame) return; $('screen-menu').hidden = true; } // (a save that won't load: from its start)
  clearSave();
  contBegin(R, b, contBattleOptions(R, b));
  saveGame();
}
/** Is the save a battle of a campaign with others (which Continue on the main menu can't carry on with)? */
function cgmSharedSave() { const s = contSavedBattle(); return !!s && !s.slot && contSlots().list.some((x) => x.gid && x.seed === s.run); }
/** Your own saved game back where Continue looks for it, and a battle of a campaign with others aside, for when you're back in it (after a battle, on leaving, and as the game loads). */
function cgmSaveBack() {
  try {
    if (cgmSharedSave()) { const j = localStorage.getItem(SAVE_KEY); clearSave(); localStorage.setItem(CGW_KEPT, j); }
    const own = localStorage.getItem(CGW_SAVE);
    if (own) { if (!localStorage.getItem(SAVE_KEY)) localStorage.setItem(SAVE_KEY, own); localStorage.removeItem(CGW_SAVE); }
  } catch (e) { /* storage blocked, or full */ }
}

/** A battle with someone else in it: every device makes the same match, then the lockstep. */
function cgmFightTogether(b) {
  const R = CGP.G.base, n = b.order.length, name = (s) => String(R.mp.names[s] || 'Player').slice(0, 16);
  cgmHush();
  contBegin(R, b, { ...contBattleOptions(R, b, CGW.k), scars: 'full' }, () => {
    CGW.people.forEach((s, p) => { if (s >= 0 && p < n) S.players[p].name = name(s); });
    if (CGW.people.length > n) {
      S.crew = CGW.people.map((s, p) => (s >= 0 ? { n: name(s), c: p < n ? p : b.order.indexOf(b.with[s]) } : null));
      for (let c = 0; c < n; c++) { const L = S.crew.filter((x) => x && x.c === c); if (L.length > 1) S.players[c].name = L.map((x) => x.n).join(' & ').slice(0, 40); }
    }
    mpStart({ me: CGW.people.indexOf(CGP.G.me), humans: CGW.people.map((s, p) => (s >= 0 ? p : -1)).filter((p) => p >= 0), send: cgmWire, speed: 1 });
    cgmHooks();
  });
  const mates = coopMates().map(coopName);
  if (mates.length) postMsg(ME, `You and ${mates.join(' and ')} share this base: either of you can build and order anything.`, 0, 0, 'info');
}
/** Back into one after a reload, or from the globe: the others' devices have the game. */
function cgmFightJoin() {
  CGW.joinAt = performance.now();
  mpJoin({ me: CGW.people.indexOf(CGP.G.me), send: cgmWire, speed: 1 });
  cgmHooks();
  CGP.told = 'Getting back into the battle.'; CGP.toldAt = performance.now();
  if (CG.on) cgSync();
}
function cgmHooks() {
  coopReset();
  MP.onSnap = cgmSnap; MP.onEvent = mpEvent; MP.onOrder = coopOrder; MP.onPeer = coopPeer; MP.onPoint = null; // (no going back to a restore point: the year goes on without this battle)
}
/** The others' game is here (after a reload), or this device went astray and got it. */
function cgmSnap() {
  CGW.joinAt = 0;
  if (UI.inGame) { mpSnapLoaded(); return; }
  cgmHush(); $('screen-menu').hidden = true;
  enterGame(); updateHUD(); placeMinimap();
  toast('You\'re back in the battle: the computer held your base, and hands it back once you\'ve caught up.', 'info');
}
/** The globe away, and whatever was open on it. */
function cgmHush() { cgShowEnd(); if (CG.sheet) cgSheet(null); $('cg-coach').hidden = true; contHideGlobe(); }

/* ------------------------------------------------------------------ the battle's messages, in the campaign's */

function cgmWire(m) { netSend({ t: 'cg', k: 'bm', b: CGW.b, e: CGW.e, m }); }
/** A message of a battle's game: for me if I'm in it. A person only speaks for themselves. */
function cgmWired(M) {
  if (!CGW.b || M.b !== CGW.b || M.e !== CGW.e || !M.m || typeof M.m !== 'object') return;
  const m = M.m, p = CGW.people.indexOf(M.p);
  if (p < 0) return;
  if (m.t !== 'drop' && m.t !== 'snap') m.p = p;
  m.seq = M.seq;
  mpIn(m);
}
/** A place in the room as a person of my battle (-1: not in it), and back: for cursors, pings, chat and who's connected (js/net.js, js/coop.js, js/polish3.js). Elsewhere they're the same. */
function cgmPerson(place) { return CGP.G ? (cgmFighting() ? CGW.people.indexOf(place) : -1) : place; }
function cgmPlaces(L) { return CGP.G && Array.isArray(L) ? L.map((p) => CGW.people[p]).filter((s) => s >= 0) : L; }

/** Four times a second (cgmBeat): asking for a battle's game that nobody has any more, it's begun again. */
function cgmFightBeat() {
  if (!CGW.joinAt || !MPJ.on) return;
  const G = CGP.G, P = G.C && G.C.play[CGW.b];
  if (!P) { CGW.joinAt = 0; CGW.b = 0; mpStop(); return; } // (over meanwhile)
  const others = P.who.some((s) => s !== G.me && G.up[s] && !G.base.sides[s].away);
  if (performance.now() - CGW.joinAt > (others ? 45000 : 8000)) { CGW.joinAt = performance.now(); G.send({ k: 'again', b: CGW.b, e: CGW.e }); }
}

/* ------------------------------------------------------------------ its end, and out of it before */

/** The match in S is over (contBattleOver): how it came out goes to the room, and it's back to the globe. withdrew: alone in it, and given up. */
function cgmFightOver(withdrew) {
  const C = S.contingency, G = CGP.G, R = G && G.base && G.base.seed === C.run ? G.base : null, b = R && R.battles.find((x) => x.id === C.battle), me = C.sides[ME], alone = !MP.on;
  const out = b ? contOutcome(b, withdrew ? C.sides[0] : -1) : null, P = b && G.C.play[b.id];
  if (out && P && P.who.includes(G.me)) cgmResult(G, b.id, P.e, out);
  mpStop();
  CGW.b = 0;
  if (alone) { clearSave(); try { localStorage.removeItem(CGW_KEPT); } catch (e) { /* storage blocked */ } }
  cgmSaveBack();
  toMenu();
  if (!R) { openContingency(); CG.note = 'That battle was part of a shared campaign, and its room is closed: it doesn\'t count.'; cgSheet(CG.sheet); return; }
  cgmReturn(b ? b.at : -1, out ? `${contNameCap(b.at)}: ${out.winner === me ? `won, ${out.survivors[me]} warbot${out.survivors[me] === 1 ? '' : 's'} standing` : withdrew ? 'you withdrew' : 'lost'}.` : '');
}
/** Withdraw, with others in the battle: given up, for everyone to see, or (sharing an ally's base, or out of it) back to the globe while they go on. True: seen to. */
function cgmWithdraw() {
  const C = S.contingency;
  if (!C.mp || !MP.on) return false;
  if (cgmOnlyLooking()) { cgmFightLeave(); return true; }
  if (mpAINow(MP.me)) { toast('The computer is holding your base until you\'ve caught up. Withdraw again in a moment.', 'warn'); return true; } // (an order of mine wouldn't count: MP.order)
  act('contQuit', [], (ok) => { if (ok && S.winner < 0) cgmFightLeave(); else if (!ok) toast('You can\'t withdraw just now.', 'warn'); });
  return true;
}
/** Is this battle somebody else's to give up: I share an ally's base, or mine has fallen? */
function cgmOnlyLooking() { return MP.me >= S.contingency.sides.length || !!S.players[ME].out; }
/** Back to the globe while the others fight on (the board's Back to the battle returns). */
function cgmFightLeave() {
  const at = S.contingency.at;
  mpLeave();
  CGW.b = 0;
  toMenu();
  cgmReturn(at, 'The battle goes on without you.');
}
/** The pause menu's way out of a battle of mine alone: kept, and back to the globe. True: seen to. */
function cgmQuitPause() {
  if (!S || !S.contingency || !S.contingency.mp || !CGP.G || CGP.G.held || MP.on) return false;
  if (!UI.saveHold) saveGame();
  $('screen-pause').hidden = true;
  const at = S.contingency.at;
  CGW.b = 0;
  toMenu();
  cgmReturn(at, 'The battle waits for you.');
  return true;
}
/** The pause menu's buttons in a battle of a shared campaign (mpSyncPauseMenu). */
function cgmPauseMenu() {
  const on = !!(S && S.contingency && S.contingency.mp && CGP.G), w = $('p-withdraw');
  $('p-quit').hidden = on && MP.on;
  w.textContent = on && MP.on && cgmOnlyLooking() ? 'Back to the globe' : 'Withdraw';
  if (!on) return;
  $('p-surrender').hidden = true;
  if (!MP.on) $('p-quit').textContent = 'Back to the globe';
}

/** The globe again, as the campaign stands by now: at territory `at`, with a word on what happened. */
function cgmReturn(at, told) {
  const missed = CGW.missed;
  CGW.missed = false;
  openContingency('room');
  if (!CGP.G || CGP.G.held) return; // (it opens once the campaign is here again: 'joined')
  if (told) { CGP.told = told; CGP.toldAt = performance.now(); }
  cgmOpen1();
  if (at >= 0) { CG.sel = at; cgFace(at); }
  if (missed && CGP.G.C.stage === 'plan') cgSheet('report');
  cgSync();
}

try { cgmSaveBack(); } catch (e) { /* (a page that has no storage) */ } // (before the main menu looks for a game to continue)

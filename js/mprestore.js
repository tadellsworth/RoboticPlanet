'use strict';
/*
 * Terrafall — multiplayer restore points (the owner's, Dec 12 2026). Interface only: the vote and the rollback itself
 * are in js/lockstep.js (rq, rv, rx, roll; mpApplyRoll), so every device goes back at the same place in the relay's
 * stream, and the relay's open places are in relay/src/index.js.
 *  - The host's device keeps a restore point every game minute, the last MPR_LIMIT of them (in memory), as single
 *    player does. In the pause menu the host gets Restore point: pick one and Ask to go back. Every other person still
 *    playing gets a card (Agree / Refuse, open for LS.VOTE_S seconds); only if all agree does every device go back.
 *    The computer's colonies and anyone only watching don't vote.
 *  - The latest one is also kept on the host's device (MPR_KEY, localStorage: one save and a few lines about the game,
 *    the size of a single-player save), with the game's settings and who played which place. If the whole game drops,
 *    the main menu offers Resume multiplayer game from a restore point: a lobby with the same places (the others join by
 *    the code or Rejoin, and are seated in their own); Start, and the computer runs any place whose person isn't there
 *    yet until they join (the usual drop and hand-back). The offer stays until a newer multiplayer game on this device
 *    replaces it, or the host dismisses it. Multiplayer games never appear under Continue.
 */

const MPR_KEY = 'terrafall.mpResume.v1', MPR_GAME_KEY = 'terrafall.mpResume.v1.game', MPR_LIMIT = 5, MPR_EVERY = 60; // (the game itself apart, as a single-player save is kept: not escaped inside the rest)
const MPR = { points: [], next: MPR_EVERY, warned: false, card: '' };

/** The stored offer (the host's latest restore point and its game), or null. */
function mprRead() {
  try {
    const o = JSON.parse(localStorage.getItem(MPR_KEY));
    if (o) o.json = localStorage.getItem(MPR_GAME_KEY);
    if (o && o.v === 1 && typeof o.json === 'string' && o.json.length === o.len && typeof o.gid === 'string' && Array.isArray(o.players) && o.settings && Number.isInteger(o.me)) return o;
  } catch (e) { /* blocked or damaged */ }
  return null;
}
function mprForget() { try { localStorage.removeItem(MPR_KEY); localStorage.removeItem(MPR_GAME_KEY); } catch (e) { /* blocked */ } }

/** A fresh start of the points (a game begun, resumed, joined, or gone back): the next one at the next whole minute. */
function mprReset(keep) {
  if (!keep) MPR.points = [];
  MPR.next = S ? (Math.floor((S.time + 1e-6) / MPR_EVERY) + 1) * MPR_EVERY : MPR_EVERY;
}

/** The game in a few words, for the menu's offer: "Teams 2v2 on Crossroads". */
function mprWhat(st, humans) {
  const map = SHAPE_PRESETS[st.shape] ? SHAPE_PRESETS[st.shape].name : 'a random map';
  let mode;
  if (st.scen && typeof SCENARIOS !== 'undefined' && SCENARIOS[st.scen.id]) return `Co-op scenario ${SCENARIOS[st.scen.id].name}`;
  if (st.horde) mode = 'Horde co-op';
  else if (st.teams) mode = 'Teams 2v2';
  else if (st.mode === 'colony') mode = 'Co-op Colony';
  else if (st.coop && st.coop.length) mode = 'Co-op Versus';
  else mode = `${humans}-player Versus`;
  return `${mode} on ${map}`;
}

/**
 * (every whole-second turn: lockstep's onPoint) The host keeps a restore point each game minute: the game as it stands
 * at the start of this turn, so going back starts the lockstep cleanly on it.
 */
function mprPoint() {
  if (!MP.on || MPJ.on || !mpIsHost() || !S || S.winner >= 0 || S.time + 1e-6 < MPR.next) return;
  const time = S.time;
  MPR.next = (Math.floor((time + 1e-6) / MPR_EVERY) + 1) * MPR_EVERY;
  const json = serializeGame();
  MPR.points = [{ time, json, at: Date.now() }, ...MPR.points.filter((e) => e.time < time)].slice(0, MPR_LIMIT);
  mprStore(time, json);
}

/** The latest point, with what a resume needs, on this device (replacing any older game's). */
function mprStore(time, json) {
  const st = { ...((NET.startMsg && NET.startMsg.settings) || {}) };
  delete st.resume;
  if (typeof st.gid !== 'string') return; // (a game from a host without restore points)
  const places = (NET.startMsg && NET.startMsg.players.length) || S.players.length;
  const named = (k) => ((NET.startMsg && NET.startMsg.players[k]) || {}).name || (S.crew && S.crew[k] && S.crew[k].n) || (S.players[k] && S.players[k].name) || 'Player';
  const players = Array.from({ length: places }, (_, k) => (MP.humans.includes(k) ? { name: String(named(k)).slice(0, 16) } : null));
  const rec = { v: 1, gid: st.gid, code: NET.code, me: MP.me, settings: st, players, what: mprWhat(st, MP.humans.length), time, at: Date.now(), len: json.length };
  try {
    localStorage.removeItem(MPR_KEY); // (never a record with another game's save under it)
    localStorage.setItem(MPR_GAME_KEY, json);
    localStorage.setItem(MPR_KEY, JSON.stringify(rec));
    MPR.warned = false;
  } catch (e) {
    mprForget();
    if (!MPR.warned) { MPR.warned = true; toast('This browser couldn’t keep the multiplayer restore point: its storage is full.', 'warn'); }
  }
}

/* ------------------------------------------------------------------ the pause menu: Restore point (the host) */

function mprAgo(e) { const m = Math.max(0, Math.round((S.time - e.time) / 60)); return m < 1 ? 'just now' : `${m} min ago`; }

/** The host's Restore point item in the pause menu (shown in a multiplayer game to the host only). */
function mprSyncPause() {
  const group = $('p-mpr-group');
  if (!group) return;
  const show = MP.on && !MPJ.on && UI.inGame && !!S && S.winner < 0 && mpIsHost() && !S.contingency; // (none in a campaign's battle)
  group.hidden = !show;
  if (!show) return;
  const list = MPR.points.filter((e) => e.time <= S.time + 1e-6), row = $('p-mpr-row'), hint = $('p-mpr-hint');
  row.hidden = !list.length;
  if (!list.length) { hint.textContent = `None yet: one is kept every game minute (the next at ${fmtClock(MPR.next)}), the last ${MPR_LIMIT} on this device. Going back needs everyone to agree.`; return; }
  const sel = $('p-mpr'), was = sel.value;
  sel.replaceChildren(...list.map((e, i) => new Option(`${mprAgo(e)} · ${fmtClock(e.time)} in game`, i)));
  if (was && +was < list.length) sel.value = was;
  const who = mpLive().filter((q) => q !== MP.me && !mpSpectator(q));
  $('p-mpr-ask').disabled = !!MP.vote;
  hint.textContent = MP.vote ? 'Asking the others…'
    : who.length ? `Pick one and Ask: ${who.map(mpWho).join(', ')} ${who.length > 1 ? 'each get' : 'gets'} a card to agree or refuse (${LS.VOTE_S} s). Only if everyone agrees does the game go back, for everyone.`
      : 'Pick one and Ask: nobody else is playing just now, so the game goes back at once.';
  $('p-mpr-ask').onclick = () => {
    const e = list[+sel.value];
    if (!e) return;
    sfx('click');
    if (!mpRollAsk(e.json, e.time)) toast('You can’t ask to go back just now.', 'warn');
    mprSyncPause();
  };
}

/* ------------------------------------------------------------------ the vote card */

/** The lockstep's word on the vote (MP.onVote). */
function mprVote(kind, v, x) {
  if (kind === 'ask') { sfx('alert'); MPR.shownAt = performance.now(); }
  else if (kind === 'refused') toast(`${x.p === MP.me ? 'You' : mpWho(x.p)} refused to go back: the game carries on.`, 'warn');
  else if (kind === 'timeout') toast(`Not everyone answered within ${LS.VOTE_S} s: the game carries on.`, 'warn');
  else if (kind === 'cancel') toast('The host called off going back: the game carries on.', 'info');
  else if (kind === 'failed') toast('That restore point couldn’t be loaded: the game carries on.', 'warn');
  else if (kind === 'rolled') {
    if (UI.overShown) { UI.overShown = false; $('screen-over').hidden = true; netRemember(true); } // (it ended while they were asked: the game goes on)
    if (UI.spaceAct) setMode('normal'); // (a landing or a target being picked for a craft that may not be there any more)
    UI.sel = []; if (typeof refreshSelection === 'function') refreshSelection();
    $('screen-pause').hidden = true;
    bakeMap();
    closeSheet();
    updateHUD();
    MPR.points = MPR.points.filter((e) => e.time <= S.time + 1e-6);
    mprReset(true);
    toast(`Back to ${fmtClock(S.time)} in game: everyone agreed.`, 'good');
  }
  mprTick();
  if (!$('screen-pause').hidden) mprSyncPause();
}

/** Every frame: the card while a vote is open. */
function mprTick() {
  const el = $('mp-vote');
  if (!el) return;
  const v = MP.on && UI.inGame ? MP.vote : null;
  el.hidden = !v;
  if (!v) { MPR.card = ''; return; }
  const host = v.p === MP.me, voter = v.who.includes(MP.me), voted = v.yes.includes(MP.me) || v.mine;
  const left = Math.max(0, Math.ceil(LS.VOTE_S - (MP.clock - v.at)));
  const back = `go back ${v.ago < 1 ? 'less than a minute' : v.ago === 1 ? 'a minute' : `${v.ago} minutes`}, to ${fmtClock(v.time)} in game`;
  const text = v.ok ? 'Everyone agreed: going back…'
    : host ? `You asked to ${back}: ${v.yes.length} of ${v.who.length} agreed so far.`
      : `${mpWho(v.p)} (host) wants to ${back}.${voted && !mpSpectator(MP.me) ? ' You agreed: waiting for the others.' : voter && !voted ? '' : ' Waiting for the players.'}`;
  const key = text + '|' + left;
  if (key === MPR.card) return;
  MPR.card = key;
  $('mp-vote-text').textContent = text;
  $('mp-vote-clock').textContent = v.ok ? '' : `${left} s`;
  const ask = voter && !voted && !v.ok;
  $('mp-vote-yes').hidden = !ask; $('mp-vote-no').hidden = !ask;
  $('mp-vote-cancel').hidden = !(host && !v.ok);
}

/* ------------------------------------------------------------------ the main menu: Resume */

/** The main menu's offer (shown when this device holds a multiplayer restore point and isn't in a game). */
function mprSyncMenu() {
  const box = $('m-mpresume');
  if (!box) return;
  const rec = mprRead();
  box.hidden = !rec || MP.on || MPJ.on || UI.inGame || !relayUrl();
  if (box.hidden) return;
  $('m-mpresume-sum').textContent = `${rec.what}, minute ${Math.floor(rec.time / 60)}, saved ${checkpointAgo(Date.now() - rec.at)}`;
}

/** Resume: a lobby with the same places (the old room code if it's free; another if not). */
function mprResume() {
  const rec = mprRead();
  if (!rec) { mprSyncMenu(); return; }
  audioUnlock();
  UI.mpResume = rec;
  UI.mpTeamOf = null; UI.mpCoopOf = null;
  openMulti();
  const n = netName() || (rec.players[rec.me] || {}).name || 'Player';
  netSetName(n);
  $('mp-name').value = n;
  netConnect(/^[A-Z2-9]{5}$/.test(rec.code) ? rec.code : netRandomCode(), { create: true, name: n, place: rec.me, gid: rec.gid });
  if (NET.error !== 'norelay') mpMsg('Making a room for the game…', true);
}

/**
 * Who sits where in a resumed game's lobby: each place's person, by the place and game their device says it had, or
 * else by name; the host in its own. → { seats: place → lobby seat (-1 none), extra: lobby seats with no place }.
 */
function mprSeating(rec) {
  const at = rec.players.map(() => -1), extra = [];
  const on = NET.seats.filter((s) => s.on);
  at[rec.me] = NET.seat;
  const free = (k) => rec.players[k] && at[k] < 0;
  const rest = on.filter((s) => s.seat !== NET.seat);
  for (const s of rest) if (s.rid === rec.gid && Number.isInteger(s.place) && free(s.place)) at[s.place] = s.seat;
  for (const s of rest) {
    if (at.includes(s.seat)) continue;
    const k = rec.players.findIndex((P, q) => P && free(q) && P.name === s.name);
    if (k >= 0) at[k] = s.seat; else extra.push(s);
  }
  return { at, extra };
}

/** (renderLobby) A resumed game's lobby: the places as they were, who's back in each, and Start. */
function mprRenderLobby(host, st) {
  const rec = host ? UI.mpResume : null;
  $('mp-roomcode').textContent = NET.code;
  $('mp-settings').hidden = true;
  $('mp-start').hidden = !host;
  if (typeof scenLobbyRow === 'function') scenLobbyRow(false, null);
  mpRoleRow(false);
  $('mp-docnote').hidden = true;
  $('mp-players').classList.remove('teams');
  $('mp-count').textContent = '';
  mpPlanet(null, []);
  let html = '';
  if (rec) {
    const { at, extra } = mprSeating(rec);
    rec.players.forEach((P, k) => {
      const col = PLAYER_COLORS[k] || '#888';
      if (!P) { if (k < (rec.settings.cols || rec.settings.players || 4)) html += `<li class="ai"><span class="dot" style="background:${col}"></span><span class="nm">${CALLSIGNS[k] || 'Computer'}</span><small>computer</small></li>`; return; }
      const s = at[k] >= 0 ? NET.seats.find((x) => x.seat === at[k]) : null;
      html += `<li class="${s ? 'ready' : 'off'}"><span class="dot" style="background:${s ? col : '#555'}"></span><span class="nm">${esc(P.name)}</span><small>${k === rec.me ? 'host · you' : s ? `back${s.name !== P.name ? ` (as ${esc(s.name)})` : ''}` : 'not here yet: the computer runs this colony until they join'}</small></li>`;
    });
    for (const s of extra) html += `<li class="off"><span class="dot" style="background:#555"></span><span class="nm">${esc(s.name)}</span><small>not in this game: no place to take</small></li>`;
    const sum = `Resuming ${rec.what} from the restore point at ${fmtClock(rec.time)} in game`;
    const send = { resume: { gid: rec.gid, sum }, sum, places: rec.players.map((P, k) => (P ? { name: P.name, back: at[k] >= 0 } : null)) };
    if (JSON.stringify(st) !== JSON.stringify(netTame(send))) netLobbySend({ t: 'settings', settings: send });
    $('mp-sum').textContent = sum;
    const missing = rec.players.filter((P, k) => P && at[k] < 0).length;
    const old = !netCan('resume');
    $('mp-start').disabled = old && (missing > 0 || extra.length > 0);
    $('mp-start').textContent = 'Resume game';
    $('mp-lmsg').classList.remove('ok');
    $('mp-lmsg').textContent = old && (missing || extra.length) ? 'This multiplayer server can’t keep places open: wait until everyone is back in their place.'
      : missing ? `Give the others the room code ${NET.code} (or they tap Rejoin). Start now and the computer runs the empty places until their players join.` : 'Everyone’s back: start when you’re ready.';
  } else {
    (st.places || []).forEach((P) => { if (P) html += `<li class="${P.back ? 'ready' : 'off'}"><span class="dot" style="background:${P.back ? '#6fcf97' : '#555'}"></span><span class="nm">${esc(P.name)}</span><small>${P.back ? 'back' : 'not here yet'}</small></li>`; });
    $('mp-sum').textContent = st.sum || 'Resuming a game';
    $('mp-lmsg').textContent = 'Resuming the game from the host’s restore point: you go back into your own colony when the host starts.';
  }
  if (UI.mpLobbyHTML !== html) { $('mp-players').innerHTML = html; UI.mpLobbyHTML = html; }
  UI.mpCpuSlots = [];
  if (typeof renderPrefs === 'function') renderPrefs();
}

/** (the host) Start the resumed game: every place's person seated, the empty ones kept open on the relay. */
function mprHostStart() {
  const rec = UI.mpResume;
  if (!rec) return;
  const { at } = mprSeating(rec);
  const open = netCan('resume') ? rec.players.map((P, k) => (P && at[k] < 0 ? { place: k, name: P.name } : null)).filter(Boolean) : [];
  const humans = rec.players.map((P, k) => (P ? k : -1)).filter((k) => k >= 0);
  const settings = { ...rec.settings, resume: { gid: rec.gid, me: rec.me, humans, time: rec.time }, sum: `Resuming ${rec.what}` };
  netLobbySend({ t: 'start', settings, slots: at, open });
}

/**
 * (mpOnStart) A resumed game starts: the host loads its restore point and runs every other person's colony on the
 * computer until they're in; everyone else asks for the game, as a reloaded page does, and takes their colony back
 * once caught up. True: handled.
 */
function mprOnStart(m) {
  const s = m.settings, me = NET.me;
  if (!s || !s.resume || me < 0) return false;
  const rec = UI.mpResume, humans = (s.resume.humans || []).filter((k) => Number.isInteger(k));
  mprNewGame(s);
  MP.onSnap = mpSnapLoaded; MP.onEvent = mpEvent; MP.onOrder = coopOrder; MP.onPeer = coopPeer;
  coopReset();
  if (!(rec && rec.gid === s.resume.gid && me === s.resume.me)) {
    // (a guest: the game comes from the host, as for a reloaded page)
    UI.mpRejoining = false;
    openMulti();
    mpView('joining');
    $('mp-joinmsg').textContent = 'Getting the game from the host: you go back into your own colony once you’ve caught up…';
    mpJoin({ me, send: netSend, speed: 1 });
    return true;
  }
  const prev = S;
  try { deserializeGame(rec.json); } catch (e) {
    S = prev;
    netClose(); UI.mpResume = null;
    mpView('connect');
    mpMsg('That restore point couldn’t be loaded: it may be from another version of the game.');
    return true;
  }
  S.msgs = [];
  closeMulti();
  closePicker(false);
  mpStart({ me, humans, send: netSend });
  // Every other person's colony is the computer's until they're in and caught up (they ask for the game: 'want').
  for (const p of humans) if (p !== me) MP.ctl.set(p, [{ from: MP.t0, ai: true }]);
  mpSetAI(MP.turn);
  UI.mpResume = null;
  enterGame();
  updateHUD();
  placeMinimap();
  mprReset();
  MPR.points = [{ time: rec.time, json: rec.json, at: rec.at }]; // (the point it resumed from, to go back to again)
  const away = humans.filter((p) => p !== me && !(m.players[p]));
  postMsg(ME, `Resumed from the restore point at ${fmtClock(S.time)} in game. The others drop back into their own colonies as they join${away.length ? `; until then the computer runs them (${away.map(mpWho).join(', ')} not here yet)` : ''}.`, 0, 0, 'info');
  return true;
}

/** (mpOnStart, any other game) A newer multiplayer game replaces this device's offer. */
function mprNewGame(s) {
  const rec = mprRead(), same = !!(rec && s && s.gid === rec.gid);
  if (rec && !same) mprForget();
  MPR.points = same ? [{ time: rec.time, json: rec.json, at: rec.at }] : []; // (this same game, on a page loaded again: the latest point is still here)
  MPR.next = MPR_EVERY; // (the game itself isn't made yet: S is still the world behind the menu)
}

function initMpRestore() {
  MP.onPoint = mprPoint;
  MP.onVote = mprVote;
  const go = $('m-mpresume-go');
  if (go) go.onclick = () => { sfx('click'); mprResume(); };
  const x = $('m-mpresume-x');
  if (x) x.onclick = () => {
    sfx('click');
    if (!window.confirm('Forget this multiplayer restore point? The game can’t be resumed after that.')) return;
    mprForget(); mprSyncMenu();
  };
  $('mp-vote-yes').onclick = () => { sfx('click'); mpRollVote(true); mprTick(); };
  $('mp-vote-no').onclick = () => { sfx('click'); mpRollVote(false); mprTick(); };
  $('mp-vote-cancel').onclick = () => { sfx('click'); mpRollCancel('host'); };
  mprSyncMenu();
}

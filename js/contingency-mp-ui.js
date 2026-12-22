'use strict';
/*
 * Terrafall: a Contingency campaign with several people, its screens (the rules are js/contingency-mp.js, the relay
 * js/net.js). The room: a setup screen beside the globe, where everyone takes a callsign and the host picks the rest
 * (cgmRoom). In the campaign: the bar of names over the globe (#cg-people), the clock and Ready in the foot, and the
 * year's battles in a list (cgmBoard). Everything else is the globe as it is alone (js/contingency-ui.js), which asks
 * cgmOn, cgmMayPlan and cgmAct where several people make a difference.
 *
 * A callsign is the lobby's colour (the relay's prefs: 0 to 3, the callsigns' own order), so the relay knows nothing of
 * campaigns: a room is one when the host's settings carry `cg`.
 */

const CGP = {
  room: false, host: false,     // in a campaign's room (not started yet); am I its host?
  opt: { clock: 180, each: 'one', way: 'each', mate: -1 }, // the host's picks that a campaign alone hasn't got (the rest: CGN)
  G: null, timer: 0, slot: 0,   // the campaign under way (cgmDevice), its few-times-a-second tick, the slot it's kept in
  asked: -1, html: '', note: '', // the room: which seat has asked for a callsign, what's drawn, a word on the start button
  gaps: 0,                      // how many holes there have been in the relay's messages (NET.gaps)
  arm: 0, told: '', toldAt: 0, stage: '', linkAt: 0, // leaving asked once, the foot's passing word, the part of the year shown, since when we're cut off
};
const CGM_COACH = 'When your orders are in, press <b>Ready</b>. Nobody sees them until the last of you is ready: then everyone moves at once, and the year\'s <b>battles</b> are listed on the left.';
/** Was it pressed a moment ago (so this press means it)? */
function cgmArmed() { return !!CGP.arm && performance.now() - CGP.arm < 5000; }
const CGM_WAYS = {
  each: { name: 'Each for itself', line: 'Every vanguard on its own. One of you wins, or a rival does.' },
  pairs: { name: 'Two against two', line: 'Two teams of two. A team wins together: its Uplinks count as one.' },
  all: { name: 'Together', line: 'All of you on one side, against the computer\'s vanguards. Your Uplinks count as one.' },
};
const CGM_EACH = { one: ['One a year', 'Each person plays one battle a year at most; the rest are auto-resolved.'], all: ['Every battle', 'Every battle can be played. A long campaign for four.'] };
const CGM_MINE = CONT.saveKey + '.mine'; // (what I've done this year, in case the page reloads: { gid, y, acts })

/** Is the campaign on the screen one with several people, and here (not still being fetched)? */
function cgmOn() { return !!CGP.G && !CGP.G.held && !!CG.run && !!CG.run.mp; }
function cgmMayPlan() { return cgmOn() && cgmPlanning(CGP.G); }

/* ------------------------------------------------------------------ the room, before the start */

/** Host a campaign: open a room (from Campaigns, New campaign, or the Multiplayer screen). */
function cgmOpenRoom() {
  Object.assign(CGP, { room: true, host: true, asked: -1, html: '', note: '', arm: 0 });
  netConnect(netRandomCode(), { create: true, name: netName() || 'Player' });
  if (!CGP.room) return; // (refused at once)
  if (CG.on) { CG.run = null; cgSync(); cgSheet('room'); } else { closeMulti(); openContingency('room'); }
}
/** The host's settings, as they go round. */
function cgmSettings() {
  return { diff: CGN.diff, docs: CGN.docs.slice(), murmur: CGN.murmur, events: CGN.events, cap: CGN.cap, seed: CGN.seed, ...CGP.opt };
}
function cgmSendSettings() { if (CGP.host && NET.state === 'lobby') netLobbySend({ t: 'settings', settings: { cg: cgmSettings() } }); }
/** What the room is set to: the host's own picks, or what the host sent. */
function cgmSet1() { return CGP.host ? cgmSettings() : (NET.settings && NET.settings.cg) || {}; }

/** The relay's word on who's here (NET.onLobby). True: it was for a campaign. */
function cgmLobby() {
  if (CGP.G) { cgmSeen(); if (MP.on) mpPresence(); return true; }
  const cg = NET.settings && NET.settings.cg;
  if (NET.started || (!CGP.room && !cg)) return false;
  if (!CGP.room) Object.assign(CGP, { room: true, host: false, asked: -1, html: '', note: '' });
  if (NET.seat === NET.host && !CGP.host) { // (the host left: the room is ours now, set as it was)
    CGP.host = true;
    if (cg) { CGN.diff = DIFFICULTY[cg.diff] ? cg.diff : 'normal'; CGN.docs = Array.isArray(cg.docs) ? cg.docs.slice(0, 3) : CGN.docs; CGN.murmur = cg.murmur; CGN.events = !!cg.events; CGN.cap = !!cg.cap; CGN.seed = String(cg.seed || ''); for (const k in CGP.opt) if (cg[k] !== undefined) CGP.opt[k] = cg[k]; }
  } else if (NET.seat !== NET.host) CGP.host = false;
  if (CGP.host && !cg) cgmSendSettings();
  // my callsign: the one I had marked on New campaign if it's free, else the first that is
  const me = NET.seats.find((s) => s.seat === NET.seat);
  if (me && CGP.asked !== NET.seat && netCan('prefs') && !(Number.isInteger(me.color) && me.color >= 0 && me.color < 4)) {
    CGP.asked = NET.seat;
    const used = NET.seats.filter((s) => s !== me).map((s) => s.color), free = [CGN.cs, 0, 1, 2, 3].find((c) => !used.includes(c));
    netLobbySend({ t: 'prefs', color: free ?? 0 });
  }
  if (!CG.on) { closeMulti(); openContingency('room'); } else if (CG.sheet !== 'room') cgSheet('room'); else cgmRoomFresh();
  return true;
}
/** Each person's callsign: what they picked, first come in seat order; the others get what's left. Seat to callsign. */
function cgmPicks() {
  const on = NET.seats.filter((s) => s.on), out = new Map(), used = new Set();
  for (const s of on) if (Number.isInteger(s.color) && s.color >= 0 && s.color < 4 && !used.has(s.color)) { out.set(s.seat, s.color); used.add(s.color); }
  for (const s of on) if (!out.has(s.seat)) { const c = [0, 1, 2, 3].find((x) => !used.has(x)); out.set(s.seat, c); used.add(c); }
  return out;
}
/** Two against two: the host's pair, then the others (seats), or null unless four are here. */
function cgmPairs(set) {
  const on = NET.seats.filter((s) => s.on).map((s) => s.seat);
  if (set.way !== 'pairs' || on.length !== 4) return null;
  const rest = on.filter((s) => s !== NET.host), mate = rest.includes(set.mate) ? set.mate : rest[0];
  return [[NET.host, mate], rest.filter((s) => s !== mate)];
}
/** Why the campaign can't start yet, or ''. */
function cgmWhyNot(set) {
  const on = NET.seats.filter((s) => s.on), hostV = (NET.seats.find((s) => s.seat === NET.host) || {}).v, odd = on.filter((s) => s.v && hostV && s.v !== hostV);
  if (on.length < 2) return 'Share the code: it takes two to four people.';
  if (odd.length) return `${odd.map((s) => s.name).join(' and ')} ${odd.length > 1 ? 'have' : 'has'} another version of the game: reload the page on both sides.`;
  if (set.way === 'pairs' && on.length !== 4) return 'Two against two takes four people.';
  if (set.way === 'all' && on.length > 3) return 'Together takes a computer vanguard to beat: three people at most.';
  return '';
}

/** The room (a cgSheet): everyone's callsign, yours in full, how it's played, Start or Ready. */
function cgmRoom() {
  const G = CGP.G;
  if (G || !NET.seats.length) {
    CGP.html = '';
    return `<div class="cgs-deck cgs-new cgm-room cgm-wait" id="cgs-deck">${cgsHead('Leave', 'Contingency · two to four people', G ? 'Back into the campaign' : 'Campaign room')}<p class="cg-lede" role="status">${G ? 'Getting the campaign from the others. It comes as soon as one of them is connected.' : 'Opening a room…'}</p></div>`;
  }
  const set = cgmSet1(), picks = cgmPicks(), mine = picks.get(NET.seat) ?? 0, host = CGP.host, on = NET.seats.filter((s) => s.on), of = (c) => on.find((s) => picks.get(s.seat) === c), name = (s) => (s.seat === NET.seat ? 'You' : esc(s.name || 'Player'));
  CGN.cs = mine;
  let h = `<div class="cgs-deck cgs-new cgm-room" id="cgs-deck">${cgsHead('Leave', 'Contingency · two to four people', 'Campaign room').replace('</header>', `<div class="cgm-code"><span class="cg-lbl">Room code</span><b>${esc(NET.code)}</b><button type="button" class="btn small" data-x="m-share">Share</button></div></header>`)}`;
  h += '<section class="cgs-who"><div class="cgs-picks" role="radiogroup" aria-label="Your callsign">';
  CONT_CS_NAMES.forEach((c, k) => {
    const s = of(k), other = s && s.seat !== NET.seat, tag = !s ? 'Computer' : `${name(s)}${s.seat === NET.host ? ' · host' : netCan('prefs') ? s.ready ? ' · ready' : '' : ''}`;
    h += `<button type="button" ${cgsRadio(k === mine)} class="cgs-pick${k === mine ? ' on cg-focus' : ''}${other ? ' cgm-taken' : ''}" data-x="m-cs" data-k="${k}" style="--c:${CONT_CS_COLORS[k]}"${other ? ' disabled' : ''}>${cgsImg(k, true)}<b>${c}</b><small class="cgm-who${s && s.ready ? ' go' : ''}${s ? '' : ' no'}">${tag}</small></button>`;
  });
  h += `</div><div class="cgs-banner" id="cgs-banner">${cgsBanner(mine)}</div></section>`;
  const seg = (k, label, list, now, wide) => `<div class="cgm-row${wide ? ' wide' : ''}"><span class="cg-lbl" id="cgm-l-${k}">${label}</span><div class="seg" role="radiogroup" aria-labelledby="cgm-l-${k}">${list.map(([v, n]) => `<button type="button" ${cgsRadio(String(v) === String(now))} class="${String(v) === String(now) ? 'on' : ''}" data-x="m-set" data-o="${k}" data-k="${v}"${host ? '' : ' disabled'}>${n}</button>`).join('')}</div></div>`;
  const pairs = cgmPairs(set), who = (seat) => name(on.find((s) => s.seat === seat));
  h += '<section class="cgm-rules" aria-label="The campaign">';
  h += seg('way', 'Play', Object.keys(CGM_WAYS).map((k) => [k, CGM_WAYS[k].name]), set.way, true);
  h += `<p class="hint">${CGM_WAYS[set.way] ? CGM_WAYS[set.way].line : ''}${pairs ? ` <b>${pairs.map((p) => p.map(who).join(' and ')).join(' against ')}.</b>${host ? ' <button type="button" class="btn small ghost" data-x="m-mate">Swap teams</button>' : ''}` : ''}</p>`;
  h += `<label class="cgm-row"><span class="cg-lbl">Difficulty</span><select data-o="diff"${host ? '' : ' disabled'}>${DIFF_ORDER.filter((k) => !DIFFICULTY[k].boon).map((k) => `<option value="${k}"${set.diff === k ? ' selected' : ''}>${DIFFICULTY[k].label}</option>`).join('')}</select></label>`;
  h += seg('clock', 'Planning clock', CGM.clocks.map((s) => [s, s ? `${s / 60} min` : 'Off']), set.clock);
  h += `<label class="cgm-row"><span class="cg-lbl">Your name</span><input type="text" id="cgm-name" value="${esc(netName())}" maxlength="16" autocomplete="nickname" placeholder="Name"></label>`;
  h += seg('each', 'Battles to play, each person', Object.keys(CGM_EACH).map((k) => [k, CGM_EACH[k][0]]), set.each);
  h += `<p class="hint">${set.each && CGM_EACH[set.each] ? CGM_EACH[set.each][1] : ''}${host ? '' : ' The host sets the campaign up.'}</p></section>`;
  const me = on.find((s) => s.seat === NET.seat), ready = !!(me && me.ready), why = cgmWhyNot(set), wait = on.filter((s) => s.seat !== NET.host && !s.ready && netCan('prefs'));
  h += '<footer class="cgs-go">';
  if (host) h += `<button type="button" class="btn ghost cgs-advb" data-x="adv" id="cgs-advb" aria-expanded="false" aria-controls="cgs-adv"><span>Advanced</span><small id="cgs-advn">${cgsAdvNote()}</small></button>${cgmAdvanced(picks)}`;
  h += '<section class="cgs-adv cgs-dos" id="cgs-dos" role="group" aria-label="Sealed orders" hidden></section>';
  const small = CGP.note || (host ? why || (wait.length ? `Waiting for ${wait.map((s) => esc(s.name)).join(' and ')}` : 'Everyone is ready') : ready ? 'The host starts it' : 'Say when');
  h += `<button type="button" class="cg-start${host && why ? ' cgm-not' : ''}" data-x="${host ? 'm-start' : 'm-ready'}"${host && why ? ' aria-disabled="true"' : ''}${host ? '' : ` aria-pressed="${ready}"`}><span class="cgs-seal" id="cgs-seal">${cgsImg(mine)}</span><span class="cgs-startt"><small role="status">${small}</small><b>${host ? cgmArmed() ? 'Start anyway' : 'Start campaign' : ready ? 'Ready' : 'I\'m ready'}</b></span><span class="cgs-chev" aria-hidden="true"><i></i><i></i><i></i></span></button>`;
  return (CGP.html = `${h}</footer></div>`);
}
/** Advanced, in the room: the rivals' doctrines (the callsigns nobody took), the Murmur, events, the turn cap, the seed; and your name. */
function cgmAdvanced(picks) {
  const free = [0, 1, 2, 3].filter((c) => ![...picks.values()].includes(c));
  let h = '<section class="cgs-adv" id="cgs-adv" role="group" aria-label="Advanced" hidden><header><h3>Advanced</h3><button type="button" class="btn small" data-x="adv" id="cgs-advx">Done</button></header><div class="cgs-advg"><fieldset><legend class="cg-lbl">The computer\'s vanguards</legend>';
  free.forEach((c, k) => {
    h += `<label class="cg-row"><span class="cgs-dn" style="--c:${CONT_CS_COLORS[c]}"><img src="${cgsEmblem(c, true)}" alt=""><span>${CONT_CS_NAMES[c]}</span></span><select data-doc="${k}" aria-label="${CONT_CS_NAMES[c]}'s doctrine"><option value="random">Random</option>${CONT_DOCTRINES.map((d) => `<option value="${d}" ${CGN.docs[k] === d ? 'selected' : ''}>${docLabel(d)}</option>`).join('')}</select></label>`;
  });
  h += `<p class="hint">${free.length ? 'How each builds and fights. Random: dealt as the campaign starts.' : 'None: every vanguard has a person.'}</p></fieldset><fieldset><legend class="cg-lbl">The campaign</legend>`;
  h += `<div class="cg-row"><span>The Murmur</span><div class="seg" role="radiogroup" aria-label="The Murmur">${['off', 'normal', 'rampant'].map((m) => `<button type="button" ${cgsRadio(CGN.murmur === m)} class="${CGN.murmur === m ? 'on' : ''}" data-x="m-set" data-o="murmur" data-k="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div></div>`;
  h += `<label class="cg-row"><span>Events</span><input type="checkbox" id="cg-o-events" ${CGN.events ? 'checked' : ''}></label>`;
  h += `<label class="cg-row"><span>Turn cap <small>The campaign ends at T+31</small></span><input type="checkbox" id="cg-o-cap" ${CGN.cap ? 'checked' : ''}></label>`;
  h += `<label class="cg-row"><span>Seed <small>Blank: a new one</small></span><input type="text" inputmode="numeric" id="cg-o-seed" value="${esc(CGN.seed)}" maxlength="10" size="10"></label>`;
  return `${h}</fieldset></div></section>`;
}
/** The room drawn again as something in it changed, with what was open and in hand kept. */
function cgmRoomFresh() {
  const box = $('cg-sheet-box'), was = CGP.html, open = cgsDrawerOpen(), f = document.activeElement, key = f && box.contains(f) ? (f.id ? `#${f.id}` : f.dataset.x ? `[data-x="${f.dataset.x}"]${f.dataset.o ? `[data-o="${f.dataset.o}"]` : ''}${f.dataset.k !== undefined ? `[data-k="${f.dataset.k}"]` : ''}` : '') : '', cs = CGN.cs;
  if (open === 'cgs-adv' && CGP.host) cgReadNew();
  const typed = f && f.id === 'cgm-name' ? f.value : null, html = cgmRoom();
  if (html === was) return;
  box.innerHTML = html;
  cgWire(box);
  cgsWired($('cgs-deck'));
  if (typed !== null && $('cgm-name')) $('cgm-name').value = typed;
  if (cs !== CGN.cs) { cgsLook(); $('cgs-banner').classList.add('in'); }
  if (open && $(open)) cgsDrawer(true, open);
  const again = key && box.querySelector(key);
  if (again && !again.disabled) again.focus({ preventScroll: true });
}

/** A press in the room, on the board or on an ending with several people (cgSheetAct asks first). True: it was one of these. */
function cgmSheetAct(x, d) {
  if (x === 'cs' && CG.sheet === 'room') { const D = $('cgs-dos'); D.innerHTML = cgsDossier(+d.k); cgWire(D); D.querySelector('.cgs-mini.on').focus({ preventScroll: true }); return true; } // (another callsign's sealed orders: a look, not a pick)
  if (x === 'm-room') { if (!relayUrl()) { CG.note = MP_ERRORS.norelay; cgSheet(CG.sheet); return true; } cgReadNew(); cgmOpenRoom(); return true; }
  if (x === 'back' && CG.sheet === 'room') { cgmQuitRoom(); return true; }
  if (x === 'm-share') { cgmShare(); return true; }
  if (x === 'm-cs') { netLobbySend({ t: 'prefs', color: +d.k }); return true; }
  if (x === 'm-ready') { const me = NET.seats.find((s) => s.seat === NET.seat); netLobbySend({ t: 'prefs', ready: !(me && me.ready) }); return true; }
  if (x === 'm-set' || x === 'm-mate') {
    if (!CGP.host) return true;
    if ($('cg-o-events')) cgReadNew();
    if (x === 'm-mate') { const p = cgmPairs(cgmSettings()), on = NET.seats.filter((s) => s.on && s.seat !== NET.host).map((s) => s.seat); if (p) CGP.opt.mate = on[(on.indexOf(p[0][1]) + 1) % on.length]; }
    else if (d.o === 'diff' || d.o === 'murmur') CGN[d.o] = d.k;
    else CGP.opt[d.o] = d.o === 'clock' ? +d.k : d.k;
    CGP.note = ''; CGP.arm = 0;
    cgmSendSettings(); cgmRoomFresh();
    return true;
  }
  if (x === 'm-start') { cgmStart(); return true; }
  if (!cgmOn()) return false;
  if (x === 'close' && CG.sheet === 'board') { cgSheet(null); return true; }
  if (x === 'm-say') { cgmWord(CGP.G, +d.b, d.w); return true; } // (auto, play, go, join, no)
  if (x === 'm-back') { cgmFight(+d.b, true); return true; }
  if (x === 'm-card') { const s = $(`cgm-card-${d.b}`); if (s) cgmCard(CGP.G, +d.b, s.value); return true; }
  if (x === 'm-crew') { cgmCrew(CGP.G, +d.b); return true; }
  if (x === 'm-face') { CG.sel = +d.t; cgFace(+d.t); cgSync(); return true; }
  if (CG.sheet === 'over') cgmGo(true); // (New run, Campaigns, Main menu: as alone from here)
  return false;
}
/** Send the code: the phone's share sheet, or the clipboard. */
async function cgmShare() {
  const link = mpJoinLink(), text = `Join my Terrafall campaign: room code ${NET.code}`;
  let said = `The code is ${NET.code}`;
  try {
    if (navigator.share) { await navigator.share({ title: 'Terrafall', text, url: link }); return; }
    await navigator.clipboard.writeText(`${text}\n${link}`); said = 'Copied: the code and a link';
  } catch (e) { if (e && e.name === 'AbortError') return; }
  CGP.note = said; cgmRoomFresh();
  setTimeout(() => { if (CGP.note === said) { CGP.note = ''; if (CG.sheet === 'room' && CGP.room) cgmRoomFresh(); } }, 4000);
}
/** Out of the room before the start, to where we came from. */
function cgmQuitRoom() {
  if (CGP.G) { cgmGo(false); closeContingency(); return; }
  if (NET.state === 'lobby') netLobbySend({ t: 'leave' });
  netClose();
  Object.assign(CGP, { room: false, host: false, html: '', note: '' });
  CG.note = '';
  if (CG.on) cgSheet(contSlots().list.length ? 'slots' : 'new');
}
/** The connection was refused or is gone for good (NET.onError). True: it was a campaign's. */
function cgmError(why) {
  if (!CGP.room && !CGP.G) return false;
  const say = MP_ERRORS[why] || MP_ERRORS.bad;
  if (CGP.G) { // (the room closed behind us: the campaign is on this device)
    const kept = CGP.slot; cgmGo(why === 'none' || why === 'started'); CG.run = null;
    CG.note = `The room has closed.${kept ? ' The campaign is kept here.' : ''}`;
    if (CG.on) { cgSync(); cgSheet('slots'); }
    return true;
  }
  Object.assign(CGP, { room: false, host: false, html: '', note: '' });
  closeContingency(); openMulti(); mpMsg(say);
  return true;
}

/** The name typed in the room: everyone's told, and it's remembered. */
function cgmNamed(v) { const n = v.replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16); if (n && n !== netName()) { netSetName(n); if (NET.state === 'lobby') netLobbySend({ t: 'name', name: n }); } }

/* ------------------------------------------------------------------ the start */

/** (the host) Start: who's here takes the first sides in seat order, with the callsigns they picked. */
function cgmStart() {
  if (!CGP.host || NET.state !== 'lobby') return;
  if ($('cg-o-events')) cgReadNew();
  const set = cgmSettings(), on = NET.seats.filter((s) => s.on), wait = on.filter((s) => s.seat !== NET.host && !s.ready && netCan('prefs'));
  if (cgmWhyNot(set)) { sfx('deny'); return; }
  if (wait.length && !cgmArmed()) { CGP.arm = performance.now(); CGP.note = `${wait.map((s) => s.name).join(' and ')}: not ready yet`; cgmRoomFresh(); setTimeout(() => { if (CGP.room && CG.sheet === 'room') { CGP.arm = 0; CGP.note = ''; cgmRoomFresh(); } }, 5000); return; }
  const picks = cgmPicks(), pairs = cgmPairs(set);
  const team = (seat) => (set.way === 'all' ? { team: 1 } : pairs ? { team: pairs[0].includes(seat) ? 1 : 2 } : {});
  const cg = { ...set, seed: set.seed ? (+set.seed >>> 0) || 1 : (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1, people: on.map((s) => ({ cs: picks.get(s.seat), ...team(s.seat) })) };
  netLobbySend({ t: 'start', settings: { cg, gid: netRandomId() }, slots: on.map((s) => s.seat) });
}
/** The start, from the relay (mpLaunch): every device makes the same campaign, or (a reloaded page) asks the others for it. */
function cgmOnStart(m) {
  if (CGP.G) return; // (a reconnect brings the start again)
  const cg = m.settings.cg, me = NET.me, fresh = NET.fresh;
  if (me < 0 || !cg || !Array.isArray(cg.people)) return;
  UI.mpRejoining = false; UI.mpWasRejoin = false;
  const people = cg.people.map((P, k) => ({ cs: P.cs, team: P.team, name: (m.players[k] && m.players[k].name) || 'Player' }));
  const run = fresh ? null : contNewRun({ seed: cg.seed, people, difficulty: cg.diff, doctrines: cg.docs, murmur: cg.murmur, events: cg.events, turnCap: cg.cap });
  const before = !fresh && CG.on && CG.sheet === 'room' ? cgsBefore() : null, gid = String(m.settings.gid || '');
  Object.assign(CGP, { room: false, host: false, gaps: NET.gaps | 0, html: '', note: '', slot: 0, stage: '', arm: 0, told: '', linkAt: 0 });
  if (!CG.on) { closeMulti(); openContingency('room'); }
  CGP.G = cgmDevice({ me, gid, cfg: { clock: CGM.clocks.includes(cg.clock) ? cg.clock : 0, each: cg.each === 'all' ? 'all' : 'one' }, run, keep: fresh ? cgmKept(cg.seed) : null,
    send: (x) => netSend({ t: 'cg', ...x }), on: cgmEvent, now: () => netClock() / 1000 });
  clearInterval(CGP.timer); CGP.timer = setInterval(cgmBeat, 250);
  cgmSeen();
  if (fresh) { cgSheet('room'); return; }
  cgmOpen1();
  cgCoach(0);
  if (before) cgShow(before); // (the seal breaks, as it does alone)
}
/** The campaign on the screen, at its start or as it comes back: its slot, your home, what's to be done. */
function cgmOpen1() {
  const G = CGP.G, R = G.run;
  if (!contSlotOfSeed(R.seed) && contSlotNew()) contStore(G.base);
  CGP.slot = contSlotOfSeed(R.seed);
  CG.run = R; CG.peek = null; CG.group = 0; CG.pick = -1; CG.pickTo = -1; CG.sel = R.sides[G.me].home; CG.showReport = false; CGF.shown = ''; CGF.mark = {};
  CG.note = CGP.slot ? '' : contSlotsFull() ? `All ${CONT.slots} campaign slots are full, so this one isn't kept on this device.` : 'This campaign couldn\'t be kept on this device (storage full?).';
  cgFace(CG.sel);
  cgSheet(null);
  cgmAfter(true);
}
/** The copy of the campaign with this seed kept on this device, or null. */
function cgmKept(seed) { const id = contSlotOfSeed(seed), run = id ? contSlotRun(id) : null; return run && run.mp ? run : null; }
/** Keep it: the campaign as everyone has it, and apart from it what I've done this year. */
function cgmKeep() {
  const G = CGP.G;
  if (!G || G.held || G.C.stage === 'over') return;
  if (CGP.slot && contSlotUse(CGP.slot)) contStore(G.base);
  try { localStorage.setItem(CGM_MINE, JSON.stringify({ gid: G.gid, y: G.C.y, acts: G.mine })); } catch (e) { /* storage blocked */ }
}

/** The room says something happened (cgmDevice's on). */
function cgmEvent(what, x) {
  const G = CGP.G;
  if (!G) return;
  if (what === 'battle') { const P = G.C.play[x.b]; if (P && P.who.includes(G.me)) cgmFight(x.b); else if (CG.on) cgSync(); return; }
  if (!CG.on) { cgmMeanwhile(what, x); return; }
  if (what === 'talk') { cgmSync(); return; }
  if (what === 'reveal') { if (CG_DOCK[CG.sheet] || CG.sheet === 'offer') cgSheet(null); CG.group = 0; CG.pick = -1; sfx('whoosh'); cgSync(); return; }
  if (what === 'joined') {
    let kept = null;
    try { kept = JSON.parse(localStorage.getItem(CGM_MINE) || 'null'); } catch (e) { kept = null; }
    if (kept && kept.gid === G.gid && kept.y === G.C.y) cgmRedo(G, kept.acts);
    cgmOpen1();
    const at = cgmBusy(G.C, G.me);
    if (at && CGW.b !== at) cgmFight(at, true); // (a page reloaded in the middle of a battle)
    return;
  }
  if (what === 'step') {
    CG.run = G.run; CG.group = 0; CG.pick = -1; CG.pickTo = -1;
    if (x.year) CG.showReport = true;
    cgmAfter(x.year);
  }
}
/** ...while I'm in a battle, the globe put away: kept, and what's worth a word said over the match. */
function cgmMeanwhile(what, x) {
  const G = CGP.G;
  if (what !== 'step' && what !== 'joined') return;
  CG.run = G.run;
  if (what === 'step') {
    if (x.year) CGW.missed = true;
    const b = x.b && G.base.battles.find((y) => y.id === x.b);
    if (b && b.result && b.human && UI.inGame) toast(`${contNameCap(b.at)}: ${b.result.winner === CONT_MURMUR ? 'the Murmur holds the ground' : `${cgWho(G.base, b.result.winner)} won`}.`, 'info');
  }
  cgmKeep();
}
/** After each step of the year (cgAfter): kept, drawn, and what there's to see or do next opened. fresh: a new part of it. */
function cgmAfter(fresh) {
  const G = CGP.G, C = G.C;
  CG.run = G.run;
  cgmKeep(); cgMusic();
  const part = `${C.stage}:${CG.run.turn}:${CG.run.phase}`, now = fresh || part !== CGP.stage;
  CGP.stage = part;
  if (C.stage === 'over') { if (CG.sheet !== 'over') { if (CGP.slot) contSlotDelete(CGP.slot); netRemember(false); cgSheet('over'); } }
  else if (C.stage === 'battles') {
    if (now) { const b = cgmMyChoices(G)[0]; if (b) { CG.sel = b.at; cgFace(b.at); } if (CG.sheet !== 'board') cgSheet('board'); } // (turned to the first of mine)
  }
  else if (CG.showReport) { CG.showReport = false; cgSheet('report'); }
  else if (CG.sheet === 'board') cgSheet(null);
  else if (cgmPlanning(G) && !CG.sheet && cgOfferAt(CG.run) >= 0) cgSheet('offer');
  else if (cgmPlanning(G) && !CG.sheet && cgFileDue()) cgSheet('file');
  cgSync();
}

/* ------------------------------------------------------------------ while it's played: names, clock, Ready */

/** Who's connected, in the relay's word: by place. */
function cgmSeen() { const G = CGP.G; if (G && Array.isArray(NET.players)) cgmPresence(G, [0, 1, 2, 3].map((p) => { const s = NET.seats.find((x) => x.seat === NET.players[p]); return !!s && s.on; })); }
/** A message for the campaign (netIn). */
function cgmNetIn(m) { if (CGP.G && Array.isArray(NET.players)) {
  m.p = NET.players.indexOf(m.by);
  if (m.k === 'bm') { cgmWired(m); return; } // (a battle's own game: js/contingency-mp-play.js)
  if ((NET.gaps | 0) !== CGP.gaps) { CGP.gaps = NET.gaps | 0; cgmLostTrack(CGP.G); } // (the relay had to skip some: ask how things stand)
  cgmIn(CGP.G, m);
} }
/** Four times a second. */
function cgmBeat() { const G = CGP.G; if (!G) return; cgmTick(G); cgmFightBeat(); if (cgmOn() && CG.on) cgmClock(); }

/** The foot's Ready (cgEndTurn): said, or taken back. */
function cgmEnd() {
  const G = CGP.G;
  if (G.C.stage !== 'plan' || !cgmLive(G.base).includes(G.me)) return;
  sfx('click');
  const on = !cgmReadyNow(G);
  if (on) { CG.group = 0; CG.pick = -1; CG.pickTo = -1; CG.note = ''; if (CG.sheet) cgSheet(null); if (CG.coach >= 0 && !$('cg-coach').hidden) cgCoachDone(); }
  cgmReady(G, on);
  cgSync();
}
/** The clock, in the foot: "Year T+9 · 1:42 left to plan". */
function cgmClock() {
  const G = CGP.G, C = G.C, left = cgmLeft(G), n = left === null ? 0 : Math.max(0, Math.ceil(left)), t = left === null ? '' : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const what = C.stage === 'plan' ? (t ? `${t} left to plan` : 'plan') : C.stage === 'reveal' ? 'orders revealed' : C.stage === 'battles' ? (t && cgmMyChoices(G).length ? `${t} left to choose` : 'battles') : 'over';
  const el = $('cg-phase'), text = `Year T+${CG.run.turn} · ${what}`;
  if (el.textContent !== text) el.textContent = text;
  el.classList.toggle('cgm-late', !!t && n <= 20 && (cgmPlanning(G) || (C.stage === 'battles' && !!cgmMyChoices(G).length)));
  if (CGP.told && performance.now() - CGP.toldAt > 5000) { CGP.told = ''; cgSync(); }
  const cut = !netLinkOK(), was = CGP.linkAt; // (cut off for a few seconds: said in the foot, till we're back)
  CGP.linkAt = cut ? was || performance.now() : 0;
  if (!!was !== cut || (cut && !$('cg-orders').dataset.cut)) cgmCut();
}
/** Cut off from the others (cgmClock): the foot says so. */
function cgmCut() {
  const el = $('cg-orders'), cut = !!CGP.linkAt && performance.now() - CGP.linkAt > 3000;
  if (cut) { el.dataset.cut = '1'; el.innerHTML = '<span class="cg-led amber" aria-hidden="true"></span><span class="cg-olist" role="status">Connection lost. Trying again. Your orders are kept.</span>'; }
  else if (el.dataset.cut && !CGP.linkAt) { delete el.dataset.cut; cgSync(); }
}
/** The battles that wait for my word. */
function cgmMyChoices(G) {
  return cgmOpen(G.base).filter((b) => !G.C.play[b.id] && !cgmMyWord(G, b.id) && (cgmIn1(G.base, b).includes(G.me) ||
    (cgmMates(G, b)[G.me] !== undefined && !cgmSpent(G, G.me, b.id) && Object.values(G.C.word[b.id] || {}).includes('play')))); // (or an ally waits to hear whether I'll fight beside them)
}
/** The bar of names, Ready and the list of battles, as they stand (cgSync). */
function cgmSync() {
  const el = $('cg-people'), on = cgmOn();
  el.hidden = !on;
  if (!on) return;
  const G = CGP.G, R = G.base, C = G.C, plan = C.stage === 'plan', ready = cgmReadyNow(G), out = !R.sides[G.me].alive;
  const T = R.mp.teams, order = [0, 1, 2, 3].sort((a, b) => (b === G.me) - (a === G.me) || (contAllies(R, G.me).includes(b) - contAllies(R, G.me).includes(a)) || a - b);
  const html = order.map((s) => { const S = R.sides[s], w = cgmStatus(G, s), who = s === G.me ? 'You' : S.human ? esc(R.mp.names[s] || 'Player') : 'Computer', ally = s !== G.me && contAllies(R, G.me).includes(s); return `<li style="--k:${CONT_CS_COLORS[S.cs]}" class="${S.alive ? '' : 'out'}" title="${CONT_CS_NAMES[S.cs]}${ally ? T && contTeam(R, G.me).includes(s) ? ', your team' : ', your ally' : ''}"><i aria-hidden="true"></i><span><b>${who}${ally ? ' <em>ally</em>' : ''}<span class="vh">, ${CONT_CS_NAMES[S.cs]}</span></b><small class="${w.kind}">${w.text}</small></span></li>`; }).join('');
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  const b = $('cg-end'), mine = cgmMyChoices(G).length;
  b.disabled = !plan || out || C.stage === 'over';
  b.textContent = out ? 'Listening' : plan ? ready ? 'Not ready' : 'Ready' : C.stage === 'reveal' ? 'Revealing' : C.stage === 'battles' ? 'Waiting for battles' : 'Over';
  b.classList.toggle('primary', !(plan && ready));
  b.title = plan ? ready ? 'Take it back, to change your orders' : 'Your orders are in: the year turns when everyone is ready' : '';
  const n = cgmOpen(R).length;
  $('cg-battles').hidden = C.stage !== 'battles';
  $('cg-battles').textContent = n ? `Battles: ${n}` : 'Battles';
  $('cg-battles').classList.toggle('danger', !!mine); $('cg-battles').classList.toggle('ghost', !mine);
  if (CGP.told) $('cg-orders').innerHTML = `<span class="cg-led amber" aria-hidden="true"></span><span class="cg-olist" role="status">${esc(CGP.told)}</span>`;
  else if (plan && ready) $('cg-orders').innerHTML = `<span class="cg-led good" aria-hidden="true"></span><span class="cg-olist">Ready. Waiting for ${esc(cgmNames(cgmLive(R).filter((s) => s !== G.me && !C.ready.includes(s)))) || 'the others'}.</span>`;
  else if (out) $('cg-orders').innerHTML = '<span class="cg-led off" aria-hidden="true"></span><span class="cg-olist">Carrier dark. You hear the others play on.</span>';
  if (CG.sheet === 'board') cgmBoardFresh();
  cgmClock();
}
function cgmNames(L) { const n = L.map((s) => CGP.G.base.mp.names[s] || 'Player'); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0] || ''; }

/* ------------------------------------------------------------------ the year's battles */

function cgmBoardTap() { if (CG.sheet === 'board') cgSheet(null); else cgSheet('board'); }
/** The list of battles (a docked cgSheet): who fights whom where, what's chosen, and your choices. */
function cgmBoard() {
  const R = CG.run, list = R.battles.slice().sort((a, b) => (!!a.result - !!b.result) || (b.sides.includes(CGP.G.me) - a.sides.includes(CGP.G.me)) || a.id - b.id);
  let h = `<header class="cg-sh-head"><div><p class="cg-lbl">Year T+${R.turn}${R.phase === 'surges' ? ' · the Murmur surge' : ''}</p><h2>Battles</h2></div><button type="button" class="btn small" data-x="close">Close</button></header>`;
  if (!list.length) return `${h}<p class="cg-log">No battles this year.</p>`;
  if (CGP.G.cfg.each === 'one' && cgmOpen(R).length) h += `<p class="cgm-say">${cgmHad(R).includes(CGP.G.me) ? 'You\'ve had your battle this year: the rest are auto-resolved.' : 'You can play one battle a year. The rest are auto-resolved.'}</p>`;
  for (const b of list) h += cgmBattle(R, b);
  return h;
}
/** Redrawn as words come in; a card picked but not played yet stays picked. */
function cgmBoardFresh() {
  const box = $('cg-sheet-box'), top = box.scrollTop, html = cgmBoard(), picked = [...box.querySelectorAll('select')].map((s) => [s.id, s.value]), f = document.activeElement, key = f && box.contains(f) && f.dataset.x ? `[data-x="${f.dataset.x}"]${f.dataset.b ? `[data-b="${f.dataset.b}"]` : ''}` : '';
  if (box.dataset.h === html) return;
  box.dataset.h = html; box.innerHTML = html; cgWire(box); box.scrollTop = top;
  for (const [id, v] of picked) if ($(id)) { $(id).value = v; if (!$(id).value) $(id).selectedIndex = 0; }
  const again = key && box.querySelector(key); if (again) again.focus({ preventScroll: true });
}
/** Who side s is, on the board: a dot in its colour, and You, a name or the computer's doctrine. */
function cgmSide(R, s) {
  const c = s === CONT_MURMUR ? '#a070e0' : cgColor(s);
  return `<i style="--k:${c}" aria-hidden="true"></i><b title="${s === CONT_MURMUR ? '' : contSideName(R, s)}">${s === CONT_MURMUR ? 'the Murmur' : s === CGP.G.me ? 'You' : esc(cgWho(R, s))}</b>`;
}
function cgmBattle(R, b) {
  const G = CGP.G, C = G.C, me = G.me, here = cgmIn1(R, b), mine = here.includes(me), word = cgmMyWord(G, b.id), W = C.word[b.id] || {}, play = C.play[b.id], open = !b.result && !play;
  const nm = (L) => esc(cgmNames(L)), others = here.filter((s) => s !== me), wait = others.filter((s) => !W[s]), pct = Math.round(b.odds[b.sides.indexOf(me)] * 100), odds = `Your odds: ${pct}%.`;
  const att = b.sides.filter((s) => s !== b.defender && s !== CONT_MURMUR), def = b.sides.filter((s) => !att.includes(s));
  const line = b.kind === 'surge' ? `${cgmSide(R, CONT_MURMUR)} <em>surges against</em> ${b.sides.filter((s) => s !== CONT_MURMUR).map((s) => cgmSide(R, s)).join(' ')}`
    : def.length ? `${att.map((s) => cgmSide(R, s)).join(' <em>and</em> ')} <em>${att.length > 1 || att[0] === me ? 'attack' : 'attacks'}</em> ${def.map((s) => cgmSide(R, s)).join(' ')}`
      : `${att.map((s) => cgmSide(R, s)).join(' <em>and</em> ')} <em>land at once</em>`;
  const btn = (w, text, main) => `<button type="button" class="btn small ${main ? 'primary cg-focus' : 'ghost'}" data-x="m-say" data-w="${w}" data-b="${b.id}">${text}</button>`;
  const mates = open ? cgmMates(G, b) : {}, beside = mates[me] ?? -1, joining = open ? cgmJoining(G, b) : [], unsaid = open ? cgmUnsaid(G, b) : [];
  let state, cls = '', say = '', btns = '', choose = false;
  if (b.result) {
    const w = b.result.winner;
    state = b.result.played ? 'Played' : 'Auto-resolved';
    say = w === me ? `Won${b.result.scarred ? ', at a cost' : ''}.` : w === CONT_MURMUR ? 'The Murmur holds the ground.' : `${esc(cgWho(R, w))} won.`;
  } else if (play) {
    const inIt = play.who.includes(me), side = play.who.filter((s) => b.with && b.with[s] !== undefined);
    state = 'Under way'; cls = 'no';
    say = `${nm(play.who.filter((s) => s !== me)) || 'You'}${inIt && play.who.length > 1 ? ' and you' : ''} ${inIt || play.who.length > 1 ? 'are' : 'is'} in it now.${side.map((s) => ` ${s === me ? 'You fight' : `${nm([s])} fights`} beside ${b.with[s] === me ? 'you' : nm([b.with[s]])}.`).join('')}`;
    if (inIt && CGW.b !== b.id) btns = `<button type="button" class="btn small primary cg-focus" data-x="m-back" data-b="${b.id}">Back to the battle</button>`;
  } else if (mine && !word) {
    const no = cgmWhyNotPlay(G, b, me), first = others[0], can = cgmPlayable(G, b);
    choose = true; state = 'Your choice'; cls = 'no';
    say = odds;
    if (no && no.k === 'had') say += no.s === me ? '' : ` ${nm([no.s])} is in another battle this year, so this one is auto-resolved.`;
    else if (no) say += ` Your battle at ${esc(contName(R.battles.find((x) => x.id === no.b).at))} comes first: it's against a person.`;
    else if (others.length) say += others.some((s) => W[s] === 'play') ? ` ${nm(others.filter((s) => W[s] === 'play'))} wants to play it.` : ` It's auto-resolved only if ${others.length > 1 ? 'all of you' : 'you both'} say so.${W[first] === 'auto' ? ` ${nm([first])} has.` : ''}`;
    if (joining.length) say += ` ${nm(joining)} will fight beside you.`; else if (can && unsaid.length) say += ` ${nm(unsaid)} could fight beside you.`;
    btns = (no ? '' : btn('play', 'Play', true)) + btn('auto', 'Auto-resolve', !!no && no.k === 'had');
  } else if (mine) {
    state = 'Waiting'; cls = 'go';
    if (word === 'play') {
      say = wait.length ? `You'll play it. ${nm(wait)} has yet to answer.` : unsaid.length ? `You'll play it. ${nm(unsaid)} can still say whether to fight beside you.` : 'It begins as soon as everyone in it is free.';
      if (!wait.length && unsaid.length) btns = btn('go', `Start without ${nm(unsaid)}`, false);
    } else say = wait.length ? `You said auto-resolve. ${nm(wait)} has yet to choose. ${odds}` : odds;
  } else if (beside >= 0 && cgmPlayable(G, b)) {
    const m = CONT_FX && Math.round(CONT.besideBots * Math.max(0, ...contHelpers(R, b, beside).filter((g) => g.side === me).map((g) => contWarbots(R, g))));
    if (word === 'join') { state = 'You\'re in'; cls = 'go'; say = `You'll share ${nm([beside])}'s base, if ${nm([beside])} plays it.`; btns = btn('no', 'Stay out', false); }
    else if (cgmSpent(G, me, b.id)) { state = 'Choosing'; say = `${nm(here)} ${here.length > 1 ? 'choose' : 'chooses'}.`; }
    else {
      choose = !word && here.some((s) => W[s] === 'play'); state = word === 'no' ? 'Staying out' : 'Your ally'; cls = choose ? 'no' : '';
      say = `Your Command Group is next door. Share ${nm([beside])}'s base and bring ${m} warbots${G.cfg.each === 'one' ? ': it counts as your battle this year' : ''}.`;
      btns = btn('join', `Fight beside ${nm([beside])}`, choose) + (word === 'no' ? '' : btn('no', 'Stay out', false));
    }
  } else { state = 'Choosing'; say = wait.length ? `${nm(wait)} ${wait.length > 1 ? 'choose' : 'chooses'}.` : 'About to begin.'; }
  let h = `<article class="cgm-b${choose ? ' me' : ''}${b.result ? ' done' : ''}"><header><button type="button" class="cgm-at" data-x="m-face" data-t="${b.at}">${esc(contNameCap(b.at))}</button><small class="${cls}">${state}</small></header><p class="cgm-v">${line}</p>`;
  if ((mine || beside >= 0) && !b.result) h += `<ul class="cgm-kit">${b.sides.map((s) => `<li>${cgmSide(R, s)} <span>${esc(cgKit(R, b, s))}</span></li>`).join('')}</ul>`;
  h += `<p class="cgm-say">${say}</p>`;
  if (mine && open && !word) {
    const hand = R.sides[me].cards.filter((k) => CONT_CARDS[k].battle);
    if (hand.length && !b.cards[me]) h += `<div class="cg-buyrow"><span class="cg-lbl">Card</span><select id="cgm-card-${b.id}" aria-label="A card for this battle">${hand.map((k) => `<option value="${k}">${CONT_CARDS[k].name}</option>`).join('')}</select><button type="button" class="btn small ghost" data-x="m-card" data-b="${b.id}">Play this card</button></div>`;
    h += cgCrewRow(R, b).replace('data-x="crew"', `data-x="m-crew" data-b="${b.id}"`);
  }
  return `${h}${btns ? `<div class="cgm-btns">${btns}</div>` : ''}</article>`;
}

/* ------------------------------------------------------------------ leaving */

/** Menu or Campaigns pressed in the campaign: the first press asks. True: gone. */
function cgmLeave() {
  if (CGP.G.C.stage !== 'over' && !cgmArmed()) {
    CGP.arm = performance.now(); CGP.toldAt = CGP.arm;
    CGP.told = 'Leave the room? The computer holds your ground until you\'re back. Press again to leave.';
    cgSync();
    return false;
  }
  cgmGo(false);
  return true;
}
/** Out of the room (for good: it can't be rejoined, as it's over). */
function cgmGo(good) {
  const G = CGP.G;
  if (!G) return;
  if (!G.held) { cgmKeep(); cgmBye(G); }
  clearInterval(CGP.timer);
  if (MPJ.on) mpStop();
  CGW.b = 0; cgmSaveBack();
  Object.assign(CGP, { G: null, timer: 0, arm: 0, told: '', stage: '' });
  $('cg-people').hidden = true; $('cg-phase').classList.remove('cgm-late');
  for (const id of ['cg-end', 'cg-battles']) { $(id).classList.toggle('primary', id === 'cg-end'); $(id).classList.toggle('danger', id !== 'cg-end'); $(id).classList.remove('ghost'); $(id).title = ''; }
  if (good) netRemember(false);
  setTimeout(() => { if (!CGP.G && !CGP.room) netClose(); syncRejoin(); }, 300); // (a moment for the word to get out)
  syncRejoin();
}

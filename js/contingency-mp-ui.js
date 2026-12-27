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
 *
 * Every device keeps the campaign after every step, so anyone who was in it can bring it back another day (cgmResume,
 * from Campaigns): a room again, `cg.resume` saying what campaign it is, where everyone gets the vanguard they had
 * (their device says so with a colour of 4 to 7: "this one is mine"), someone new can take one nobody has come for,
 * and the relay keeps the places of those who aren't here open (its `open`, as for a restored match): they join by the
 * code whenever they come.
 */

const CGP = {
  room: false, host: false,     // in a campaign's room (not started yet); am I its host?
  opt: { clock: 180, each: 'one', way: 'each', len: 'full', mate: -1 }, // the host's picks that a campaign alone hasn't got (the rest: CGN)
  back: null, trying: 0, tried: null, to: '', // a campaign being brought back (cgmBackOf), the old room tried first, copies tried on a started room (cgmLate), where Leave goes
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
const CGM_LENS = { full: ['31 turns', ''], short: ['11 turns', 'Three years a turn. '] }; // (CONT_PACE)
const CGM_EACH = { one: ['One a turn', 'One battle each a turn; the rest are auto-resolved.'], all: ['Every battle', 'Every battle can be played: longer turns.'] };
const CGM_MINE = CONT.saveKey + '.mine'; // (what I've done this year, in case the page reloads: { gid, y, acts })

/** Is the campaign on the screen one with several people, and here (not still being fetched)? */
function cgmOn() { return !!CGP.G && !CGP.G.held && !!CG.run && !!CG.run.mp; }
function cgmMayPlan() { return cgmOn() && cgmPlanning(CGP.G); }

/* ------------------------------------------------------------------ the room, before the start */

/** Host a campaign: open a room (from Campaigns, New campaign, or the Multiplayer screen). */
function cgmOpenRoom(back) {
  Object.assign(CGP, { room: true, host: true, back: back || null, trying: 0, asked: -1, html: '', note: '', arm: 0 });
  netConnect(netRandomCode(), { create: true, name: netName() || 'Player' });
  if (!CGP.room) return; // (refused at once)
  if (CG.on) { CG.run = null; cgSync(); cgSheet('room'); } else { closeMulti(); openContingency('room'); }
}
/** The campaign with this id kept on this device, the furthest on (its slot; 0: none). */
function cgmSlot(gid) {
  let best = 0, n = -1;
  for (const x of contSlots().list) if (gid && x.gid === gid) { const r = contSlotRun(x.id), k = r && r.mp ? r.mp.n | 0 : -1; if (k > n) { n = k; best = x.id; } }
  return best;
}
/** What a room being brought back says of its campaign: its id, the year, how it's played, who had each vanguard (who: null, the computer's; was: someone gave it up). ai: those the host gives to the computer. */
function cgmBackOf(run) {
  const T = run.mp.teams, P = contPeople(run);
  return { gid: run.mp.gid, turn: run.turn, short: !!run.opts.short, diff: run.opts.difficulty, way: !T ? 'each' : new Set(cgmPlaces1(run).map((s) => T[s])).size > 1 ? 'pairs' : 'all', ai: [],
    sides: run.sides.map((S, s) => ({ cs: S.cs, who: P.includes(s) ? String(run.mp.names[s] || 'Player') : null, was: (run.mp.was || []).includes(s), doc: S.doctrine || '', dead: !S.alive })) };
}
/** Bring back a campaign with others (Campaigns, Continue): into its room if that's still open, or a new one. */
function cgmResume(id) {
  const run = contSlotRun(id), R = netRejoinInfo();
  if (!run || !run.mp || !run.mp.gid) { CG.note = 'That campaign couldn\'t be read.'; cgSheet('slots'); return; }
  if (!relayUrl()) { CG.note = MP_ERRORS.norelay; cgSheet('slots'); return; }
  const back = cgmBackOf(run);
  Object.assign(CGP.opt, { clock: run.mp.cfg ? run.mp.cfg.clock : 180, each: run.mp.cfg ? run.mp.cfg.each : 'one' });
  if (!R || R.gid !== run.mp.gid) { cgmOpenRoom(back); return; }
  Object.assign(CGP, { room: true, host: false, back, trying: 1, asked: -1, html: '', note: '', arm: 0 });
  netConnect(R.code, { id: R.id, fresh: true, name: netName() || 'Player', place: R.place, gid: R.gid });
  if (CGP.room) { CG.run = null; cgSync(); cgSheet('room'); }
}
/** A room that has started won't have us: it may be a campaign this device was in, brought back without us so far. Its places are open to us: one copy after another says so. True: trying. */
function cgmLate(why) {
  if (why !== 'started' || CGP.G) return false;
  if (!CGP.tried || CGP.tried.code !== NET.code) CGP.tried = { code: NET.code, L: contSlots().list.filter((x) => x.gid).sort((a, b) => (b.at || 0) - (a.at || 0)).map((x) => x.id) };
  for (let id = CGP.tried.L.shift(); id; id = CGP.tried.L.shift()) {
    const run = contSlotRun(id);
    if (run && run.mp && run.mp.gid) { netConnect(NET.code, { name: netName() || 'Player', place: contMe(run), gid: run.mp.gid }); return true; }
  }
  return false;
}
/** The host's settings, as they go round. */
function cgmSettings() {
  if (CGP.back) return { clock: CGP.opt.clock, each: CGP.opt.each, resume: CGP.back };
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
    if (cg && cg.resume) { CGP.back = cg.resume; CGP.opt.clock = cg.clock; CGP.opt.each = cg.each; }
    else if (cg) { CGN.diff = DIFFICULTY[cg.diff] ? cg.diff : 'normal'; CGN.docs = Array.isArray(cg.docs) ? cg.docs.slice(0, 3) : CGN.docs; CGN.murmur = cg.murmur; CGN.events = !!cg.events; CGN.cap = !!cg.cap; CGN.seed = String(cg.seed || ''); for (const k in CGP.opt) if (cg[k] !== undefined) CGP.opt[k] = cg[k]; }
  } else if (NET.seat !== NET.host) CGP.host = false;
  if (CGP.host && !cg) cgmSendSettings();
  const back = cgmSet1().resume;
  if (back && cg && cg.off && !cgmPicks().has(NET.seat)) { cgmQuitRoom(); CG.note = 'That campaign has gone on without you: every vanguard in it was taken.'; if (CG.on) cgSheet(CG.sheet); return true; }
  // my callsign: the one I had marked on New campaign if it's free, else the first that is
  const me = NET.seats.find((s) => s.seat === NET.seat);
  if (me && back && CGP.asked !== NET.seat && netCan('prefs')) { // (a campaign brought back: the vanguard I had in it, or the one under my name, or one nobody has come for)
    CGP.asked = NET.seat;
    const id = cgmSlot(back.gid), k = id ? contMe(contSlotRun(id)) : -1, may = back.sides.filter((x) => cgmMayTake(x)), left = may.filter((x) => ![...cgmPicks()].some(([seat, c]) => seat !== NET.seat && c === x.cs));
    const own = k >= 0 && cgmMayTake(back.sides[k]) ? back.sides[k] : null, x = own || left.find((y) => y.who === me.name) || left[0];
    if (x) netLobbySend({ t: 'prefs', color: x.cs + (own ? 4 : 0) });
  } else if (me && !back && CGP.asked !== NET.seat && netCan('prefs') && !(Number.isInteger(me.color) && me.color >= 0 && me.color < 4)) {
    CGP.asked = NET.seat;
    const used = NET.seats.filter((s) => s !== me).map((s) => s.color), free = [CGN.cs, 0, 1, 2, 3].find((c) => !used.includes(c));
    netLobbySend({ t: 'prefs', color: free ?? 0 });
  }
  if (!CG.on) { closeMulti(); openContingency('room'); } else if (CG.sheet !== 'room') cgSheet('room'); else cgmRoomFresh();
  return true;
}
/** Each person's callsign: what they picked, first come in seat order; the others get what's left. Seat to callsign. */
function cgmPicks() {
  const on = NET.seats.filter((s) => s.on), out = new Map(), used = new Set(), back = cgmSet1().resume;
  if (back) { // (whoever had a vanguard before anyone who'd like it; someone there's none for has none)
    const may = back.sides.filter((x) => cgmMayTake(x)).map((x) => x.cs), give = (s, c) => { if (!out.has(s.seat) && may.includes(c) && !used.has(c)) { out.set(s.seat, c); used.add(c); } };
    for (const s of on) give(s, s.color - 4);
    for (const s of on) give(s, s.color > 3 ? s.color - 4 : s.color);
    for (const s of on) if (!out.has(s.seat)) give(s, may.find((c) => !used.has(c)));
    return out;
  }
  for (const s of on) if (Number.isInteger(s.color) && s.color >= 0 && s.color < 4 && !used.has(s.color)) { out.set(s.seat, s.color); used.add(s.color); }
  for (const s of on) if (!out.has(s.seat)) { const c = [0, 1, 2, 3].find((x) => !used.has(x)); out.set(s.seat, c); used.add(c); }
  return out;
}
/** Can a person take this vanguard of a campaign brought back: is it one's, or was it? */
function cgmMayTake(x) { return !!x && (x.who !== null || x.was); }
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
  if (set.resume) {
    const P = set.resume.sides.filter((x) => x.who !== null).length, picks = cgmPicks();
    if (!picks.has(NET.host)) return 'The host has no vanguard in this campaign.';
    if (picks.size < Math.min(2, P)) return 'Share the code: it takes two of you to go on.';
  } else if (on.length < 2) return 'Share the code: it takes two to four people.';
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
  const set = cgmSet1(), back = set.resume, picks = cgmPicks(), none = !picks.has(NET.seat), mine = picks.get(NET.seat) ?? 0, host = CGP.host, side = (c) => back && back.sides.find((x) => x.cs === c), on = NET.seats.filter((s) => s.on), of = (c) => on.find((s) => picks.get(s.seat) === c), name = (s) => (s.seat === NET.seat ? 'You' : esc(s.name || 'Player'));
  CGN.cs = mine;
  let h = `<div class="cgs-deck cgs-new cgm-room" id="cgs-deck">${cgsHead('Leave', 'Contingency · two to four people', 'Campaign room').replace('</header>', `<div class="cgm-code"><span class="cg-lbl">Room code</span><b>${esc(NET.code)}</b><button type="button" class="btn small" data-x="m-share">Share</button>${netCan('chat') ? '<button type="button" class="btn small cgm-chat" data-x="m-chat">Chat</button>' : ''}</div></header>`)}`;
  h += '<section class="cgs-who"><div class="cgs-picks" role="radiogroup" aria-label="Your callsign">';
  CONT_CS_NAMES.forEach((c, k) => {
    const s = of(k), other = s && s.seat !== NET.seat, x = side(k), lost = back && !s && x.who !== null && !back.ai.includes(back.sides.indexOf(x)), tag = !s ? (lost ? `${esc(x.who)}: not here` : back && cgmMayTake(x) ? 'Anyone\'s' : 'Computer') : `${name(s)}${s.seat === NET.host ? ' · host' : netCan('prefs') ? s.ready ? ' · ready' : '' : ''}`;
    h += `<button type="button" ${cgsRadio(k === mine && !none)} class="cgs-pick${k === mine && !none ? ' on cg-focus' : ''}${other ? ' cgm-taken' : ''}" data-x="m-cs" data-k="${k}" style="--c:${CONT_CS_COLORS[k]}"${other || (back && !cgmMayTake(x)) ? ' disabled' : ''}>${cgsImg(k, true)}<b>${c}</b><small class="cgm-who${s && s.ready ? ' go' : ''}${s ? '' : ' no'}">${tag}</small></button>`;
  });
  h += `</div><div class="cgs-banner" id="cgs-banner">${cgsBanner(mine)}</div></section>`;
  const seg = (k, label, list, now, wide) => `<div class="cgm-row${wide ? ' wide' : ''}"><span class="cg-lbl" id="cgm-l-${k}">${label}</span><div class="seg" role="radiogroup" aria-labelledby="cgm-l-${k}">${list.map(([v, n]) => `<button type="button" ${cgsRadio(String(v) === String(now))} class="${String(v) === String(now) ? 'on' : ''}" data-x="m-set" data-o="${k}" data-k="${v}"${host ? '' : ' disabled'}>${n}</button>`).join('')}</div></div>`;
  const pairs = cgmPairs(set), who = (seat) => name(on.find((s) => s.seat === seat));
  h += '<section class="cgm-rules" aria-label="The campaign">';
  if (back) h += cgmBackRows(back, picks, on, name, host);
  else {
  h += seg('way', 'Play', Object.keys(CGM_WAYS).map((k) => [k, CGM_WAYS[k].name]), set.way, true);
  h += pairs ? `<p class="hint cgm-pairs"><span><b>${pairs.map((p) => p.map(who).join(' and ')).join(' against ')}.</b> A team wins together.</span>${host ? '<button type="button" class="btn small ghost" data-x="m-mate">Swap teams</button>' : ''}</p>` : `<p class="hint">${CGM_WAYS[set.way] ? CGM_WAYS[set.way].line : ''}</p>`;
  h += `<label class="cgm-row"><span class="cg-lbl">Difficulty</span><select data-o="diff"${host ? '' : ' disabled'}>${DIFF_ORDER.filter((k) => !DIFFICULTY[k].boon).map((k) => `<option value="${k}"${set.diff === k ? ' selected' : ''}>${DIFFICULTY[k].label}</option>`).join('')}</select></label>`;
  h += seg('len', 'Length', Object.keys(CGM_LENS).map((k) => [k, CGM_LENS[k][0]]), set.len);
  }
  h += seg('clock', 'Planning clock', CGM.clocks.map((s) => [s, s ? `${s / 60} min` : 'Off']), set.clock);
  h += seg('each', 'Battles to play, each person', Object.keys(CGM_EACH).map((k) => [k, CGM_EACH[k][0]]), set.each);
  h += `<label class="cgm-row"><span class="cg-lbl">Your name</span><input type="text" id="cgm-name" value="${esc(netName())}" maxlength="16" autocomplete="nickname" placeholder="Name"></label>`;
  h += `<p class="hint cgm-says">${!back && CGM_LENS[set.len] ? CGM_LENS[set.len][1] : ''}${set.each && CGM_EACH[set.each] ? CGM_EACH[set.each][1] : ''}${host ? '' : ' The host sets this up.'}${contSlotsFull() && !(back && cgmSlot(back.gid)) ? ` <b>All ${CONT.slots} of your campaign slots are full, so this one won't be kept here.</b>` : ''}</p></section>`;
  const me = on.find((s) => s.seat === NET.seat), ready = !!(me && me.ready), why = cgmWhyNot(set), wait = on.filter((s) => s.seat !== NET.host && !s.ready && netCan('prefs'));
  h += '<footer class="cgs-go">';
  if (host && back) h += '<button type="button" class="btn ghost cgs-advb" data-x="m-other"><span>Join instead</span><small>Someone has opened it already</small></button>';
  else if (host) h += `<button type="button" class="btn ghost cgs-advb" data-x="adv" id="cgs-advb" aria-expanded="false" aria-controls="cgs-adv"><span>Advanced</span><small id="cgs-advn">${cgsAdvNote()}</small></button>${cgmAdvanced(picks)}`;
  h += '<section class="cgs-adv cgs-dos" id="cgs-dos" role="group" aria-label="Sealed orders" hidden></section>';
  const small = CGP.note || (none ? 'Every vanguard is taken' : '') || (host ? why || (wait.length ? `Waiting for ${wait.map((s) => esc(s.name)).join(' and ')}` : 'Everyone is ready') : ready ? 'The host starts it' : 'Press when ready');
  h += `<button type="button" class="cg-start${host && why ? ' cgm-not' : ''}" data-x="${host ? 'm-start' : 'm-ready'}"${host && why ? ' aria-disabled="true"' : ''}${host ? '' : ` aria-pressed="${ready}"`}><span class="cgs-seal" id="cgs-seal">${cgsImg(mine)}</span><span class="cgs-startt"><small role="status">${small}</small><b>${host ? cgmArmed() ? 'Start anyway' : back ? 'Carry on' : 'Start campaign' : ready ? 'Ready' : 'I\'m ready'}</b></span><span class="cgs-chev" aria-hidden="true"><i></i><i></i><i></i></span></button>`;
  return (CGP.html = `${h}</footer></div>`);
}
/** A campaign brought back, in the room: the year, how it's played, and who's still missing (the host can give a vanguard to the computer for good). */
function cgmBackRows(back, picks, on, name, host) {
  const at = (c) => on.find((s) => picks.get(s.seat) === c);
  let h = `<p class="cgm-year"><b>Year T+${back.turn | 0}</b> <span>${esc(CGM_WAYS[back.way] ? CGM_WAYS[back.way].name : '')} · ${CGM_LENS[back.short ? 'short' : 'full'][0]} · ${DIFFICULTY[back.diff] ? DIFFICULTY[back.diff].label : ''}</span></p><ul class="cgm-back">`;
  back.sides.forEach((x, k) => {
    if (!cgmMayTake(x)) return;
    const s = at(x.cs), ai = back.ai.includes(k), n = esc(x.who || '');
    const say = x.dead ? `${s ? name(s) : n} <em>out of the campaign</em>` : s ? `${name(s)}${x.who !== null && s.name !== x.who && s.color < 4 ? ` <em>in ${n}'s place</em>` : ''}` : x.who === null ? 'The computer plays it <em>until someone takes it</em>' : ai ? `The computer plays it from now on <em>${n} gives it up</em>` : `${n} isn't here <em>the computer plays for them until they join with the code</em>`;
    h += `<li style="--c:${CONT_CS_COLORS[x.cs]}"><b>${CONT_CS_NAMES[x.cs]}</b><span>${say}</span>${host && !s && x.who !== null && !x.dead ? `<button type="button" class="btn small ghost" data-x="m-hold" data-k="${k}">${ai ? `Keep it for ${n}` : 'Give it to the computer'}</button>` : ''}</li>`;
  });
  return `${h}</ul>`;
}
/** Advanced, in the room: the rivals' doctrines (the callsigns nobody took), the Murmur, events, the turn cap, the seed; and your name. */
function cgmAdvanced(picks) {
  const free = [0, 1, 2, 3].filter((c) => ![...picks.values()].includes(c));
  let h = '<section class="cgs-adv" id="cgs-adv" role="group" aria-label="Advanced" hidden><header><h3>Advanced</h3><button type="button" class="btn small" data-x="adv" id="cgs-advx">Done</button></header><div class="cgs-advg"><fieldset><legend class="cg-lbl">The computer\'s vanguards</legend>';
  free.forEach((c, k) => {
    h += `<label class="cg-row"><span class="cgs-dn" style="--c:${CONT_CS_COLORS[c]}"><img src="${cgsEmblem(c, true)}" alt=""><span>${CONT_CS_NAMES[c]}</span></span><select data-doc="${k}" aria-label="${CONT_CS_NAMES[c]}'s doctrine"><option value="random">Random</option>${CONT_DOCTRINES.map((d) => `<option value="${d}" ${CGN.docs[k] === d ? 'selected' : ''}>${docLabel(d)}</option>`).join('')}</select></label>`;
  });
  h += `<p class="hint">${free.length ? 'How each builds and fights. Random: picked when the campaign starts.' : 'None: every vanguard has a person.'}</p></fieldset><fieldset><legend class="cg-lbl">The campaign</legend>`;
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
  if (x === 'm-hold') { const A = CGP.back && CGP.back.ai; if (CGP.host && A) { const k = +d.k; CGP.back.ai = A.includes(k) ? A.filter((y) => y !== k) : [...A, k]; cgmSendSettings(); cgmRoomFresh(); } return true; }
  if (x === 'm-other') { cgmQuitRoom(); closeContingency(); openMulti(); return true; }
  if (x === 'm-ask' || x === 'm-unask') { if (cgmOn()) cgmOffer(CGP.G, +d.r, d.kind, x === 'm-ask'); return true; }
  if (x === 'm-deal') { CGP.deal = +d.r; cgSheet('deal'); return true; }
  if (x === 'm-yes' || x === 'm-no') { if (cgmOn()) cgmAnswerTo(CGP.G, +d.r, d.kind, x === 'm-yes'); cgSheet(null); return true; }
  if (x === 'm-stay') { cgSheet(CGP.was === 'board' && cgmOn() && CGP.G.C.stage === 'battles' ? 'board' : null); return true; }
  if (x === 'm-leave' || x === 'm-quit') { cgmGone(x === 'm-quit'); return true; }
  if (x === 'm-room') { if (!relayUrl()) { CG.note = MP_ERRORS.norelay; cgSheet(CG.sheet); return true; } cgReadNew(); cgmOpenRoom(); return true; }
  if (x === 'back' && CG.sheet === 'room') { cgmQuitRoom(); return true; }
  if (x === 'm-share') { cgmShare(); return true; }
  if (x === 'm-chat') { if (P3.chatOpen) chatClose(); else chatOpen(); return true; } // (js/polish3.js; where the chat can't stay open beside the room)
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
  CGP.back = null; CGP.trying = 0;
  if (NET.state === 'lobby') netLobbySend({ t: 'leave' });
  netClose();
  Object.assign(CGP, { room: false, host: false, html: '', note: '' });
  CG.note = '';
  if (CG.on) cgSheet(contSlots().list.length ? 'slots' : 'new');
}
/** The connection was refused or is gone for good (NET.onError). True: it was a campaign's. */
function cgmError(why) {
  if (CGP.trying && !CGP.G) { cgmOpenRoom(CGP.back); return true; } // (the old room is gone: a new one)
  if (cgmLate(why)) return true;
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
  if (cgmWhyNot(set)) { sfx('error'); return; }
  if (wait.length && !cgmArmed()) { CGP.arm = performance.now(); CGP.note = `${wait.map((s) => s.name).join(' and ')}: not ready yet`; cgmRoomFresh(); setTimeout(() => { if (CGP.room && CG.sheet === 'room') { CGP.arm = 0; CGP.note = ''; cgmRoomFresh(); } }, 5000); return; }
  const picks = cgmPicks(), pairs = cgmPairs(set);
  if (CGP.back) {
    const B = CGP.back, places = B.sides.map((x) => { const s = cgmMayTake(x) && on.find((y) => picks.get(y.seat) === x.cs); return s ? s.seat : -1; });
    const open = B.sides.map((x, k) => (x.who !== null && places[k] < 0 && !B.ai.includes(k) ? { place: k, name: x.who } : null)).filter(Boolean);
    netLobbySend({ t: 'settings', settings: { cg: { ...set, off: 1 } } }); // (someone there's no vanguard for hears it here: the start doesn't reach them)
    netLobbySend({ t: 'start', settings: { cg: set, gid: B.gid, resume: { gid: B.gid }, sat: netRandomId() }, slots: places, open });
    return;
  }
  const team = (seat) => (set.way === 'all' ? { team: 1 } : pairs ? { team: pairs[0].includes(seat) ? 1 : 2 } : {});
  const cg = { ...set, seed: set.seed ? (+set.seed >>> 0) || 1 : (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1, people: on.map((s) => ({ cs: picks.get(s.seat), ...team(s.seat) })) };
  netLobbySend({ t: 'start', settings: { cg, gid: netRandomId() }, slots: on.map((s) => s.seat) });
}
/** The start, from the relay (mpLaunch): every device makes the same campaign, or (a reloaded page) asks the others for it. */
function cgmOnStart(m) {
  if (CGP.G) { if (CGP.G.C && CGP.G.C.stage === 'over') netRemember(false); return; } // (a reconnect brings the start again; a campaign that is over has nothing to rejoin)
  const cg = m.settings.cg, me = NET.me, fresh = NET.fresh, back = cg && cg.resume;
  if (me < 0 || !cg || !(back ? Array.isArray(back.sides) : Array.isArray(cg.people))) return;
  UI.mpRejoining = false; UI.mpWasRejoin = false;
  const people = (cg.people || []).map((P, k) => ({ cs: P.cs, team: P.team, name: (m.players[k] && m.players[k].name) || 'Player' }));
  const run = fresh || back ? null : contNewRun({ seed: cg.seed, people, difficulty: cg.diff, doctrines: cg.docs, murmur: cg.murmur, events: cg.events, turnCap: cg.cap, short: cg.len === 'short' });
  const before = !fresh && CG.on && CG.sheet === 'room' ? cgsBefore() : null, gid = String(m.settings.gid || '').slice(0, 24);
  const seats = back ? [0, 1, 2, 3].map((s) => (m.players[s] ? String(m.players[s].name || 'Player') : Array.isArray(back.ai) && back.ai.includes(s) ? ['ai'] : null)) : null;
  Object.assign(CGP, { room: false, host: false, back: null, trying: 0, tried: null, gaps: NET.gaps | 0, html: '', note: '', slot: 0, stage: '', arm: 0, told: '', linkAt: 0 });
  if (!CG.on) { closeMulti(); openContingency('room'); }
  CGP.G = cgmDevice({ me, gid, cfg: { clock: CGM.clocks.includes(cg.clock) ? cg.clock : 0, each: cg.each === 'all' ? 'all' : 'one' }, run, keep: run ? null : cgmKept(gid), seats, sat: String(m.settings.sat || ''),
    send: (x) => netSend({ t: 'cg', ...x }), on: cgmEvent, now: () => netClock() / 1000 });
  clearInterval(CGP.timer); CGP.timer = setInterval(cgmBeat, 250);
  cgmSeen();
  if (!run) { cgSheet('room'); return; } // (it comes from the others, or from here: 'joined')
  cgmOpen1();
  cgCoach(0);
  if (before) cgShow(before); // (the seal breaks, as it does alone)
}
/** The campaign on the screen, at its start or as it comes back: its slot, your home, what's to be done. */
function cgmOpen1() {
  const G = CGP.G, R = G.run;
  if (!cgmSlot(G.gid) && contSlotNew()) contStore(G.base);
  CGP.slot = cgmSlot(G.gid);
  CG.run = R; CG.peek = null; CG.group = 0; CG.pick = -1; CG.pickTo = -1; CG.sel = R.sides[G.me].home; CG.showReport = false; CGF.shown = ''; CGF.mark = {};
  CG.note = CGP.slot ? '' : contSlotsFull() ? `All ${CONT.slots} campaign slots are full, so this one isn't kept on this device.` : 'This campaign couldn\'t be kept on this device (storage full?).';
  cgFace(CG.sel);
  cgSheet(null);
  cgmAfter(true);
}
/** The copy of the campaign with this id kept on this device, or null. */
function cgmKept(gid) { const id = cgmSlot(gid), run = id ? contSlotRun(id) : null; return run && run.mp ? run : null; }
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
  if (what === 'talk') { if (x.quit) { CGP.told = `${CONT_CS_NAMES[G.base.sides[x.s].cs]} is played by the computer from now on: its player left for good.`; CGP.toldAt = performance.now(); } if (x.offer !== undefined || x.declined || x.quit || x.away) cgmDealt(x); else cgmSync(); return; }
  if (what === 'deal') { cgmDealt(x, true); return; }
  if (what === 'reveal') { if (CG_DOCK[CG.sheet] || CG.sheet === 'offer' || CG.sheet === 'deal') cgSheet(null); CG.group = 0; CG.pick = -1; sfx('whoosh'); cgSync(); return; }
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
  const html = order.map((s) => { const S = R.sides[s], w = cgmStatus(G, s), ask = C.asks.find((D) => D.from === s && D.to === G.me), who = s === G.me ? 'You' : S.human ? esc(R.mp.names[s] || 'Player') : 'Computer', ally = s !== G.me && contAllies(R, G.me).includes(s); return `<li style="--k:${CONT_CS_COLORS[S.cs]}" class="${S.alive ? '' : 'out'}" title="${CONT_CS_NAMES[S.cs]}${ally ? T && contTeam(R, G.me).includes(s) ? ', your team' : ', your ally' : ''}"><i aria-hidden="true"></i><span><b>${who}${ally ? ' <em>ally</em>' : ''}<span class="vh">, ${CONT_CS_NAMES[S.cs]}</span></b>${ask ? `<button type="button" class="cgm-ask" data-x="m-deal" data-r="${s}">Offers ${ask.kind === 'truce' ? 'a truce' : 'an alliance'}</button>` : `<small class="${w.kind}">${w.text}</small>`}</span></li>`; }).join('');
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; cgWire(el); }
  el.title = `Room ${NET.code}`;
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
  else if (out) $('cg-orders').innerHTML = '<span class="cg-led off" aria-hidden="true"></span><span class="cg-olist">You are out of the campaign. You can keep watching.</span>';
  if (CG.sheet === 'board') cgmBoardFresh();
  cgmClock();
}
/* ------------------------------------------------------------------ deals between people */

/** The button for a deal with side r, another person's (on its territory's card, and in Spend): offer one, take the offer back, or answer theirs. */
function cgmDealBtn(r) {
  const G = CGP.G;
  if (!cgmOn() || !G.base.sides[r].human || !G.base.sides[r].alive) return '';
  const open = (a, b) => G.C.asks.find((D) => D.from === a && D.to === b), mine = open(G.me, r), kind = ['truce', 'alliance'].find((k) => !cgmDealWhy(G.base, G.me, r, k));
  if (open(r, G.me)) return `<button type="button" class="btn small primary" data-x="m-deal" data-r="${r}">Answer their offer</button>`;
  if (mine) return `<button type="button" class="btn small" data-x="m-unask" data-r="${r}" data-kind="${mine.kind}">Offered: take it back</button>`;
  if (kind) return `<button type="button" class="btn small" data-x="m-ask" data-r="${r}" data-kind="${kind}">Offer ${kind === 'truce' ? 'a truce' : 'an alliance'}</button>`;
  if (contFriends(G.base, G.me, r)) return '';
  return `<small class="cgm-nobody">${cgmDealWhy(G.base, G.me, r, 'truce') === 'win' ? 'An Uplink win is near: no truces now' : 'Away: can\'t answer an offer'}</small>`;
}
/** Another person's offer (a cgSheet). */
function cgmDealSheet() {
  const G = CGP.G, D = G.C.asks.find((x) => x.to === G.me && x.from === CGP.deal) || G.C.asks.find((x) => x.to === G.me), R = G.run;
  if (!D) return '<header class="cg-sh-head"><div><h2>That offer is gone</h2></div></header><div class="cg-btns"><button type="button" class="btn big primary cg-focus" data-x="m-stay">Close</button></div>';
  const S = R.sides[D.from], off = Object.entries(R.orders).filter(([id, P]) => P.length && contGroup(R, +id) && contGroup(R, +id).side === G.me && R.t[P[P.length - 1]].owner === D.from).map(([, P]) => esc(contName(P[P.length - 1])));
  return `<header class="cg-sh-head"><div><p class="cg-lbl">Offer</p><h2>${contSideName(R, D.from)} offers ${D.kind === 'alliance' ? 'an alliance' : 'a truce'}</h2></div></header>
    <p>${esc(cgWho(R, D.from))} offers ${cgOfferWhat(D.kind)}. It's in force as soon as you accept.${S.broke ? ` <b>${contSideName(R, D.from)} has broken ${S.broke === 1 ? 'a truce' : `${S.broke} truces`} before.</b>` : ''}</p>
    ${off.length ? `<p>Your order${off.length > 1 ? 's' : ''} into ${off.join(' and ')} would be called off.</p>` : ''}
    <div class="cg-btns"><button type="button" class="btn big primary cg-focus" data-x="m-yes" data-r="${D.from}" data-kind="${D.kind}">Accept</button><button type="button" class="btn big" data-x="m-no" data-r="${D.from}" data-kind="${D.kind}">Decline</button><button type="button" class="btn big ghost" data-x="m-stay">Later</button></div>`;
}
/** An offer made, taken back, declined or (deal) taken: say so to the two it's between, and draw it. */
function cgmDealt(x, deal) {
  const G = CGP.G, me = G.me, D = deal ? x : x.offer || x.declined, name = (s) => CONT_CS_NAMES[G.base.sides[s].cs], what = (k) => (k === 'truce' ? 'a truce' : 'an alliance');
  let say = '';
  if (deal && (x.from === me || x.to === me)) {
    const o = x.from === me ? x.to : x.from;
    say = `${x.kind === 'truce' ? `Truce with ${name(o)} for ${contPace(CGP.G.base).truce} years` : `Allied with ${name(o)}`}.${x.off ? ` ${x.off === 1 ? 'An order of yours is' : `${x.off} orders of yours are`} called off.` : ''}`; sfx('complete');
  } else if (x.offer && x.offer.to === me) { say = `${name(x.offer.from)} offers you ${what(x.offer.kind)}: answer next to their name, at the top.`; sfx('alert'); }
  else if (x.declined && x.declined.from === me) { say = `${name(x.declined.to)} says no to ${what(x.declined.kind)}.`; sfx('alert'); }
  if (say) { CGP.told = say; CGP.toldAt = performance.now(); }
  if (deal) { CG.run = G.run; if (CG.group && !contGroup(CG.run, CG.group)) CG.group = 0; cgmKeep(); }
  const box = $('cg-sheet-box'), top = box.scrollTop, mine = !D || D.from === me || D.to === me;
  if (CG.sheet === 'deal' && !G.C.asks.some((y) => y.to === me && y.from === CGP.deal)) cgSheet(null);
  else if (CG.sheet === 'spend' && mine) { cgSheet('spend'); box.scrollTop = top; }
  else cgSync();
}

function cgmNames(L) { const n = L.map((s) => CGP.G.base.mp.names[s] || 'Player'); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0] || ''; }

/* ------------------------------------------------------------------ the year's battles */

function cgmBoardTap() { if (CG.sheet === 'board') cgSheet(null); else cgSheet('board'); }
/** The list of battles (a docked cgSheet): who fights whom where, what's chosen, and your choices. */
function cgmBoard() {
  const R = CG.run, list = R.battles.slice().sort((a, b) => (!!a.result - !!b.result) || (b.sides.includes(CGP.G.me) - a.sides.includes(CGP.G.me)) || a.id - b.id);
  let h = `<header class="cg-sh-head"><div><p class="cg-lbl">Year T+${R.turn}${R.phase === 'surges' ? ' · the Murmur surge' : ''}</p><h2>Battles</h2></div><button type="button" class="btn small" data-x="close">Close</button></header>`;
  if (!list.length) return `${h}<p class="cg-log">No battles this ${contTurnWord(R)}.</p>`;
  if (CGP.G.cfg.each === 'one' && cgmOpen(R).length) h += `<p class="cgm-say">${cgmHad(R).includes(CGP.G.me) ? 'You\'ve had your battle for now: the rest are auto-resolved.' : 'You can play one of these. The rest are auto-resolved.'}</p>`;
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
      : `${att.map((s) => cgmSide(R, s)).join(' <em>and</em> ')} <em>land at the same time</em>`;
  const btn = (w, text, main) => `<button type="button" class="btn small ${main ? 'primary cg-focus' : 'ghost'}" data-x="m-say" data-w="${w}" data-b="${b.id}">${text}</button>`;
  const mates = open ? cgmMates(G, b) : {}, beside = mates[me] ?? -1, joining = open ? cgmJoining(G, b) : [], unsaid = open ? cgmUnsaid(G, b) : [];
  let state, cls = '', say = '', btns = '', choose = false;
  if (b.result) {
    const w = b.result.winner;
    state = b.result.played ? 'Played' : 'Auto-resolved';
    say = w === me ? `Won${b.result.scarred ? ', with heavy losses' : ''}.` : w === CONT_MURMUR ? 'The Murmur holds the ground.' : `${esc(cgWho(R, w))} won.`;
  } else if (play) {
    const inIt = play.who.includes(me), side = play.who.filter((s) => b.with && b.with[s] !== undefined);
    state = 'Under way'; cls = 'no';
    say = `${nm(play.who.filter((s) => s !== me)) || 'You'}${inIt && play.who.length > 1 ? ' and you' : ''} ${inIt || play.who.length > 1 ? 'are' : 'is'} in it now.${side.map((s) => ` ${s === me ? 'You fight' : `${nm([s])} fights`} beside ${b.with[s] === me ? 'you' : nm([b.with[s]])}.`).join('')}`;
    if (inIt && CGW.b !== b.id) btns = `<button type="button" class="btn small primary cg-focus" data-x="m-back" data-b="${b.id}">Back to the battle</button>`;
  } else if (mine && !word) {
    const no = cgmWhyNotPlay(G, b, me), first = others[0], can = cgmPlayable(G, b);
    choose = true; state = 'Your choice'; cls = 'no';
    say = odds;
    if (no && no.k === 'had') say += no.s === me ? '' : ` ${nm([no.s])} is in another battle, so this one is auto-resolved.`;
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
      say = `Your Command Group is in the next territory. Share ${nm([beside])}'s base and bring ${m} warbots${G.cfg.each === 'one' ? `: it counts as your battle this ${contTurnWord(R)}` : ''}.`;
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

/** Menu ('menu') or Campaigns ('camps') pressed in the campaign: asks first (cgmLeaving), unless it's over. True: gone. */
function cgmLeave(to) {
  if (CGP.G.C.stage === 'over') { cgmGo(true); return true; }
  CGP.to = to || 'menu'; CGP.was = CG.sheet;
  cgSheet('leave');
  return false;
}
/** Leave for now, or for good? (a cgSheet) */
function cgmLeaving() {
  const G = CGP.G, R = G.base, others = contPeople(R).filter((s) => s !== G.me), kept = !!CGP.slot, team = others.some((s) => contAllies(R, G.me).includes(s));
  let h = `<header class="cg-sh-head"><div><p class="cg-lbl">Room ${esc(NET.code)}</p><h2>Leave the campaign?</h2></div></header>`;
  h += `<p><b>For now:</b> the computer plays for you until you're back. It defends, attacks nobody and saves your Reserve.${others.length ? ` ${esc(cgmNames(others))} can play on, or stop here too.` : ''} ${kept ? 'The campaign stays in <b>Campaigns</b>: any of you can bring it back another day.' : 'It isn\'t kept on this device (no free slot), so one of the others has to bring it back.'}</p>`;
  if (R.sides[G.me].alive) h += `<p><b>For good:</b> ${CONT_CS_NAMES[R.sides[G.me].cs]} is played by the computer from then on${team ? ', still on your ally\'s side' : ', as a rival'}, and this campaign leaves your list.</p>`;
  return `${h}<div class="cg-btns"><button type="button" class="btn big primary cg-focus" data-x="m-leave">Leave for now</button><button type="button" class="btn big" data-x="m-stay">Stay</button><button type="button" class="btn big danger" data-x="m-quit">${cgmArmed() ? 'Press again: leave for good' : 'Leave for good'}</button></div>`;
}
/** Leave for now, or (pressed twice) for good, to where the press came from. */
function cgmGone(good) {
  if (good && !cgmArmed()) { CGP.arm = performance.now(); cgSheet('leave'); const b = $('cg-sheet-box').querySelector('[data-x="m-quit"]'); if (b) b.focus({ preventScroll: true }); return; }
  const slot = CGP.slot, camps = CGP.to === 'camps';
  if (good) { cgmGo(true, true); if (slot) contSlotDelete(slot); } else cgmGo(false);
  CG.run = null; CG.sheet = null; // (kept already: what's on the screen has this year's plans in it)
  if (camps) cgToCampaigns(); else closeContingency();
}
/** Out of the room (good: it can't be rejoined, as it's over; or, quit, given up). */
function cgmGo(good, quit) {
  const G = CGP.G;
  if (!G) return;
  if (!G.held && quit) G.send({ k: 'quit' });
  else if (!G.held) { cgmKeep(); cgmBye(G); }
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

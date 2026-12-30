'use strict';
/*
 * Terrafall — who's online, and open games. Interface only: nothing here is an order or in the game's state.
 *  - Each open page holds one quiet socket to the relay's Board (relay/src/board.js), which counts them: the number on
 *    the main menu's Multiplayer tile and the Multiplayer screen, with how many public games are waiting for players.
 *    Without a server that does it (or offline) the number and the list just aren't there, and nothing waits for them.
 *    The Board is told nothing else: not what's on screen, nor whether a game is on. (Only with Friends on, which is asked for:
 *    whose page it is, and whether a game is on: js/friends.js.)
 *  - Open games: the live list on the Multiplayer screen, and Join (a room's code, without having to know it). The Board
 *    says when the list has changed (a version number); the page asks for it when it has the list on screen.
 *  - The lobby: the host's Private / Public switch and how many places the game is for (settings.places, for the list
 *    alone), Remove for the host, and for anyone a mute for one person's chat (P3.muted, on this device, for this room).
 * The relay's word on what it can do is hello's caps: 'open' (Public and the list), 'kick' (Remove).
 */

const ON = { ws: null, got: false, n: 0, g: 0, games: new Map(), listed: false, v: -1, want: 0, askAt: 0, rows: new Map(), tries: 0, next: 0, lost: 0, since: 0, heard: 0, pingAt: 0, hidAt: 0, room: '', seen: null, ask: -1, left: '', title: '', vis: null, host: -1, hostName: '', hostWas: '', wasPub: false, key: '', ready: false, again: false, had: false, mine: false, line: null, offAt: 0, noteTill: 0, held: false };
const ON_PING = 25e3;                 // the page's keepalive (some networks cut a line after 30 s of quiet; a tab in the background is held to one a minute by the browser)
const ON_ASK = 3e3;                   // the list is asked for at most this often
const ON_QUIET = 135e3;               // nothing heard for this long: the line is dead
const ON_BACK = [5e3, 30e3, 120e3, 600e3, 1800e3]; // tries to get through, further and further apart
const ON_NUDGE = 10e3;                // the Multiplayer screen opened, or the relay back: tried at once, if the last try is this long ago
const ON_HIDDEN = 10 * 60e3;          // a page in the background this long isn't playing: off the count until it's looked at
const ON_FIRM = 120e3;                // a line that has held this long is a good one: the next drop is tried again soon
const ON_LOOK = 20e3, ON_ANSWER = 12e3; // while the list is on screen: tried again this often at least, and a ping not answered (or a try that hangs) for so long is a dead line
const ON_GRACE = 8e3;                 // a dropped line keeps its last word on screen this long, while it's tried again

/** May this page count itself? Not offline; nor a browser under automation, unless a test relay was named for it. */
function onlineMay() {
  const u = relayUrl();
  return !!u && navigator.onLine !== false && !(navigator.webdriver && u === RELAY_DEFAULT);
}

/** Is the list of open games on screen? (For this page alone to know: it asks for the list then.) */
function onlineListUp() { return !document.hidden && !UI.inGame && !$('screen-mp').hidden && $('screen-mp').dataset.view === 'connect'; }

function onlineOpen() {
  if (ON.ws || !onlineMay()) return;
  let ws;
  ON.listed = false; ON.v = -1; ON.askAt = 0; ON.heard = ON.pingAt = Date.now();
  try { ws = new WebSocket(`${relayUrl()}/online`); } catch (e) { onlineLost(); return; }
  ON.ws = ws; ON.since = Date.now();
  ws.onmessage = (e) => { if (ON.ws === ws) onlineIn(e.data); };
  ws.onclose = () => { if (ON.ws === ws) { ON.ws = null; onlineLost(); } };
}

/** The line dropped, or never got through: again later (soon if it was working, spread out so a restart isn't a stampede). */
function onlineLost() {
  const now = Date.now(), wait = ON.got && !ON.tries ? 1000 + Math.random() * 4000 : ON_BACK[Math.min(ON.tries, ON_BACK.length - 1)] * (0.8 + Math.random() * 0.5);
  if (ON.got && !ON.lost) ON.lost = now;
  ON.tries++;
  ON.next = now + wait;
}

/** Somebody's looking for the list, or the relay has just answered this page: no waiting out the last try's hour. (Not over and over: a server that's down isn't knocked at with every press.) */
function onlineNudge() { if (!ON.ws && ON.tries && Date.now() - ON.since > ON_NUDGE) { ON.next = 0; onlineTick(); } }

/** Let the line go (the page is offline, or has been in the background for a while). */
function onlineClose() {
  const ws = ON.ws;
  ON.ws = null; ON.got = false; ON.lost = 0; ON.tries = 0; ON.games.clear();
  if (ws) { try { ws.close(1000, 'bye'); } catch (e) { /* gone */ } }
  onlineRender();
}

function onlineIn(text) {
  ON.heard = Date.now();
  let m;
  try { m = JSON.parse(text); } catch (e) { return; }
  if (m.t === 'online') { ON.got = ON.had = true; ON.lost = 0; ON.n = Math.max(1, m.n | 0); ON.g = Math.max(0, m.g | 0); ON.want = m.v | 0; onlineAsk(); }
  else if (m.t === 'games' && Array.isArray(m.list)) {
    ON.games = new Map(m.list.filter((g) => g && typeof g.code === 'string').map((g) => [g.code, { ...g, since: Date.now() - (g.age | 0) * 1000 }]));
    ON.g = ON.games.size; ON.listed = true; ON.v = ON.want = m.v | 0;
  } else if (m.t === 'gone') { // (the list we have is still right without it, if this was the only change)
    if (ON.games.delete(m.code)) ON.g = ON.games.size;
    ON.want = m.v | 0;
    if (ON.v === ON.want - 1) ON.v = ON.want;
    onlineAsk();
  } else { if (typeof frIn === 'function') frIn(m); return; } // (friends: js/friends.js)
  onlineRender();
}

/** Once a second: the line kept up, and the list asked for when it's on screen and has changed. */
function onlineTick() {
  const now = Date.now(), may = onlineMay();
  onlineRoom();
  if (typeof frTick === 'function') frTick();
  ON.hidAt = document.hidden ? ON.hidAt || now : 0;
  const away = ON.hidAt && now - ON.hidAt > ON_HIDDEN && NET.state === 'off';
  if (ON.ws && (!may || away)) onlineClose();
  else if (!ON.ws && may && !away && (now >= ON.next || (ON.had && ON.tries < 20 && now - ON.since > ON_LOOK && onlineListUp()))) onlineOpen();
  if (ON.ws && ON.ws.readyState === 1) {
    onlineAsk();
    if (ON.tries && now - ON.since > ON_FIRM) ON.tries = 0; // (not as soon as it answers: one that opens and drops again and again is tried further and further apart)
    if (now - ON.pingAt >= ON_PING) { ON.pingAt = now; ON.ws.send('{"t":"ping"}'); } // (exactly that: answered without waking the Board)
  }
  // (quiet without closing: nobody says so when a router is up and the way beyond it isn't)
  if (ON.ws && (now - ON.heard > ON_QUIET || (now - ON.pingAt > ON_ANSWER && (ON.ws.readyState !== 1 || ON.heard < ON.pingAt) && onlineListUp()))) { const ws = ON.ws; ON.ws = null; try { ws.close(); } catch (e) { /* gone */ } onlineLost(); }
  if (ON.got && ON.lost && now - ON.lost > ON_GRACE) { ON.got = false; ON.games.clear(); onlineRender(); }
  if (document.hidden || !ON.noteTill) { if (ON.noteTill) ON.noteTill = now + ON_NOTE; } else if (now > ON.noteTill || UI.inGame || !$('screen-mp').hidden) { ON.noteTill = 0; $('mp-note').hidden = true; }
  if (ON.got && onlineListUp()) for (const [code, li] of ON.rows) { const g = ON.games.get(code); if (g) onlineAge(li, g); }
  // A host waiting in another tab, or a game left running or standing still there: no frames run, so no keepalive from netTick, and
  // the relay would take the line for dead. (The bare one always, which doesn't wake the room: whoever plays keeps it awake.)
  if (document.hidden && NET.state !== 'off' && now - NET.pingT > 15000) { NET.pingT = now; netRaw('{"t":"ping"}'); }
}

/** The list on screen isn't the latest (or not here yet): ask the Board for it. */
function onlineAsk() {
  const now = Date.now();
  if (ON.v === ON.want || !onlineListUp() || !ON.ws || ON.ws.readyState !== 1 || now - ON.askAt < ON_ASK) return;
  ON.askAt = now;
  ON.ws.send('{"t":"list"}');
}

function onlineCount(n) { return `${n.toLocaleString()} online`; }
function onlineGames(g) { return `${g} open<em> game${g === 1 ? '' : 's'}</em>`; } // (a narrow tile on the menu has no room for 'games')

function onlineRender() {
  const on = ON.got, html = on ? `<i class="on-led" aria-hidden="true"></i><b>${onlineCount(ON.n)}</b>${ON.g ? `<span> · ${onlineGames(ON.g)}</span>` : ''}` : '';
  for (const id of ['m-online', 'm-online-ph', 'mp-online']) {
    const el = $(id);
    el.hidden = !on;
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    el.title = on ? 'Everyone with Terrafall open and online right now, single players included' : '';
  }
  const lost = !on && ON.had; // (it was there: a word where the list and the number have gone)
  $('mp-online').classList.toggle('lost', lost);
  if (lost) { $('mp-online').hidden = false; $('mp-online').textContent = 'Open games: no connection, trying again…'; }
  onlineList();
}

/* ------------------------------------------------------------------ the list of open games */

const onlineHas = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
/** What a game's line says: its map, where and how big, and its mode, from the ids in the host's settings. */
function onlineWords(g) {
  const scen = typeof SCENARIOS !== 'undefined' && onlineHas(SCENARIOS, g.scen) ? SCENARIOS[g.scen] : null, P = SHAPE_PRESETS[g.shape], size = SIZE_PRESETS[g.size];
  const own = P && !g.any ? mapLook(g.shape) : '', biome = own || g.biome, B = onlineHas(BIOMES, biome) ? BIOMES[biome] : null; // (own: the map's look, whatever the region picked)
  const war = P && !g.any && P.world, gwar = war && g.mode === 'versus' && !scen; // (the planet as the lobby names it: mpPlanet)
  const vic = g.victory !== 'capture' && onlineHas(VICTORY, g.victory) && g.mode !== 'colony' ? VICTORY[g.victory].name : '';
  return {
    P: g.any ? null : P, biome: g.anyBiome && !own ? '' : biome,
    map: scen ? scen.name : g.any ? 'Random map' : P ? P.name : 'A planet',
    sub: war ? 'The whole planet' : [scen && P ? P.name : '', g.anyBiome && !own && !scen ? 'Random region' : B ? own === 'seafloor' ? B.kind : B.name : '', size ? size.name : ''].filter(Boolean).join(' · '),
    mode: scen ? 'Co-op scenario' : g.horde ? 'Horde, co-op' : g.mode === 'colony' ? 'Colony, co-op' : [g.teams ? 'Teams, 2 vs 2' : (gwar ? 'Global War' : 'Versus') + (g.coop ? ', co-op' : ''), vic].filter(Boolean).join(' · '),
  };
}
function onlineAge(li, g) {
  const m = Math.floor((Date.now() - g.since) / 60e3), t = m < 1 ? 'Just now' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`, el = li.querySelector('.og-t b');
  if (el && el.textContent !== t) el.textContent = t;
}

function onlineRow(g) {
  const w = onlineWords(g), same = g.v === gameVersion(), taken = Math.min(g.taken | 0, 4), places = clamp(g.places | 0, 2, 4), name = String(g.host || 'Player').slice(0, 16);
  const pips = Array.from({ length: places }, (_, k) => `<i${k < taken ? ' class="on"' : ''}></i>`).join('');
  return `<canvas class="og-map" aria-hidden="true"></canvas>`
    + `<span class="og-c og-a"><b>${same ? esc(w.map) : 'Another version'}</b><small>${same ? esc(w.sub) : 'of Terrafall'}</small></span>`
    + `<span class="og-c og-b"><b>${medalHtml(g.ic)}${esc(name)}</b>${same ? `<small>${esc(w.mode)}</small>` : ''}</span>`
    + `<span class="og-c og-p"><span class="og-pips" aria-hidden="true">${pips}</span><small>${taken} of ${places}</small></span>`
    + '<span class="og-c og-t"><b></b></span>'
    + (same ? `<button type="button" class="btn og-join" data-join="${esc(g.code)}" aria-label="Join ${esc(name)}'s game">Join</button>`
      : '<span class="og-old" title="Everyone in a game needs the same version. Refreshing this page gets you the newest; if it still says this, the host has the older one.">Refresh the page to join</span>');
}

/** The list as it stands: lines kept in place (the longest waiting first, new ones at the end), so none moves under the pointer. */
function onlineList() {
  const live = ON.got, ul = $('og-list');
  $('mp-connect').classList.toggle('live', live);
  $('mp-open').hidden = !live;
  if (!live || !onlineListUp()) return;
  if (pressIn(ul)) { // (a line redrawn, or moved, under a press on its Join would lose the click)
    if (!ON.held) { ON.held = true; afterPress(ul, () => { ON.held = false; onlineList(); }); }
    return;
  }
  const mine = gameVersion(), list = [...ON.games.values()].sort((a, b) => (b.v === mine) - (a.v === mine) || a.since - b.since || (a.code < b.code ? -1 : 1));
  const n = ON.listed ? list.length : ON.g; // (just opened: how many is known a moment before which)
  $('og-n').textContent = n ? `${n} waiting for players` : 'none waiting';
  $('og-head').hidden = ul.hidden = !list.length;
  $('og-none').hidden = n > 0;
  for (const [code, li] of ON.rows) if (!ON.games.has(code)) { li.remove(); ON.rows.delete(code); }
  list.forEach((g, k) => {
    let li = ON.rows.get(g.code);
    if (!li) { li = document.createElement('li'); li.className = 'og-row new'; ON.rows.set(g.code, li); setTimeout(() => li.classList.remove('new'), 900); }
    if (ul.children[k] !== li) ul.insertBefore(li, ul.children[k] || null);
    const html = onlineRow(g);
    if (li.dataset.h !== html) {
      const w = onlineWords(g), same = g.v === mine;
      li.innerHTML = html; li.dataset.h = html;
      li.classList.toggle('old', !same);
      li.style.setProperty('--pic', same && regionPic(w.biome) ? `url("${regionPic(w.biome)}")` : 'none');
      try { drawShapeThumb(li.querySelector('.og-map'), same ? w.P : null); } catch (e) { /* no picture */ }
    }
    onlineAge(li, g);
    onlineDoor(li, g.code);
  });
}
/** A line's Join button: under way, or waiting for another one that is (mpDoor in js/mpui.js). */
function onlineDoor(li, code) { const b = li.querySelector('.og-join'); if (b) mpDoor(b, code, 'Join', 'Joining…'); }

/** Join a game from the list. (One press is one join: another while it's under way does nothing.) */
function onlineJoin(code) {
  if (mpBusy()) return;
  const n = mpName();
  if (!n) return;
  audioUnlock();
  netConnect(code, { name: n, open: true });
  mpGoing(code, 'Joining…');
}

/** A game from the list that couldn't be joined, in words (NET.onError; `why` is the relay's). */
function onlineWhy(why) {
  return NET.open && { full: 'That game has just filled up: pick another.', started: 'That game has just started: pick another.', none: 'That game has just closed: pick another.' }[why];
}

/* ------------------------------------------------------------------ the lobby: Private or Public, places, Remove, mute */

/** Is this lobby one that can be public (a relay that does it; not a game brought back from a restore point)? */
function onlineLobbyOK() { return NET.state === 'lobby' && netCan('open') && !UI.mpResume && !(NET.settings && (NET.settings.resume || NET.settings.cg)); }
/**
 * How many people the game is for, for the list: the host's pick, or as the mode has it. (More may be here, let in by the code:
 * the lobby shows their number, but nobody sends it, as the relay takes everyone's Ready off when the places change.)
 */
function onlinePlaces(st) {
  const share = st.mode === 'colony' || (st.coop || []).length || (UI.menu.coop && !st.teams), most = st.scen ? 2 : share ? 4 : mpRoom(st), usual = st.scen || share ? 2 : st.players || 2;
  return { most, n: clamp(ON.places || usual, 2, most) };
}
/** (the host) The settings with the places in them (mpSendSettings). */
function onlineSettings(st) { return { ...st, places: onlinePlaces(st).n }; }

/** Another room (a Contingency one too): the places, the mutes, who's been greeted and who the host was start over. */
function onlineRoom() {
  if (!NET.code || ON.room === NET.code) return;
  Object.assign(ON, { room: NET.code, places: 0, ask: -1, left: '', seen: null, vis: null, host: -1, hostName: '', hostWas: '', mine: false, line: null, wasPub: false, key: '', ready: false, again: false });
  P3.muted.clear();
}

/** The relay's word on the lobby (NET.onLobby), wherever this device is in the menus. */
function onlineNews() {
  onlineRoom();
  onlineGreet();
  onlineHost();
  onlineReady();
}

/**
 * What the line over the lobby has to tell a host (ON.left), till it's closed: the host before has gone and the game is
 * ours ('pub': it was on the list; 'host': it wasn't), or we've just taken it off the list ('off'). A game off the list
 * is shut (NET.shut): strangers have seen its code, so the relay lets nobody new in by it until the host says so. (A relay
 * from before that never says shut, and lets them in.)
 */
function onlineHost() {
  const mine = NET.seat === NET.host, was = ON.host, pub = ON.wasPub, had = ON.mine, H = NET.seats.find((s) => s.seat === NET.host);
  if (was !== NET.host) ON.hostWas = ON.hostName; // (who it was before)
  ON.host = NET.host; ON.wasPub = NET.pub; ON.mine = mine; ON.hostName = H ? H.name : '';
  if (!mine) { if (had) ON.left = 'late'; else if (ON.left !== 'late') ON.left = ''; return; } // (back after longer than the room waits for a host)
  if (NET.pub) ON.left = '';
  if (was < 0) return;
  if (was !== NET.seat) ON.left = pub || ON.left === 'pub' ? 'pub' : 'host';
  else if (pub && !NET.pub && ON.vis && !ON.vis.on) ON.left = 'off';
}
const ON_LEFT = {
  pub: 'The host has left: you\'re the host now, and the planet and rules are now yours. The game is private again, but people who saw it on the list may still have its code.',
  pubShut: 'The host has left: you\'re the host now, and the planet and rules are now yours. The game is private again, and its code lets nobody new in.',
  host: 'The host has left: you\'re the host now, and the planet and rules are now yours.',
  off: 'Private again. People who saw it on the list may still have its code: a new game gets a new one.',
  offShut: 'Private again. People who saw it on the list may still have its code, so it lets nobody new in: a new game gets a new one.',
};

/** What a player who is Ready has said yes to: whose game it is, the planet and the rules. (Not the words that sum them up, nor what the lobby itself changes as people come and go. The relay's rulesOf is the same.) */
function onlineDeal(st) {
  const { sum, coop, teamOf, places, horde: h, ...o } = st;
  return JSON.stringify([NET.host, o, h && typeof h === 'object' ? { ...h, pair: 0, crew: 0 } : 0]);
}
/** (a guest) The game has changed under a Ready: it's off again (the relay takes it off; for an older one that doesn't, we do), and we say why. */
function onlineReady() {
  const me = mpMe(), st = NET.settings;
  if (!me || !st || NET.started || st.cg || st.resume) return;
  const key = onlineDeal(st), changed = ON.key && ON.key !== key, same = ON.line === NET.ws, was = ON.ready;
  ON.key = key; ON.ready = !!me.ready && NET.seat !== NET.host; ON.line = NET.ws;
  if (NET.seat === NET.host) { ON.again = false; return; }
  if (!was) { if (me.ready && !changed) ON.again = false; return; } // (Ready pressed: they've looked)
  if (changed || (!me.ready && same && Date.now() - ON.offAt > 5e3)) ON.again = true; // (offAt: I took it back myself. Another line: my seat was let go meanwhile, and the Ready with it)
  if (changed && me.ready) { ON.ready = false; netLobbySend({ t: 'prefs', ready: false }); }
}

/** The lobby's switch, for the host; everyone else sees which it is. Called by renderLobby. */
function onlineLobby() {
  onlineRoom();
  for (const k of [...P3.muted.keys()]) if (!NET.seats.some((s) => s.seat === k)) P3.muted.delete(k); // (gone: whoever sits there next is someone else)
  const ok = onlineLobbyOK(), host = NET.seat === NET.host, el = $('mp-vis'), st = NET.settings;
  el.hidden = !ok;
  $('mp-places').hidden = !ok || !host || !NET.pub;
  const back = ON.hostWas && NET.seats.some((s) => s.on && s.seat !== NET.seat && s.name === ON.hostWas); // (the host before is in again: only what's still true)
  const say = NET.state === 'lobby' && host && !UI.mpResume && !(st && (st.resume || st.cg)) ? (NET.shut && ON_LEFT[ON.left + 'Shut']) || ON_LEFT[ON.left]
    : NET.state === 'lobby' && !host && ON.left === 'late' ? `${(NET.seats.find((s) => s.seat === NET.host) || { name: 'Someone else' }).name} is the host now, and the planet and rules are theirs: your connection was down too long.` : '';
  $('mp-left').hidden = !say;
  const said = back ? say.replace('The host has left: you\'re', 'You\'re') : say;
  if (say && $('mp-left-t').textContent !== said) $('mp-left-t').textContent = said;
  $('mp-left-pub').hidden = !ok || ON.left !== 'pub';
  $('mp-left-code').hidden = !ok || !host || !NET.shut;
  if (!ok) return;
  el.classList.toggle('ro', !host);
  el.setAttribute('role', host ? 'radiogroup' : 'group');
  for (const b of el.querySelectorAll('button')) {
    const on = (b.dataset.v === '1') === NET.pub;
    b.classList.toggle('on', on);
    b.hidden = !host && !on; b.disabled = !host;
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  const who = el.querySelector('[data-v="0"] small'), says = NET.shut ? 'Nobody new gets in' : 'Only people with the code';
  if (who.textContent !== says) who.textContent = says;
  const all = el.querySelector('[data-v="1"] small'), pub = onlineFull() ? 'Full: off the list for now' : 'Anyone online can see and join';
  if (all.textContent !== pub) all.textContent = pub;
  if (!st || !host) return;
  const p = onlinePlaces(st), shown = Math.min(Math.max(p.n, NET.seats.length), p.most);
  for (const b of $('mp-placeseg').children) { const v = +b.dataset.v; b.hidden = v > p.most; b.classList.toggle('on', v === shown); b.setAttribute('aria-checked', v === shown ? 'true' : 'false'); }
}

/** (the relay's note) The host of a public game has gone, and it's ours: private till we say otherwise, as our name would be on the list. */
function onlineLeft(how = 'pub') { if (NET.seat !== NET.host) return; ON.left = how; if (NET.state === 'lobby') onlineLobby(); }

/** A public game with every place taken, by someone here or whose line dropped (their seat is kept a while)? Then it's off the list till one is free. */
function onlineFull() { const st = NET.settings; return NET.pub && !!st && NET.seats.length >= clamp(st.places | 0 || 4, 2, 4); }

/** A line for a lobby waiting for its second player. */
function onlineWaiting() {
  const seen = ON.got && ON.n > 1 ? ` ${ON.n - 1} other${ON.n > 2 ? 's' : ''} online now.` : '';
  return `Your game is on the list of open games, for anyone online to join.${seen} The room code ${NET.code} works too.`;
}

/** Someone new in the lobby: a sound; a line over whatever is on screen when that isn't the lobby (Change settings, a list of maps); and the tab's title while the page is in the background. */
function onlineGreet() {
  const here = NET.seats.filter((s) => s.on), was = ON.seen;
  ON.seen = new Set(here.map((s) => s.seat));
  const come = was && here.find((s) => !was.has(s.seat) && s.seat !== NET.seat);
  if (!come) return;
  sfx('ping');
  if ($('screen-mp').hidden && !UI.inGame) onlineNote(come.name, NET.seat === NET.host ? 'joined your game' : 'joined the game');
  if (document.hidden) { ON.title = ON.title || document.title; document.title = `${come.name} joined · Terrafall`; }
}

const ON_NOTE = 7e3; // (how long that line stays, once the page is looked at)
function onlineNote(name, what) {
  $('mp-note-n').textContent = name; $('mp-note-t').textContent = ' ' + what;
  $('mp-note').hidden = false;
  ON.noteTill = Date.now() + ON_NOTE;
}

/** The two small buttons on someone else's card: mute their chat for me, and (the host) remove them. */
function onlineTools(s) {
  if (s.seat === NET.seat) return '';
  const mute = P3.muted.has(s.seat), name = esc(s.name), kick = NET.seat === NET.host && netCan('kick');
  const ask = kick && ON.ask === s.seat ? `<span class="mp-ask" role="alertdialog" aria-label="Remove ${name}?"><b>Remove ${name}?</b><small>They can't come back to this game.</small><span><button type="button" class="btn small" data-kick="${s.seat}">Remove</button><button type="button" class="btn small ghost" data-keep="1">Keep</button></span></span>` : '';
  const mb = netCan('chat') ? `<button type="button" class="mp-tool${mute ? ' on' : ''}" data-mute="${s.seat}" aria-pressed="${mute}" title="${mute ? `${name}'s chat is hidden on your screen: click to see it again` : `Hide ${name}'s chat on your screen`}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 5.5h16v10h-9l-4.5 3.8v-3.8H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>${mute ? '<path d="M3 3l18 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' : ''}</svg></button>` : '';
  const kb = kick ? `<button type="button" class="mp-tool bad" data-askkick="${s.seat}" title="Remove ${name} from this game"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>` : '';
  return mb || kb ? `<span class="mp-tools">${mb}${kb}</span>${ask}` : '';
}

/** Someone's chat hidden on this screen, or shown again (in the lobby, a game, and a campaign's room and globe alike). */
function onlineMute(seat) {
  if (P3.muted.has(seat)) P3.muted.delete(seat);
  else P3.muted.set(seat, String((NET.seats.find((x) => x.seat === seat) || P3.chat.find((l) => l.by === seat) || {}).name || 'Player'));
  sfx('click');
  renderChat();
  if (chatAt() === 'lobby') renderLobby();
}

function initOnline() {
  $('mp-vis').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || NET.seat !== NET.host) return;
    // (against what was last asked for, not only what the relay has answered: Private straight after Public must be heard)
    const on = b.dataset.v === '1', asked = ON.vis && Date.now() - ON.vis.at < 3e3 ? ON.vis.on : NET.pub;
    if (on === asked) { if (!on && NET.shut && !ON.left) { ON.left = 'off'; renderLobby(); } return; } // (pressed again: how it stands)
    sfx('click');
    if (!netRaw(JSON.stringify({ t: 'public', on }))) { mpMsg('That didn\'t get through: the connection is down. Try again in a moment.'); return; }
    ON.vis = { on, at: Date.now() };
  });
  $('mp-left-x').onclick = () => { sfx('click'); ON.left = ''; renderLobby(); };
  $('mp-left-code').onclick = () => { sfx('click'); if (!netRaw('{"t":"public","on":false,"code":true}')) mpMsg('That didn\'t get through: the connection is down. Try again in a moment.'); };
  $('mp-left-pub').onclick = () => $('mp-vis').querySelector('[data-v="1"]').click();
  $('mp-placeseg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; sfx('click'); ON.places = +b.dataset.v; mpSendSettings(); });
  // (caught on the way down, before the card's own click moves the player to another team or colony)
  $('mp-players').addEventListener('click', (e) => {
    const b = e.target.closest('.mp-tool, .mp-ask button'), ask = e.target.closest('.mp-ask');
    if (!b && !ask) return;
    e.stopPropagation(); e.preventDefault();
    if (!b) return;
    if (b.dataset.mute) { onlineMute(+b.dataset.mute); return; }
    sfx('click');
    if (b.dataset.kick) netLobbySend({ t: 'kick', seat: +b.dataset.kick });
    ON.ask = b.dataset.askkick ? +b.dataset.askkick : -1;
    renderLobby();
  }, true);
  $('og-list').addEventListener('click', (e) => { const b = e.target.closest('button[data-join]'); if (b) { sfx('click'); onlineJoin(b.dataset.join); } });
  $('og-host').onclick = () => $(UI.mpInvite ? 'mp-join' : 'mp-host').click(); // (here by a link: mpInvite in js/mpui.js)
  for (const id of ['chat-log', 'mp-chatlog', 'cg-chatlog']) $(id).addEventListener('click', (e) => { const b = e.target.closest('button[data-mute]'); if (b) onlineMute(+b.dataset.mute); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ON.title) { document.title = ON.title; ON.title = ''; } if (!document.hidden) { if (!ON.ws && ON.tries < 3) ON.next = 0; onlineTick(); } });
  window.addEventListener('online', () => { ON.next = 0; ON.tries = 0; });
  setTimeout(() => { onlineTick(); setInterval(onlineTick, 1000); }, 1500); // (once the game is up: nothing at launch waits for it)
}

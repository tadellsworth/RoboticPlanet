'use strict';
/*
 * Terrafall — the multiplayer screens: host or join a game (a room code), the lobby (who's here, the host's settings,
 * Start), joining a game under way after a reload, and in the game the banner (waiting for a player, paused by
 * someone, catching up, watching), the shared pause and leaving. The connection is net.js; the game, lockstep.js.
 */

const MP_ERRORS = {
  none: 'No game with that code: check it with the host (codes are five letters and numbers).',
  full: 'That game is full.',
  started: 'That game has already started.',
  norelay: 'Multiplayer isn\'t switched on for this copy of the game yet: it needs its relay server address (see the README).',
  bad: 'Something went wrong there: try again.',
  removed: 'The host removed you from that game. You can join another one, or host your own.',
  private: 'That game is private now: pick another, or ask its host to let you in.',
  busy: 'The multiplayer server is busy with too many connections from here: wait a minute and try again.',
  seats: 'Enough people from your internet connection are in public games already. Leave one of those first, or play in a private game with a friend\'s room code.',
  day: 'The multiplayer server has reached its limit for today: it\'s back at 00:00 UTC. Single player works as usual.',
  unreachable: 'Can\'t reach the multiplayer server: check the internet connection. If that\'s fine, the server may be down, or have reached its limit for today (back at 00:00 UTC); single player works as usual. (Playing inside another app? Open the game\'s own web page instead.)',
};

/** Open the Multiplayer screen (code: a room to join, from a shared link). */
function openMulti(code) {
  $('screen-mp').hidden = false; $('mp-note').hidden = true;
  $('mp-name').value = netName(); medalOpen(false);
  if (code) $('mp-code').value = code;
  mpInvite(code || '');
  mpView(NET.state === 'lobby' ? 'lobby' : 'connect');
  if (!relayUrl()) mpMsg(MP_ERRORS.norelay);
  else mpMsg('');
  if (NET.state === 'lobby') renderLobby();
  setTimeout(() => (code ? $('mp-join') : NET.state === 'lobby' ? $('mp-start') : $('mp-host')).focus(), 0);
}
function closeMulti() { $('screen-mp').hidden = true; }
/**
 * Here by a friend's link, to the game with this code: the screen says so, and Join is its bright button (a private game isn't on
 * the list, and "No open games" with two big Host buttons read as if there were none). '': not, or no longer.
 */
function mpInvite(code) {
  if (UI.mpInvite === code) return;
  UI.mpInvite = code;
  $('mp-join-h').textContent = code ? 'You\'re invited' : 'Join a game';
  $('mp-join-p').textContent = code ? `Press Join to get into game ${code}.` : 'Type the five-character room code the host gave you.';
  $('og-none-h').textContent = code ? `You're invited to game ${code}` : 'No open games right now';
  $('og-none-p').innerHTML = code ? 'You opened its link. Press Join to get in.' : 'Host one and switch it to <b>Public</b> in the lobby: it shows up here for everyone online.';
  $('mp-join').classList.toggle('primary', !!code); $('mp-host').classList.toggle('primary', !code);
  mpDoors();
}

function mpView(v) {
  for (const k of ['connect', 'lobby', 'joining']) $('mp-' + k).hidden = k !== v;
  $('mp-title').textContent = v === 'lobby' ? 'Game lobby' : v === 'joining' ? 'Joining the game' : 'Multiplayer';
  $('mp-back').hidden = v === 'joining';
  $('screen-mp').dataset.view = v;
  $('mp-codebox').hidden = v !== 'lobby';
  $('mp-eye-t').textContent = v === 'lobby' ? 'Room open · waiting for players' : v === 'joining' ? 'Receiving the game' : 'Play with other people';
  if (v !== 'lobby') mpBackdrop(''); else mpInvite('');
  mpDoors();
  if (v === 'connect') onlineNudge();
  onlineAsk(); // (the way in shows the open games: js/online.js)
}
/** Is a room being made or joined (Host or Join pressed, no lobby yet)? One press is one: until there's an answer, or Back, another does nothing. */
function mpBusy() { return NET.state === 'connecting' || (NET.state === 'lobby' && $('screen-mp').dataset.view === 'connect'); }
/** It's under way, and the button pressed says so (door: 'host', 'join', or a listed game's code). */
function mpGoing(door, say) {
  if (!mpBusy()) return; // (no server address: that has been said)
  UI.mpDoor = door;
  mpMsg(say, true);
  mpDoors();
}
/** One of the buttons into a game, as things stand. (Marked, not disabled: that would take the keyboard's focus off it.) */
function mpDoor(b, door, idle, going) {
  const busy = mpBusy(), say = busy && UI.mpDoor === door ? going : idle;
  if (b.textContent !== say) b.textContent = say;
  b.classList.toggle('going', say !== idle);
  if (busy) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
}
function mpDoors() {
  mpDoor($('mp-host'), 'host', 'Host a game', 'Making a room…');
  if (UI.mpInvite) mpDoor($('og-host'), 'join', `Join game ${UI.mpInvite}`, 'Joining…'); else mpDoor($('og-host'), 'host', 'Host a game', 'Making a room…');
  mpDoor($('mp-host-cg'), 'cg', 'Host a Contingency campaign', 'Making a room…');
  mpDoor($('mp-join'), 'join', 'Join', 'Joining…');
  for (const [code, li] of ON.rows) onlineDoor(li, code);
}
function mpMsg(text, ok) {
  const el = $(NET.state === 'lobby' ? 'mp-lmsg' : 'mp-msg');
  el.textContent = text || '';
  el.classList.toggle('ok', !!ok);
}

/** The name in the box (remembered), or null (and a word about it) if there isn't one. */
function mpName() {
  const n = $('mp-name').value.replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16);
  if (!n) { mpMsg('Type a name first: it\'s how the others will know you.'); $('mp-name').focus(); return null; }
  netSetName(n);
  return n;
}

function initMulti() {
  initMedals(); initPlayerCard();
  $('m-multi').onclick = () => { sfx('click'); openMulti(); };
  $('mp-back').onclick = (e) => { if (mpTwice(e)) return; sfx('click'); if (NET.state === 'lobby' || NET.state === 'connecting') mpLeaveLobby(); closeMulti(); };
  $('mp-host').onclick = () => {
    if (mpBusy()) return;
    const n = mpName();
    if (!n) return;
    audioUnlock();
    netConnect(netRandomCode(), { create: true, name: n });
    mpGoing('host', 'Making a room…');
  };
  const join = () => {
    if (mpBusy()) return;
    const n = mpName();
    if (!n) return;
    const code = $('mp-code').value.trim().toUpperCase();
    if (!/^[A-Z2-9]{5}$/.test(code)) { mpMsg('Type the five-character room code the host gave you.'); $('mp-code').focus(); return; }
    audioUnlock();
    const info = netRejoinInfo();
    if (info && info.code === code) { mpRejoinGame(); return; } // (a game this device was in: back into it)
    netConnect(code, { name: n, place: info ? info.place : -1, gid: info ? info.gid : '' }); // (a game resumed under a new code: our old place)
    mpGoing('join', 'Joining…');
  };
  $('mp-join').onclick = join;
  $('mp-host-cg').onclick = () => { if (mpBusy() || !mpName()) return; audioUnlock(); if (!relayUrl()) { mpMsg(MP_ERRORS.norelay); return; } cgmOpenRoom(); };
  $('mp-code').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') join(); });
  $('mp-code').addEventListener('input', () => { const el = $('mp-code'); el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); mpInvite(''); });
  $('mp-name').addEventListener('keydown', (e) => e.stopPropagation());
  $('mp-name').addEventListener('change', () => {
    const n = $('mp-name').value.replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16);
    if (!n) return;
    netSetName(n);
    if (NET.state === 'lobby') netLobbySend({ t: 'name', name: n });
  });
  $('mp-share').onclick = async () => {
    if (NET.shut) { // (the code lets nobody new in just now, so nor would the link: js/online.js)
      const mine = NET.seat === NET.host;
      if (mine) { ON.left = ON.left || 'off'; onlineLobby(); }
      mpMsg(`Not copied: the room code lets nobody new in right now. ${mine ? 'Press “Let people in with the code” first.' : 'The host can change that.'}`);
      return;
    }
    if (onlineFull()) { // (nor would it with every place taken)
      const p = onlinePlaces(NET.settings);
      mpMsg(`Not copied: every place in this game is taken, so nobody else gets in.${NET.seat === NET.host && p.n < p.most ? ' Raise Places first.' : ''}`);
      return;
    }
    const link = mpJoinLink();
    const text = `Join my Terrafall game: room code ${NET.code}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Terrafall', text, url: link }); return; }
      await navigator.clipboard.writeText(`${text}\n${link}`);
      mpMsg('Copied: the code and a link that opens the game straight to it.', true);
    } catch (e) { mpMsg(`The code is ${NET.code}${link ? `, or send this link: ${link}` : ''}`, true); }
  };
  $('mp-settings').onclick = () => { sfx('click'); mpOpenSetup(); };
  // A computer's doctrine, in a line under the list (mpDocNote): with a mouse, the row under it (the line keeps its
  // height, so nothing moves); on a touch screen, the row tapped (tap it again to close the line). How it plays opens
  // the whole description; a click on another row closes it again.
  const rowOf = (e) => { const li = e.target.closest && e.target.closest('li.ai[data-k]'); return li ? +li.dataset.k : null; };
  $('mp-players').addEventListener('pointerover', (e) => { const k = rowOf(e); if (e.pointerType === 'mouse' && k !== null && !UI.mpDocOpen && UI.mpDocK !== k) { UI.mpDocK = k; mpDocNote(); } });
  $('mp-players').addEventListener('click', (e) => {
    const k = rowOf(e);
    if (k === null) return;
    const onSelect = e.target.closest('select');
    if (!canHover() && UI.mpDocK === k && !onSelect) UI.mpDocK = null; // (the same row again: close)
    else { if (UI.mpDocK !== k) UI.mpDocOpen = false; UI.mpDocK = k; }
    mpDocNote();
  });
  $('mp-players').addEventListener('focusin', (e) => { const k = rowOf(e); if (k !== null && e.target.matches(':focus-visible') && UI.mpDocK !== k) { UI.mpDocK = k; UI.mpDocOpen = false; mpDocNote(); } });
  $('mp-docnote').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button[data-doc]');
    if (!b) return;
    sfx('click');
    if (b.dataset.doc === 'close') UI.mpDocK = null; else UI.mpDocOpen = b.dataset.doc === 'more';
    mpDocNote();
  });
  $('mp-start').onclick = (e) => {
    if (mpTwice(e)) return;
    sfx('click'); if (UI.mpResume) mprHostStart(); else if (mpReadyGate()) mpHostStart();
  };
  $('mp-leave').onclick = () => { sfx('click'); mpLeaveLobby(); };
  $('mp-joincancel').onclick = () => {
    sfx('click'); mpStop(); netClose();
    UI.mpRejoining = false; UI.mpWasRejoin = false;
    mpView('connect'); closeMulti(); syncRejoin();
  };
  $('m-rejoin').onclick = () => { sfx('click'); audioUnlock(); mpRejoinGame(); };
  $('p-mppause').onclick = () => { sfx('click'); mpPause(!MP.paused); };
  $('btn-ping').onclick = () => { if (typeof coopPingHere === 'function') coopPingHere(false); }; // (co-op: the middle of the view)
  $('mp-banner-btn').onclick = () => {
    sfx('click');
    if (mpBroken()) mpBrokenBack();
    else if (MP.on && MP.paused) mpPause(false);
    else if (UI.bannerLend) act('lend', UI.bannerLend.slice()); // (a fallen teammate: let them help command, or take it back: FALLEN)
  };

  if (window.ResizeObserver) new ResizeObserver(() => mpDrawPlanet()).observe($('mp-map'));

  NET.onError = (why) => {
    if (LAUNCH.on) mpLaunchStop();
    if (why === 'taken' && NET.create) { netConnect(netRandomCode(), { create: true, name: NET.name, place: NET.place, gid: NET.gid }); return; } // (that code's in use: another)
    if (remRetry(why)) return; // (js/rematch.js)
    if (typeof cgmError === 'function' && cgmError(why)) return; // (a Contingency campaign's room: js/contingency-mp-ui.js)
    if (UI.mpResume && why !== 'taken') UI.mpResume = null; // (a resumed game's lobby that couldn't be made)
    if (UI.mpSetup) { UI.mpSetup = false; showMenuView('home'); } // (the room went while its host was in Change settings)
    if ((MPJ.on && !MP.on) || UI.mpRejoining) {
      UI.mpRejoining = false; mpStop();
      if (why === 'none' || why === 'started') netRemember(false);
      mpView('connect'); syncRejoin();
    }
    if ($('screen-mp').hidden && !UI.inGame) openMulti();
    else if ($('screen-mp').dataset.view === 'lobby') mpView('connect'); // (removed by the host, or the room's gone: out of the lobby)
    if (['none', 'full', 'started', 'removed', 'private'].includes(why)) mpInvite(''); // (that game won't have them; with the line at fault, Join stays the thing to press)
    mpMsg(why === 'none' && UI.mpWasRejoin ? 'That game has ended (or everyone left it).' : onlineWhy(why) || MP_ERRORS[why] || MP_ERRORS.bad);
    mpDoors();
    UI.mpWasRejoin = false;
  };
  NET.onLobby = () => {
    if (!NET.started) remLobby(); // (js/rematch.js)
    if (typeof cgmLobby === 'function' && cgmLobby()) return; // (a Contingency campaign's)
    if (!NET.started) { onlineNews(); if (!UI.mpSetup) { if ($('screen-mp').hidden) openMulti(); mpView('lobby'); } renderLobby(); return; }
    mpPresence();
  };
  NET.onLink = (ok) => {
    if (NET.state === 'lobby' && !$('screen-mp').hidden && !$('mp-lobby').hidden) renderLobby(); // (the line in the lobby gone, or back: mpDownLine)
    if (ok) onlineNudge(); // (the relay answers again: so will its Board, for the number and the list)
  };
  NET.onStart = (m) => {
    if ((document.activeElement && document.activeElement.id === CHAT_IN[P3.at]) || performance.now() - P3.typed < 4000) P3.typed = Infinity; // (a chat line still being typed goes along, however long the start takes: chatMoved)
    cardClose(); mpLaunch(m);
  };

  // A shared link (…?join=CODE) opens the Multiplayer screen with the code filled in.
  let code = '';
  try { code = (new URLSearchParams(location.search).get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); } catch (e) { /* no URL */ }
  if (code.length === 5) { // (a shorter one is no room's)
    // (used once: a reload doesn't bring it up again)
    try { const u = new URL(location.href); u.searchParams.delete('join'); history.replaceState(null, '', u.toString()); } catch (e) { /* no history */ }
    const info = netRejoinInfo();
    setTimeout(() => (info && info.code === code ? mpRejoinGame() : openMulti(code)), 0);
  }
  syncRejoin();
}

/** A link that opens the game straight to this room (the page's own address with ?join=CODE). */
function mpJoinLink() {
  try {
    if (!/^https?:$/.test(location.protocol)) return '';
    const u = new URL(location.href);
    u.search = ''; u.hash = '';
    u.searchParams.set('join', NET.code);
    return u.toString();
  } catch (e) { return ''; }
}

/** The main menu's Rejoin button: shown when this device was in a game that may still be going. */
function syncRejoin() {
  const info = netRejoinInfo(), b = $('m-rejoin');
  if (!b) return;
  b.hidden = !info || MP.on || !relayUrl();
  if (info) b.textContent = `Rejoin multiplayer game ${info.code}`;
  if (typeof mprSyncMenu === 'function') mprSyncMenu(); // (the host's Resume from a restore point: js/mprestore.js)
}

/** Back into the game this device was in (the page reloaded): the relay seats us again, and the game comes from the others. */
function mpRejoinGame() {
  const info = netRejoinInfo();
  if (!info) { syncRejoin(); return; }
  UI.mpRejoining = true; UI.mpWasRejoin = true;
  openMulti();
  mpView('joining');
  $('mp-joinmsg').textContent = `Joining game ${info.code}: getting it from the other players…`;
  netConnect(info.code, { id: info.id, fresh: true, name: netName(), place: info.place, gid: info.gid }); // (place, gid: a resumed game seats us in our own)
}

/* ------------------------------------------------------------------ the lobby */

/** The host's settings, as they're sent round (final: Random picked, for the start). */
function mpMenuSettings(final, people) {
  if (mpScenOn()) return mpScenSettings();
  if (UI.menu.mode === 'horde') return mpHordeSettings(final);
  const m = UI.menu, mode = m.mode === 'colony' ? 'colony' : 'versus', colony = mode === 'colony';
  const least = m.shapeRnd ? 2 : minPlayers(m.shape || 0), asked = Math.min(Math.round(m.players) || 2, m.shapeRnd ? 4 : maxPlayers(m.shape || 0)); // (Players as the menu has it: not three, or Teams, kept from another map type that this one has no room for)
  const total = clamp(Math.max(asked, people || 2, least), 2, 4);
  const keep = m.players;
  m.players = total;
  const pick = final ? resolveRandom() : { shape: m.shape || 0, biome: m.biome || 0 };
  m.players = keep;
  const up = (people || 0) >= 3, tot = snapPlayers(pick.shape, total, up); // (Hollowgate: two or four; three people in the lobby make it four)
  const cols = !final && m.shapeRnd ? (colony ? 2 : total) : playerCount(mode, pick.shape, tot);
  const size = shapeSize(pick.shape, mapSizeForPlayers(m.size[mode] ?? DEFAULT_SIZE[mode], cols)); // (Long Haul: Seas: Large or bigger)
  const teams = !colony && !!m.teams && tot === 4 && !(!m.shapeRnd && (SHAPE_PRESETS[pick.shape] || {}).noTeams); // (The Redoubt, High Relay: menuTeams)
  return {
    mode, coop: mpCoopSeats(), // (co-op: the seats sharing the host's colony; in Colony everyone does)
    seed: m.seed, diff: m.diff, size, rough: m.rough, rich: m.rich,
    shape: pick.shape, shapeRnd: final ? false : rndMapsOk(m.shapeRnd) || false, biome: BIOME_ORDER[pick.biome], biome2: chosenSecondBiome(m, size), biomeRnd: !final && !!m.biomeRnd,
    players: snapPlayers(pick.shape, clamp(Math.max(asked, least), 2, 4), up), style: m.style, styles: [0, 1, 2, 3].map((p) => menuSlotStyle(p)), nuke: !!m.nuke, mega: m.mega !== 0 && m.mega !== false, upWin: !colony && menuUpWin(), supply: !colony && menuSupply(), events: !!m.events, bloomTide: m.bloomtide !== 0, carrierDrop: m.carrier !== 0, eclipse: m.eclipse !== 0, floodSeason: m.flood !== 0, movingNight: skiesOffered(!final && m.shapeRnd ? -1 : pick.shape, size) && !!m.moving, localStorms: skiesOffered(!final && m.shapeRnd ? -1 : pick.shape, size) && !!m.storms, caves: ugOffered(!final && m.shapeRnd ? -1 : pick.shape) && m.caves !== 0, victory: menuVictory(teams), // (as the menu has it: the one picked, where this map type has it)
    upgrades: menuUpgrades(), // (the Upgrades setting: every device builds the same game)
    murmur: murmurLevelOk(m.murmur) ? m.murmur : 'active', // (Off, Quiet or Active: every device makes the same Murmur)
    scars: scarsPref(), // (War scars: the host's, so every device scars the land alike)
    teams, teamOf: teams ? mpTeamSeats() : null, mods: modList(m.mods, mode),
    greenWin: colony && m.cgoal !== 'free', // (co-op Colony's Goal, Made ready or Free play: the host's pick, the same game on every device)
    // (The Global War's landing sites: drawn here, once, as the host starts, so every device gets the same. Until then the pair picked, 0: Random; ends: whether it's known who gets which.)
    ...(gwarOn() ? { landing: final ? gwarLanding() : gwarShown(), ends: final || !!m.end } : {}),
    ...(menuFog() ? { fog: true } : {}), // (Fog of war: likewise)
    ...(mpTitan() ? { advanced: true } : {}), // (Titanium: sent only when it's on)
    sum: mpSummary(size),
  };
}

/**
 * (the host) Horde in multiplayer: co-op against the waves. Side by side (the owner's pick): the host and the first
 * person to join each run a colony of their own, allies at the south end of Long Haul 2v2, the Maw at the north
 * (horde.pair); anyone else shares the host's colony. The host can tap the partner across to share the host's colony
 * instead: then it's one colony on Long haul, run together (shared colony co-op). The waves grow for co-op (HORDE.pair,
 * HORDE.crew); the host picks the Waves level and the Goal.
 */
function mpHordeSettings(final) {
  const m = UI.menu, coop = mpCoopSeats(), on = NET.seats.filter((s) => (final ? s.on : true)), own = on.filter((s) => !coop.includes(s.seat)).length;
  const pair = own >= 2, shape = hordeShape(pair), players = pair ? 4 : 2;
  const size = mapSizeForPlayers(m.size.horde ?? DEFAULT_SIZE.horde, players);
  const lv = hordeLevelOn(m.diff) ? m.diff : 'warlord'; // (no Sovereign waves: a Sovereign pick plays Warlord's)
  const goal = lv === 'warlord' ? 'endless' : m.hgoal === 'endless' ? 'endless' : 'fixed';
  const crew = pair ? 1 : 1 + coop.filter((k) => on.some((s) => s.seat === k)).length;
  return {
    mode: 'colony', coop, horde: { level: lv, goal, pair, crew },
    seed: m.seed, diff: m.diff, size, rough: m.rough, rich: m.rich,
    shape, shapeRnd: false, biome: BIOME_ORDER[m.biomeRnd && final ? resolveRandom().biome : m.biome || 0], biome2: chosenSecondBiome(m, size), biomeRnd: !final && !!m.biomeRnd,
    players, style: m.style, styles: [0, 1, 2, 3].map((p) => menuSlotStyle(p)), nuke: !!m.nuke, mega: m.mega !== 0 && m.mega !== false, upWin: false, events: !!m.events, bloomTide: m.bloomtide !== 0, carrierDrop: m.carrier !== 0, eclipse: m.eclipse !== 0, floodSeason: m.flood !== 0, victory: 'capture', upgrades: menuUpgrades(),
    murmur: 'active', scars: scarsPref(), teams: false, teamOf: null, mods: modList(m.mods, 'colony'),
    sum: mpHordeSummary(pair, crew, size),
  };
}
/** (the host) Is a co-op scenario picked in the lobby (UI.menu.scen: js/scenarios.js)? */
function mpScenOn() { return typeof SCENARIOS !== 'undefined' && !!UI.menu.scen && Object.prototype.hasOwnProperty.call(SCENARIOS, UI.menu.scen); }
/**
 * (the host) A co-op scenario: its own map, rival and rules (scenOpts), so the settings carry its id, who plays which
 * seat (swap: the host takes seat 1) and the level (the difficulty picked in Change settings).
 */
function mpScenSettings() {
  const m = UI.menu, def = SCENARIOS[m.scen];
  const sum = [`Co-op scenario: ${def.name}`, DIFFICULTY[m.diff].label, SHAPE_PRESETS[def.shape].name, def.rivals ? `against ${def.rivals.length} computer rivals` : def.rival >= 0 ? `against ${PERSONALITIES[def.style].name}, a computer rival` : 'against the Murmur\'s waves'].join(' · ');
  return {
    mode: def.mode, coop: [], scen: { id: def.id, swap: !!m.scenSwap },
    seed: def.seed, diff: m.diff, size: def.size, rough: def.rough, rich: def.rich, shape: def.shape, shapeRnd: false, biome: def.biome, biomeRnd: false,
    players: def.players, style: m.style, styles: [0, 1, 2, 3].map((p) => menuSlotStyle(p)), nuke: false, mega: m.mega !== 0 && m.mega !== false, upWin: false, events: false, victory: 'capture',
    upgrades: menuUpgrades(), murmur: def.murmur, scars: scarsPref(), teams: false, teamOf: null, mods: [], sum,
  };
}

/** Horde in multiplayer, in a line for the lobby. */
function mpHordeSummary(pair, crew, size) {
  const m = UI.menu, lv = hordeLevelOn(m.diff) ? m.diff : 'warlord', endless = lv === 'warlord' || m.hgoal === 'endless';
  const mul = pair ? HORDE.pair.mul : Math.min(HORDE.crew.most, 1 + HORDE.crew.per * Math.max(0, crew - 1));
  return [`Horde · ${DIFFICULTY[lv].label} waves · ${endless ? 'Endless' : `${HORDE.waves} waves`}`,
    pair ? 'Co-op side by side: a colony each' : 'Co-op: one colony together',
    pair ? HORDE.pair.shape : HORDE.shape, m.biomeRnd ? 'random biome' : biomeName(m.biome || 0), SIZE_PRESETS[size].name.toLowerCase(),
    mul > 1 ? `waves ×${Math.round(mul * 10) / 10}` : ''].filter(Boolean).join(' · ');
}

/**
 * (the host) Teams: which team each person in the lobby is on (seat → 0 or 1). New arrivals join the smaller team;
 * no more than two a side; the host moves people across by tapping them.
 */
function mpTeamSeats() {
  const people = NET.seats.map((s) => s.seat), T = UI.mpTeamOf || (UI.mpTeamOf = {}); // (everyone seated, away for a moment or not)
  for (const k of Object.keys(T)) if (!people.includes(+k)) delete T[k];
  for (const seat of people) if (T[seat] === undefined) { const a = people.filter((q) => T[q] === 0).length, b = people.filter((q) => T[q] === 1).length; T[seat] = a <= b ? 0 : 1; }
  for (const t of [0, 1]) { const on = people.filter((q) => T[q] === t); while (on.length > 2) T[on.pop()] = 1 - t; }
  return { ...T };
}

/**
 * (the host) Shared colony co-op: the seats that share the host's colony. In Colony mode everyone does (one colony,
 * no rivals); in Versus whoever the host has tapped across, or everyone who joins once Co-op is on in the settings
 * (a host's tap moves one back to a colony of their own). Never with Teams.
 */
function mpCoopSeats() {
  if (NET.seat !== NET.host) return (NET.settings && NET.settings.coop) || [];
  if (mpScenOn()) return []; // (a co-op scenario: a colony each)
  const m = UI.menu, colony = m.mode === 'colony';
  if (m.mode === 'horde') {
    // (Horde: the first person in who isn't tapped across gets a colony beside the host's; everyone else shares the host's)
    const T = UI.mpCoopOf || (UI.mpCoopOf = {});
    let own = 0;
    return NET.seats.filter((s) => s.seat !== NET.host).filter((s) => { if (!T[s.seat] && own < 1) { own++; return false; } return true; }).map((s) => s.seat);
  }
  if (menuTeams()) return [];
  const T = UI.mpCoopOf || (UI.mpCoopOf = {});
  return NET.seats.filter((s) => s.seat !== NET.host && (colony || (T[s.seat] ?? !!m.coop))).map((s) => s.seat);
}
/** (the host) Is Titanium on in this game? Not in co-op, where people share a colony: nor with Co-op picked while nobody else is in yet, as the first one in will share it. */
function mpTitan() { const m = UI.menu; return m.mode !== 'colony' && menuTitan() && !mpCoopSeats().length && !(m.coop && !menuTeams() && NET.seats.length < 2); }
/** The host's name (for "shares Tad's colony"). */
function mpHostName() { return (NET.seats.find((s) => s.seat === NET.host) || {}).name || 'the host'; }

/** The game in a line, for the lobby. */
function mpSummary(size = menuSize()) {
  if (mpScenOn()) return mpScenSettings().sum;
  if (UI.menu.mode === 'horde') return mpHordeSettings(false).sum;
  const m = UI.menu, bits = [];
  if (m.mode === 'colony') bits.push('Colony, co-op', m.cgoal === 'free' || (!m.shapeRnd && SHAPE_PRESETS[m.shape || 0].ocean) ? 'Free play' : `Made ready (green ${Math.round(GREEN.goal * 100)}%)`);
  else if (mpCoopSeats().length) bits.push('Co-op');
  // (four colonies: as many as asked for, or as the map type is made for: Twin Valleys and Long Haul 2v2 take four)
  const colony = m.mode === 'colony', mode = colony ? 'colony' : 'versus';
  if (menuTeams()) bits.push('Teams, 2 vs 2');
  const otherBiome = chosenSecondBiome(m, size), own = m.shapeRnd ? '' : mapLook(m.shape), sea = own === 'seafloor'; // (own: the map's look, whatever the biome picked)
  if (gwarOn()) bits.push('Global War', m.start ? landingName(m.start) : 'random landing sites');
  else if (worldMenuShape()) bits.push(SHAPE_PRESETS[m.shape].name);
  else bits.push(m.shapeRnd ? RND_MAPS[rndMapsOk(m.shapeRnd)].say : SHAPE_PRESETS[m.shape || 0].name, ...(own === 'hollow' || own === 'geode' || own === 'salt' || own === 'storm' || own === 'blackrock' || own === 'emerald' ? [] : [own ? own === 'seafloor' ? BIOMES[own].kind.toLowerCase() : BIOMES[own].name : m.biomeRnd ? 'random biome' : biomeName(m.biome || 0)]), SIZE_PRESETS[size].name.toLowerCase());
  if (otherBiome) bits.push(BIOMES[otherBiome].name);
  if (!colony && menuVictory() !== 'capture') bits.push(VICTORY[menuVictory()].name);
  if (m.nuke && !sea) bits.push('Nuclear race');
  if (m.mega !== 0 && m.mega !== false && !sea) bits.push('Megastructures');
  if (mpTitan()) bits.push('Titanium');
  if (menuFog()) bits.push('Fog of war');
  if (!colony && menuUpWin()) bits.push('Great Uplink win');
  if (m.events && !sea) bits.push('Planetary events');
  if (menuUpgrades() !== upgradesDefault(mode)) bits.push(menuUpgrades() === 'off' ? 'no upgrades' : menuUpgrades() === 'full' ? 'Research Lab and Refit Works' : 'Research Lab');
  bits.push(menuMurmurLevel() === 'off' ? 'no Murmur' : `Murmur: ${MURMUR_NAMES[menuMurmurLevel()]}`);
  const mods = modList(m.mods, mode).filter((k) => k !== 'dust' || !sea);
  if (mods.length) bits.push('Challenge: ' + mods.map((k) => MODS[k].name).join(', '));
  return bits.join(' · ');
}

/**
 * Another device's settings, as this game can show and play them (net.js netSettings, for the lobby and the start). The
 * host may be a stranger with a changed page: a map, a region, a mode or a level that isn't one of the game's own is the
 * usual one instead, and counts stay in what a game can have (the lobby draws a card for each player). The game's own
 * settings come through as they are, so every device still builds the same game.
 */
function mpKnown(st) {
  if (!st || typeof st !== 'object' || Array.isArray(st)) return null;
  // (an ordinary game's always say these: one a changed page left out is the usual one, as one that isn't the game's own. The
  // rest may be missing, from a host with an older version, and mean what that version did: see mpGameOpts)
  if (!st.cg && !st.resume) for (const [k, d] of [['mode', 'versus'], ['shape', 0], ['size', 1], ['rough', 1], ['rich', 1], ['biome', 'desert'], ['diff', 'normal'], ['players', 2], ['seed', 1], ['victory', 'capture']]) if (st[k] === undefined || st[k] === null) st[k] = d;
  const has = (k) => st[k] !== undefined && st[k] !== null, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  for (const [k, n, d] of [['shape', SHAPE_PRESETS.length, 0], ['size', SIZE_PRESETS.length, 1], ['rough', TERRAIN_PRESETS.length, 1], ['rich', RESOURCE_PRESETS.length, 1]]) if (has(k) && !int(st[k], 0, n - 1)) st[k] = d;
  for (const [k, table, d] of [['biome', BIOMES, 'desert'], ['biome2', BIOMES, null], ['diff', DIFFICULTY, 'normal'], ['victory', VICTORY, 'capture'], ['murmur', MURMUR_NAMES, 'off']]) if (has(k) && !ownKey(table, st[k])) st[k] = d;
  for (const [k, lo, hi] of [['players', 1, 4], ['cols', 1, 4], ['coopCol', 0, 3], ['slotsN', 1, 8]]) if (has(k) && !int(st[k], lo, hi)) st[k] = typeof st[k] === 'number' ? clamp(Math.round(st[k]) || lo, lo, hi) : lo;
  if (has('seed') && !Number.isFinite(st.seed)) st.seed = 1;
  for (const k of ['coop', 'mods', 'styles']) if (has(k) && !Array.isArray(st[k])) st[k] = [];
  for (const k of ['horde', 'scen', 'teamOf', 'resume', 'cg']) if (has(k) && (typeof st[k] !== 'object' || Array.isArray(st[k]))) st[k] = null;
  if (st.horde && !hordeLevelOn(st.horde.level)) st.horde.level = 'normal';
  if (st.scen && !(typeof SCENARIOS !== 'undefined' && ownKey(SCENARIOS, st.scen.id))) st.scen = null;
  if (Array.isArray(st.places)) st.places = st.places.slice(0, 8).map((P) => (P && typeof P === 'object' ? { ...P, name: typeof P.name === 'string' && P.name ? P.name.slice(0, 16) : 'Player' } : null));
  if (has('sum')) st.sum = typeof st.sum === 'string' ? st.sum.slice(0, 400) : '';
  return st;
}

/** (the host) Send the settings round, so the others see them. */
function mpSendSettings() {
  if (NET.state !== 'lobby' || NET.seat !== NET.host) return;
  const settings = onlineSettings(mpMenuSettings(false));
  UI.mpSaid = onlineDeal(netTame(settings)); UI.mpSaidAt = performance.now();
  netLobbySend({ t: 'settings', settings });
}
/** (the host) Have the planet or the rules just been changed, and the relay hasn't answered yet? A Ready still showing was for the game before that. */
function mpUnheard() { return NET.seat === NET.host && !!NET.settings && performance.now() - (UI.mpSaidAt || -1e9) < 5000 && UI.mpSaid !== onlineDeal(NET.settings); }

/* ---- the lobby's look: the commanders' cards, the planet and its rules, the region behind ---- */

/** A colour's callsign (COBALT for cyan...), for a commander's card. */
function mpSignOf(c) { const k = LOOK_BASE.colors.indexOf(c); return k < 0 ? 'Waiting' : LOOK_BASE.signs[k]; }
/** A card's own colour, and the Command Base in it (mpBases). */
function mpCardStyle(c) { const k = LOOK_BASE.colors.indexOf(c); return `--c:${c};--art:var(--mpb${Math.max(0, k)})`; }
/** An empty place: who it is for (a scenario's seat, or a word on it). */
function mpOpenSeat(what) {
  return `<li class="mp-open"><span class="mp-ring" aria-hidden="true"></span><span class="mp-who"><small class="mp-sign">${what || 'Open place'}</small><span class="nm">Waiting for a player</span></span><small class="mp-also">${NET.shut ? 'The room code lets nobody new in right now' : `${NET.pub ? 'On the list of open games, or give them the room code' : 'Give them the room code'} <b>${esc(NET.code)}</b>`}</small></li>`;
}
/** The Command Base in each of the four colours, as pictures the cards can use; again as the art arrives. */
function mpBases() {
  const el = $('screen-mp'), n = artCount();
  if (el.dataset.bases === String(n) || typeof buildingIcon !== 'function') return;
  el.dataset.bases = n;
  for (let c = 0; c < 4; c++) {
    const k = TEAM_ART.indexOf(c); // (buildingIcon draws a colony's: the one wearing this colour)
    try { el.style.setProperty('--mpb' + c, `url(${buildingIcon('lander', 320, k < 0 ? c : k)})`); } catch (e) { /* no art yet */ }
  }
}
/** The region's picture behind the lobby (the Lore guide's; the page packed as one file goes without). */
function mpBackdrop(b) {
  const el = $('mp-bg');
  if (el.dataset.b === b) return;
  el.dataset.b = b;
  const url = regionPic(b);
  el.style.backgroundImage = url ? `url("${url}")` : '';
}
/**
 * The planet the settings make, drawn as Custom Game's preview (generateMap is a pure function of them), its colonies in
 * the lobby's colours, with its name and the rules in a table: the same for the host and everyone who joined.
 */
function mpPlanet(st, places) {
  const pan = $('mp-planet'), known = !!(st && Number.isInteger(st.shape));
  pan.classList.toggle('bare', !known);
  $('mp-sum').hidden = known;
  const own = known && !st.shapeRnd ? mapLook(st.shape) : ''; // (the map's look, whatever the biome picked)
  if (own === 'seafloor') ensureSeaArt();
  if (own === 'jungle') ensureForestArt(); // (The Giant Forest)
  if (own === 'lunar') ensureSkyArt(SHAPE_PRESETS[st.shape]); // (the space maps' planet)
  if (own === 'geode') ensureGeodeArt();
  if (own === 'emerald') ensureBiomeArt('emerald');
  if (own === 'salt') ensureSaltArt();
  if (own === 'storm') ensureStormArt();
  mpBackdrop(known && (own || !st.biomeRnd) && ownKey(BIOMES, own || st.biome) ? own || st.biome : ''); // (a region of the game's own, nothing else a host may send: it becomes a picture's address)
  if (!known) return;
  const P = SHAPE_PRESETS[st.shape] || {}, B = BIOMES[own || st.biome] || {}, scen = st.scen && typeof SCENARIOS !== 'undefined' && SCENARIOS[st.scen.id];
  $('mp-pl-seed').textContent = `Planet #${st.seed}`;
  $('mp-pl-name').textContent = scen ? scen.name : st.shapeRnd ? RND_MAPS[rndMapsOk(st.shapeRnd)].say : P.name; // (from Classic, Special or any)
  const war = !!P.world && st.mode === 'versus' && !scen; // (the Global War: js/worldview.js)
  $('mp-pl-sub').textContent = P.world ? 'The whole planet' : [scen ? P.name : '', own === 'seafloor' ? B.kind : own ? B.name : st.biomeRnd ? 'Random region' : B.name, !own && !st.biomeRnd && st.biome2 && BIOMES[st.biome2] ? BIOMES[st.biome2].name : ''].filter(Boolean).join(' · ');
  const mods = Array.isArray(st.mods) ? st.mods.filter((k) => MODS[k] && (k !== 'dust' || own !== 'seafloor')).map((k) => MODS[k].name) : [];
  const sea = own === 'seafloor'; // (The Gray Sound: none of these: oceanOpts, js/ocean.js)
  const extra = [st.nuke && !sea ? 'Nuclear race' : '', st.mega && !scen && !sea ? 'Megastructures' : '', st.upWin ? 'Great Uplink win' : '', st.events && !sea ? 'Planetary events' : '', st.movingNight ? 'Moving night' : '', st.localStorms ? 'Local storms' : '', st.caves === false && ugOffered(st.shapeRnd ? -1 : st.shape) && !scen && st.mode !== 'horde' && !st.horde ? 'No caves' : '', st.advanced === true && !scen && !sea ? 'Titanium' : ''].filter(Boolean);
  const facts = [
    ['Mode', scen ? 'Co-op scenario' : st.horde ? `Horde · ${st.horde.goal === 'endless' ? 'endless' : `${HORDE.waves} waves`}` : st.mode === 'colony' ? 'Colony, co-op' : war ? (st.coop || []).length ? 'Global War, co-op' : 'Global War' : st.teams ? 'Teams, 2 vs 2' : (st.coop || []).length ? 'Versus, co-op' : 'Versus'],
    [st.horde ? 'Waves' : 'Computer', st.mode === 'colony' && !st.horde && !scen ? '' : DIFFICULTY[st.horde ? st.horde.level : st.diff].label],
    ['Victory', scen || st.mode === 'colony' ? '' : (sea && st.victory !== 'domination' ? VICTORY.capture : VICTORY[st.victory] || VICTORY.capture).name],
    ['Landing', war ? landingName(st.landing) : ''],
    ['Size', P.world ? '' : SIZE_PRESETS[st.size].name], ['Terrain', sea || own === 'jungle' || own === 'emerald' ? '' : TERRAIN_PRESETS[st.rough].name], ['Resources', RESOURCE_PRESETS[st.rich].name],
    ['The Murmur', sea ? 'None here' : MURMUR_NAMES[st.murmur] || ''], ['Upgrades', st.upgrades === 'off' ? 'Off' : st.upgrades === 'full' ? 'Lab and Refit Works' : 'Research Lab'],
    ['Also on', extra.join(', ')], ['Challenge', mods.join(', ')],
  ].filter((f) => f[1]);
  const html = facts.map(([k, v]) => `<div${v.length > 18 ? ' class="wide"' : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  if ($('mp-facts').dataset.h !== html) { $('mp-facts').innerHTML = html; $('mp-facts').dataset.h = html; }
  $('mp-map-q').hidden = !st.shapeRnd;
  // (made a moment later, so a tap on a setting shows at once; kept with Custom Game's previews)
  const s = { size: st.size, rough: st.rough, rich: st.rich, shape: st.shape, players: st.players, nuke: !!st.nuke, biome: st.biomeRnd ? 'desert' : st.biome, biome2: st.biomeRnd ? null : st.biome2 };
  if (st.mode === 'versus' && st.teams && st.players === 4) s.teams = true;
  if (war && worldLandingOk(st.landing)) s.landing = st.landing;
  const horde = !!st.horde, key = st.shapeRnd ? 'rnd' : ['mp', st.seed, st.mode, JSON.stringify(s)].join(':');
  UI.mpPv = { key, look: [key, places.join(), horde, !!st.ends].join('|'), p: { seed: st.seed >>> 0, mode: st.mode, st: s, bare: war && !s.landing, colors: war && !st.ends ? ['#ffc778', '#ffc778'] : places.slice(), horde, pair: horde && !!st.horde.pair }, rnd: !!st.shapeRnd };
  clearTimeout(UI.mpPvT);
  UI.mpPvT = setTimeout(mpDrawPlanet, 60);
}
function mpDrawPlanet() {
  const cv = $('mp-preview'), v = UI.mpPv;
  if (!v || !cv.clientWidth) return;
  const look = v.look + '@' + cv.clientWidth + 'x' + cv.clientHeight;
  if (cv.dataset.look === look) return;
  cv.dataset.look = look;
  if (v.rnd) { fitCanvas(cv); return; }
  let m = PV.maps.get(v.key);
  if (!m) {
    try {
      const { W, H } = mapDims(v.p.st);
      m = generateMap(v.p.seed, W, H, { ...v.p.st });
      m.W = W; m.H = H;
      PV.maps.set(v.key, m);
      if (PV.maps.size > 24) PV.maps.delete(PV.maps.keys().next().value);
    } catch (e) { drawShapeThumb(cv, SHAPE_PRESETS[v.p.st.shape]); return; }
  }
  renderPreview(cv, m, v.p);
}

/** How many places a map type has room for (Random: any). */
function mpRoom(st) { return st && st.shapeRnd ? 4 : maxPlayers(st ? st.shape : 0); }

function renderLobby() {
  if (pressIn($('mp-lobby'))) { // (not under a press: a card, a colour or a scenario made again would lose its click)
    if (!UI.mpHeld) { UI.mpHeld = true; afterPress($('mp-lobby'), () => { UI.mpHeld = false; if (NET.state === 'lobby') renderLobby(); }); }
    return;
  }
  if ($('mp-lobby').hidden && !$('screen-mp').hidden) mpView('lobby');
  const host = NET.seat === NET.host, st = NET.settings;
  onlineLobby(); // (Private or Public, how many places: js/online.js)
  if ((host && UI.mpResume) || (st && st.resume)) { mprRenderLobby(host && !!UI.mpResume, st); mpDownLine(); return; } // (a game resumed from a restore point: js/mprestore.js)
  $('mp-roomcode').textContent = NET.code;
  const people = NET.seats.filter((s) => s.on);
  // Co-op: the people sharing the host's colony take no colony of their own (Colony mode: one colony, no rivals).
  const coop = host ? mpCoopSeats() : (st && st.coop) || [], colony = !!(st && st.mode === 'colony');
  const own = people.filter((s) => !coop.includes(s.seat));
  const total = colony ? 1 : Math.max(st ? clamp(st.players | 0, 1, 4) : 2, own.length), ai = colony ? 0 : Math.max(0, total - own.length);
  // Everyone needs the same version of the game (an installed app can hold an older one).
  const hostV = (NET.seats.find((s) => s.seat === NET.host) || {}).v || gameVersion();
  const odd = people.filter((s) => s.v && s.v !== hostV);
  let k = 0, html = '';
  const teams = !!(st && st.teams && st.teamOf);
  // (a person's dot: the colour they picked, else their place's; js/polish3.js)
  const plate = (x, cls) => `<span class="mp-tag${cls ? ' ' + cls : ''}">${x}</span>`;
  const plates = (s) => [s.seat === NET.host ? plate('Host', 'host') : '', s.seat === NET.seat ? plate('You', 'you') : '', s.on ? '' : plate('Away', 'bad'),
    s.v && s.v !== hostV ? plate('Different version', 'bad') : '', mpReadyTag(s) ? plate(s.ready ? 'Ready' : 'Not ready', s.ready ? 'ok' : 'wait') : ''].join('');
  // Each place's colour as the game will deal it (mpLook, as mpHostStart asks it): the picks first, then the rest in order.
  const scenDefn = st && st.scen && typeof SCENARIOS !== 'undefined' ? SCENARIOS[st.scen.id] : null;
  let seated = own.map((s) => s.seat);
  if (scenDefn) { const mate = people.find((s) => s.seat !== NET.host), two = [NET.host, mate ? mate.seat : -1]; seated = st.scen.swap ? two.reverse() : two; }
  else if (teams) seated = [0, 1].flatMap((t) => { const on = people.filter((s) => st.teamOf[s.seat] === t).map((s) => s.seat); return [on[0] ?? -1, on[1] ?? -1]; });
  const look = mpLook(seated, 4), signs = UI.mpSigns = look.map((c) => LOOK_BASE.signs[c]), hues = look.map((c) => LOOK_BASE.colors[c]);
  const person = (s, col, also, eye) => {
    const at = seated.indexOf(s.seat), c = s.on && at >= 0 ? hues[at] : col;
    return `<li class="${s.on ? '' : 'off'}${host && teams ? ' mp-swap' : ''}${s.ready && s.on ? ' ready' : ''}${s.seat === NET.seat ? ' me' : ''}" data-seat="${s.seat}" style="${mpCardStyle(c)}"><i class="mp-base" aria-hidden="true"></i><span class="dot" style="background:${c}"></span>`
      + `<span class="mp-who"><small class="mp-sign">${eye || mpSignOf(c)}</small><span class="nm">${netCan('card') ? `<button type="button" class="pc-open" data-card="${s.seat}" title="Player card">${medalHtml(s.ic)}${esc(s.name)}</button>` : medalHtml(s.ic) + esc(s.name)}</span></span><span class="mp-tags">${plates(s)}</span>${also ? `<small class="mp-also">${also}</small>` : ''}${onlineTools(s)}</li>`;
  };
  // The computer's places, each with its doctrine: the host picks it here (a dropdown), and it goes round with the
  // settings (st.styles, by player slot: a choice stays with its colony), so every device deals the same. The rows are
  // the places the game will have: people away at the start get none (see mpHostStart), so they're listed apart.
  const slots = [];
  // (each place by its callsign, the Accord's name for its colour: RUBICON for red...)
  const cpu = (slot, ally) => {
    slots.push(slot);
    const v = mpSeatDoc(slot), sign = signs[slot] || 'Computer', who = `${sign}, computer ${ally ? 'player' : 'rival'}`;
    const doc = host ? `<select class="mp-doc" data-k="${slot}" aria-label="${who}: doctrine">${['Random', ...PERSONALITY_ORDER.map((d) => PERSONALITIES[d].name)].map((n, x) => `<option value="${x}"${x === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`
      : `<small class="mp-docname">${docNameOf(v)}</small>`;
    const c = hues[slot];
    return `<li class="ai" data-k="${slot}" title="${esc(docInfo(docKeyOf(v)))}" style="${mpCardStyle(c)}"><i class="mp-base" aria-hidden="true"></i><span class="dot" style="background:${c}"></span><span class="mp-who"><small class="mp-sign">Computer ${ally ? 'player' : 'rival'}</small><span class="nm">${sign}</span></span>`
      + `<span class="mp-tags">${st ? plate(DIFFICULTY[st.diff].label, 'lv') : ''}</span>${doc}</li>`;
  };
  if (st && st.scen && typeof SCENARIOS !== 'undefined' && SCENARIOS[st.scen.id]) {
    // A co-op scenario: the two people, each with the seat they'll play (the host's, unless swapped), and the computer rival.
    const def = SCENARIOS[st.scen.id], on = NET.seats.filter((s) => s.on), mate = on.find((s) => s.seat !== NET.host);
    for (const s of NET.seats) {
      const k = s.seat === NET.host ? (st.scen.swap ? 1 : 0) : s === mate ? (st.scen.swap ? 0 : 1) : -1;
      html += person(s, s.on ? LOOK_BASE.colors[k >= 0 ? k : 3] : '#5b6478', k >= 0 || !s.on ? '' : 'only two play a scenario: watching', k >= 0 ? def.seats[k].name : '');
    }
    if (!mate && !onlineFull()) html += mpOpenSeat(def.seats[st.scen.swap ? 0 : 1].name);
    (def.rivals || (def.rival >= 0 ? [def.rival] : [])).forEach((q, i) => {
      const c = hues[q];
      html += `<li class="ai" style="${mpCardStyle(c)}"><i class="mp-base" aria-hidden="true"></i><span class="dot" style="background:${c}"></span><span class="mp-who"><small class="mp-sign">Computer rival</small><span class="nm">${signs[q] || 'Computer'}</span></span>`
        + `<span class="mp-tags">${plate(PERSONALITIES[(def.styles && def.styles[i]) || def.style].name)}${plate(DIFFICULTY[st.diff].label, 'lv')}</span></li>`;
    });
  } else if (teams) {
    // Two a side: the people on each team, then the computer in the empty places (in the colours they'll land in).
    for (const t of [0, 1]) {
      html += `<li class="mp-team t${t}"><span>Team ${t ? 'B' : 'A'}</span>${host ? '<small>tap a player to move them across</small>' : ''}</li>`;
      const on = people.filter((s) => st.teamOf[s.seat] === t);
      for (let n = 0; n < 2; n++) html += n < on.length ? person(on[n], LOOK_BASE.colors[t * 2 + n]) : cpu(t * 2 + n, true);
    }
    const away = NET.seats.filter((s) => !s.on);
    if (away.length) html += '<li class="mp-team"><span>Away</span></li>' + away.map((s) => person(s, '#5b6478', `Team ${st.teamOf[s.seat] ? 'B' : 'A'}`)).join('');
  } else {
    // (co-op: a person sharing the host's colony is in its colour; the host taps a person to move them across, in Versus)
    const horde = !!(st && st.horde), swap = host && (!colony || horde);
    for (const s of NET.seats) {
      const mate = coop.includes(s.seat);
      let li = person(s, mate ? hues[Math.max(0, seated.indexOf(NET.host))] : s.on ? LOOK_BASE.colors[k++ % 4] : '#5b6478', mate ? `co-op: shares ${esc(mpHostName())}'s colony` : horde && s.seat !== NET.host ? `co-op: a colony beside ${esc(mpHostName())}'s` : '');
      if (swap && s.seat !== NET.host) li = li.replace('<li class="', '<li class="mp-coop ');
      html += li;
    }
    if (people.length < 2 && !onlineFull()) html += mpOpenSeat(ai ? 'Takes a computer’s place' : '');
    for (let a = 0; a < ai; a++) html += cpu(k++ % 4, false);
    if (swap && people.length > 1) html += `<li class="mp-team mp-coophint"><small>${horde ? 'Horde: your partner lands beside you with a colony of their own (side by side), others share yours. Tap a player to have them share your colony instead, or to give them their own again' : 'Tap a player to have them share your colony (co-op), or to give them their own again'}</small></li>`;
  }
  mpBases();
  $('mp-players').classList.toggle('teams', teams);
  $('mp-count').textContent = `${people.length} here · ${colony && !(st && (st.horde || scenDefn)) ? 'one colony' : `${st && st.horde ? own.length : total} ${(st && st.horde ? own.length : total) === 1 ? 'colony' : 'colonies'}`}`;
  $('mp-players').style.setProperty('--n', Math.max(1, (html.match(/<li /g) || []).length - (html.match(/class="mp-team/g) || []).length));
  if (UI.mpLobbyHTML !== html || !$('mp-players').children.length) { $('mp-players').innerHTML = html; UI.mpLobbyHTML = html; }
  UI.mpCpuSlots = slots;
  cardPaint(); // (js/playercard.js: an open player card)
  if (host) for (const sel of $('mp-players').querySelectorAll('select.mp-doc')) sel.onchange = () => {
    const p = +sel.dataset.k;
    UI.menu.styles[p] = +sel.value; UI.mpDocK = p; UI.mpDocOpen = false;
    saveSettings(); sfx('click'); mpSendSettings(); renderLobby();
  };
  mpDocNote();
  // (co-op: someone seated, or moved across, since the settings were last sent round: send them again)
  if (host && st && JSON.stringify(coop) !== JSON.stringify(st.coop || [])) mpSendSettings();
  // (someone seated since the teams were last sent round: put them on one)
  if (host && teams && NET.seats.some((s) => st.teamOf[s.seat] === undefined)) mpSendSettings();
  if (host) for (const li of $('mp-players').querySelectorAll('li.mp-coop')) li.onclick = () => {
    const seat = +li.dataset.seat, T = UI.mpCoopOf || (UI.mpCoopOf = {});
    T[seat] = !mpCoopSeats().includes(seat);
    sfx('click'); mpSendSettings(); renderLobby();
  };
  mpRoleRow(coop.length > 0 && (host || coop.includes(NET.seat)));
  if (host && teams) for (const li of $('mp-players').querySelectorAll('li.mp-swap')) li.onclick = () => {
    const seat = +li.dataset.seat, T = UI.mpTeamOf || {}, to = 1 - (T[seat] ?? 0);
    if (NET.seats.filter((s) => T[s.seat] === to).length >= 2) { mpMsg('That team has two players already: move one of them across first.'); return; }
    T[seat] = to; UI.mpTeamOf = T; sfx('click'); mpSendSettings();
  };
  $('mp-sum').textContent = st ? st.sum : host ? mpSummary() : 'The host is setting up the game…';
  if (typeof scenLobbyRow === 'function') scenLobbyRow(host, st); // (the co-op scenario picker: js/scenarios.js)
  mpPlanet(st && !colony && !st.horde && !st.scen && Number.isInteger(st.shape) ? { ...st, players: Math.min(maxPlayers(st.shape), snapPlayers(st.shape, total, true)) } : st, hues); // (more people in than Players asks for: the planet they'll get, as mpGameOpts counts)
  $('mp-settings').hidden = !host;
  $('mp-start').hidden = !host;
  const room = mpRoom(st || { shape: UI.menu.shape || 0, shapeRnd: UI.menu.shapeRnd });
  let why = '';
  const gone = NET.seats.filter((s) => !s.on), H = NET.seats.find((s) => s.seat === NET.host), lost = !host && H && !H.on ? 'The host\'s connection dropped: waiting for them to come back.' : '';
  if (people.length < 2) why = lost || (gone.length ? `Waiting for ${mpAnd(gone.map((s) => s.name))} to come back: their connection dropped.${NET.pub && !onlineFull() ? ' The game is still on the list of open games.' : NET.shut ? '' : ` The room code is still ${NET.code}.`}` : '')
    || (NET.pub ? onlineWaiting() : NET.shut ? `Waiting for the others, but the room code lets nobody new in right now: press ${ON.left ? '“Let people in with the code”' : 'Private at the top'} to change that.` : `Waiting for the others: give them the room code ${NET.code}.`);
  else if (odd.length) why = 'You have different versions of the game: everyone refresh the page, then join again.';
  else if (st && st.scen && people.length !== 2) why = 'A co-op scenario is for two players: one of you has to leave, or pick None for a game with your own settings.';
  else if (total > room && !(st && st.scen)) why = `${st && !st.shapeRnd ? SHAPE_PRESETS[st.shape].name : 'That map type'} has room for ${room}: pick another map type in Change settings.`;
  $('mp-start').disabled = !!why;
  $('mp-lmsg').classList.remove('ok');
  // (Ready, on a relay that does it: js/polish3.js. The host may still start, with a second tap.)
  const unready = mpNotReady();
  if (!why && host && unready.length && performance.now() - P3.readyArm > 5000) why = `Waiting for ${mpAnd(unready.map((s) => s.name))} to be ready (or tap Start twice to start anyway).`;
  if (performance.now() - P3.readyArm > 5000) $('mp-start').textContent = 'Start game';
  if (host && !why && !unready.length) $('mp-lmsg').classList.add('ok');
  $('mp-lmsg').textContent = host && !why ? (unready.length ? mpReadyWords(unready) : 'Everyone is ready. You can start the game.') : host || people.length < 2 || odd.length ? why : lost || (netCan('prefs') && !(mpMe() || {}).ready ? (ON.again ? 'The game has changed: look it over, then tap Ready again.' : 'Tap Ready when you are ready: the host starts the game.') : 'Waiting for the host to start the game…');
  renderPrefs();
  mpDownLine();
  // The host's first look at the lobby: send the settings round. So does someone who has just become the host (the one
  // before has gone): Start plays what their own menu says, so that is what everyone must be looking at.
  if (!host) NET.hosted = false;
  else if (!st || !NET.hosted) { NET.hosted = true; mpSendSettings(); }
}

/** My own line is down, and this lobby may have changed since: it says so, and Start and Ready wait till it's back (NET.onLink). */
function mpDownLine() {
  const down = NET.state === 'lobby' && (!NET.ws || !!NET.downAt);
  $('mp-ready').disabled = down;
  if (!down) return;
  $('mp-start').disabled = true;
  $('mp-lmsg').classList.remove('ok');
  $('mp-lmsg').textContent = NET.downAt && Date.now() - NET.downAt > NET_SOON ? 'No connection to the multiplayer server for a while. Still trying to reconnect.' : 'Reconnecting… Your connection to the multiplayer server dropped.';
}

/**
 * Co-op: this person's role (Both, Economy or Military), in the lobby while they share a colony. It only filters which
 * alerts pop up for them (coopQuiet), never what they may do; kept on this device.
 */
function mpRoleRow(show) {
  const row = $('mp-role');
  row.hidden = !show;
  if (!show) return;
  const r = coopRole();
  for (const b of $('mp-roles').children) {
    b.classList.toggle('on', b.dataset.v === r); b.setAttribute('aria-checked', b.dataset.v === r ? 'true' : 'false');
    b.onclick = () => { coopSetRole(b.dataset.v); sfx('click'); mpRoleRow(true); };
  }
  $('mp-role-hint').textContent = r === 'econ' ? 'Combat alerts stay in the message log instead of popping up (losses and the Command Base still pop up). You can still do everything.'
    : r === 'mil' ? 'Building and economy alerts stay in the message log instead of popping up. You can still do everything.'
      : 'Every alert pops up. A role only picks which do: either of you can build, order and change anything.';
}

/** Player slot p's doctrine in the lobby (0 Random, 1 to 5): the host's own choice, or the settings it sent round. */
function mpSeatDoc(p) {
  if (NET.seat === NET.host) return menuSlotStyle(p);
  const st = NET.settings;
  if (st && Array.isArray(st.styles) && Number.isInteger(st.styles[p])) return st.styles[p];
  return st && Number.isInteger(st.style) ? st.style : 1;
}

/**
 * The places (player slots) the computer will take, as mpHostStart and the relay seat the game: the people in the lobby
 * first, in the order they sat down, or (teamOf: a team game) two a side, Team A in places 0 and 1; people away at the
 * start get no place. `total`: the colonies the settings ask for.
 */
function mpCpuSlots(total, teamOf) {
  const coop = mpCoopSeats(), on = NET.seats.filter((s) => s.on && !coop.includes(s.seat)), n = Math.max(total, on.length); // (co-op: the people sharing a colony take none)
  if (teamOf && n === 4) {
    const used = new Set();
    for (const t of [0, 1]) on.filter((s) => teamOf[s.seat] === t).slice(0, 2).forEach((s, i) => used.add(t * 2 + i));
    return [0, 1, 2, 3].filter((p) => !used.has(p));
  }
  return Array.from({ length: n - on.length }, (_, i) => on.length + i);
}

/** Can the lobby's doctrine line follow the mouse (see canHover)? */
const mpHover = () => typeof canHover === 'function' && canHover();

/**
 * The line under the lobby's list: the doctrine of the computer place last pointed at or tapped, in a sentence, with
 * How it plays for the whole of it. With a mouse it is always there (the first computer's until another is pointed
 * at) and keeps the height of the longest sentence, so pointing along the rows moves nothing; on a touch screen it
 * shows once a row is tapped, and closes again.
 */
function mpDocNote() {
  const el = $('mp-docnote'), slots = UI.mpCpuSlots || [], hover = mpHover();
  if (!slots.includes(UI.mpDocK)) { UI.mpDocK = hover && slots.length ? slots[0] : null; UI.mpDocOpen = false; }
  const k = UI.mpDocK;
  el.hidden = k == null;
  if (k == null) return;
  const d = docKeyOf(mpSeatDoc(k)), sign = (UI.mpSigns || CALLSIGNS)[k] || 'Computer';
  const btn = (what, label) => `<button type="button" class="m-docmore" data-doc="${what}">${label}</button>`;
  // (on a touch screen the row just tapped is right above: no callsign, and a × to close the line)
  const html = (hover ? `<span class="mp-docwho">${sign}</span> ` : '') + (UI.mpDocOpen ? docHTML(d) + ' ' + btn('less', 'Less') : mpDocLine(d) + ' ' + btn('more', 'How it plays')) +
    (hover ? '' : ` <button type="button" class="m-docmore" data-doc="close" aria-label="Close">×</button>`);
  if (el.innerHTML !== html) el.innerHTML = html;
  // (with a mouse: the height of the longest line, measured at this width)
  const key = hover ? el.offsetWidth + '|' + (UI.mpDocOpen ? 1 : 0) : '';
  if (el.dataset.sizedFor === key) return;
  el.dataset.sizedFor = key;
  el.style.minHeight = '';
  if (!hover || !el.offsetWidth) return;
  const probe = el.cloneNode(false);
  probe.removeAttribute('id'); probe.hidden = false;
  probe.style.cssText = `position:absolute;visibility:hidden;left:-9999px;top:0;min-height:0;width:${el.offsetWidth}px`;
  el.parentNode.appendChild(probe);
  let h = 0;
  for (const x of ['random', ...PERSONALITY_ORDER]) { probe.innerHTML = `<span class="mp-docwho">VIRIDIAN</span> ${mpDocLine(x)} ${btn('more', 'How it plays')}`; h = Math.max(h, probe.offsetHeight); }
  probe.remove();
  el.style.minHeight = h + 'px';
}
/** A doctrine in depth, for the lobby's line (How it plays): the name in bold, its voice, how it plays and its weak spot. */
function docHTML(k) {
  if (k === 'random') return `<b>Random:</b> ${DOCTRINE_RANDOM}`;
  const P = PERSONALITIES[isDoctrine(k) ? k : 'balanced'];
  return `<b>${docLabel(k)}:</b> <i>“${P.quote}”</i> ${P.play} <b>Weak spot:</b> ${P.weak}`;
}

/** A doctrine in a few words, for the lobby's line: "Warden (turtle): walls in, then pushes in force." */
function mpDocLine(d) {
  return d === 'random' ? `<b>Random:</b> ${DOCTRINE_RANDOM_TAG}.` : `<b>${docLabel(d)}:</b> ${PERSONALITIES[d].tag}.`;
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/** (the host) Change the settings: the usual new-game screen, set for a multiplayer game. */
function mpOpenSetup() {
  UI.mpSetup = true;
  UI.menu.unlimited = 0; // (Versus or Colony: Colony is co-op, everyone sharing the host's colony)
  $('screen-mp').hidden = true;
  showMenuView('setup', true);
}
/** ...and back to the lobby with them. */
function mpSetupDone() {
  UI.mpSetup = false;
  saveSettings();
  showMenuView('home');
  openMulti();
  mpSendSettings();
  renderLobby();
  UI.mpBackAt = performance.now();
}
/** Done or Back in Change settings pressed twice: the second press lands on the lobby's Start or Back, and is none. (By when it was made: a busy page hears of it late.) */
function mpTwice(e) { return e.timeStamp - (UI.mpBackAt || -1e9) < 900; }

/** (the host) Start: the settings with Random picked; everyone makes the same game from them. */
function mpHostStart() {
  const on = NET.seats.filter((s) => s.on); // (the host first: js/net.js)
  if (on.length < 2) return;
  const coop = mpCoopSeats().filter((k) => on.some((s) => s.seat === k)), own = on.filter((s) => !coop.includes(s.seat));
  const settings = mpMenuSettings(true, own.length);
  if (settings.landing && !UI.menu.start) UI.menu.seed = randomSeed(); // (the Global War with its landing sites left to chance: another planet next time, too)
  // Teams: Team A takes the first two colonies (one side of the map), Team B the other two; the computer fills the rest.
  let slots;
  if (settings.scen) {
    // A co-op scenario: seat 0 plays place 0, seat 1 place 1 (the host seat 0 unless swapped); the computer's after.
    if (on.length !== 2) return;
    const mate = on.find((s) => s.seat !== NET.host), first = settings.scen.swap ? mate.seat : NET.host, second = first === NET.host ? mate.seat : NET.host;
    if (SCENARIOS[settings.scen.id].crew) {
      // (one colony run by both: shared colony co-op, the second person seated after the colonies, as co-op Colony does)
      const cols = playerCount(settings.mode, settings.shape);
      slots = [first];
      while (slots.length < cols) slots.push(-1);
      slots.push(second);
      Object.assign(settings, { coop: [second], cols, coopCol: 0, slotsN: slots.length });
    } else {
      slots = [first, second];
      while (slots.length < settings.players) slots.push(-1);
      settings.coop = [];
    }
  } else if (settings.teams && settings.teamOf) {
    slots = [-1, -1, -1, -1];
    for (const t of [0, 1]) NET.seats.filter((s) => s.on && settings.teamOf[s.seat] === t).forEach((s, n) => { slots[t * 2 + n] = s.seat; });
  } else if (coop.length) {
    // Co-op: the colonies first (the host's first, then anyone with their own, then the computer's), then the people
    // sharing the host's colony, after them: the game hands those places the host's colony (S.crew: see mpOnStart).
    const cols = settings.mode === 'colony' ? playerCount('colony', settings.shape) : Math.max(settings.players, own.length);
    slots = own.map((s) => s.seat);
    while (slots.length < cols) slots.push(-1);
    for (const k of coop) slots.push(k);
    Object.assign(settings, { coop, cols, coopCol: 0, slotsN: slots.length });
  } else if (settings.horde) {
    // (Horde side by side, nobody sharing: the two colonies in the south-west and south-east places, the others empty)
    slots = own.map((s) => s.seat);
    while (slots.length < settings.players) slots.push(-1);
    settings.coop = [];
  } else settings.coop = [];
  if (!slots) slots = own.map((s) => s.seat); // (said outright: the relay's own order is by seat, and the host may have any)
  // Each colony's colour (the picks in the lobby: js/polish3.js), by place, so every device dresses them alike.
  const cols = settings.teams ? 4 : settings.cols || Math.max(settings.players, own.length);
  settings.look = mpLook(slots, cols);
  settings.gid = netRandomId(); // (the game's id: the host's restore point and the others' places, if it's ever resumed: js/mprestore.js)
  remNote(settings); // (for a rematch: js/rematch.js)
  netLobbySend({ t: 'start', settings, slots });
}

function mpLeaveLobby() {
  UI.mpResume = null;
  ON.key = ''; ON.ready = ON.again = ON.mine = false; // (in again, nothing has changed under a Ready: js/online.js onlineReady)
  if (NET.state === 'lobby') netLobbySend({ t: 'leave' });
  netClose();
  mpView('connect');
  mpMsg('');
}

/* ------------------------------------------------------------------ the game */

/**
 * The game every device builds from the start's settings `s` and the player slots people play (`humans`). The
 * doctrines the host picked are by place (player slot, `s.styles`); newGame takes them for its computer players in turn.
 */
function mpGameOpts(s, humans) {
  const total = snapPlayers(s.shape, Math.max(s.players, humans.length), true), cpus = Array.from({ length: total }, (_, p) => p).filter((p) => !humans.includes(p));
  return {
    seed: s.seed, difficulty: s.diff, mode: s.mode === 'colony' ? 'colony' : 'versus', size: s.size, rough: s.rough, rich: s.rich, shape: s.shape, nuke: !!s.nuke, mega: !!s.mega, // (Megastructures: a host from before them sent none, and had none)
    upWin: !!s.upWin, // (the Great Uplink win: a host from before it sent none, and had it off)
    supply: !!s.supply, // (Supply lines, part of Territories: a host from before them sent none, and had none)
    greenWin: s.mode === 'colony' && !s.horde && !!s.greenWin, // (co-op Colony's Made ready goal: a host from before it sent none, and had it off)
    biome: s.biome, biome2: s.biome2, players: total, style: docKeyOf(s.style),
    styles: Array.isArray(s.styles) ? cpus.map((p) => (Number.isInteger(s.styles[p]) ? docKeyOf(s.styles[p]) : undefined)) : undefined,
    // (The Murmur: as the host set them; a host from before the setting sent none, and had none.)
    // (the Upgrades setting: a host from before it sent none, and had the mode's own: Colony's Lab, Versus without)
    upgrades: UPGRADE_LEVELS.includes(s.upgrades) ? s.upgrades : undefined,
    events: !!s.events, bloomTide: s.bloomTide !== false, carrierDrop: s.carrierDrop !== false, eclipse: s.eclipse !== false, floodSeason: s.floodSeason !== false, movingNight: !!s.movingNight, localStorms: !!s.localStorms, caves: !!s.caves, landing: s.landing, /* (the Global War's landing sites, as the host drew them; a host from before them sent none: the planet's own) */ murmur: murmurLevelOk(s.murmur) ? s.murmur : 'off', victory: s.victory, humans, teams: !!s.teams, mods: s.mods,
    scars: scarsOk(s.scars) ? s.scars : 'off', // (a host from before War scars sent none, and had none)
    // (Horde co-op: side by side, or a shared colony with how many running it: see mpHordeSettings)
    horde: s.horde && typeof s.horde === 'object' ? { level: s.horde.level, goal: s.horde.goal, pair: !!s.horde.pair, crew: s.horde.crew | 0 } : undefined,
    scen: s.scen && typeof s.scen === 'object' && typeof s.scen.id === 'string' ? { id: s.scen.id } : undefined, // (a co-op scenario: js/scenarios.js)
    ...(s.fog === true ? { fog: true } : {}), // (Fog of war)
    ...(s.advanced === true ? { advanced: true } : {}), // (Titanium: a host from before it sent none, and had none)
  };
}

/**
 * The host pressed Start: a three-second countdown on every device, then the game (mpOnStart). It's a show and nothing
 * more: the start's message is the same everywhere, what the others' games send meanwhile is held (mpLaunchHold, asked by
 * netIn) and taken in as ours begins, and the lockstep waits for the last one in. None for a game under way (a reloaded page, a
 * reconnect), one resumed from a restore point, or a page in the background, whose timers the browser slows.
 */
const LAUNCH = { on: false, m: null, held: [], t: 0, n: 0 };
const LAUNCH_FROM = 3, LAUNCH_GO = 450;
function mpLaunch(m) {
  if (LAUNCH.on) return;
  const s = m.settings || {};
  if (s.cg) { if (typeof cgmOnStart === 'function') cgmOnStart(m); return; } // (a Contingency campaign: js/contingency-mp-ui.js)
  if (MP.on || MPJ.on || NET.me < 0 || NET.fresh || s.resume || document.hidden) { mpOnStart(m); return; }
  Object.assign(LAUNCH, { on: true, m, held: [], n: LAUNCH_FROM, end: performance.now() + LAUNCH_FROM * 1000 + LAUNCH_GO });
  const el = $('mp-launch'), look = typeof s.look === 'string' ? s.look : Array.isArray(s.look) ? s.look.join('') : '0123';
  // (each colony on its side: teams across from each other, allies in a scenario together; else half and half)
  const cols = clamp(s.cols || (s.mode === 'colony' && !s.horde ? 1 : s.players || 2) | 0, 1, 8), rows = [[], []];
  const def = s.scen && typeof SCENARIOS !== 'undefined' ? SCENARIOS[s.scen.id] : null;
  for (let k = 0; k < Math.max(cols, m.players.length); k++) { // (the relay lists the computer's places only when some follow)
    const P = m.players[k], c = LOOK_BASE.colors[+(look[k] ?? k)] || LOOK_BASE.colors[k % 4];
    if (k >= cols && !P) continue;
    const share = k >= cols, side = share ? 0 : def ? (P ? 0 : 1) : s.teams ? (k < 2 ? 0 : 1) : s.horde ? (P ? 0 : 1) : k % 2;
    if (s.horde && !P) continue;
    rows[side].push(`<li style="${mpCardStyle(share ? LOOK_BASE.colors[+(look[s.coopCol || 0] ?? 0)] : c)}" class="${k === NET.me ? 'me' : ''}"><i class="mp-base"></i><span><small>${P ? (share ? 'Co-op partner' : mpSignOf(c)) : 'Computer'}</small><b>${P ? medalHtml((NET.seats.find((q) => q.seat === P.seat) || {}).ic) : ''}${esc(P ? P.name : LOOK_BASE.signs[+(look[k] ?? k)] || 'Computer')}</b></span></li>`);
  }
  mpBases();
  for (let c = 0; c < 4; c++) el.style.setProperty('--mpb' + c, $('screen-mp').style.getPropertyValue('--mpb' + c));
  $('ml-l').innerHTML = rows[0].join(''); $('ml-r').innerHTML = rows[1].join('');
  $('ml-bg').style.backgroundImage = $('mp-bg').style.backgroundImage;
  const P = SHAPE_PRESETS[s.shape] || {}, own = mapLook(s.shape), B = BIOMES[own || s.biome] || {};
  $('ml-map').textContent = def ? def.name : P.name || '';
  $('ml-sub').textContent = [def ? P.name : '', own === 'seafloor' ? B.kind : B.name, `Planet #${s.seed}`].filter(Boolean).join(' · ');
  $('ml-eye').textContent = 'Landing';
  el.classList.remove('go', 'out');
  if (document.activeElement) document.activeElement.blur(); // (no key presses the lobby's buttons under it)
  $('mp-card').inert = true;
  el.hidden = false;
  mpLaunchTick();
}
function mpLaunchTick() {
  if (!LAUNCH.on) return;
  const el = $('mp-launch'), b = $('ml-n');
  if (LAUNCH.n > 0) {
    b.textContent = LAUNCH.n; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
    const r = $('ml-ring'); r.classList.remove('run'); void r.getBoundingClientRect(); r.classList.add('run');
    sfx('countdown', null, null, LAUNCH.n);
    LAUNCH.n--;
    LAUNCH.t = setTimeout(mpLaunchTick, 1000);
    return;
  }
  b.textContent = 'Go'; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
  $('ml-eye').textContent = 'Touchdown';
  el.classList.add('go');
  sfx('countgo');
  LAUNCH.t = setTimeout(mpLaunchGo, LAUNCH_GO);
}
/** The countdown's over (or cut short): the game, and everything that came in for it meanwhile. */
function mpLaunchGo() {
  if (!LAUNCH.on) return;
  clearTimeout(LAUNCH.t);
  const m = LAUNCH.m, held = LAUNCH.held;
  Object.assign(LAUNCH, { on: false, m: null, held: [] });
  $('mp-card').inert = false;
  const el = $('mp-launch');
  if (NET.state !== 'game') { el.hidden = true; return; } // (the connection was given up meanwhile)
  try { mpOnStart(m); for (const x of held) mpIn(x); } finally {
    el.classList.add('out');
    setTimeout(() => { if (!LAUNCH.on) el.hidden = true; }, 700);
  }
}
/** (netIn) A message for a game still counting down: kept for it. True: held. */
function mpLaunchHold(m) {
  if (!LAUNCH.on) return false;
  LAUNCH.held.push(m);
  if (performance.now() > LAUNCH.end + 1500) mpLaunchGo(); // (a page put in the background mid-count: its timers crawl)
  return true;
}
/** The countdown called off (the room was lost). */
function mpLaunchStop() { clearTimeout(LAUNCH.t); Object.assign(LAUNCH, { on: false, m: null, held: [] }); $('mp-card').inert = false; $('mp-launch').hidden = true; }

/** The start (from the relay): make the game, or (a reloaded page) ask for it. */
function mpOnStart(m) {
  if (MP.on || MPJ.on) return; // (a reconnect brings the start again)
  const me = NET.me;
  if (me < 0) return;
  const s = m.settings, coop = !!(s && s.slotsN);
  applyLook(s && s.look); // (the colours picked in the lobby, before anything is made: js/polish3.js)
  // (co-op through a relay from before co-op, which seats no more than four places: it got the places wrong)
  if (coop && m.players.length !== s.slotsN) {
    netClose(); netRemember(false);
    if ($('screen-mp').hidden) openMulti();
    mpView('connect');
    mpMsg('The multiplayer server needs an update for this co-op game (four colonies and a partner): try it with fewer colonies.');
    return;
  }
  if (s && s.resume) { if (mprOnStart(m)) return; } // (a game resumed from the host's restore point: js/mprestore.js)
  mprNewGame(s);
  // The places people play: the colonies, then (co-op) the people sharing the host's colony.
  const people = m.players.map((P, k) => (P ? k : -1)).filter((k) => k >= 0);
  const humans = coop ? people.filter((k) => k < s.cols) : people;
  MP.onSnap = mpSnapLoaded;
  MP.onEvent = mpEvent;
  MP.onOrder = coopOrder;
  MP.onPeer = coopPeer;
  coopReset();
  if (NET.fresh) {
    // A reloaded page: the game comes from the others (the computer runs our colony till we've caught up).
    UI.mpRejoining = false;
    openMulti();
    mpView('joining');
    MP.onSnap = mpSnapLoaded;
    mpJoin({ me, send: netSend, speed: 1 });
    MP.onSnap = mpSnapLoaded; MP.onEvent = mpEvent; MP.onOrder = coopOrder; MP.onPeer = coopPeer;
    return;
  }
  closeMulti();
  closePicker(false);
  newGame(mpGameOpts(s, humans));
  m.players.forEach((P, k) => { if (P && k < S.players.length && (!coop || k < s.cols)) S.players[k].name = P.name; });
  if (coop) {
    // Shared colony co-op: who runs which colony, by place (the same on every device: it's part of the game).
    S.crew = m.players.map((P, k) => (P ? { n: String(P.name || 'Player').slice(0, 16), c: k < s.cols ? k : s.coopCol } : null));
    const col = S.players[s.coopCol];
    col.name = S.crew.filter((c) => c && c.c === s.coopCol).map((c) => c.n).join(' & ').slice(0, 40);
  }
  mpStart({ me, humans: people, send: netSend });
  MP.onSnap = mpSnapLoaded; MP.onEvent = mpEvent; MP.onOrder = coopOrder; MP.onPeer = coopPeer;
  enterGame();
  updateHUD();
  placeMinimap();
  const others = m.players.filter((P, k) => P && k < S.players.length && (!coop || k < s.cols) && k !== ME && foes(k, ME)).map((P) => P.name);
  const ai = S.players.filter((P) => P.ai && !P.absent && foes(P.id, ME)).length;
  const ally = S.teams ? S.players.find((P) => allies(P.id, ME)) : null;
  const mates = coop ? coopMates().map(coopName) : [];
  if (S.scen && typeof scenBriefing === 'function') postMsg(ME, scenBriefing(), 0, 0, 'info'); // (a co-op scenario: my job, my partner's)
  else if (mates.length) {
    const vs = mpAnd([...others, ai ? `${ai} computer rival${ai > 1 ? 's' : ''}` : ''].filter(Boolean));
    postMsg(ME, `Co-op: you and ${mpAnd(mates)} run one colony together${S.mode === 'colony' ? '' : vs ? `, against ${vs}` : ''}. Either of you can build, order and change anything; your cursors show on each other's map, and . (or Ping) marks a spot for both of you.`, 0, 0, 'info');
  } else postMsg(ME, `Multiplayer: you against ${mpAnd([...others, ai ? `${ai} computer rival${ai > 1 ? 's' : ''}` : ''].filter(Boolean))}${ally ? `, with ${ally.name || 'a computer ally, ' + callsign(ally.id, true) + ','} on your side` : ''}. Your bots have landed: start building.`, 0, 0, 'info');
  if (S.horde && !S.scen) postMsg(ME, hordeBriefing(), 0, 0, 'info'); // (Horde: the Maw, the first wave, the goal)
  doctrineLines();
  modsBriefing();
  $('br-title').textContent = S.scen ? scenDef().name : 'Before you start';
  showBriefing(S.scen ? scenLog() : landingLog());
}

/** The game was replaced (a reloaded page got it, or this device went astray and got the host's). */
function mpSnapLoaded() {
  if (!UI.inGame) {
    closeMulti();
    enterGame();
    updateHUD();
    placeMinimap();
    toast('You\'re back in the game: the computer kept your colony going and hands it back once you\'ve caught up.', 'info');
    return;
  }
  bakeMap();
  closeSheet();
}

/** Something happened to a player: tell everyone. */
function mpEvent(kind, x) {
  if (!UI.inGame || (x && x.p === MP.me && mpBroken())) return; // (stopped by an error: the banner says how it stands with me)
  const who = x && x.p >= 0 ? mpWho(x.p) : '';
  // (co-op: a partner gone leaves the colony with the one still here; it's the computer's only once everyone's gone)
  const mate = x && x.p !== MP.me && S.crew && mpCol(x.p) === ME;
  if (kind === 'drop') {
    if (x.p === MP.me) toast(coopMates().some((q) => !mpAINow(q)) ? 'Your connection dropped: your partner keeps the colony going until you\'re back.' : 'Your connection dropped: the computer runs your colony until you\'re back.', 'warn');
    else toast(mate ? `${who} lost the connection or left: you run the colony alone until they're back.` : `${who} lost the connection or left: the computer runs their colony until they're back.`, 'warn');
  } else if (kind === 'rejoin') toast(x.p === MP.me ? 'You\'re back: your colony is yours again.' : mate ? `${who} is back, running the colony with you again.` : `${who} is back and running their colony again.`, 'good');
  else if (kind === 'desync' && typeof console !== 'undefined') console.warn('Terrafall: the games differed; the host is sending its game.', x);
}

/** Names in a line: A, B and C. */
function mpAnd(names) { return names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(' and '); }
/** Person p's name (a lockstep player): their own in co-op, else their colony's. */
function mpWho(p) { return S && S.crew && S.crew[p] ? S.crew[p].n : playerName(p); }

/** Who's connected changed (in a game): nothing to show here (the banner and the drops cover it). */
function mpPresence() { mpPresence3(); } // (who's reconnecting: js/polish3.js)

/**
 * Fallen allies (FALLEN), every frame: whose colony this device commands (ME): its own, or, while it's down and a
 * teammate lets it help (ORDERS.lend), that teammate's, the whole interface with it (as in shared colony co-op); back
 * to its own once it's back or the teammate takes it back. And the body's `fallen` class: down and only watching, the
 * build bar and the panels' buttons are hidden (as in Observer mode).
 */
function fallenTick() {
  if (!UI.inGame || !S) { document.body.classList.remove('fallen'); return; }
  if (MP.on && !MPJ.on && typeof mpOrderCol === 'function') {
    const want = mpOrderCol(MP.me), was = ME;
    if (want !== ME && S.players[want]) {
      ME = want;
      UI.sel = []; if (typeof refreshSelection === 'function') refreshSelection();
      const own = mpCol(MP.me);
      toast(want !== own ? `You're helping command ${playerName(want, true)}'s colony: your orders go to it until your base is retaken.`
        : S.players[own].out ? `${playerName(was)} has taken command of their colony back: you're watching again.` : 'Your Command Base was retaken: you\'re back in command of your own colony!', want !== own || !S.players[own].out ? 'good' : 'info');
    }
  }
  const P = S.players[ME];
  document.body.classList.toggle('fallen', !!(P && P.out && P.down && S.winner < 0 && !UI.watch));
}

/** The game stopped on an error (mpBroken in js/lockstep.js): the banner's words, and the host's button. */
function mpBrokenSay() {
  if (mpBroken() === 'here') return ['An error stopped the game here; the others play on. Reload the page and choose Rejoin.', ''];
  if (S.contingency) return ['An error stopped the battle for everyone. One of you: reload the page and choose Rejoin. About a minute later the battle begins again.', '']; // (js/contingency-mp-play.js)
  const said = 'An error stopped the game for everyone.', back = mpBrokenPoint();
  if (!mpIsHost()) return [`${said} ${mpWho(mpHost())} (host) can go back to a restore point.`, ''];
  return back ? [`${said} Your last restore point: ${mprAgo(back)}.`, MP.vote ? '' : 'Ask to go back'] : [`${said} There is no restore point on this device to go back to.`, ''];
}
/** The host's latest restore point of this game, if there is one. */
function mpBrokenPoint() { return S.contingency ? null : MPR.points.find((e) => e.time <= S.time + 1e-6) || null; }
function mpBrokenBack() { const e = mpIsHost() && mpBrokenPoint(); if (e) mpRollAsk(e.json, e.time); }

/** The banner's line about a fallen ally (FALLEN) for this device, and the survivor's button: [text, button, lend args]. */
function fallenBanner() {
  const P = S.players[ME];
  if (!S.teams || S.winner >= 0) return null;
  if (MP.on && mpCol(MP.me) !== ME && isDown(mpCol(MP.me))) return [`Your base is down: you're helping command ${playerName(ME, true)}'s colony until it's retaken.`, '', null];
  if (P && P.out && P.down) {
    const mates = teamUp(ME), who = mates.length ? mates.map((q) => playerName(q)).join(' or ') : 'your team';
    return [S.horde ? `Your Command Base was destroyed: you watch until ${who} holds the ruin to retake it.` : `Your Command Base was captured: you watch until ${who} captures it back.`, '', null];
  }
  if (P && P.out) return null;
  const down = S.players.filter((Q) => Q.id !== ME && Q.down && allies(Q.id, ME));
  if (!down.length) return null;
  const Q = down[0], helping = Q.help === ME;
  // (the option to let them help: multiplayer, a person's colony, and this device's own)
  const can = MP.on && mpCol(MP.me) === ME && MP.humans.some((q) => mpCol(q) === Q.id && !mpAINow(q));
  const what = S.horde ? 'hold its ruin to retake it' : 'capture it back';
  return [helping ? `${playerName(Q.id)} is down and helping command your colony.` : `${playerName(Q.id)}'s Command Base is lost: they watch until you ${what}.`,
    can ? (helping ? 'Take command back' : `Let ${playerName(Q.id)} help command`) : '', can ? [Q.id, !helping] : null];
}

/**
 * A game nobody touches (left open, everyone gone): after IDLE.MS with no input on any player's device it's paused for
 * everyone with the ordinary pause, and any player's input goes on with it. Moving the mouse or the camera is input, so
 * a game someone watches runs on. Each device says it has had none in its turn packets (MP.away: a mark beside the
 * orders, never one of them), so all of them know; the host's sends the pause. (A device whose page is in the background
 * runs no frames: the others wait, then the computer takes its colony over, and it isn't asked.)
 */
const IDLE = { MS: 15 * 60e3, at: 0, sent: 0, test: false }; // (at: the last input here. test: a browser under automation is never idle, unless a test of this says so)
for (const k of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']) window.addEventListener(k, () => { IDLE.at = Date.now(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { IDLE.at = Date.now(); }); // (come back to)
function mpIdleTick() {
  const now = Date.now();
  if (!MP.on || MPJ.on || !UI.inGame || S.winner >= 0 || (navigator.webdriver && !IDLE.test)) { IDLE.at = now; MP.away = false; return; }
  MP.away = now - IDLE.at >= IDLE.MS;
  if (now - IDLE.sent < 3000) return; // (a word on its way)
  if (MP.paused ? MP.pausedIdle && !MP.away : MP.away && mpIsHost() && mpLive().every((p) => MP.still[p])) { IDLE.sent = now; mpPause(!MP.paused, true); }
}
function mpIdleWords() { const m = Math.max(1, Math.round(IDLE.MS / 60e3)); return `Paused: nobody has touched the game for ${m} minutes. Move the mouse or press a key to go on.`; }

/** Every frame in a game: the banner over the map. */
function mpBannerTick() {
  mpIdleTick();
  const el = $('mp-banner');
  fallenTick();
  const fb = UI.inGame && S ? fallenBanner() : null;
  UI.bannerLend = null;
  if (!MP.on) {
    // (single player: only a fallen ally's line, in a team game with a computer ally)
    el.hidden = !fb;
    if (fb) { $('mp-banner-text').textContent = fb[0]; el.classList.remove('wait'); $('mp-banner-btn').hidden = true; }
    return;
  }
  if (!UI.inGame) { el.hidden = true; return; }
  if (UI.mpPauseSaid !== MP.paused && !$('screen-pause').hidden) mpSyncPauseMenu(); // (paused, or going on again, with the menu open: its button says the other thing now)
  let text = '', btn = '', wait = false;
  const P = S.players[ME];
  if (MP.paused && MP.pausedIdle) { text = mpIdleWords(); btn = 'Resume'; }
  else if (MP.paused) { text = `Paused by ${MP.pausedBy >= 0 ? (MP.pausedBy === MP.me ? 'you' : mpWho(MP.pausedBy)) : 'a player'}`; btn = 'Resume'; }
  else if (MPJ.on) { text = 'Catching up with the others…'; wait = true; } // (asking for their game: mpAsk)
  else if (fb && (fb[1] || (P && P.out))) { text = fb[0]; btn = fb[1]; UI.bannerLend = fb[2]; }
  else if (P && P.out) text = 'Your colony is out of the game. You\'re watching the rest.';
  else if (mpAINow(MP.me)) { text = mpBehind() > 2 ? 'Catching up with the others…' : 'Taking your colony back…'; wait = true; }
  else if (!MP.linkOK && NET.state === 'game' && NET.downAt && Date.now() - NET.downAt > NET_SOON) { text = 'No connection to the multiplayer server for a while. Still trying to reconnect.'; wait = true; }
  else if (!MP.linkOK && NET.state === 'game') { text = NET.tries > 1 ? `Reconnecting… (try ${NET.tries})` : 'Reconnecting…'; wait = true; }
  else if (MP.stalled > 0.8 && MP.waitFor.length) {
    const late = MP.waitFor.filter((p) => p !== MP.me), names = mpAnd(late.map((p) => mpWho(p) + (mpReconnecting(p) ? ' (reconnecting)' : '')));
    // (the time has run out, and the word that lets them go is on its way: no new countdown from the one that starts over)
    const left = late.every((p) => MP.letGo.includes(p)) ? 0 : Math.max(0, Math.ceil(mpPatience() - MP.stalled)), when = left ? `in ${left} s` : 'very soon';
    const mates = late.every((p) => S.crew && mpCol(p) === ME); // (co-op: a partner gone leaves the colony with me)
    text = !late.length ? 'Your connection is slow: the game is waiting for it…' // (only my own orders are missing)
      : `Waiting for ${names}` + (MP.stalled > 4 ? (mates ? ` (continuing without them ${when})` : ` (the computer takes over ${when})`) : '…');
    wait = true;
  }
  if (mpBroken()) { [text, btn] = mpBrokenSay(); wait = false; UI.bannerLend = null; }
  el.hidden = !text;
  if (!text) return;
  $('mp-banner-text').textContent = text;
  el.classList.toggle('wait', wait);
  $('mp-banner-btn').hidden = !btn;
  if (btn) $('mp-banner-btn').textContent = btn;
}

/** The pause menu in a multiplayer game: it doesn't stop the game (Pause for everyone does). */
function mpSyncPauseMenu() {
  const on = MP.on;
  $('p-title').textContent = on ? 'Menu' : 'Paused';
  $('p-resume').textContent = on ? 'Back to the game' : 'Resume';
  $('p-mppause').hidden = !on;
  $('p-plan').hidden = on || !!UI.watch; // (Plan while paused: single player; nothing to order while observing)
  UI.mpPauseSaid = MP.paused;
  if (on) $('p-mppause').textContent = MP.paused ? 'Resume the game for everyone' : 'Pause the game for everyone';
  const kept = on && S && S.crew && coopMates().some((q) => !mpAINow(q)); // (co-op: the partner keeps the colony)
  $('p-quit').textContent = on ? (UI.mpQuitArm ? (kept ? 'Tap again to leave: your partner keeps the colony' : 'Tap again to leave: the computer takes over your colony') : 'Leave the game') : 'Save & quit';
  $('p-quit').classList.toggle('p-arm', on && !!UI.mpQuitArm); // (the long line: a row of its own)
  $('p-saved').hidden = on;
  if (typeof cgmPauseMenu === 'function') cgmPauseMenu(); // (in a battle of a shared campaign: js/contingency-mp-play.js)
}

/** Leave a multiplayer game for the main menu (the others' computers run my colony from here). */
function mpQuit() {
  if (MP.on && !(S && S.winner >= 0)) mpLeave(); else mpStop();
  const id = NET.id;
  setTimeout(() => { if (NET.id === id) netClose(); }, 300); // (a moment for the word to get out; not the next game's line, if that's quicker)
  netRemember(false);
  UI.mpQuitArm = false;
}

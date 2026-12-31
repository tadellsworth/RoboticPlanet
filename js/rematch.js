'use strict';
/*
 * Rematch after a multiplayer game (the owner, Dec 31 2026). A room whose game has begun never goes back to its lobby (relay/src/index.js),
 * so a rematch is a new room: the host's page makes up its code, tells the others over the old one, and opens it with the same settings,
 * planet, teams and colors. On the others' end screens Rematch lights up then: one press and they're in its lobby, where they press Ready.
 * The word goes as a chat line (its id carries the code), which the relay passes on after a game too; a page from before this shows the line.
 * Not for a Contingency campaign, nor a game resumed from a restore point. Screens only: nothing here touches the game's state.
 */
const REM = { offer: null, colour: -1, first: false, code: '', tries: 0, team: null, coop: null };
const REM_KEY = 'terrafall.rematch', REM_ID = /^rm\.([A-Z2-9]{5})\./, REM_TRIES = 6;

/** (the host, at Start: mpHostStart) What a rematch needs: the menu as it was and who was on which side, by name. Kept for this tab, so a reload doesn't lose it. */
function remNote(settings) {
  const name = (k) => (NET.seats.find((s) => s.seat === +k) || {}).name, by = (T) => Object.keys(T || {}).filter(name).map((k) => [name(k), T[k]]);
  const o = { gid: settings.gid, menu: UI.menu, seed: settings.seed, shape: settings.shape, biome: settings.biome, team: by(settings.teams ? settings.teamOf : null), coop: by(UI.mpCoopOf) };
  try { sessionStorage.setItem(REM_KEY, JSON.stringify(o)); } catch (e) { /* storage blocked: no rematch */ }
}
/** What was noted for the game on the screen, if this page hosted it. */
function remMine() {
  const s = NET.startMsg && NET.startMsg.settings;
  try { const o = JSON.parse(sessionStorage.getItem(REM_KEY) || 'null'); return o && o.menu && s && s.gid && o.gid === s.gid ? o : null; } catch (e) { return null; }
}
/** Can this multiplayer game have one? */
function remCan() { const s = NET.startMsg && NET.startMsg.settings; return MP.on && !!S && !S.contingency && !!s && !s.cg && !s.resume; }

/** The end screen's button in a multiplayer game (syncRematch, js/polish.js). */
function remSync(b) {
  b.hidden = !remCan();
  const mine = remMine(), o = REM.offer && REM.offer.gid === (NET.startMsg && NET.startMsg.settings.gid) ? REM.offer : null;
  b.textContent = mine ? 'Rematch' : o ? `Join ${o.name}'s rematch` : 'Rematch: the host starts it';
  b.disabled = !mine && !o;
  b.classList.toggle('primary', !!o && !mine); $('o-new').classList.toggle('primary', !o || !!mine); // (one bright button)
  b.title = mine ? 'Opens a new lobby with the same planet and settings, and asks the others to join' : o ? 'The same planet and settings again' : 'This button lights up when the host starts a rematch';
}

/** Rematch pressed. */
function remGo() {
  if (!remCan()) return;
  const mine = remMine(), o = REM.offer, me = NET.seats.find((s) => s.seat === NET.seat);
  if (!mine && !o) return;
  if (!netUp()) { sfx('error'); toast('The connection is down. Try again in a moment.', 'warn'); return; }
  sfx('click');
  const code = mine ? netRandomCode() : o.code, name = netName() || (me && me.name) || 'Player';
  if (mine) netRaw(JSON.stringify({ t: 'chat', text: `Rematch? Join my new game: ${code}`, id: `rm.${code}.${Date.now().toString(36)}` }));
  Object.assign(REM, { offer: null, colour: me && Number.isInteger(me.color) ? me.color : -1, first: true, code, tries: mine ? 0 : REM_TRIES, team: mine && mine.team.length ? new Map(mine.team) : null, coop: mine && mine.coop.length ? new Map(mine.coop) : null });
  $('screen-over').hidden = true;
  mpStop(); netClose(); netRemember(false); // (the game is over: nobody's colony is left standing)
  toMenu();
  if (mine) {
    // (what was left to chance stays as it fell: the same planet)
    Object.assign(UI.menu, mine.menu, { seed: mine.seed }, mine.menu.shapeRnd ? { shapeRnd: 0, shape: mine.shape } : {}, mine.menu.biomeRnd ? { biomeRnd: 0, biome: Math.max(0, BIOME_ORDER.indexOf(mine.biome)) } : {});
    UI.mpTeamOf = {}; UI.mpCoopOf = {};
    syncMenu();
  }
  openMulti();
  netConnect(code, mine ? { create: true, name } : { name });
  mpGoing(mine ? 'host' : 'join', mine ? 'Making a room…' : 'Joining…');
}

/** (chatIn) A chat line that says the host has a rematch: true, it isn't shown as a line. */
function remHear(m) {
  const hit = REM_ID.exec(m.id || '');
  if (!hit) return false;
  if (!remCan() || P3.muted.has(m.by)) return true;
  const P = NET.startMsg.players.find((x) => x && x.seat === m.by);
  if (!P) return true;
  REM.offer = { gid: NET.startMsg.settings.gid, code: hit[1], name: String(P.name || 'the host').slice(0, 16) };
  if (!$('screen-over').hidden) { syncRematch(); sfx('click'); }
  return true;
}

/** (NET.onLobby) In the new room: my color again, and (the host) each one back on their side as they come in. */
function remLobby() {
  if (!REM.code || NET.code !== REM.code) return;
  REM.tries = 0;
  if (REM.first) { REM.first = false; if (REM.colour >= 0 && netCan('prefs')) netLobbySend({ t: 'prefs', color: REM.colour }); }
  if (NET.seat !== NET.host) return;
  for (const [was, now] of [[REM.team, 'mpTeamOf'], [REM.coop, 'mpCoopOf']]) if (was) for (const s of NET.seats) if (was.has(s.name)) { (UI[now] || (UI[now] = {}))[s.seat] = was.get(s.name); was.delete(s.name); }
}
/** (NET.onError) The room isn't there yet: the host's page is still making it. True: another try is on its way. */
function remRetry(why) {
  if (why !== 'none' || !REM.tries || NET.code !== REM.code) return false;
  REM.tries--;
  const id = NET.id, name = NET.name;
  setTimeout(() => { if (NET.id === id && NET.state === 'off' && !$('screen-mp').hidden) { netConnect(REM.code, { name }); mpGoing('join', 'Joining…'); } }, 1000);
  return true;
}

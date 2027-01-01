'use strict';
/*
 * Polish round 3: interface only. Nothing here is read by js/sim.js or kept in hashState: the Daily Planet starts an
 * ordinary game from settings worked out from the date (the same on every device), and chat, pings, Ready and the
 * colour picks go through the relay as messages that are not orders (see relay/src/index.js, caps).
 *  - The Daily Planet: one planet a day (UTC), the same for everyone: a card on the main menu, and the best time to win
 *    it kept on this device (DAILY_KEY). The Weekly Planet beside it: js/weekly.js.
 *  - Chat in a multiplayer game (Enter, or Chat on the bar) and in the lobby: everyone or (with teammates) the team,
 *    the last lines kept, Mute on the chat box. Plain text only. A Contingency campaign with others has it all the way:
 *    in its room, on the globe and in its battles, whoever is where (chatAt).
 *  - Pings for the team (js/coop.js): Alt+click on the map or the minimap, a long press on the minimap, . or Ping.
 *  - The lobby: Ready for each player (the host starts when everyone's ready, or taps twice to start anyway) and each
 *    player's colour, no two the same; the host's start carries them (settings.look) so every device agrees.
 *  - Reconnecting: who the relay says has lost their connection, on the waiting banner and in a line when they're back.
 */

const P3 = { chat: [], chatOpen: false, team: false, seen: new Set(), lastShown: 0, readyArm: 0, look: '0123', away: new Map(), lp: null, at: '', code: '', typed: 0, carry: null, muted: new Map() }; // (muted: the seats whose chat this device hides, and their names: js/online.js)
const DAILY_KEY = 'terrafall.daily', DAILY_KEEP = 60;
const CHAT_KEEP = 40, CHAT_SHOW = 6, CHAT_FADE = 12000, CHAT_MAX = 140;
const CHAT_MUTE_KEY = 'terrafall.chatMute';
/** The colours a player can pick in the lobby: the four teams' (art for each exists: TEAM_ART). */
const LOOK_BASE = { colors: PLAYER_COLORS.slice(), names: RIVAL_NAMES.slice(), signs: CALLSIGNS.slice() };

/* ------------------------------------------------------------------ the Daily Planet */

/** Today's date (UTC), as 2026-11-21: the Daily Planet changes at midnight UTC, for everyone at once. */
function dailyDate(ms) { return new Date(ms === undefined ? Date.now() : ms).toISOString().slice(0, 10); }
function dailyHash(s) {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}
/*
 * What a Daily Planet is picked from: the map types that take two or three colonies (by their numbers in SHAPE_PRESETS,
 * which never move; not the 2 vs 2 ones), the biomes and the doctrines. Written out, not read off the game's own lists:
 * the date's hash picks by place, so one map type more in the list would make every day another planet, today's too, in
 * the middle of the day it went live. NEVER EDIT a list whose `from` has come: to bring a new map type or biome in, add a
 * line with the whole new lists and a `from` still to come. (tools/weekly-test.js checks it, and says what is left out.)
 */
const DAILY_POOLS = [
  { from: '2026-11-21', shapes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17, 18, 20, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37],
    biomes: ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'lunar', 'alien', 'springs', 'tropical'], docs: ['balanced', 'turtle', 'raider', 'rusher', 'tycoon'] },
];
function dailyPool(date) { return DAILY_POOLS.filter((p) => p.from <= date).pop() || DAILY_POOLS[0]; }
/**
 * The day's game: the options startNewGame takes, all from the date. Versus on Normal, one or two computer rivals,
 * the map type, biome, ground, resources and doctrines picked by the date's hash; no challenge modifiers.
 */
function dailySetup(date) {
  const r = (k, n) => dailyHash(date + '|' + k) % n, pool = dailyPool(date);
  const shape = liveShape(pool.shapes[r('shape', pool.shapes.length)]), sh = SHAPE_PRESETS[shape]; // (a map type taken out since: the one standing in for it)
  const lo = minPlayers(shape), hi = maxPlayers(shape);
  const players = lo >= 3 ? lo : hi >= 3 && !sh.v12 && !sh.pair4 && r('ffa', 3) === 0 ? 3 : 2;
  // (each rival a different doctrine: the doctrines in an order from the date)
  const styles = pool.docs.slice().sort((x, y) => dailyHash(date + '|doc|' + x) - dailyHash(date + '|doc|' + y)).slice(0, 3);
  return {
    seed: 1 + r('seed', 999998), difficulty: 'normal', mode: 'versus', size: mapSizeForPlayers(DEFAULT_SIZE.versus, players),
    rough: Math.max((sh.minLevels || 1) - 1, r('rough', 5)), rich: 1 + r('rich', 3), shape, nuke: true, mega: true, upWin: false,
    biome: pool.biomes[r('biome', pool.biomes.length)], biome2: null, players, style: styles[0], styles,
    events: r('events', 3) === 0, murmur: 'active', unlimited: false, victory: 'capture', teams: false, mods: [], scars: scarsPref(),
  };
}
/** The biome setup `o` is really played in, as newGame has it: '' on a map type with a look of its own (the Hollow, The Gray Sound, the space maps). */
function planetBiome(o) {
  const SH = SHAPE_PRESETS[liveShape(o.shape)];
  if (SH.hollow || SH.ocean || SH.asteroids || SH.orbital || SH.graveyard || SH.vfleet || SH.world || SH.geode || SH.salt || SH.stilts || SH.rock || SH.caldera) return '';
  if (SH.forest) return 'jungle'; // (The Giant Forest is Greenreach's)
  return biomeAllowed(o.biome, liveShape(o.shape)) ? o.biome : 'desert';
}
/** The day's planet in a line: "Crater · Jungle · 2 rivals: the Warden and the Raider". */
function dailyLine(o) {
  const rivals = o.styles.slice(0, o.players - 1).map((k) => (PERSONALITIES[k] ? PERSONALITIES[k].name : k));
  const biome = planetBiome(o);
  return `${SHAPE_PRESETS[o.shape].name}${biome ? ` · ${BIOMES[biome].name}` : ''} · ${rivals.length > 1 ? `two rivals: ${rivals.join(' and ')}` : `rival: ${rivals[0]}`}`;
}
function dailyRecords() {
  try { const o = JSON.parse(localStorage.getItem(DAILY_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}
function dailySave(all) {
  const keep = Object.keys(all).sort().slice(-DAILY_KEEP), o = {};
  for (const k of keep) o[k] = all[k];
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(o)); } catch (e) { /* storage blocked or full: kept for this session only */ }
}
/** The day's date for people: "Saturday 21 November" (its UTC date). */
function dailyNice(date) {
  try { return new Date(date + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); } catch (e) { return date; }
}

/** ...and short, for the main menu's tile: "Sun 22 Nov". */
function dailyShort(date) {
  try { return new Date(date + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); } catch (e) { return date; }
}

/** The main menu's Daily Planet tile: today's date, the planet in a line, and the best time on it so far (once played). */
function syncDaily() {
  const card = $('m-daily');
  if (!card) return;
  const d = dailyDate(), o = dailySetup(d), rec = dailyRecords()[d];
  card.dataset.date = d;
  $('m-daily-date').textContent = dailyShort(d);
  $('m-daily-line').textContent = dailyLine(o);
  $('m-daily-best').textContent = rec && rec.best != null ? `Best ${fmtTime(rec.best)} · ${rec.tries} ${rec.tries > 1 ? 'tries' : 'try'}`
    : rec && rec.tries ? `Not won yet · ${rec.tries} ${rec.tries > 1 ? 'tries' : 'try'}` : ''; // (nothing yet: the card's title says what it is)
}

function startDaily() {
  const d = dailyDate(), opts = { ...dailySetup(d), daily: d };
  audioUnlock();
  sfx('click');
  startNewGame(opts);
  UI.daily = { date: d };
  postMsg(ME, `The Daily Planet, ${dailyNice(d)}: the same planet and rivals for everyone today. Win as fast as you can: your best time today is kept on this device.`, 0, 0, 'info');
}

/**
 * The end screen of a Daily Planet game: count the try, and the time if it's a win and the best. A game knows its day by
 * S.daily, as the Weekly's knows its week (weeklyOver in js/weekly.js): Rematch gives it again, and a save keeps it, so one
 * finished after midnight, or continued later, counts too, for the day it was started.
 */
function dailyOver(won) {
  const d = S.daily;
  if (!d || MP.on) return;
  delete S.daily; // (counted: playing on past the win counts nothing more)
  const all = dailyRecords(), rec = all[d] || { tries: 0, wins: 0, best: null }, now = d === dailyDate();
  const name = now ? 'Daily Planet' : `Daily Planet of ${dailyNice(d)}`, day = now ? 'today' : 'that day';
  const again = UI.lastGame && UI.lastGame.s === S ? ' Rematch plays it again.' : now ? ' Its card on the main menu starts it again.' : '';
  let line;
  if (typeof metaAssisted === 'function' && metaAssisted()) line = `${name}: Boosts or Unlimited resources were used, so this game isn't counted.`;
  else {
    rec.tries++;
    if (won) {
      const t = Math.floor(S.time), was = rec.best;
      rec.wins = (rec.wins || 0) + 1;
      if (was == null || t < was) rec.best = t;
      line = was == null ? `${name} won in ${fmtTime(t)}: your time for ${day}.` : t < was ? `${name}: a new best for ${day}, ${fmtTime(t)} (was ${fmtTime(was)}).` : `${name} won in ${fmtTime(t)}; your best ${day} is ${fmtTime(was)}.`;
    } else line = `${name} lost (${rec.tries} ${rec.tries > 1 ? 'tries' : 'try'} ${day}).${again}`;
    rec.at = Date.now();
    all[d] = rec;
    dailySave(all);
  }
  const box = $('o-meta');
  if (box) { box.insertAdjacentHTML('beforeend', `<div class="om-rec"><i aria-hidden="true">★</i><span>${esc(line)}</span></div>`); box.hidden = false; }
}

/* ------------------------------------------------------------------ colours (the lobby's picks, applied) */

/** A look string ('2013': colony k wears team look[k]'s colour and art), or '0123' if it isn't a good one. */
function lookOf(look) {
  if (!Array.isArray(look) || look.length > 4) return '0123';
  const a = [0, 1, 2, 3].map((k) => (Number.isInteger(look[k]) && look[k] >= 0 && look[k] < 4 ? look[k] : -1));
  // (colonies the look leaves out take the colours left, in order)
  for (let k = 0; k < 4; k++) if (a[k] < 0 || a.indexOf(a[k]) !== k) a[k] = [0, 1, 2, 3].find((c) => !a.includes(c));
  return a.join('');
}
/** Wear a look: colours, colour names, callsigns and team art by colony. Before the game is made (mpOnStart). */
function applyLook(look) {
  const s = typeof look === 'string' && /^[0-3]{4}$/.test(look) ? look : lookOf(look);
  if (s === P3.look) return;
  P3.look = s;
  for (let k = 0; k < 4; k++) {
    const c = +s[k];
    PLAYER_COLORS[k] = LOOK_BASE.colors[c]; RIVAL_NAMES[k] = LOOK_BASE.names[c]; CALLSIGNS[k] = LOOK_BASE.signs[c]; TEAM_ART[k] = c;
  }
  if (typeof R !== 'undefined') R.terrVer = -1;
  if (typeof MM !== 'undefined') MM.dirty = true;
  if (typeof UI !== 'undefined' && UI.icons) UI.icons = {};
}
/** Every frame: a multiplayer game wears its start's look; anything else the usual one. */
function lookTick() {
  const st = NET.startMsg && NET.startMsg.settings;
  applyLook((MP.on || MPJ.on) && st && st.look ? st.look : typeof S !== 'undefined' && S && S.contingency && /^[0-3]{4}$/.test(S.contingency.look) ? S.contingency.look : '0123'); // (a Contingency battle: each colony in its callsign's colour)
}

/**
 * (the host, at the start) Each colony's colour: a person's pick where it's free (in seat order), then the rest of the
 * colours to the others, each its usual one if it's free. slots: player slot → seat (-1: a computer's colony).
 */
function mpLook(slots, cols) {
  const look = new Array(cols).fill(-1);
  for (let p = 0; p < cols; p++) {
    const s = NET.seats.find((x) => x.seat === slots[p]), c = s && Number.isInteger(s.color) ? s.color : -1;
    if (c >= 0 && c < 4 && !look.includes(c)) look[p] = c;
  }
  for (let p = 0; p < cols; p++) if (look[p] < 0) look[p] = look.includes(p) ? [0, 1, 2, 3].find((c) => !look.includes(c)) : p;
  return look;
}
/** The colours seats have picked (seat → colour), and who has each. */
function mpPicks() { const m = new Map(); for (const s of NET.seats) if (Number.isInteger(s.color) && s.color >= 0 && s.color < 4) m.set(s.seat, s.color); return m; }
/* ------------------------------------------------------------------ the lobby: Ready and colours */

function mpMe() { return NET.seats.find((s) => s.seat === NET.seat) || null; }
/** The people who must be Ready before the host starts: everyone here but the host. (Nobody is yet for a game just changed: mpUnheard.) */
function mpNotReady() { const all = mpUnheard(); return netCan('prefs') ? NET.seats.filter((s) => s.on && s.seat !== NET.host && (all || !s.ready)) : []; }

/** The lobby's row of colours and the Ready button (a relay that does them: netCan('prefs')). */
function renderPrefs() {
  const row = $('mp-prefs');
  if (!row) return;
  row.hidden = !netCan('prefs') || NET.state !== 'lobby';
  if (row.hidden) { $('mp-ready').hidden = true; return; } // (Ready is in the bottom bar, apart from the colours)
  const me = mpMe(), mine = me && Number.isInteger(me.color) ? me.color : -1, picks = mpPicks();
  const coop = (NET.settings && NET.settings.coop) || [];
  const sw = $('mp-colors');
  let html = '';
  for (let c = 0; c < 4; c++) {
    const by = [...picks].find(([seat, x]) => x === c && seat !== NET.seat), who = by ? (NET.seats.find((s) => s.seat === by[0]) || {}).name : '';
    html += `<button type="button" role="radio" class="mp-sw${mine === c ? ' on' : ''}" data-c="${c}" style="--sw:${LOOK_BASE.colors[c]}" aria-checked="${mine === c}" aria-label="${LOOK_BASE.names[c]}${who ? ': ' + esc(who) + '\'s' : ''}"${by ? ' disabled' : ''} title="${by ? esc(who) + ' has picked ' + LOOK_BASE.names[c].toLowerCase() : LOOK_BASE.names[c]}"></button>`;
  }
  if (sw.dataset.h !== html) { sw.innerHTML = html; sw.dataset.h = html; }
  for (const b of sw.children) b.onclick = () => { const c = +b.dataset.c; sfx('click'); netLobbySend({ t: 'prefs', color: mine === c ? -1 : c }); };
  $('mp-colors-hint').textContent = coop.includes(NET.seat) ? 'You share the host\'s colony, so you have the host\'s color.' : mine < 0 ? 'Pick one, or leave it to the host.' : '';
  const rb = $('mp-ready'), host = NET.seat === NET.host, ready = !!(me && me.ready);
  rb.hidden = host;
  rb.classList.toggle('on', ready);
  rb.setAttribute('aria-pressed', ready ? 'true' : 'false');
  rb.textContent = ready ? 'Ready ✓' : 'Ready?';
  rb.onclick = () => { sfx('click'); if (ready) ON.offAt = Date.now(); netLobbySend({ t: 'prefs', ready: !ready }); };
}

/** A tag for a person's row: Ready (or not yet), on a relay that does it. */
function mpReadyTag(s) { return netCan('prefs') && s.on && s.seat !== NET.host ? (s.ready ? 'ready' : 'not ready') : ''; }

function mpReadyWords(wait) { return `${mpAnd(wait.map((s) => s.name))} ${wait.length > 1 ? 'aren\'t' : 'isn\'t'} ready yet: tap Start again to start anyway.`; }
/** (the host) Start: everyone Ready, or a second tap within five seconds to start anyway. True: go ahead. */
function mpReadyGate() {
  const wait = mpNotReady();
  if (!wait.length) return true;
  if (performance.now() - P3.readyArm < 5000) { P3.readyArm = 0; return true; }
  P3.readyArm = performance.now();
  mpMsg(mpReadyWords(wait));
  $('mp-start').textContent = 'Start anyway';
  setTimeout(() => { if (performance.now() - P3.readyArm >= 4900) $('mp-start').textContent = 'Start game'; }, 5000);
  return false;
}

/* ------------------------------------------------------------------ chat */

function chatMuted() { try { return localStorage.getItem(CHAT_MUTE_KEY) === '1'; } catch (e) { return false; } }
function chatSetMute(on) { try { localStorage.setItem(CHAT_MUTE_KEY, on ? '1' : '0'); } catch (e) { /* storage blocked */ } }
/** The Contingency campaign with others that this device is in (its room before the start: none yet), or null. */
function chatCamp() { return typeof CGP === 'object' && CGP.G ? CGP.G : null; }
/**
 * Where chat is open to me: 'game' (a multiplayer game, playing or watching; and any battle of a campaign with others,
 * one I fight alone too), 'globe' (that campaign's globe), 'room' (the campaign's room before the start), 'lobby' (on a
 * relay that carries it); '' nowhere.
 */
function chatAt() {
  if (NET.state === 'game') return UI.inGame ? (MP.on || chatCamp() ? 'game' : '') : chatCamp() && CG.on ? 'globe' : '';
  if (NET.state !== 'lobby' || !netCan('chat')) return '';
  return typeof CGP === 'object' && CGP.room ? 'room' : 'lobby';
}
/** The line to type in, there. */
const CHAT_IN = { game: 'chat-in', globe: 'cg-chatin', room: 'cg-chatin', lobby: 'mp-chatin' };
/** My team's places, for a team's chat: in a campaign my allies among the people, wherever they are; else my teammates. */
function chatMates() {
  const G = chatCamp();
  if (G) return G.base ? contAllies(G.base, G.me).filter((s) => G.base.sides[s].human) : [];
  return MP.on && UI.inGame ? mpTeammates() : [];
}
/** Can Team or All be picked (I have teammates, and there's someone else to keep it from)? Otherwise chat goes to everyone. */
function chatTeamOk() {
  const G = chatCamp(), mates = chatMates();
  if (!mates.length) return false;
  if (G) return G.base.sides.some((x, s) => x.human && s !== G.me && !mates.includes(s));
  return S.players.some((P, k) => !P.absent && foes(k, ME) && mpCrewOf(k).length);
}
/** A line of text made safe to send: no control characters, trimmed, CHAT_MAX at most. */
function chatClean(t) { return String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX); }

function chatSend(text) {
  text = chatClean(text);
  const at = chatAt();
  if (!text || !at) return false;
  const now = performance.now();
  P3.sent = (P3.sent || []).filter((t) => now - t < 5000);
  if (P3.sent.length >= 5) { chatAdd({ sys: true, text: 'Too many messages. Wait a moment.' }); return false; }
  P3.sent.push(now);
  const id = NET.seat + '.' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  const G = chatCamp(), game = NET.state === 'game', team = game && P3.team && chatTeamOk();
  const msg = { t: 'chat', text, id };
  if (team) { msg.team = true; msg.to = chatMates(); }
  P3.seen.add(id);
  // (in a game, a line said while the connection is down waits for it, as orders do; in the lobby it's now or never.
  // One said while it's silent but not known to be down goes again when it's back: netSay)
  if (!game && !netUp()) { chatAdd({ sys: true, text: 'Not sent: the connection is down.' }); return false; }
  const said = netSay(msg);
  chatAdd({ me: true, name: 'You', said, wait: netSayWaits(said), text, team, k: at === 'lobby' ? -1 : chatSign(NET.seat) });
  return true;
}
/** The callsign of the person in a relay's seat, in a campaign or its room (-1: none), for their colour. */
function chatSign(seat) {
  const G = chatCamp();
  if (G) { const X = G.base && G.base.sides[(NET.players || []).indexOf(seat)]; return X ? X.cs : -1; }
  return chatAt() === 'room' && cgmPicks().has(seat) ? cgmPicks().get(seat) : -1;
}

/** A chat line from the relay (NET.onChat). */
function chatIn(m) {
  if (!m || typeof m.text !== 'string') return;
  if (m.by === NET.seat) return; // (my own, back from a relay that sends it to everyone)
  if (remHear(m)) return; // (the host has a rematch: js/rematch.js)
  if (m.id && P3.seen.has(m.id)) return;
  if (m.id) P3.seen.add(m.id);
  let name = '';
  const G = chatCamp(), mine = (me) => !m.team || (Array.isArray(m.to) && m.to.includes(me)); // (a team's line through a relay that sends it to everyone)
  if (NET.state === 'game' && G) {
    // (a campaign: from anyone in it, on the globe or in a battle, mine or another)
    const at = (NET.players || []).indexOf(m.by);
    if (at < 0 || !mine(G.me)) return;
    name = String((G.base && G.base.mp && G.base.mp.names[at]) || m.name || 'Player').slice(0, 16);
  } else if (NET.state === 'game' && MP.on && S) {
    const p = NET.startMsg ? NET.startMsg.players.findIndex((P) => P && P.seat === m.by) : -1;
    if (p < 0 || !mine(MP.me)) return;
    name = mpWho(p);
  } else name = ((NET.seats.find((s) => s.seat === m.by) || {}).name) || String(m.name || 'Player').slice(0, 16);
  if (P3.muted.has(m.by)) return;
  if (chatMuted()) { P3.missed = (P3.missed || 0) + 1; syncChat(); return; }
  chatAdd({ name, text: chatClean(m.text), team: !!m.team, k: chatSign(m.by), by: m.by });
  sfx('click');
}

function chatAdd(line) {
  line.at = performance.now();
  P3.chat.push(line);
  if (P3.chat.length > CHAT_KEEP) P3.chat.shift();
  renderChat();
}

/** The chat lines: in the game's chat box and on a campaign's globe (the last few, fading, or all of them while it's open), in the lobby's and in a campaign's room. */
function renderChat() {
  const who = (l) => { const c = l.k >= 0 ? ` style="color:${CONT_CS_COLORS[l.k]}"` : '', n = esc(l.name) + (l.wait ? ' (sent when the connection is back)' : ''); return l.by === undefined ? `<b${c}>${n}:</b>` : `<button type="button" class="chat-who" data-mute="${l.by}" title="Mute ${n}: hide their chat on your screen"><b${c}>${n}:</b></button>`; };
  const row = (l) => l.sys ? `<li class="sys">${esc(l.text)}</li>` : `<li${l.me ? ' class="me"' : ''}>${l.team ? '<i>[Team]</i> ' : ''}${who(l)} ${esc(l.text)}</li>`;
  const now = performance.now(), said = P3.chat.filter((l) => !P3.muted.has(l.by));
  // (whoever this device has muted, at the end of the open chat: their own lines, with the name to click, are hidden)
  const all = said.map(row).join('') + [...P3.muted].map(([k, n]) => `<li class="sys">${esc(n)} is muted on your screen. <button type="button" class="chat-who" data-mute="${k}">Unmute</button></li>`).join('');
  const last = P3.chatOpen ? all : said.slice(-CHAT_SHOW).filter((l) => now - l.at < CHAT_FADE).map(row).join('');
  for (const [id, html] of [['chat-log', last], ['mp-chatlog', all], ['cg-chatlog', chatSide() ? all : last]]) {
    const log = $(id);
    if (!log) continue;
    if (liveHtml(log, html)) log.scrollTop = log.scrollHeight;
    else if (log.dataset.html !== html && !P3.held) { P3.held = true; afterPress(log, () => { P3.held = false; renderChat(); }); } // (not under a press on a name or Unmute)
  }
}
/** A campaign's chat stays open beside what's on the screen: its room, and the end of it, where there's space. */
function chatSide() {
  const at = chatAt();
  return at === 'room' ? $('screen-contingency').classList.contains('cgs-wide') : at === 'globe' && CG.sheet === 'over' && innerWidth >= 1240;
}

function syncChat() {
  const box = $('chat'), at = chatAt(), now = performance.now();
  if (!box) return;
  if (at && NET.code !== P3.code) { P3.code = NET.code; P3.chat = []; P3.missed = 0; renderChat(); } // (another room: its own chat)
  if (at !== P3.at) chatMoved(at);
  let turned = false; // (my own lines: the connection is gone and some may have gone with it, or it's back and they went)
  for (const l of P3.chat) if (l.said && !!l.wait !== netSayWaits(l.said)) { l.wait = !l.wait; turned = true; }
  if (turned) renderChat();
  const recent = P3.chat.some((l) => now - l.at < CHAT_FADE);
  box.hidden = at !== 'game' || (!P3.chatOpen && !recent);
  box.classList.toggle('open', P3.chatOpen);
  $('btn-chat').hidden = at !== 'game';
  const teamOk = chatTeamOk(), team = P3.team && teamOk, mute = chatMuted(), camp = !!chatCamp() && !!at;
  // (allies no more: said, so that nothing meant for them goes to everyone unseen)
  if (camp && P3.team && !teamOk) { P3.team = false; chatAdd({ sys: true, text: 'You have no ally anymore: your messages go to everyone.' }); }
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; }; // (every frame: only what's new is written)
  for (const id of ['chat-n', 'cg-chat-n']) { $(id).hidden = !P3.missed || !mute; put($(id), P3.missed > 99 ? '99+' : String(P3.missed || '')); }
  for (const id of ['chat-to', 'cg-chat-to']) {
    const b = $(id);
    b.hidden = !teamOk;
    put(b, team ? 'Team' : 'All');
    b.title = camp ? (team ? 'To your allies only (tap for everyone)' : 'To everyone (tap for your allies only)') : team ? 'To your team only (tap for everyone)' : 'To everyone (tap for your team only)';
  }
  for (const id of ['chat-mute', 'cg-chat-mute']) { put($(id), mute ? 'Unmute' : 'Mute'); $(id).setAttribute('aria-pressed', mute ? 'true' : 'false'); }
  const lob = $('mp-chat');
  if (lob) lob.hidden = at !== 'lobby';
  syncCgChat(at, recent, team, mute);
  if ((at === 'game' || at === 'globe' || at === 'room') && !P3.chatOpen && now - P3.lastShown > 500) { P3.lastShown = now; renderChat(); }
}
/** The chat of a campaign with others, in its room and on its globe (#cg-chat). */
function syncCgChat(at, recent, team, mute) {
  const box = $('cg-chat'), side = chatSide(), here = at === 'room' || at === 'globe', open = here && (side || P3.chatOpen);
  $('cg-chat-b').hidden = at !== 'globe';
  $('cg-chat-b').setAttribute('aria-expanded', open ? 'true' : 'false');
  box.hidden = !here || (!open && !recent);
  if (box.hidden) return;
  box.classList.toggle('open', open);
  box.classList.toggle('side', side);
  const who = mute ? `the others' messages are hidden${P3.missed ? ` (${P3.missed} so far)` : ''}` : at === 'room' ? 'everyone in the room' : team ? `to ${cgmNames(chatMates())} only` : 'everyone in the campaign';
  if ($('cg-chat-who').textContent !== who) $('cg-chat-who').textContent = who;
}
/**
 * I'm somewhere else than a moment ago (the room to the globe, the globe to a battle and back, with a moment of neither): the
 * chat goes with me, and what I was typing (else the rest of it would be the game's keys). A line half typed a while ago (Ready
 * pressed since) goes too, but doesn't open the chat: it's there when I do.
 */
function chatMoved(at) {
  const from = $(CHAT_IN[P3.at]), to = $(CHAT_IN[at]), text = from ? from.value : '';
  if (text.trim()) P3.carry = { text, code: NET.code, open: P3.chatOpen || performance.now() - P3.typed < 4000 };
  if (P3.chatOpen) chatClose(true);
  P3.at = at; P3.typed = 0;
  if (from) from.value = '';
  const c = P3.carry;
  if (!at || !c) return;
  P3.carry = null;
  if (c.code !== NET.code) return;
  to.value = c.text;
  if (c.open) { if (at === 'lobby') to.focus(); else chatOpen(); }
}

function chatOpen() {
  const at = chatAt();
  if (!at || at === 'lobby') return false;
  P3.at = at;
  P3.chatOpen = !chatSide();
  P3.missed = 0;
  syncChat();
  renderChat();
  $('chat-form').hidden = at !== 'game';
  setTimeout(() => $(CHAT_IN[at]).focus(), 0);
  return true;
}
function chatClose(moving) {
  P3.chatOpen = false;
  $('chat-form').hidden = true;
  for (const id of ['chat-in', 'cg-chatin']) $(id).blur();
  renderChat();
  if (!moving) syncChat();
}
/** What's in the line typed in is said; the line closes, but where the chat stays open. */
function chatSay(id) {
  const v = $(id).value;
  $(id).value = '';
  if (v.trim()) chatSend(v);
  if (!chatSide()) chatClose();
}
/** The keys of a chat line: Enter sends, Esc closes (in a chat that stays open: empties it, then leaves it), Tab turns to the team or to everyone. */
function chatKeys(id, to) {
  $(id).addEventListener('input', () => { P3.typed = performance.now(); });
  $(id).addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); chatSay(id); }
    else if (e.key === 'Escape') { e.preventDefault(); const had = $(id).value; $(id).value = ''; if (!chatSide()) chatClose(); else if (!had) $(id).blur(); }
    else if (e.key === 'Tab' && !$(to).hidden) { e.preventDefault(); P3.team = !P3.team; syncChat(); }
  });
  $(to).onclick = () => { P3.team = !P3.team; sfx('click'); syncChat(); $(id).focus(); };
}

/* ------------------------------------------------------------------ pings: Alt+click, a long press on the minimap */

function pingAtEvent(e, mini) {
  if (mini) {
    const p = mmPoint(e);
    return coopPing(p.x, p.y);
  }
  const rect = $('game').getBoundingClientRect(), w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  return coopPing(w.x, w.y);
}

function initPings() {
  // Alt+click (a mouse) on the map or the minimap: a ping there, and nothing else.
  window.addEventListener('pointerdown', (e) => {
    const t = e.target, map = t && t.id === 'game', mini = t && t.id === 'mm-canvas';
    if (!(map || mini) || !UI.inGame || !pingOn()) return; // (no teammate: Alt+click is a plain click, a long press nothing)
    if (e.altKey && e.pointerType === 'mouse' && e.button === 0) {
      e.preventDefault(); e.stopImmediatePropagation();
      pingAtEvent(e, mini);
      return;
    }
    // A long press on the minimap (a touch screen): a ping where the finger is.
    if (mini && e.pointerType !== 'mouse') {
      clearTimeout(P3.lp && P3.lp.timer);
      const at = { x: e.clientX, y: e.clientY, clientX: e.clientX, clientY: e.clientY, id: e.pointerId }; // (clientX/Y: pingAtEvent reads them)
      at.timer = setTimeout(() => { if (P3.lp === at) { P3.lp = null; if (pingAtEvent(at, true)) haptic('tap'); } }, 550);
      P3.lp = at;
    }
  }, true);
  const lpMove = (e) => { if (P3.lp && e.pointerId === P3.lp.id && Math.hypot(e.clientX - P3.lp.x, e.clientY - P3.lp.y) > 12) { clearTimeout(P3.lp.timer); P3.lp = null; } };
  const lpEnd = (e) => { if (P3.lp && e.pointerId === P3.lp.id) { clearTimeout(P3.lp.timer); P3.lp = null; } };
  window.addEventListener('pointermove', lpMove, true);
  window.addEventListener('pointerup', lpEnd, true);
  window.addEventListener('pointercancel', lpEnd, true);
}

/* ------------------------------------------------------------------ reconnecting */

/**
 * Who's connected (the relay's word, in a game: NET.onLobby): a person whose connection dropped is noted, so the
 * waiting banner says they're reconnecting, and a line says when they're back.
 */
function mpPresence3() {
  if (!MP.on || !UI.inGame || !NET.startMsg) return;
  const now = performance.now();
  NET.startMsg.players.forEach((P, k) => {
    const p = typeof cgmPerson === 'function' ? cgmPerson(k) : k;
    if (!P || p < 0 || p === MP.me) return;
    const s = NET.seats.find((x) => x.seat === P.seat), off = !s || !s.on;
    if (off && !P3.away.has(p)) P3.away.set(p, now);
    else if (!off && P3.away.has(p)) {
      const gone = now - P3.away.get(p);
      P3.away.delete(p);
      if (gone > 1500 && !mpAINow(p)) toast(`${mpWho(p)} reconnected.`, 'good');
    }
  });
}
/** Is person p's connection down (the relay says so)? */
function mpReconnecting(p) { return P3.away.has(p); }

/* ------------------------------------------------------------------ every frame, and the start */

function polish3Tick() {
  lookTick();
  skinWork(); // (js/skins.js)
  syncChat();
  if (!MP.on && P3.away.size) P3.away.clear();
  // (the menu's planets, today's and this week's (js/weekly.js), with their best times, looked at now and then: the day turns at midnight UTC)
  const now = performance.now();
  if (!UI.inGame && now - (P3.dailyAt || 0) > 2000) { P3.dailyAt = now; syncDaily(); syncWeekly(); ldMenu(); }
  ldTick(); // (the leaderboards: js/leaders.js)
}

function initPolish3() {
  syncDaily();
  syncWeekly();
  $('m-daily').onclick = startDaily;
  $('m-weekly').onclick = startWeekly;
  NET.onChat = chatIn;
  initPings();
  // Chat: Enter opens it in a multiplayer game (unless the map's banner takes Enter) and on the globe of a campaign with
  // others, Enter sends, Esc closes.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || P3.chatOpen || !chatAt()) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
    const top = topScreen();
    if (UI.inGame ? top : !top || top.id !== 'screen-contingency') return;
    if (chatOpen()) e.preventDefault();
  });
  // (on that globe too, a button clicked with the mouse doesn't keep Enter for itself: initKeyboard in js/ui.js)
  window.addEventListener('click', (e) => {
    const a = document.activeElement;
    if (e.detail > 0 && a && a.tagName === 'BUTTON' && chatAt() === 'globe') a.blur();
  });
  chatKeys('chat-in', 'chat-to');
  chatKeys('cg-chatin', 'cg-chat-to');
  $('chat-form').addEventListener('submit', (e) => { e.preventDefault(); chatSay('chat-in'); });
  $('cg-chatform').addEventListener('submit', (e) => { e.preventDefault(); chatSay('cg-chatin'); });
  $('chat-send').onclick = () => chatSay('chat-in');
  for (const id of ['chat-mute', 'cg-chat-mute']) $(id).onclick = () => { chatSetMute(!chatMuted()); P3.missed = 0; sfx('click'); syncChat(); };
  for (const id of ['btn-chat', 'cg-chat-b']) $(id).onclick = () => { sfx('click'); if (P3.chatOpen) chatClose(); else chatOpen(); };
  // The lobby's chat line.
  const lobbySend = () => { const v = $('mp-chatin').value; $('mp-chatin').value = ''; if (v.trim()) chatSend(v); };
  $('mp-chatin').addEventListener('input', () => { P3.typed = performance.now(); });
  $('mp-chatin').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); lobbySend(); } });
  $('mp-chatsend').onclick = lobbySend;
}

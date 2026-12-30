'use strict';
/*
 * Terrafall — friends (optional, signed in with Google). Interface only: nothing here is an order or in the game's state.
 *  - The Friends screen (the button beside your account on the main menu, and Invite friends in the lobby): requests, friends with who
 *    is online or in a game, your friend code, adding by a code, Appear offline, blocked players, and turning it all off.
 *  - Who is who is kept by the relay (relay/src/friends.js, /friends); who is online comes over the page's line to the Board
 *    (ON.ws, js/online.js; relay/src/board.js), which this page tells whose it is with a ticket, and only while Friends is on.
 *  - Invite: a friend's pages get a line with Join over whatever is on screen. Not in a room yet: a private one is made first.
 *  - Add friend on a player's card in the lobby (js/playercard.js), on a relay with 'friend' among its caps.
 * What is sent and kept is in privacy.html (Friends): no more than that without the owner's yes, and the notice first.
 */
const FR_KEY = 'terrafall.friends'; // ('1': this account has Friends on. Saved with the account, so other devices know to look)
const FR_INVITE_MS = 10 * 60e3, FR_WHY = {
  net: 'No connection to the server. Try again in a moment.', often: 'That\'s a lot of tries. Wait a while and try again.', session: 'Your sign-in ended. Sign in again.',
  name: 'Names are 2 to 16 letters and numbers.', word: 'Pick another name: that one isn\'t allowed.', none: 'Nobody has that friend code. Check it with your friend.',
  self: 'That\'s your own code. Give it to a friend.', already: 'You\'re friends already.', blocked: 'You\'ve blocked this player. Unblock them first.', many: 'Too many requests are waiting. Take one back first.',
  most: 'Your friends list is full (100).', theirs: 'Their friends list is full.', off: 'Turn Friends on first.',
};
const PAL = { st: null, state: '', on: new Map(), ws: null, said: 0, game: null, busy: false, msg: '', bad: false, menu: '', name: false, inv: [], sent: new Map(), want: null, ask: new Map(), known: null, t: 0, again: 0, note: null, html: '' };

function frBase() { return typeof acctBaseUrl === 'function' && acctBaseUrl().replace(/\/account$/, '/friends'); }
/** Is Friends on, as far as this page knows? */
function frOn() { return !!(PAL.st && PAL.st.on); }
function frWhy(r) { return FR_WHY[r && r.why] || 'That didn\'t work. Try again in a moment.'; }

/** Ask the relay ('' : the state; anything else changes something, and the state comes back). */
async function frCall(op, body) {
  const me = acctMe(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15e3);
  if (!me || !frBase()) return { ok: false, why: 'session' };
  let r;
  try {
    const q = await fetch(frBase() + (op ? '/' + op : ''), { method: op ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + me.token, ...(op ? { 'content-type': 'application/json' } : {}) }, body: op ? JSON.stringify(body || {}) : undefined, signal: ctl.signal, credentials: 'omit', mode: 'cors' });
    r = await q.json().catch(() => ({ ok: false, why: 'net' })); r.status = q.status;
    if (q.status === 401) acctSignedOut('Your sign-in on this device ended. Sign in again to keep syncing.');
  } catch (e) { r = { ok: false, why: 'net' }; } finally { clearTimeout(t); }
  const now = acctMe();
  if (!now || now.token !== me.token) return { ok: false, why: 'session' }; // (signed out meanwhile, or someone else is in)
  if (r.ok) frTake(r); else if (!op && r.status === 404) PAL.state = 'none';
  return r;
}

/** The state as the relay has it now. */
function frTake(r) {
  const was = PAL.known;
  PAL.st = r.on ? r : { on: false }; PAL.state = 'ok';
  if ((acctLS(FR_KEY) === '1') !== !!r.on) acctSet(FR_KEY, r.on ? '1' : null);
  if (!r.on) { frForget(); PAL.st = { on: false }; PAL.state = 'ok'; frPaint(); return; }
  PAL.known = new Set([...r.asks.map((x) => 'a' + x.id), ...r.friends.map((x) => 'f' + x.id)]);
  if (was) {
    const a = r.asks.find((x) => !was.has('a' + x.id)), f = r.friends.find((x) => !was.has('f' + x.id) && !was.has('a' + x.id));
    if (a) { frNote({ kind: 'ask', id: a.id, name: a.name, text: ' wants to be friends' }); sfx('ping'); } else if (f) frNote({ kind: 'new', name: f.name, text: ' is your friend now' });
  }
  if (PAL.note && PAL.note.kind === 'ask' && !r.asks.some((x) => x.id === PAL.note.id)) frNote(null);
  PAL.inv = PAL.inv.filter((v) => r.friends.some((x) => x.id === v.from));
  frSay(); frPaint(); medalSend(); // (a room we're in gets the ticket: Add friend)
}
/** Nothing of an account stays when it's signed out or Friends goes off. */
function frForget() {
  Object.assign(PAL, { st: null, state: '', known: null, inv: [], menu: '', name: false, want: null, msg: '', bad: false });
  PAL.on.clear(); PAL.sent.clear(); PAL.ask.clear(); frNote(null);
  if (PAL.ws && PAL.ws === ON.ws && ON.ws.readyState === 1) ON.ws.send('{"t":"me","k":""}');
  PAL.ws = null; PAL.game = null;
}
async function frLoad() { if (PAL.busy) return; PAL.busy = true; const r = await frCall(''); PAL.busy = false; if (!r.ok && PAL.state !== 'none') PAL.state = 'bad'; frPaint(); }

/* ---- the line to the Board */

/** Tell the Board whose page this is (a new line, or a new ticket). */
function frSay() {
  if (!frOn() || !ON.ws || ON.ws.readyState !== 1) return;
  const g = UI.inGame ? 1 : 0, card = cardMine();
  PAL.ws = ON.ws; PAL.game = g; PAL.said = Date.now();
  ON.ws.send(JSON.stringify({ t: 'me', k: PAL.st.ticket, ic: medalMine(), ...(card ? { card } : {}), g }));
}
/** The Board's words on friends (onlineIn passes them here). True: it was one. */
function frIn(m) {
  if (m.t === 'here' && Array.isArray(m.list)) PAL.on = new Map(m.list.filter((x) => x && typeof x.id === 'string').map((x) => [x.id, x]));
  else if (m.t === 'fr' && typeof m.id === 'string') { if (m.s) PAL.on.set(m.id, m); else PAL.on.delete(m.id); }
  else if (m.t === 'friends') { clearTimeout(PAL.t); PAL.t = setTimeout(() => { if (acctMe()) frCall(''); }, 200 + Math.random() * 800); return true; }
  else if (m.t === 'me') { // (the ticket has run out: a new one, but not over and over)
    if (!m.ok && frOn() && Date.now() - PAL.again > 60e3) { PAL.again = Date.now(); if (m.later) setTimeout(frSay, 30e3); else frCall(''); }
    return true;
  } else if (m.t === 'invd') { PAL.sent.set(m.to, { ok: !!m.ok, at: Date.now() }); if (!m.ok) frMsg('They\'ve just gone offline.', true); }
  else if (m.t === 'inv') {
    const f = frOn() && PAL.st.friends.find((x) => x.id === m.from);
    if (!f || !/^[A-Z0-9]{5}$/.test(m.code) || (NET.state !== 'off' && NET.code === m.code)) return true;
    PAL.inv = [...PAL.inv.filter((v) => v.from !== m.from), { from: m.from, name: f.name, code: m.code, at: Date.now(), told: false }];
    frInvites(); sfx('ping');
  } else return false;
  frPaint();
  return true;
}
/** May an invitation be taken up right now? (Not out of a game or another room by a slip of the hand.) */
function frFree() { return !UI.inGame && NET.state === 'off' && $('screen-contingency').hidden; }
/** An invitation not shown yet, or shown in a game and now there's a way to take it: on screen. */
function frInvites() {
  const v = PAL.inv[PAL.inv.length - 1], way = frFree() ? 'join' : 'wait';
  if (!v || v.told === way || v.told === 'join' || v.told === 'no') return;
  v.told = way;
  frNote({ kind: 'inv', way, id: v.from, name: v.name, code: v.code, text: way === 'join' ? ' invited you to a game' : NET.state === 'lobby' ? ' invited you to a game. Leave this room to join' : ' invited you to a game. Leave this one to join' });
}
/** Every second (js/online.js's tick): the Board kept up, invitations grown old, the one that waited for the end of a game. */
function frTick() {
  if (!acctMe()) { PAL.tok = ''; if (PAL.st || PAL.state) { frForget(); frPaint(); } return; }
  const tok = acctMe().token, fresh = PAL.tok !== undefined && PAL.tok !== tok; PAL.tok = tok; // (just signed in: look whether this account has Friends on)
  if (!PAL.state && (fresh || acctLS(FR_KEY) === '1') && onlineMay()) { PAL.state = 'wait'; frLoad(); }
  if (PAL.state === 'bad' && Date.now() - PAL.said > 120e3) { PAL.said = Date.now(); if (acctLS(FR_KEY) === '1') frLoad(); }
  if (!ON.ws && PAL.on.size && !ON.got) { PAL.on.clear(); frPaint(); }
  if (frOn() && ON.ws && ON.ws.readyState === 1) {
    if (PAL.ws !== ON.ws) frSay();
    else if (PAL.game !== (UI.inGame ? 1 : 0)) { PAL.game = UI.inGame ? 1 : 0; ON.ws.send(`{"t":"st","g":${PAL.game}}`); }
  }
  const old = PAL.inv.length;
  PAL.inv = PAL.inv.filter((v) => Date.now() - v.at < FR_INVITE_MS);
  if (PAL.inv.length !== old) { if (PAL.note && PAL.note.kind === 'inv' && !PAL.inv.some((v) => v.from === PAL.note.id)) frNote(null); frPaint(); }
  frInvites();
  if (PAL.note && PAL.note.till && Date.now() > PAL.note.till) frNote(null);
  if (PAL.want) frWanted();
}

/* ---- the line over the menus and the game: an invitation, a request, a new friend */

function frNote(n) {
  const el = $('fr-note');
  PAL.note = n;
  if (!el) return;
  el.hidden = !n;
  if (!n) return;
  n.till = n.kind === 'new' ? Date.now() + 7e3 : n.kind === 'inv' && n.way === 'join' ? 0 : Date.now() + 15e3; // (one that can be joined stays till it's answered or old)
  $('fr-note-n').textContent = n.name; $('fr-note-t').textContent = n.text;
  $('fr-note-yes').hidden = n.kind === 'new' || (n.kind === 'inv' && n.way !== 'join'); $('fr-note-yes').textContent = n.kind === 'inv' ? 'Join' : 'Accept';
  $('fr-note-no').textContent = n.kind === 'new' || n.way === 'wait' ? 'OK' : 'Not now';
}
function frNoteYes() {
  const n = PAL.note;
  if (!n) return;
  sfx('click'); frNote(null);
  if (n.kind === 'inv') frJoin(n.id); else if (n.kind === 'ask') frAct('answer', { id: n.id, yes: true });
}
function frJoin(from) {
  const v = PAL.inv.find((x) => x.from === from);
  if (!v || !frFree()) return;
  PAL.inv = PAL.inv.filter((x) => x !== v);
  closeFriends(); frNote(null);
  openMulti(v.code);
  if (!$('mp-name').value) { $('mp-name').value = PAL.st.name; }
  $('mp-join').click();
}

/* ---- inviting */

/** May the room we're in take a friend by its code? '' or why not. */
function frRoomWhy() { return NET.state !== 'lobby' ? 'You\'re in a game already.' : NET.shut ? 'Your game lets nobody new in. Press "Let people in with the code" in the lobby first.' : ''; }
function frInvite(id) {
  if (!frOn() || !PAL.on.has(id)) return;
  if (NET.state === 'off' && !UI.inGame) { // (no room yet: a private one, and the invitation as soon as it's there)
    if (!relayUrl()) { frMsg(MP_ERRORS.norelay, true); return; }
    PAL.want = { id, at: Date.now() };
    closeFriends(); openMulti();
    if (!$('mp-name').value) $('mp-name').value = PAL.st.name;
    $('mp-host').click();
    return;
  }
  const why = frRoomWhy();
  if (why) { frMsg(why, true); return; }
  if (!ON.ws || ON.ws.readyState !== 1) { frMsg(FR_WHY.net, true); return; }
  ON.ws.send(JSON.stringify({ t: 'inv', to: id, code: NET.code }));
  PAL.sent.set(id, { ok: true, at: Date.now() });
  frMsg('');
}
/** The room made for an invitation is there (or isn't going to be). */
function frWanted() {
  const w = PAL.want;
  if (Date.now() - w.at > 20e3 || (NET.state === 'off' && Date.now() - w.at > 2e3)) { PAL.want = null; return; }
  if (NET.state !== 'lobby' || !ON.ws || ON.ws.readyState !== 1) return;
  PAL.want = null;
  frInvite(w.id);
  const f = PAL.st && PAL.st.friends.find((x) => x.id === w.id);
  if (f) frNote({ kind: 'new', name: f.name, text: ' is invited' });
}

/* ---- Add friend, on a player's card in the lobby */

function frCardBtn(seat) {
  if (!netCan('friend') || !frBase()) return '';
  const a = PAL.ask.get(NET.code + seat);
  return `<button type="button" class="btn" data-pc="friend"${a ? ' disabled' : ''}>${a || 'Add friend'}</button>`;
}
function frCardAsk(seat) {
  if (!frOn()) { cardClose(); openFriends(); return; }
  PAL.ask.set(NET.code + seat, 'Asking…');
  netLobbySend({ t: 'friend', seat }); cardPaint();
}
/** The room's answer (js/net.js). */
function frSeat(m) {
  const say = m.ok ? (m.now ? 'You\'re friends' : 'Request sent') : { already: 'Friends already', none: 'Not using Friends', blocked: 'You blocked them' }[m.why] || '';
  if (say) PAL.ask.set(NET.code + m.seat, say); else { PAL.ask.delete(NET.code + m.seat); mpMsg(frWhy(m)); }
  cardPaint();
}

/* ---- the screen */

function frMsg(text, bad) { PAL.msg = text || ''; PAL.bad = !!bad; frPaint(); }
/** Something changed by a press: what the relay says of it, in words if it's a no. */
async function frAct(op, body, say) {
  if (PAL.busy) return null;
  PAL.busy = true; frPaint();
  const r = await frCall(op, body);
  PAL.busy = false; PAL.menu = '';
  frMsg(r.ok ? (typeof say === 'function' ? say(r) : say) : frWhy(r), !r.ok);
  return r;
}
function openFriends() {
  $('screen-friends').hidden = false; PAL.msg = ''; PAL.menu = ''; PAL.name = false; PAL.html = '';
  frPaint(); $('screen-friends').focus({ preventScroll: true });
  if (acctMe() && frBase()) frLoad();
}
function closeFriends() { $('screen-friends').hidden = true; }
function frCode(c) { return c.slice(0, 4) + '-' + c.slice(4); }

function frRow(f) {
  const on = PAL.on.get(f.id), v = PAL.inv.find((x) => x.from === f.id), sent = PAL.sent.get(f.id), just = sent && sent.ok && Date.now() - sent.at < 15e3, open = PAL.menu === f.id, sure = open && PAL.sure;
  const say = !on ? 'Offline' : on.s === 2 ? 'In a game' : 'Online';
  const act = v && frFree() ? `<button type="button" class="btn small primary" data-fr="join" data-id="${f.id}">Join game</button>` : on ? `<button type="button" class="btn small" data-fr="invite" data-id="${f.id}"${just ? ' disabled' : ''}>${just ? 'Invited' : 'Invite'}</button>` : '';
  return `<li class="fr-row s${on ? on.s : 0}"><button type="button" class="fr-who" data-fr="card" data-id="${f.id}"${on ? '' : ' disabled'}><span class="fr-md">${on ? medalHtml(on.ic) : ''}</span><span><b>${esc(f.name)}</b><small><i></i>${v ? 'Invited you to a game' : say}</small></span></button>`
    + `<span class="fr-acts">${act}<button type="button" class="btn small fr-more" data-fr="menu" data-id="${f.id}" aria-expanded="${open}" aria-label="More for ${esc(f.name)}">⋯</button></span>`
    + (open ? `<span class="fr-menu">${sure ? `<span>${sure === 'drop' ? `Remove ${esc(f.name)} from your friends?` : `Block ${esc(f.name)}? They can't ask you again, and aren't told.`}</span><button type="button" class="btn small danger" data-fr="${sure}" data-id="${f.id}">${sure === 'drop' ? 'Remove' : 'Block'}</button><button type="button" class="btn small" data-fr="menu" data-id="${f.id}">Cancel</button>`
      : `<button type="button" class="btn small" data-fr="sure" data-k="drop" data-id="${f.id}">Remove friend</button><button type="button" class="btn small" data-fr="sure" data-k="block" data-id="${f.id}">Block</button>`}</span>` : '') + '</li>';
}
const FR_PRIV = '<a href="privacy.html" target="_blank" rel="noopener">Privacy</a>';
function frMain() {
  const st = PAL.st;
  if (!frBase() || PAL.state === 'none') return '<div class="fr-none"><h3>Friends isn\'t available here</h3><p>This copy of the game has no server for it.</p></div>';
  if (!acctMe()) return '<div class="fr-none"><h3>Play with people you know</h3><p>Sign in with Google to add friends, see who is online and invite them to your game. Your friends never see your Google name or your email.</p><button type="button" class="btn primary" data-fr="signin">Sign in</button></div>';
  if (!st) return `<div class="fr-none"><h3>${PAL.state === 'bad' ? 'No connection to the server' : 'Loading…'}</h3>${PAL.state === 'bad' ? '<button type="button" class="btn" data-fr="again">Try again</button>' : ''}</div>`;
  if (!st.on) return `<form class="fr-none" data-form="join"><h3>Turn on Friends</h3><p>Pick the name your friends see. They also see your medal and player card, and whether you're online or in a game. Never your Google name or your email. ${FR_PRIV}</p><label for="fr-name">Your name</label><span class="fr-form"><input id="fr-name" maxlength="16" autocomplete="nickname" value="${esc(netName())}"><button class="btn primary">Turn on Friends</button></span></form>`;
  const rank = (f) => { const o = PAL.on.get(f.id); return (PAL.inv.some((x) => x.from === f.id) ? 8 : 0) + (o ? 4 - o.s : 0); }, L = [...st.friends].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name)), n = L.filter((f) => PAL.on.has(f.id)).length;
  return (st.asks.length ? `<h3 class="fr-h">Requests <small>${st.asks.length}</small></h3><ul class="fr-list">${st.asks.map((a) => `<li class="fr-row ask"><span class="fr-who"><span><b>${esc(a.name)}</b><small>Wants to be friends</small></span></span><span class="fr-acts"><button type="button" class="btn small primary" data-fr="yes" data-id="${a.id}">Accept</button><button type="button" class="btn small" data-fr="no" data-id="${a.id}">Decline</button><button type="button" class="btn small" data-fr="block" data-id="${a.id}">Block</button></span></li>`).join('')}</ul>` : '')
    + `<h3 class="fr-h">Friends <small>${L.length ? `${n} of ${L.length} online` : ''}</small></h3>`
    + (L.length ? `<ul class="fr-list">${L.map(frRow).join('')}</ul>` : '<div class="fr-none"><p>No friends here yet. Give someone your friend code, or type theirs. In a multiplayer lobby, press a player\'s name, then <b>Add friend</b>.</p></div>')
    + (st.sent.length ? `<h3 class="fr-h">Waiting for an answer</h3><ul class="fr-list">${st.sent.map((s) => `<li class="fr-row"><span class="fr-who"><span><b>${esc(s.say)}</b><small>Request sent</small></span></span><span class="fr-acts"><button type="button" class="btn small" data-fr="drop" data-id="${s.id}">Take back</button></span></li>`).join('')}</ul>` : '');
}
function frSide() {
  const st = PAL.st;
  if (!frOn()) return '';
  return `<section class="fr-pan"><h3>Your friend code</h3><p class="fr-code"><b>${frCode(st.code)}</b><button type="button" class="btn small" data-fr="copy">Copy</button></p><p>Give it to people you want to play with.</p>
      <form data-form="ask"><label for="fr-add">Add a friend</label><span class="fr-form"><input id="fr-add" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Their friend code"><button class="btn primary">Send request</button></span></form></section>
    <section class="fr-pan fr-you"><h3>You</h3>${PAL.name ? `<form data-form="join"><label for="fr-name">Your name</label><span class="fr-form"><input id="fr-name" maxlength="16" autocomplete="nickname" value="${esc(st.name)}"><button class="btn">Save</button></span></form>` : `<p class="fr-me">Friends see you as <b>${esc(st.name)}</b><button type="button" class="btn small" data-fr="rename">Change</button></p>`}
      <label class="fr-hide"><input type="checkbox" id="fr-hide"${st.hide ? ' checked' : ''}> Appear offline</label>
      ${st.blocked.length ? `<details${PAL.menu === 'blocked' ? ' open' : ''}><summary>Blocked players (${st.blocked.length})</summary><ul>${st.blocked.map((b) => `<li>${esc(b.name)}<button type="button" class="btn small" data-fr="unblock" data-id="${b.id}">Unblock</button></li>`).join('')}</ul></details>` : ''}
      <span class="fr-foot"><button type="button" class="fr-link" data-fr="newcode">Get a new code</button><button type="button" class="fr-link" data-fr="${PAL.menu === 'leave' ? 'leave' : 'askleave'}">${PAL.menu === 'leave' ? 'Press again: delete your friends list' : 'Turn off Friends'}</button>${FR_PRIV}</span></section>`;
}
/** The button on the menu, the lobby's, and the screen if it's open. (Redrawn only when something changed, and never under a press or over what's being typed.) */
function frPaint() {
  const b = $('m-friends');
  if (!b) return;
  const asks = frOn() ? PAL.st.asks.length : 0, n = frOn() ? PAL.st.friends.filter((f) => PAL.on.has(f.id)).length : 0, calls = asks + PAL.inv.length;
  b.hidden = !frBase();
  $('m-friends-n').textContent = calls || n || ''; $('m-friends-n').className = 'mf-n' + (calls ? ' call' : ''); $('m-friends-n').hidden = !(calls || n);
  b.title = calls ? `Friends: ${asks ? `${asks} request${asks > 1 ? 's' : ''}` : 'an invitation'}` : n ? `Friends: ${n} online` : 'Friends: see who is online and invite them';
  b.setAttribute('aria-label', b.title);
  if ($('mp-invite')) { $('mp-invite').hidden = !frBase() || !netCan('friend'); $('mp-invite').textContent = n ? `Invite friends (${n} online)` : 'Invite friends'; }
  if ($('screen-friends').hidden) return;
  const box = $('fr-body');
  if (pressIn(box)) { if (!PAL.held) { PAL.held = true; afterPress(box, () => { PAL.held = false; frPaint(); }); } return; }
  const main = frMain(), side = frSide(), html = main + side + PAL.msg + PAL.bad;
  if (html === PAL.html) return;
  PAL.html = html;
  const at = document.activeElement, id = at && box.contains(at) && at.id, v = id && at.value, key = at && box.contains(at) && at.dataset.fr && `[data-fr="${at.dataset.fr}"]${at.dataset.id ? `[data-id="${at.dataset.id}"]` : ''}`, typed = $('fr-add') ? $('fr-add').value : '';
  const top = $('fr-main').scrollTop;
  $('fr-main').innerHTML = main; $('fr-side').innerHTML = side; $('fr-side').hidden = !side; $('fr-body').classList.toggle('one', !side);
  $('fr-main').scrollTop = top;
  $('fr-msg').textContent = PAL.msg; $('fr-msg').classList.toggle('bad', PAL.bad);
  if ($('fr-add') && typed) $('fr-add').value = typed;
  const back = (id && $(id)) || (key && box.querySelector(key));
  if (back) { if (id && v !== undefined && back.type !== 'checkbox') back.value = v; back.focus({ preventScroll: true }); }
  else if (document.activeElement === document.body && topScreen() === $('screen-friends')) $('screen-friends').focus({ preventScroll: true });
}

async function frPress(b) {
  const k = b.dataset.fr, id = b.dataset.id;
  sfx('click');
  if (k === 'signin') { closeFriends(); openAccount(); }
  else if (k === 'again') { PAL.state = ''; frPaint(); frLoad(); }
  else if (k === 'menu') { PAL.menu = PAL.menu === id && !PAL.sure ? '' : id; PAL.sure = ''; frPaint(); }
  else if (k === 'sure') { PAL.sure = b.dataset.k; frPaint(); }
  else if (k === 'card') { const f = PAL.st.friends.find((x) => x.id === id), o = PAL.on.get(id); if (f && o) cardOpenOf(f.name, o.ic, o.card || null); }
  else if (k === 'invite') frInvite(id);
  else if (k === 'join') frJoin(id);
  else if (k === 'yes') frAct('answer', { id, yes: true });
  else if (k === 'no') frAct('answer', { id, yes: false });
  else if (k === 'drop') frAct('drop', { id });
  else if (k === 'block') { frAct('block', { id, on: true }, 'Blocked. They aren\'t told.'); }
  else if (k === 'unblock') { await frAct('block', { id, on: false }); PAL.menu = 'blocked'; frPaint(); }
  else if (k === 'rename') { PAL.name = true; frPaint(); $('fr-name').focus(); }
  else if (k === 'newcode') frAct('code', {}, 'You have a new code. The old one no longer works.');
  else if (k === 'askleave') { PAL.menu = 'leave'; frPaint(); }
  else if (k === 'leave') frAct('leave', {}, 'Friends is off. The server has deleted your friends list.');
  else if (k === 'copy') { try { await navigator.clipboard.writeText(frCode(PAL.st.code)); frMsg('Code copied.'); } catch (e) { frMsg('Copying isn\'t allowed here. Select the code and copy it.', true); } }
}
function initFriends() {
  if (typeof document === 'undefined' || !$('screen-friends')) return;
  $('m-friends').onclick = () => { sfx('click'); openFriends(); };
  $('mp-invite').onclick = () => { sfx('click'); openFriends(); };
  $('fr-close').onclick = () => { sfx('click'); closeFriends(); };
  $('fr-note-yes').onclick = frNoteYes;
  $('fr-note-no').onclick = () => { sfx('click'); const n = PAL.note; if (n && n.kind === 'inv') { const v = PAL.inv.find((x) => x.from === n.id); if (v && n.way === 'join') v.told = 'no'; } frNote(null); };
  $('fr-body').addEventListener('click', (e) => { const b = e.target.closest('[data-fr]'); if (b && !b.disabled) frPress(b); });
  $('fr-body').addEventListener('change', (e) => { if (e.target.id === 'fr-hide') { sfx('click'); frAct('hide', { on: e.target.checked }, e.target.checked ? 'You appear offline.' : ''); } });
  $('fr-body').addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' && e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); });
  $('fr-body').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.dataset.form, v = e.target.querySelector('input').value.trim();
    if (!v) return;
    sfx('click');
    if (f === 'join') { const r = await frAct('join', { name: v }); if (r && r.ok) { PAL.name = false; frPaint(); } }
    else { const r = await frAct('ask', { code: v }, (q) => (q.now ? 'You\'re friends now.' : 'Request sent.')); if (r && r.ok && $('fr-add')) $('fr-add').value = ''; }
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('screen-friends').hidden && topScreen() === $('screen-friends') && $('pcard').hidden) { e.preventDefault(); e.stopPropagation(); closeFriends(); } }, true);
  frPaint();
}
initFriends();

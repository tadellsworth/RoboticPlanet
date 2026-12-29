/*
 * The medal beside a player's name in multiplayer: picked next to the name on the Multiplayer screen (#mp-medal), kept on
 * this device (and with the account: ACCT_SETTINGS), and shown in the lobby, before the start and on the list of open games.
 * Pictures: art/medals/<id>.webp (128 px; how they're made: tools/medals/). The relay takes an id off its own list
 * (relay/src/medals.js: a new medal goes on both), and an owned one only from an account it was given to.
 */
const MEDALS = { planet: 'Planet', missile: 'Missile', crystal: 'Crystals', gear: 'Gear', bolt: 'Lightning', murmur: 'Murmur eye', bison: 'Bison', warbot: 'Warbot', creator: 'Supreme Commander' };
const MEDALS_OWNED = ['creator'];
const MEDAL_KEY = 'terrafall.medal', MEDALS_KEY = 'terrafall.medals'; // (the pick; the owned ones the server said this account has: { sub, list })

function medalLS(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } return null; }
const medalOK = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(MEDALS, id);
function medalSub() { const me = typeof acctMe === 'function' ? acctMe() : null; return me ? me.token.split('.')[0] : ''; }
/** The owned medals of whoever is signed in here. (What others see is the relay's to say: this only fills the picker.) */
function medalsMine() {
  let o = null;
  try { o = JSON.parse(medalLS(MEDALS_KEY) || 'null'); } catch (e) { o = null; }
  return o && o.sub && o.sub === medalSub() && Array.isArray(o.list) ? o.list.filter((id) => MEDALS_OWNED.includes(id)) : [];
}
/** The server's word on which owned medals this account has (js/account.js, each sync). */
function medalsGot(list) {
  const had = medalsMine().join(), L = Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
  if (L.length || had) medalLS(MEDALS_KEY, JSON.stringify({ sub: medalSub(), list: L }));
  if (medalsMine().join() !== had) medalPaint();
}

/** This player's medal: the one picked, else one of the free ones, drawn once and kept. */
function medalMine() {
  const id = medalLS(MEDAL_KEY), free = Object.keys(MEDALS).filter((k) => !MEDALS_OWNED.includes(k));
  if (medalOK(id) && (free.includes(id) || medalsMine().includes(id))) return id;
  if (medalOK(id)) return free[0]; // (the creator's, signed out: it's back with the account)
  const one = free[Math.floor(Math.random() * free.length)];
  medalLS(MEDAL_KEY, one);
  return one;
}
/** A medal as HTML, '' for none (an older relay or page, or an id this version doesn't have). */
function medalHtml(id, cls) {
  return medalOK(id) ? `<img class="medal${cls ? ' ' + cls : ''}${id === 'creator' ? ' own' : ''}" src="${window.MEDAL_ART ? window.MEDAL_ART[id] : `art/medals/${id}.webp`}" alt="" title="${id === 'creator' ? 'Supreme Commander: the creator of Terrafall' : MEDALS[id]}" draggable="false">` : '';
}

/** Tell the room (each time we're in a lobby): an owned one with this account's session, for the relay alone to check. */
function medalSend() {
  if (!netCan('icon') || NET.started) return;
  const ic = medalMine(), me = MEDALS_OWNED.includes(ic) ? acctMe() : null;
  netLobbySend({ t: 'icon', ic, ...(me ? { key: me.token } : {}) });
}

function medalPaint() {
  const b = $('mp-medal'), box = $('mp-medals');
  if (!b || !box) return;
  const id = medalMine(), html = medalHtml(id);
  if (b.dataset.id !== id) { b.innerHTML = html; b.dataset.id = id; }
  b.setAttribute('aria-label', `Your medal: ${MEDALS[id]}. Change it`);
  b.setAttribute('aria-expanded', String(!box.hidden));
  $('md-grid').innerHTML = [...medalsMine(), ...Object.keys(MEDALS).filter((k) => !MEDALS_OWNED.includes(k))]
    .map((k) => `<button type="button" data-medal="${k}" class="${k === id ? 'on' : ''}" aria-pressed="${k === id}" title="${MEDALS[k]}">${medalHtml(k)}</button>`).join('');
  $('md-code').hidden = !medalSub() || medalsMine().length >= MEDALS_OWNED.length;
}
function medalOpen(on) {
  $('mp-medals').hidden = !on;
  if (on) { $('md-form').hidden = true; $('md-say').textContent = ''; }
  medalPaint();
}

async function medalCode() {
  const code = $('md-in').value.trim(), say = (t) => { $('md-say').textContent = t; };
  if (!code) return;
  say('Checking…');
  let r;
  try { r = await acctFetch('/medal', { method: 'POST', body: JSON.stringify({ code }) }); } catch (e) { r = { why: 'net' }; }
  if (!r.ok) { say(r.status === 403 ? (r.why === 'used' ? 'That code has been used.' : 'That code doesn\'t work.') : 'Couldn\'t reach the game\'s server. Try again.'); return; }
  medalsGot(r.medals);
  medalLS(MEDAL_KEY, r.medals[r.medals.length - 1]);
  $('md-in').value = ''; $('md-form').hidden = true;
  sfx('complete');
  medalPaint();
  say('It\'s yours.');
}

function initMedals() {
  $('mp-medal').onclick = (e) => { e.preventDefault(); sfx('click'); medalOpen($('mp-medals').hidden); };
  $('md-grid').onclick = (e) => {
    const b = e.target.closest('[data-medal]');
    if (!b) return;
    sfx('click'); medalLS(MEDAL_KEY, b.dataset.medal); medalOpen(false); $('mp-medal').focus();
  };
  $('md-code').onclick = () => { sfx('click'); $('md-form').hidden = false; $('md-in').focus(); };
  $('md-ok').onclick = medalCode;
  $('md-in').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') medalCode(); });
}

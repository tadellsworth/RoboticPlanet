'use strict';
/*
 * The player card (the owner's pick of Dec 29 2026: "B, War banner"): press a name in the multiplayer lobby to see that
 * player's medal, career rank, totals and best medals, with Mute and (for the host) Remove. Your own is under Your account
 * too, with the switch that hides its record.
 *
 * What goes to the others is made here, from the lifetime stats and the medals earned, and sent with the medal
 * (medalSend in js/medals.js: icon {ic, card}) to a relay that has 'card' among its caps; it comes back in the lobby's
 * seats as `card`: { r career wins, w multiplayer wins, h Command Bases taken, k robots destroyed, n medals earned,
 * m the best six }. The relay checks its shape only (cardOf in relay/src/medals.js): the numbers are the page's word.
 * Hidden, nothing is sent at all. (Privacy notice, Multiplayer: say more there first, with the owner's yes, before more is sent.)
 */
const CARD_HIDE = 'terrafall.cardHide'; // ('1': the record stays here. Saved with the account)
const CARD = { of: null, seat: null, name: '', ask: false, html: '' };
/** The medals a card shows first: the hardest. (Of the career ranks, and of Horde's levels, only the highest.) */
const CARD_BEST = ['onecolony', 'godslayer', 'conqueror', 'warmaster', 'general', 'exterminator', 'legion', 'kingbreaker', 'hill', 'laststand', 'untouched', 'blitz', 'doomsday', 'colonel', 'hwarlord', 'sovereign', 'wave40', 'mp50',
  'every', 'warlord', 'maw', 'captain', 'hcommander', 'hguns', 'unbroken', 'horde', 'lightson', 'doctrines', 'maps', 'mp10', 'ffa', 'lab', 'colony', 'hcolonist', 'coop', 'hcoop', 'sergeant', 'mp1', 'harrow', 'lantern', 'hpioneer', 'hsettler', 'sapper', 'spitter', 'leech', 'brute', 'scuttler', 'war', 'contact', 'void', 'seasky', 'industry', 'roads', 'grow', 'steps'];

function cardHidden() { return medalLS(CARD_HIDE) === '1'; }

/** What the others may see of this player's record, or null when it's hidden. */
function cardMine() {
  if (cardHidden()) return null;
  const T = statsTotals(), won = medalsEarned(), ranks = WAR_RANKS.map(([, n]) => n.toLowerCase()), top = ranks.filter((k) => won.includes(k)).pop(),
    lvs = ['hsettler', 'hpioneer', 'hcolonist', 'hcommander', 'hwarlord'], best = lvs.filter((k) => won.includes(k)).pop();
  return { r: T.rank || 0, w: (T.g.mp && T.g.mp.w) || 0, h: T.hq || 0, k: T.kill || 0, n: won.length,
    m: CARD_BEST.filter((k) => won.includes(k) && (!ranks.includes(k) || k === top) && (!lvs.includes(k) || k === best)).slice(0, 6) };
}

/** The rank on a card: from the career wins; the creator's own medal has its own. */
function cardRank(c, ic) {
  if (ic === 'creator') return 'Supreme Commander';
  const r = c && WAR_RANKS.filter(([n]) => c.r >= n).pop();
  return r ? r[1] : c ? 'Recruit' : '';
}

function cardHtml(name, ic, c, tools) {
  const src = window.MEDAL_ART ? window.MEDAL_ART[ic] : `art/card/${ic}.webp`, num = (v) => (Math.max(0, +v || 0)).toLocaleString('en-US'), rank = cardRank(c, ic);
  const rows = c ? [['Multiplayer wins', c.w], ['Wins vs Commander or harder', Math.max(0, c.r - c.w)], ['Command Bases taken', c.h], ['Robots destroyed', c.k]] : [];
  const m = c && Array.isArray(c.m) ? c.m.filter((k) => medalOK(k) && MEDALS_EARNED[k]) : [];
  return `<div class="pc-ban"${window.CARD_PIC ? ` style="background-image:linear-gradient(180deg,rgba(12,17,30,0) 45%,#0c111e),url(${window.CARD_PIC})"` : ''}></div><button type="button" id="pc-x" class="pc-x" aria-label="Close">×</button>
    <div class="pc-in">${medalOK(ic) ? `<img class="pc-medal" src="${src}" alt="${MEDALS[ic]}" title="${MEDALS[ic]}" draggable="false">` : ''}
      <h2 id="pc-name">${esc(name)}</h2>${rank ? `<p class="pc-rank">${rank}</p>` : ''}
      ${c ? `<dl>${rows.map(([a, v]) => `<div><dt>${a}</dt><dd>${num(v)}</dd></div>`).join('')}</dl><p class="pc-n">${m.length ? `Medals: ${num(c.n)} of ${Object.keys(MEDALS_EARNED).length}` : 'No medals earned yet'}</p>${m.length ? `<div class="pc-shelf">${m.map((k) => medalHtml(k)).join('')}</div>` : ''}`
        : '<p class="pc-n">This player keeps their record private.</p>'}${tools || ''}</div>`;
}

/** Open the card of the player in `seat`, or your own (null). */
function cardOpen(seat) {
  CARD.of = null; CARD.seat = seat; CARD.ask = false; CARD.name = CARD.html = '';
  $('pcard').hidden = false; cardPaint(); $('pc-x').focus();
}
/** A friend's card, from the Friends screen (js/friends.js). */
function cardOpenOf(name, ic, card) { cardOpen(null); CARD.of = { name, ic, card }; cardPaint(); $('pc-x').focus(); }
function cardClose() {
  if ($('pcard').hidden) return;
  $('pcard').hidden = true; $('pcard-in').innerHTML = '';
  // (by its place, not as it was: the lobby may have been drawn again, and Safari doesn't focus a button that is clicked)
  if (CARD.of) { CARD.of = null; if (!$('screen-friends').hidden) $('screen-friends').focus({ preventScroll: true }); return; }
  const to = CARD.seat === null ? $('ac-card') : document.querySelector(`#mp-players [data-card="${CARD.seat}"]`);
  if (to) to.focus();
}

/** The open card drawn, and drawn again when the lobby changes; it closes when its player has gone or the game starts. */
function cardPaint() {
  if (!$('pcard') || $('pcard').hidden) return;
  if (CARD.of) { $('pcard-in').innerHTML = cardHtml(CARD.of.name, CARD.of.ic, CARD.of.card); return; }
  if (CARD.seat === null) { $('pcard-in').innerHTML = cardHtml(acctCardName(), medalMine(), cardMine()); return; }
  const s = NET.seats.find((q) => q.seat === CARD.seat);
  if (!s || NET.started || !NET.ws) { cardClose(); return; }
  if (s.name !== CARD.name) { CARD.name = s.name; CARD.ask = false; } // (never a Remove meant for someone else)
  const me = s.seat === NET.seat, mute = P3.muted.has(s.seat), kick = !me && NET.seat === NET.host && netCan('kick');
  const tools = me ? '' : `<div class="pc-btns">${frCardBtn(s.seat)}${netCan('chat') ? `<button type="button" class="btn" data-pc="mute" aria-pressed="${mute}">${mute ? 'Unmute' : 'Mute'}</button>` : ''}${kick ? `<button type="button" class="btn${CARD.ask ? ' danger' : ''}" data-pc="kick">${CARD.ask ? 'Remove for good?' : 'Remove'}</button>` : ''}</div>`;
  const html = cardHtml(s.name, s.ic, s.card || null, tools), at = document.activeElement && document.activeElement.dataset.pc;
  if (CARD.html === html && $('pcard-in').children.length) return;
  $('pcard-in').innerHTML = html; CARD.html = html;
  const f = (at && $('pcard-in').querySelector(`[data-pc="${at}"]`)) || $('pc-x');
  if (f) f.focus();
}
function acctCardName() { return netName() || (acctMe() && acctMe().name) || 'You'; }

/** The switch under Your account. */
function cardShow() { if ($('ac-cardhide')) $('ac-cardhide').checked = cardHidden(); }

function initPlayerCard() {
  $('ac-card').onclick = () => { sfx('click'); cardOpen(null); };
  $('ac-cardhide').onchange = () => { sfx('click'); medalLS(CARD_HIDE, $('ac-cardhide').checked ? '1' : '0'); medalSend(); };
  // (caught on the way down, before the row's own click moves the player to another team or colony)
  $('mp-players').addEventListener('click', (e) => { const b = e.target.closest('[data-card]'); if (!b) return; e.stopPropagation(); e.preventDefault(); sfx('click'); cardOpen(+b.dataset.card); }, true);
  $('pcard').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pc]');
    if (e.target === $('pcard') || e.target.closest('#pc-x')) { sfx('click'); cardClose(); return; }
    if (!b) return;
    if (b.dataset.pc === 'mute') { onlineMute(CARD.seat); cardPaint(); return; }
    sfx('click');
    if (b.dataset.pc === 'friend') { frCardAsk(CARD.seat); return; }
    if (!CARD.ask) { CARD.ask = true; cardPaint(); return; }
    netLobbySend({ t: 'kick', seat: CARD.seat }); cardClose();
  });
  window.addEventListener('keydown', (e) => {
    if ($('pcard').hidden) return;
    e.stopImmediatePropagation(); // (nothing under it hears a key)
    if (e.key === 'Escape') { e.preventDefault(); cardClose(); return; }
    if (e.key !== 'Tab') return;
    const L = [...$('pcard').querySelectorAll('button')], k = L.indexOf(document.activeElement);
    e.preventDefault(); L[(k + (e.shiftKey ? L.length - 1 : 1)) % L.length].focus();
  }, true);
}

/*
 * The medal beside a player's name in multiplayer: picked next to the name on the Multiplayer screen (#mp-medal) or under
 * Your account (#ac-show, where all of them and the achievements are listed), kept on
 * this device (and with the account: ACCT_SETTINGS), and shown in the lobby, before the start and on the list of open games.
 * Pictures: art/medals/<id>.webp (128 px; how they're made: tools/medals/). The relay takes an id off its own list
 * (relay/src/medals.js: a new medal goes on both), and an owned one only from an account it was given to.
 */
/**
 * The earned ones, in the account screen's order: a mission chapter finished (`ch`; `all`: every one), or an achievement
 * (`ach`, js/goals.js). Known from this device's own progress, which the account carries to the others; the relay takes
 * them as it does the free ones, so what's earned is the player's word.
 */
const MEDALS_EARNED = {
  steps: { row: 'Missions', name: 'First Steps', ch: 'First Steps' }, grow: { row: 'Missions', name: 'Growing the Colony', ch: 'Growing the Colony' },
  roads: { row: 'Missions', name: 'Roads and Traffic', ch: 'Roads and Traffic' }, industry: { row: 'Missions', name: 'Industry and Trade', ch: 'Industry and Trade' },
  seasky: { row: 'Missions', name: 'Sea and Sky', ch: 'Sea and Sky' }, void: { row: 'Missions', name: 'Into the Void', ch: 'Into the Void' },
  contact: { row: 'Missions', name: 'First Contact', ch: 'First Contact' }, war: { row: 'Missions', name: 'War', ch: 'War' },
  every: { row: 'Missions', name: 'Every mission', ach: 'campaign' },
  warlord: { row: 'Achievements', name: 'Warlord beaten', ach: 'win-warlord' }, sovereign: { row: 'Achievements', name: 'Sovereign beaten', ach: 'win-sovereign' },
  doctrines: { row: 'Achievements', name: 'All five doctrines', ach: 'beat-all' }, maps: { row: 'Achievements', name: 'Every map type', ach: 'shapes' },
  maw: { row: 'Achievements', name: 'Maw destroyed', ach: 'horde-maw' }, horde: { row: 'Achievements', name: 'Wave 25', ach: 'horde-25' },
  colony: { row: 'Achievements', name: 'Prepared land', ach: 'colony' }, lab: { row: 'Achievements', name: 'Every upgrade', ach: 'labdone' },
  mp1: { row: 'Multiplayer', name: 'First win', ach: 'mp-win' }, mp10: { row: 'Multiplayer', name: '10 wins', ach: 'mp-10' }, mp50: { row: 'Multiplayer', name: '50 wins', ach: 'mp-50' },
  ffa: { row: 'Multiplayer', name: 'Free-for-all winner', ach: 'mp-ffa' }, coop: { row: 'Multiplayer', name: 'Co-op winner', ach: 'coop-win' },
  scuttler: { row: 'The Murmur', name: 'Scuttler', ach: 'slay-scuttler' }, brute: { row: 'The Murmur', name: 'Brute', ach: 'slay-brute' }, leech: { row: 'The Murmur', name: 'Leech', ach: 'slay-leech' },
  spitter: { row: 'The Murmur', name: 'Spitter', ach: 'slay-spitter' }, sapper: { row: 'The Murmur', name: 'Sapper', ach: 'slay-sapper' }, harrow: { row: 'The Murmur', name: 'Harrow', ach: 'slay-harrow' },
  lantern: { row: 'The Murmur', name: 'Lantern', ach: 'slay-lantern' },
  // Horde: a win on each level or a harder one, and five hard things.
  hsettler: { row: 'Horde', name: 'Horde: Settler', ach: 'horde-fixed' }, hpioneer: { row: 'Horde', name: 'Horde: Pioneer', ach: 'horde-pioneer' }, hcolonist: { row: 'Horde', name: 'Horde: Colonist', ach: 'horde-colonist' }, hcommander: { row: 'Horde', name: 'Horde: Commander', ach: 'horde-hard' }, hwarlord: { row: 'Horde', name: 'Horde: Warlord', ach: 'horde-warlord' },
  wave40: { row: 'Horde', name: 'Wave 40', ach: 'horde-40' }, unbroken: { row: 'Horde', name: 'Unbroken', ach: 'horde-boss' }, hguns: { row: 'Horde', name: 'Guns only', ach: 'horde-guns' }, lightson: { row: 'Horde', name: 'Lights on', ach: 'horde-lights' }, hcoop: { row: 'Horde', name: 'Shared wall', ach: 'horde-coop' },
  // The war medals: career ranks, one hard thing each, and three legends (a glint of light runs over those: medalHtml).
  sergeant: { row: 'Career ranks', name: 'Sergeant', ach: 'war-sergeant' }, captain: { row: 'Career ranks', name: 'Captain', ach: 'war-captain' }, colonel: { row: 'Career ranks', name: 'Colonel', ach: 'war-colonel' }, general: { row: 'Career ranks', name: 'General', ach: 'war-general' }, warmaster: { row: 'Career ranks', name: 'Warmaster', ach: 'war-warmaster' },
  kingbreaker: { row: 'War feats', name: 'Kingbreaker', ach: 'war-kingbreaker' }, legion: { row: 'War feats', name: 'Iron Legion', ach: 'war-legion' }, doomsday: { row: 'War feats', name: 'Doomsday', ach: 'war-doomsday' }, untouched: { row: 'War feats', name: 'Untouched', ach: 'war-untouched' }, blitz: { row: 'War feats', name: 'Blitz', ach: 'war-blitz' }, laststand: { row: 'War feats', name: 'Last Stand', ach: 'war-laststand' }, hill: { row: 'War feats', name: 'King of the Hill', ach: 'war-hill' }, exterminator: { row: 'War feats', name: 'Exterminator', ach: 'war-exterminator' },
  conqueror: { row: 'Legends', name: 'Conqueror of Ithaca', ach: 'war-conqueror' }, godslayer: { row: 'Legends', name: 'Godslayer', ach: 'war-godslayer' }, onecolony: { row: 'Legends', name: 'One Colony Left', ach: 'war-onecolony' },
};
const MEDALS = { planet: 'Planet', missile: 'Missile', crystal: 'Crystals', gear: 'Gear', bolt: 'Lightning', murmur: 'The Murmur', bison: 'Bison', warbot: 'Warbot',
  bulwark: 'Bulwark', torch: 'Torch', skirmisher: 'Skirmisher', arccaster: 'Arc Caster', railgunner: 'Railgunner', bomber: 'Vulcan Bomber', tunneler: 'Tunneler', destroyer: 'Destroyer',
  creator: 'Supreme Commander', ...Object.fromEntries(Object.entries(MEDALS_EARNED).map(([k, m]) => [k, m.name])) };
const MEDALS_OWNED = ['creator'];
const MEDAL_KEY = 'terrafall.medal', MEDALS_KEY = 'terrafall.medals', MEDALS_SEEN = 'terrafall.medalsSeen'; // (the pick; the owned ones the server said this account has: { sub, list }; the earned ones already told of)
const MEDALS_FREE = Object.keys(MEDALS).filter((k) => !MEDALS_OWNED.includes(k) && !MEDALS_EARNED[k]);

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

/** The earned medals this player has. */
function medalsEarned() {
  const A = metaAchieved(), done = loadCampaign().done || {}, fin = (m) => Array.isArray(done[m.id]) && done[m.id].some(Boolean);
  return Object.keys(MEDALS_EARNED).filter((k) => { const m = MEDALS_EARNED[k]; return m.ach ? A[m.ach] : MISSIONS.some((x) => x.chapter === m.ch) && MISSIONS.every((x) => x.chapter !== m.ch || fin(x)); });
}
/** The ones earned since this was last asked (an end screen): each told once. */
function medalsNew() {
  let seen = null;
  try { seen = JSON.parse(medalLS(MEDALS_SEEN) || 'null'); } catch (e) { seen = null; }
  const have = medalsEarned(), fresh = Array.isArray(seen) ? have.filter((k) => !seen.includes(k)) : [];
  if (fresh.length || !Array.isArray(seen)) medalLS(MEDALS_SEEN, JSON.stringify(have));
  return fresh;
}
/** The medal an achievement brings, or undefined. */
function medalOf(ach) { return Object.keys(MEDALS_EARNED).find((x) => MEDALS_EARNED[x].ach === ach); }
/** An achievement's message, its medal's part: ' New medal: …' or ''. */
function medalFor(ach) { const k = medalOf(ach); return k ? ` New medal: ${MEDALS[k]}.` : ''; }
/** What earns it, and how far along (`won`: said once it is). */
function medalHow(k, won) { return medalWay(k, won) + skinFor(k, won || medalsEarned().includes(k)); } // (and the skin it unlocks: js/skins.js)
function medalWay(k, won) {
  const m = MEDALS_EARNED[k];
  if (!m) return k === 'creator' ? 'Yours alone: the creator of Terrafall.' : 'Free for everyone.';
  if (m.ch && won) return `You finished every mission in the chapter ${m.ch}.`;
  if (m.ch) {
    const L = MISSIONS.filter((x) => x.chapter === m.ch), done = loadCampaign().done || {}, n = L.filter((x) => Array.isArray(done[x.id]) && done[x.id].some(Boolean)).length;
    return `Finish every mission in the chapter ${m.ch}, at any level. ${n} of ${L.length} done.`;
  }
  const a = ACHIEVEMENTS.find((x) => x.id === m.ach);
  return a.text + (a.tip && !metaAchieved()[a.id] ? ' ' + a.tip : '') + (a.of && !metaAchieved()[a.id] ? ` ${a.have(metaRecords()).toLocaleString('en-US')} of ${a.of().toLocaleString('en-US')} so far.` : '');
}

/** This player's medal: the one picked, else one of the free ones, drawn once and kept. */
function medalMine() {
  const id = medalLS(MEDAL_KEY), free = MEDALS_FREE;
  if (medalOK(id) && (free.includes(id) || medalsMine().includes(id) || medalsEarned().includes(id))) return id;
  if (medalOK(id)) return free[0]; // (the creator's, signed out: it's back with the account; or an earned one, its progress forgotten)
  const one = free[Math.floor(Math.random() * free.length)];
  medalLS(MEDAL_KEY, one);
  return one;
}
/** A medal as HTML, '' for none (an older relay or page, or an id this version doesn't have). */
function medalHtml(id, cls) {
  const src = medalOK(id) && (window.MEDAL_ART ? window.MEDAL_ART[id] : `art/medals/${id}.webp`);
  if (src && (MEDALS_EARNED[id] || {}).row === 'Legends') return `<u class="medal leg${cls ? ' ' + cls : ''}" title="${MEDALS[id]}" style="--m:url('${src}')"><img src="${src}" alt=""></u>`;
  return medalOK(id) ? `<img class="medal${cls ? ' ' + cls : ''}${id === 'creator' ? ' own' : ''}" src="${src}" alt="" title="${id === 'creator' ? 'Supreme Commander: the creator of Terrafall' : MEDALS[id]}" draggable="false">` : '';
}

/** Tell the room (each time we're in a lobby): an owned one with this account's session, for the relay alone to check. */
function medalSend() {
  if (!netCan('icon') || NET.started) return;
  const ic = medalMine(), me = MEDALS_OWNED.includes(ic) ? acctMe() : null;
  const card = netCan('card') ? cardMine() : null; // (js/playercard.js: none when it's hidden)
  netLobbySend({ t: 'icon', ic, ...(card ? { card } : {}), ...(me ? { key: me.token } : {}), ...(netCan('friend') && frOn() ? { fk: PAL.st.ticket } : {}) }); // (fk: js/friends.js)
}

function medalPaint() {
  const b = $('mp-medal'), box = $('mp-medals');
  if (!b || !box) return;
  const id = medalMine(), html = medalHtml(id);
  if (b.dataset.id !== id) { b.innerHTML = html; b.dataset.id = id; }
  b.setAttribute('aria-label', `Your medal: ${MEDALS[id]}. Change it`);
  b.setAttribute('aria-expanded', String(!box.hidden));
  $('md-grid').innerHTML = [...medalsMine(), ...medalsEarned().reverse(), ...MEDALS_FREE]
    .map((k) => `<button type="button" data-medal="${k}" class="${k === id ? 'on' : ''}" aria-pressed="${k === id}" title="${MEDALS[k]}">${medalHtml(k)}</button>`).join('');
  $('md-code').hidden = !medalSub() || medalsMine().length >= MEDALS_OWNED.length;
  $('md-all').hidden = !acctBaseUrl();
  acctPaint(); // (the menu's account tile wears it too)
}

/* Your account's part (#ac-show): every medal, what earns it, Wear; and the achievements. */
let medalSel = '';
function medalShow() {
  const box = $('ac-show');
  if (!box || $('screen-account').hidden) return;
  const A = metaAchieved(), R0 = metaRecords(), on = medalMine(), mine = medalsMine(), won = medalsEarned(), ids = Object.keys(MEDALS_EARNED);
  if (!medalOK(medalSel) || (MEDALS_OWNED.includes(medalSel) && !mine.includes(medalSel))) medalSel = on;
  const have = (k) => !MEDALS_EARNED[k] || won.includes(k), at = document.activeElement && document.activeElement.dataset.medal;
  const btn = (k) => `<button type="button" data-medal="${k}" class="${have(k) ? '' : 'off'}${k === on ? ' on' : ''}${k === medalSel ? ' sel' : ''}" aria-pressed="${k === medalSel}" aria-label="${MEDALS[k]}${k === on ? ', worn' : have(k) ? '' : ', not earned yet'}" title="${MEDALS[k]}">${medalHtml(k)}</button>`;
  const row = (t, L) => `<h4>${t}</h4><div class="ac-mg">${L.map(btn).join('')}</div>`;
  $('ac-worn').innerHTML = medalHtml(on); $('ac-wearing').textContent = `Wearing ${MEDALS[on]}`;
  cardShow(); skinShow();
  $('ac-mn').textContent = `${won.length} of ${ids.length} earned`;
  $('ac-mgs').innerHTML = row('Yours to wear', [...mine, ...MEDALS_FREE]) + ['Career ranks', 'War feats', 'Legends', 'Missions', 'Achievements', 'Horde', 'The Murmur', 'Multiplayer'].map((t) => row(t, ids.filter((k) => MEDALS_EARNED[k].row === t))).join('');
  $('ac-minfo').innerHTML = `${medalHtml(medalSel)}<span><b>${MEDALS[medalSel]}</b>${esc(medalHow(medalSel))}</span>` +
    (medalSel === on ? '<i>Worn</i>' : have(medalSel) ? '<button type="button" id="ac-wear" class="btn primary">Wear</button>' : '<i>Not earned yet</i>');
  $('ac-code').hidden = !medalSub() || mine.length >= MEDALS_OWNED.length;
  $('ac-an').textContent = `${ACHIEVEMENTS.filter((a) => A[a.id]).length} of ${ACHIEVEMENTS.length}`;
  $('ac-al').innerHTML = [...ACHIEVEMENTS].sort((a, b) => !!A[b.id] - !!A[a.id]).map((a) => `<li class="${A[a.id] ? 'y' : ''}"><b>${esc(a.name)}${!A[a.id] && a.of ? ` <small>${a.have(R0).toLocaleString('en-US')} of ${a.of().toLocaleString('en-US')}</small>` : ''}</b>${esc(a.text)}<span class="sr-only">${A[a.id] ? ' Earned.' : ' Not yet.'}</span></li>`).join('');
  if (at) { const b = $('ac-mgs').querySelector(`[data-medal="${at}"]`); if (b) b.focus(); }
}
function medalWear(id) { sfx('click'); medalLS(MEDAL_KEY, id); medalPaint(); medalShow(); }
function medalOpen(on) {
  $('mp-medals').hidden = !on;
  if (on) { $('md-form').hidden = true; $('md-say').textContent = ''; }
  medalPaint();
}

/** A code typed: on the Multiplayer screen ('md'), or under Your account ('ac'). */
async function medalCode(at) {
  const code = $(at + '-in').value.trim(), say = (t) => { $(at + '-say').textContent = t; };
  if (!code) return;
  say('Checking…');
  let r;
  try { r = await acctFetch('/medal', { method: 'POST', body: JSON.stringify({ code }) }); } catch (e) { r = { why: 'net' }; }
  if (!r.ok) { say(r.status === 403 ? (r.why === 'used' ? 'That code has been used.' : 'That code doesn\'t work.') : 'Couldn\'t reach the game\'s server. Try again.'); return; }
  medalsGot(r.medals);
  medalLS(MEDAL_KEY, r.medals[r.medals.length - 1]);
  $(at + '-in').value = ''; $(at + '-form').hidden = true;
  sfx('complete');
  medalSel = ''; medalPaint(); medalShow();
  say('It\'s yours.');
}

function initMedals() {
  initSkins();
  $('mp-medal').onclick = (e) => { e.preventDefault(); sfx('click'); medalOpen($('mp-medals').hidden); };
  $('md-grid').onclick = (e) => {
    const b = e.target.closest('[data-medal]');
    if (!b) return;
    sfx('click'); medalLS(MEDAL_KEY, b.dataset.medal); medalOpen(false); $('mp-medal').focus();
  };
  for (const at of ['md', 'ac']) {
    $(at + '-code').onclick = () => { sfx('click'); $(at + '-form').hidden = false; $(at + '-in').focus(); };
    $(at + '-ok').onclick = () => medalCode(at);
    $(at + '-in').addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') medalCode(at); });
  }
  $('md-all').onclick = () => { sfx('click'); medalOpen(false); openAccount(); };
  $('o-won').onclick = (e) => {
    const b = e.target.closest('[data-wear]');
    if (!b) return;
    medalWear(b.dataset.wear);
    for (const x of $('o-won').querySelectorAll('[data-wear]')) { const on = x === b; x.textContent = on ? 'Worn' : 'Wear'; x.classList.toggle('worn', on); }
  };
  $('ac-mgs').onclick = (e) => { const b = e.target.closest('[data-medal]'); if (b) { sfx('click'); medalSel = b.dataset.medal; medalShow(); } };
  $('ac-minfo').onclick = (e) => { if (e.target.closest('#ac-wear')) { medalWear(medalSel); $('ac-close').focus(); } };
  metaCampaign(); metaMulti(false); medalsNew(); // (what was earned before the medals were: no news of it)
}

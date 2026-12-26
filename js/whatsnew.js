'use strict';
/*
 * What's new: the newest big additions as a row of pictures on top of the main menu's dock (#m-wnew; the owner's pick,
 * Dec 26 2026: "as long as we have a way to keep it up to date"). It has no list of its own: it shows the cards of Recent
 * updates (newsCards in js/news.js, whose header says how to add one), the newest large over Play. A click opens Recent
 * updates at that very line. The coral dot is the one of the Recent updates link: not seen on this device yet (newsFresh).
 * No popup, nothing that moves by itself, nothing to close. On a phone it isn't there (style.css), nor are its pictures asked for.
 */
const WNEW = { cards: [], tiles: [], asked: false };
const WNEW_GAP = 10, WNEW_BAND = 60, WNEW_LEAST = 40; // px: clear of the buttons under the title; the height of a row of names alone; less than this and it stays away

function initWhatsNew() {
  const box = $('m-wnew');
  WNEW.cards = newsCards();
  if (!WNEW.cards.length || !window.ResizeObserver) return; // (the row stays hidden)
  box.dataset.n = WNEW.cards.length;
  WNEW.tiles = WNEW.cards.map((c, i) => {
    const b = document.createElement('button'), [first, ...rest] = c.line.split(', ');
    b.type = 'button'; b.className = i ? 'wnew-t' : 'wnew-t lead'; b.dataset.card = c.card;
    b.setAttribute('aria-haspopup', 'dialog');
    if (c.focus) b.style.setProperty('--at', c.focus);
    const cut = c.name.lastIndexOf(' ') + 1; // (the dot keeps to the last word: never alone on a line)
    b.innerHTML = `<span class="wnew-w"><span class="wnew-n">${esc(c.name.slice(0, cut))}<span>${esc(c.name.slice(cut))}<i class="wnew-dot"></i></span></span><span class="wnew-l">${esc(first)}${rest.length ? `<span>,<br>${esc(rest.join(', '))}</span>` : ''}</span></span>`;
    b.onclick = () => { sfx('click'); openAbout(b, c); };
    box.appendChild(b);
    return b;
  });
  wnewMark();
  // Its height is what the buttons under the title leave over the dock: they come and go, and the window changes. (The first
  // time once the page has been laid out, so after the start: boot in js/main.js.)
  const ro = new ResizeObserver(wnewFit);
  for (const id of ['menu-card', 'm-home', 'm-import-msg']) ro.observe($(id));
}

/** What this device hasn't seen yet: a dot, and "new" for a screen reader (from newsMark, js/ui.js: Recent updates opened). */
function wnewMark() {
  WNEW.tiles.forEach((b, i) => {
    const c = WNEW.cards[i], fresh = newsFresh(c.at, c.card);
    b.classList.toggle('new', fresh);
    b.setAttribute('aria-label', `${c.name}${fresh ? ', new' : ''}. ${c.line}`);
  });
}

/** The row's height (--wnew; as tall as style.css would have it, where there is room), less while a line about a save shows above it. */
function wnewFit() {
  const menu = $('screen-menu'), box = $('m-wnew'), msg = $('m-import-msg');
  if (menu.hidden || !WNEW.tiles.length || !menu.classList.contains('is-home')) return;
  box.hidden = false;
  menu.style.removeProperty('--wnew');
  const full = box.offsetHeight; // (0 on a phone)
  const room = Math.floor($('m-dock').getBoundingClientRect().top - $('m-home').getBoundingClientRect().bottom) - WNEW_GAP - (msg.hidden ? 0 : msg.offsetHeight + 8);
  const h = Math.min(room < 88 ? WNEW_BAND : full, room);
  box.hidden = !full || h < WNEW_LEAST;
  menu.style.setProperty('--wnew', `${box.hidden ? 0 : h}px`);
  box.classList.toggle('tight', h < (innerWidth > 1800 ? 140 : 112)); // (a line less, the words closer; then names alone; then one row of them)
  box.classList.toggle('low', h < 88);
  box.classList.toggle('slim', h < 58);
  WNEW.tiles.forEach((b, i) => { b.title = h < 88 ? WNEW.cards[i].line : ''; }); // (its line under the mouse still, "Early version" with it)
  if (!box.hidden) wnewPictures();
}

/** The pictures (art/news/, in the one-file build a bundle beside the page): asked for once the row is on screen, so the start waits for none of them. A tile is its navy and its name until its picture is in, and stays that if it never comes. */
function wnewPictures() {
  if (WNEW.asked) return;
  WNEW.asked = true;
  const show = () => WNEW.tiles.forEach((b, i) => {
    const img = new Image(), k = WNEW.cards[i].card;
    img.className = 'wnew-p'; img.alt = ''; img.draggable = false; img.decoding = 'async'; img.fetchPriority = 'high'; // (small, and in sight: ahead of the rest of the art)
    img.onload = () => b.prepend(img);
    img.src = (window.NEWS_PICS && window.NEWS_PICS[k]) || `art/news/${k}.webp`;
  });
  if (!window.NEWS_BUNDLE) { show(); return; }
  const s = document.createElement('script');
  s.src = 'news-art.js';
  s.onload = s.onerror = show;
  document.head.appendChild(s);
}

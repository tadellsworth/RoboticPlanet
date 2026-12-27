/*
 * A modest word filter for what strangers read of each other: players' names and chat (public games: src/index.js).
 * It hides slurs and the strongest swearing and lets the rest through: a hidden word keeps its first letter
 * ("s***"), and a name with one in it becomes 'Player'. It sees through capitals, accents, digits and signs standing in
 * for letters (sh1t), repeated letters and spaced-out ones (f u c k), but it is no moderator: the host's Remove and each
 * player's Mute (js/online.js) are there for the rest.
 *
 * The words are kept in ROT13, so nobody has to read them to work on this file: ANY is caught anywhere in a word, WHOLE
 * only as a word of its own (with an ending: many are part of people's real names, Yamashita or Siriporn), EXACT only as
 * they stand (spicy and cocky are fine), and FINE are harmless words with one of ANY inside.
 */
const rot = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97)).split(' ');
const ANY = rot('shpx phag avttre avttn snttbg ovgpu chffl juber intvan nffubyr nefrubyr qvpxurnq pbpxfhpx wnpxbss oybjwbo unaqwbo qvyqb jnax uvgyre ohyyfuvg ubefrfuvg qvcfuvg fuvgurnq fuvgsnpr fuvgybeq cbeab cbeauho');
const WHOLE = rot('pbba tbbx genaal snt fyhg gjng encr encvfg ergneq cnxv anmv gvgf nany wvmm xvxr fuvg cbea cravf'), EXACT = rot('pbpx fcvp');
const FINE = /scunthorpe|snigger|niggard|swank|twankle|pussycat|pussyfoot|pussywillow/;
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const stem = (w) => w.replace(/[a-z]/g, '$&+'); // (a letter held down: fuuuu...)
const RE_ANY = new RegExp(ANY.map(stem).join('|'));
const RE_WHOLE = new RegExp('^(?:(?:' + WHOLE.map(stem).join('|') + ')(?:s|es|ed|er|ers|ing|y)?|(?:' + EXACT.map(stem).join('|') + ')s?)$');

/** A word as it reads: small letters, no accents, and digits and signs as the letters they stand for, before another letter (so not in a number, nor at a name's end: Yoshi7). */
function plain(w) {
  const s = w.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  return /\p{L}/u.test(s) ? s.replace(/[013457@$!](?=[\d@$!]*[a-z])/g, (c) => LEET[c]).replace(/[^a-z]/g, '') : '';
}
const bad = (w) => { const p = plain(w); return !!p && (RE_WHOLE.test(p) || (RE_ANY.test(p) && !FINE.test(p))); };
/*
 * The same for letters that look alike (a name on the leaderboards: names.js): i, l and 1 are one, vv is w. A run of them in a word
 * is as many letters as it was written with, unless it's one letter held down: Nazli and Nazil are names. `gap`: across gaps too,
 * and then only from the start of a word to the end of one, with an ending: Rizwan Khan, Orbit Chief and Koenig Gerard are people
 * (and so is Wan K.). (One word left out of WHOLE: with an i it's a name, Anais.)
 */
const alike = (w, gap = '') => w.match(/[il]+|[^il]/g).map((g) => (/[il]/.test(g) ? (g.length > 1 ? `[il](?:${gap}[il]){${g.length - 1},}` : `(?:i(?:${gap}i)*|l(?:${gap}l)*)`) : `${g}(?:${gap}${g})*`)).join(gap);
const RE_ANY_LOOK = new RegExp(ANY.map((w) => alike(w)).join('|')), FINE_LOOK = new RegExp(FINE.source.split('|').map((w) => alike(w)).join('|')), WHOLES = WHOLE.concat(EXACT).filter((w) => w !== rot('nany')[0]);
const RE_WHOLE_LOOK = new RegExp('^(?:' + WHOLES.map((w) => alike(w)).join('|') + ')s?$');
const RE_GAP_LOOK = new RegExp('(?<![a-z])(?!wan k(?![a-z]))(?:' + ANY.map((w) => alike(w, ' ?')).join('|') + ')(?: ?(?:s|es|ed|er|ers|[il]ng|y|you|off|head|face))?(?![a-z])');
const hide = (w) => w[0] + '*'.repeat(Math.max(1, w.replace(/[\s._-]/g, '').length - 1));

const WORD = /[\p{L}\p{N}@$!]*[\p{L}\p{N}@$]/gu;
const SPELT = /(?<![\p{L}\p{N}])[\p{L}\p{N}@$!](?:[\s._-]+[\p{L}\p{N}@$!](?![\p{L}\p{N}])){2,}/gu; // (single letters with gaps: f.u.c.k)

/** A line of chat with the bad words hidden. */
export function cleanText(s) {
  return s.replace(SPELT, (w) => (bad(w) ? hide(w) : w)).replace(WORD, (w) => (bad(w) ? hide(w) : w));
}

/** Is this name one nobody should have to read (in a word of it, or run together: x_word_x)? */
export function badName(s) {
  return cleanText(s) !== s || s.split(/\s+/).some(bad);
}

/** ...and by what it looks like? `s`: small letters, those that look like others already as those (names.js). A strong word is found across gaps too (fu ck), any of them in a name of scraps (sh it). */
export function badLook(s) {
  const words = s.split(/[^a-z0-9]+/).map((w) => w.replace(/[03457](?=\d*[a-z])/g, (c) => LEET[c]).replace(/1/g, 'i').replace(/vv/g, 'w').replace(/[^a-z]/g, '')).filter(Boolean);
  return words.some((w) => (RE_ANY_LOOK.test(w) && !FINE_LOOK.test(w)) || RE_WHOLE_LOOK.test(w)) || (words.length > 1 && RE_GAP_LOOK.test(words.join(' '))) || (words.every((w) => w.length < 3) && RE_WHOLE_LOOK.test(words.join('')));
}

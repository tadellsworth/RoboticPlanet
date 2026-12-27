/*
 * What a name on the leaderboards may be (leaders.js): 2 to 16 letters and numbers, with spaces and . - _ ' between them.
 * It stays up for weeks and everyone reads it, so it is held to more than a name in one game (words.js):
 *   - Letters of the scripts people write names in, one script a name (Latin may stand with Chinese, Japanese and Korean), with
 *     the vowel and tone signs of Thai and of India's scripts, three on a letter at most. Not the invisible letters, the small
 *     capitals, the signs that are a whole phrase in one letter, or the bare strokes of Chinese (one passes for an l).
 *   - No bad words, through letters that look like others, gaps and accents.
 *   - Nobody passes for the game: Admin, Terrafall...
 *   - Two names that look alike are one name (`fold`, what is compared): Marlow, MarIow, Mar1ow, Màrlow and M.A.R.L.O.W.
 */
import { badName, badLook } from './words.js';

const SCRIPTS = Object.entries({
  latin: "A-Za-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u017e\u018f\u01a0\u01a1\u01af\u01b0\u01cd-\u01dc\u0218-\u021b\u0259\u1e00-\u1eff",
  cjk: '\u3005\u3041-\u3096\u30a1-\u30fa\u30fc\u3400-\u4dbf\u4e00-\u4e27\u4e29-\u4e35\u4e37-\u4e3e\u4e40-\u4e84\u4e86-\u9fff\uac00-\ud7a3',
  greek: '\u0386-\u03ce\u1f00-\u1fff', cyrillic: '\u0400-\u052f', armenian: '\u0531-\u0556\u0561-\u0587', georgian: '\u10d0-\u10fa', hebrew: '\u05d0-\u05ea', arabic: '\u0620-\u064a\u066e-\u06d3', thai: '\u0e01-\u0e4e',
  hindi: '\u0900-\u097f', bengali: '\u0980-\u09fe', punjabi: '\u0a01-\u0a76', gujarati: '\u0a81-\u0aff', odia: '\u0b01-\u0b77', tamil: '\u0b82-\u0bd7', telugu: '\u0c00-\u0c7f', kannada: '\u0c80-\u0cf3', malayalam: '\u0d00-\u0d7f', sinhala: '\u0d81-\u0df3',
}).map(([k, r]) => [k, new RegExp(`[${r}]`)]);
const SHAPE = /^(?!.*\p{M}{4})[\p{L}0-9](?:[\p{L}\p{M}0-9 _.'-]{0,14}[\p{L}\p{M}0-9.])$/u;

/* A letter as the plain one it looks like, capitals and small letters apart. */
const TWIN = {};
for (const [from, to] of [['АВСЕНІЈКМОРЅТУХаеорсухіјѕкмтнвьгпһԁԛԝҮү', 'ABCEHIJKMOPSTYXaeopcyxijskmthbbrnhdqwYy'], ['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧαεοριкκντυχωηγβσμ', 'ABEZHIKMNOPTYXaeopikkvtuxwnybou'], ['ıłŁøØđĐħĦŋŊəƏðÐþÞŧŦĸ', 'ilLoOdDhHnNeEdDpPtTk']]) [...from].forEach((c, i) => { TWIN[c] = [...to][i]; });
Object.assign(TWIN, { ß: 'ss', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE' });
/** A name in small letters, without accents, each letter as the plain one it looks like. */
const looks = (s) => [...s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')].map((c) => TWIN[c] || c).join('').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
/** What tells two names apart: not capitals, spaces, signs or accents (but Thai's and India's vowels), nor I from l and 1, O from 0, rn from m, vv from w. */
const foldOf = (s) => looks(s).replace(/[^\p{L}\p{N}\u0900-\u0e4e]/gu, '').replace(/\u0e40\u0e40/g, '\u0e41').replace(/[i1]/g, 'l').replace(/0/g, 'o').replace(/rn/g, 'm').replace(/vv/g, 'w');

const OURS = ['terrafall'].map(foldOf), TITLES = ['admin', 'admins', 'administrator', 'moderator', 'moderators', 'official', 'staff', 'админ', 'администратор', 'модератор', 'адмін', '管理员', '管理員', '管理者', '관리자'].map(foldOf), ALONE = ['mod', 'mods', 'owner', 'support', 'system', 'server', 'developer', 'anonymous', 'nobody', 'open', 'you'].map(foldOf);
const LEET = { 3: 'e', 4: 'a', 5: 's', 7: 't' };
/** One of those, as it is or with numbers for letters (T3rrafall)? */
const ours = (name) => [name, name.replace(/[3457](?=\d*\p{L})/gu, (c) => LEET[c])].some((s) => { const f = foldOf(s); return OURS.some((x) => f.includes(x)) || ALONE.includes(f) || [f, ...s.split(/[ _.'-]+/).map(foldOf)].some((w) => TITLES.includes(w.replace(/[\do]+$/, (d) => (/\d/.test(d) ? '' : d)))); });

/** A name typed → { name, fold }, or { why: 'name' | 'word' }. */
export function boardName(typed) {
  const s = typeof typed === 'string' ? typed.normalize('NFC').replace(/\s+/g, ' ').replace(/[\u2018\u2019\u02bb\u02bc]/g, "'").trim() : ''; // (many keyboards make O'Neill's sign a curly one)
  if (!SHAPE.test(s) || s.normalize('NFKC').replace(/\u0e4d\u0e32/g, '\u0e33') !== s) return { why: 'name' }; // (Thai's am is one letter, which NFKC takes apart)
  const used = new Set();
  for (const c of s) if (/[\p{L}\p{M}]/u.test(c)) { const k = SCRIPTS.find(([, r]) => r.test(c)); if (!k) return { why: 'name' }; used.add(k[0]); }
  if (used.size > (used.has('latin') && used.has('cjk') ? 2 : 1)) return { why: 'name' };
  if (badName(s) || badLook(looks(s)) || ours(s)) return { why: 'word' };
  return { name: s, fold: foldOf(s) };
}

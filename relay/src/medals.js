/*
 * The medals shown beside a player's name in multiplayer (js/medals.js): which there are, and which of them must be the
 * account's own. A free one is anybody's: the room takes its id. One of OWNED is worn only by an account it was given to:
 * the page sends its session with it, the room asks that account (accounts.js 'medals'), and tells the others the id alone.
 *
 * The creator's: given by a one-time code, of which only the hash is here. The first account to bring it has it for good
 * (accounts.js 'claim'), and the code is no use to anyone else after that.
 */
export const FREE = ['planet', 'missile', 'crystal', 'gear', 'bolt', 'murmur', 'bison', 'warbot'];
export const OWNED = ['creator'];
export const CODES = { '988d825993dc674177f4089ac9ce483835fb658821be6fe6b862a9a7759fd945': 'creator' };
/** A code as typed, as its hash is made: capitals and numbers alone. */
export const codeText = (s) => 'terrafall medal ' + String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 60);

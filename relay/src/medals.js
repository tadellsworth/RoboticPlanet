/*
 * The medals shown beside a player's name in multiplayer (js/medals.js): which there are, and which of them must be the
 * account's own. A free one is anybody's: the room takes its id. One of OWNED is worn only by an account it was given to:
 * the page sends its session with it, the room asks that account (accounts.js 'medals'), and tells the others the id alone.
 *
 * The creator's: given by a one-time code, of which only the hash is here. The first account to bring it has it for good
 * (accounts.js 'claim'), and the code is no use to anyone else after that.
 */
export const FREE = ['planet', 'missile', 'crystal', 'gear', 'bolt', 'murmur', 'bison', 'warbot',
  // (units)
  'bulwark', 'torch', 'skirmisher', 'arccaster', 'railgunner', 'bomber', 'tunneler', 'destroyer',
  // (the Murmur, one of each kind killed)
  'scuttler', 'brute', 'leech', 'spitter', 'sapper', 'harrow', 'lantern',
  // (Horde: a win at each level, and five hard things)
  'hsettler', 'hpioneer', 'hcolonist', 'hcommander', 'hwarlord', 'wave40', 'unbroken', 'hguns', 'lightson', 'hcoop',
  // Earned by missions, achievements and multiplayer wins (MEDALS_EARNED in js/medals.js). The page keeps that progress and
  // the relay has no way to check it, so it takes the player's word: nothing but a picture hangs on it.
  'steps', 'grow', 'roads', 'industry', 'seasky', 'void', 'contact', 'war', 'every',
  'warlord', 'sovereign', 'doctrines', 'maps', 'maw', 'horde', 'colony', 'lab', 'mp1', 'mp10', 'mp50', 'ffa', 'coop',
  // (the war medals: ranks, feats, legends)
  'sergeant', 'captain', 'colonel', 'general', 'warmaster', 'kingbreaker', 'legion', 'doomsday', 'untouched', 'blitz', 'laststand', 'hill', 'exterminator', 'conqueror', 'godslayer', 'onecolony'];
/**
 * A player card's record (js/playercard.js), made safe to pass on: whole numbers (career wins, multiplayer wins, Command Bases taken,
 * robots destroyed, medals earned) and up to six medals by id. The page's own word, as the earned medals are. null: none, or no such thing.
 */
export function cardOf(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const num = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1e9, Math.floor(v))) : 0);
  return { r: num(c.r), w: num(c.w), h: num(c.h), k: num(c.k), n: Math.min(FREE.length, num(c.n)), m: Array.isArray(c.m) ? [...new Set(c.m.slice(0, 6))].filter((k) => FREE.includes(k)) : [] };
}
export const OWNED = ['creator'];
export const CODES = { '988d825993dc674177f4089ac9ce483835fb658821be6fe6b862a9a7759fd945': 'creator' };
/** A code as typed, as its hash is made: capitals and numbers alone. */
export const codeText = (s) => 'terrafall medal ' + String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 60);

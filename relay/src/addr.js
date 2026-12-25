/*
 * A place on the internet, for the limits per address and for keeping a removed player out: an IPv4 address as it is, and
 * of an IPv6 one the first half (its /64). A home line has a whole /64 to itself and its computers change the rest as they
 * please, so the full address would limit nothing; and less of it is remembered.
 */
export function placeOf(ip) {
  const s = String(ip || 'local').toLowerCase().split('%')[0], v4 = s.match(/(?:^|:)(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return v4[1];
  if (!s.includes(':')) return s;
  const [a, b] = s.split('::').map((x) => (x ? x.split(':') : []));
  const all = b === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return all.slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(':') + '::/64';
}
/** Where a request comes from. */
export function place(request) { return placeOf(request.headers.get('cf-connecting-ip')); }
/**
 * The networks a place counts in, smallest first: itself, and of an IPv6 one the /56 and the /48 it lies in. A home line is
 * often handed a whole /56 (256 places), a business a /48; a phone company may put thousands of customers in one, so the
 * wider ones get more room (board.js).
 */
export function nets(place) {
  if (!String(place).endsWith('::/64')) return [place];
  const g = place.slice(0, -5).split(':'), four = [0, 1, 2, 3].map((k) => parseInt(g[k], 16) || 0);
  return [place, [...four.slice(0, 3), four[3] & 0xff00].map((x) => x.toString(16)).join(':') + '::/56', four.slice(0, 3).map((x) => x.toString(16)).join(':') + '::/48'];
}

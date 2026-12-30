// The Murmur, darker and nearly human (the owner asked for a new direction, Dec 30 2026): four looks; the owner picked mask, the White Hands,
// and it is in the game (every frame: renderer/whitehands/).
// The page with the drawings: https://claude.ai/artifact/JccvvVZqJXe7RbxoPmaGiD
// Bodies are one distance field each (bones, ribs, shoulder blades, a spine, long jointed fingers), made into a mesh.
//   ?v=crawler | shade | statue | mimic | mask | dusk      the look
//   ?a=walk|idle|hit|die|dead|feed|spit|dig|under|up|slam|bite|hurt&t=0..1   one moment of an animation (see ANIM), for the game's frames
//   ?c=scuttler | brute | leech | spitter | sapper | harrow   which of the family (the last four are drawn for v=mask)
//   ?c=deep&look=ring | hand | watcher       the Deep at its nest's mouth (murmur_deep.js; ring is in the game)
//   ?c=bat&look=hands | shroud | lantern | listener   a big one that flies, looks to pick from (murmur_bat.js; not in the game)
//   ?hero=1                                  a 3/4 picture in the dark; without it the game's straight-down sprite, facing +x
//   ?tod=night ...                           time of day (lib.js)
import * as THREE from 'three';
import { molekit } from './murmur_moleskit.js';
import { deep } from './murmur_deep.js';
import { bat } from './murmur_bat.js';

const Q = new URLSearchParams(location.search), VAR = Q.get('v') || 'crawler', CLS = Q.get('c') || 'scuttler', HERO = !!+(Q.get('hero') || 0), HAR = CLS === 'harrow', BIG = CLS === 'brute' || HAR, SACK = CLS === 'leech' || CLS === 'spitter', DIG = CLS === 'sapper', HOLE = DIG && HERO, MAW = BIG && VAR === 'mask' && Q.get('jaw') !== '0';
// two mixes of the crawler and the shade: mask = black with a pale face and hands; dusk = pale in front, black behind
const MIX = VAR === 'mask' || VAR === 'dusk', PALE = VAR === 'crawler' || MIX;
const L_NIGHT = Q.get('tod') === 'night', AN = Q.get('a'), T = +(Q.get('t') || 0), CH = 0.4 + 0.6 * +(Q.get('charge') || 1), // (charge: how lit it is; the game's frames are drawn hungry, 0.3, and it adds the light)
  dimC = (c) => (CH === 1 ? c : '#' + new THREE.Color(c).multiplyScalar(CH).getHexString()), DET = +(Q.get('det') || 1);
const GAME = CLS === 'deep' && !HERO ? Q.get('game') || 'nest' : '';
export const config = GAME ? { pad: false, size: GAME === 'nest' ? 1024 : 1536 } : { pad: false, size: HERO || (CLS === 'bat' && !AN) || (HAR && !AN) ? 2048 : 1024, lights: !HERO };
const { abs, min, max, sqrt, hypot, sin, cos, PI, floor } = Math;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), mix = (a, b, t) => add(a, sub(b, a), t);
const unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---- poses: joints in world units, +x forward, y up. L is z < 0. (one entry for each side: [left, right])
const POSE = {
  // on hands and feet, elbows and knees higher than the back, one hand thrown forward, the head lifted to look
  crawler: { pel: [-0.95, 0.86, 0], neck: [0.62, 0.98, 0.02], head: [1.02, 1.0, 0.05], face: [0.93, -0.28, 0.2],
    el: [[0.98, 1.22, -0.98], [0.2, 1.3, 1.12]], wr: [[1.72, 0.2, -0.82], [0.72, 0.2, 1.4]], hy: [-0.12, 0.55],
    kn: [[-0.35, 1.12, -0.98], [-0.62, 1.18, 0.92]], an: [[-1.0, 0.16, -1.12], [-1.62, 0.16, 0.78]], fy: [-0.55, 0.3], k: 1 },
  // up on its feet but bent double, arms far too long, both hands feeling along the ground
  shade: { pel: [-0.75, 1.52, 0], neck: [0.42, 2.0, 0], head: [0.86, 1.86, -0.04], face: [0.8, -0.55, -0.1],
    el: [[0.72, 1.3, -0.95], [0.5, 1.22, 1.0]], wr: [[1.6, 0.24, -0.72], [1.1, 0.22, 1.12]], hy: [0.1, 0.3],
    kn: [[-0.05, 1.05, -0.62], [-0.55, 0.98, 0.62]], an: [[-0.62, 0.14, -0.68], [-1.42, 0.16, 0.6]], fy: [-0.25, 0.2], k: 0.86 },
  // caught mid-lurch: down on one knee, one arm reaching for you
  statue: { pel: [-0.8, 1.05, 0], neck: [0.42, 1.62, 0], head: [0.84, 1.72, 0.04], face: [0.96, -0.12, 0.15],
    el: [[1.0, 1.5, -0.78], [0.42, 0.9, 1.0]], wr: [[1.86, 1.38, -0.62], [0.86, 0.2, 1.05]], hy: [0.08, 0.25], reach: 0,
    kn: [[0.02, 0.86, -0.62], [-0.55, 0.2, 0.62]], an: [[-0.12, 0.14, -0.72], [-1.5, 0.16, 0.6]], fy: [-0.15, 0.1], k: 1.22 },
  // hunched under a dead Warbot's plates, dragging its gun
  mimic: { pel: [-0.8, 1.2, 0], neck: [0.46, 1.6, 0], head: [0.9, 1.5, 0], face: [0.95, -0.25, 0],
    el: [[0.85, 1.12, -1.05], [0.3, 1.1, 1.12]], wr: [[1.55, 0.22, -0.9], [0.72, 0.42, 1.3]], hy: [0.05, 0.2],
    kn: [[-0.15, 1.0, -0.78], [-0.65, 0.95, 0.72]], an: [[-0.75, 0.14, -0.85], [-1.5, 0.16, 0.68]], fy: [-0.3, 0.2], k: 0.95 },
}[MIX ? 'crawler' : VAR];
// the heavy one: the same creature grown wrong, all shoulders, forearms and hands
const P = POSE, S = BIG ? { sh: 0.86, hip: 0.36, chest: [0.72, 0.56, 0.86], arm: 2.5, fore: 3.1, leg: 1.75, hand: 1.75, head: 1.25, neck: 1.7, spine: 1.7 } : { sh: 0.43, hip: 0.2, chest: [0.52, 0.3, 0.34], arm: 1, fore: 1, leg: 1, hand: 1.12, head: 1, neck: 1, spine: 1 };
if (CLS === 'leech') { // low over a power line, both hands round it, dragging what it has drunk
  Object.assign(P, { pel: [-1.0, 0.8, 0], neck: [0.55, 1.02, 0.02], head: [0.98, 0.98, 0.05], face: [0.86, -0.5, 0.06], el: [[0.86, 1.12, -0.95], [0.8, 1.1, 1.0]], wr: [[1.2, 0.6, -0.42], [1.16, 0.6, 0.46]], hy: [0.12, -0.12], grip: 1,
    kn: [[-0.62, 1.05, -1.18], [-0.75, 1.02, 1.2]], an: [[-1.25, 0.16, -1.42], [-1.6, 0.16, 1.2]], fy: [-0.5, 0.45] }); S.hip = 0.3; S.hand = 1.0;
}
if (CLS === 'spitter') { // reared up on straight arms, the head thrown back, the jaw hanging
  Object.assign(P, { pel: [-0.95, 0.66, 0], neck: [0.4, 1.34, 0], head: [0.78, 1.5, 0.02], face: [0.97, 0.2, 0.08], el: [[0.62, 0.98, -0.98], [0.42, 0.98, 1.0]], wr: [[1.08, 0.2, -1.12], [0.72, 0.2, 1.26]], hy: [-0.2, 0.4] });
}
if (DIG) { // all hands: they come out of the ground first
  Object.assign(P, { neck: [0.5, 1.0, 0], head: [0.88, 0.94, 0.02], face: [0.93, -0.3, 0.1], el: [[0.7, 1.3, -1.0], [0.42, 1.28, 1.08]], wr: [[1.32, 0.34, -0.82], [0.86, 0.34, 1.16]], hy: [-0.05, 0.35] }); Object.assign(S, { sh: 0.5, fore: 2.0, arm: 1.5, hand: 2.05, chest: [0.55, 0.34, 0.42] });
  if (HOLE) { Object.assign(P, { pel: [-0.95, -0.5, 0], neck: [0.1, 0.72, 0], head: [0.5, 0.92, 0.02], face: [0.97, -0.12, 0.1], el: [[0.42, 1.2, -0.98], [0.1, 1.15, 1.06]], wr: [[1.25, 0.34, -0.78], [0.78, 0.34, 1.2]] }); for (const q of [P.kn, P.an]) for (const a of q) { a[0] = -0.9; a[1] = -1.6; } }
}
if (BIG) {
  const wide = (a, k, up = 1) => a.map(([x, y, z]) => [x, y * up, z * k]);
  P.el = wide(P.el, 1.62, 1.06); P.wr = P.wr.map(([x, y, z]) => [x * 0.92, max(y, 0.3), z * 1.5]); P.kn = wide(P.kn, 1.2, 0.92); P.an = wide(P.an, 1.15);
  P.pel = add(P.pel, [0.02, 0.05, 0]); P.neck = add(P.neck, [0.1, 0.22, 0]); P.head = add(P.head, [0.18, -0.02, 0]);
  if (HAR) { P.pel = [-1.75, 1.15, 0]; P.neck = [0.85, 1.42, 0]; P.head = [1.32, 1.36, 0.05]; for (const a of P.kn) a[0] -= 0.75; for (const a of P.an) a[0] -= 0.75; for (const a of P.el) { a[0] += 0.3; a[1] += 0.25; } for (const a of P.wr) a[0] += 0.35; if (MAW) { P.neck = [0.85, 1.55, 0]; P.head = [1.6, 1.82, 0.05]; P.face = [0.97, -0.08, 0.16]; } Object.assign(S, { chest: [1.0, 0.6, 0.92], spine: 2.3, leg: 2.0, neck: 2.0, head: MAW ? 1.75 : 1.35, sh: 0.9 }); }
  else if (MAW) { P.head = add(P.head, [0.14, 0.4, 0]); P.neck = add(P.neck, [0, 0.12, 0]); P.face = [0.97, -0.06, 0.16]; S.head = 1.4; }
}

// ---------------------------------------------------------------------------------------------------- the animations
// The limbs are two bones of fixed length each (ik), so a planted hand stays where it is while the body goes over it.
// A walk is worked out from the gait; everything else is a table of keys (ANIM): offsets from the standing pose at times
// 0 to 1. n/pel = shoulders/hips, h = the head beyond the shoulders, f = which way the face looks (as is), L/R = the hands
// (and how far each is off the ground, 0 to 1), l/r = the feet, jaw (1 = as drawn), roll (of the head), sack (the belly or
// the throat), y (the whole body sunk under the ground), up (the back's own up: lying on its side).
Object.assign(P, { lift: [0, 0], jaw: 1, roll: 0, sack: 1, up: [0, 1, 0], t: T });
const ZERO = [0, 0, 0], kf = (K, t) => { if (!K) return null; if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const e = sst(K[i - 1][0], K[i][0], t), a = K[i - 1][1], b = K[i][1]; return Array.isArray(a) ? a.map((v, j) => lerp(v, b[j], e)) : lerp(a, b, e); } return K[K.length - 1][1]; };
const GAIT = { // A: half a stride (world units); duty: how much of a cycle each limb is down; lift; sway, dip, twist of the body
  scuttler: { A: 0.72, duty: 0.52, lift: 0.36, sway: 0.09, dip: 0.05, twist: 0.07 }, brute: { A: 0.82, duty: 0.64, lift: 0.4, sway: 0.2, dip: 0.08, twist: 0.1 },
  leech: { A: 0.6, duty: 0.6, lift: 0.28, sway: 0.16, dip: 0.03, twist: 0.14 }, spitter: { A: 0.6, duty: 0.58, lift: 0.32, sway: 0.1, dip: 0.05, twist: 0.08 },
  sapper: { A: 0.74, duty: 0.62, lift: 0.4, sway: 0.15, dip: 0.06, twist: 0.1 }, harrow: { A: 0.95, duty: 0.66, lift: 0.62, sway: 0.26, dip: 0.1, twist: 0.16 } }[CLS];
const ANIM = {
  under: {},
  // frozen where it stands; then the face comes up, straight at you, and tips to one side
  idle: { f: [[0, null], [0.28, null], [0.42, [0.5, 0.86, 0.02]], [0.8, [0.5, 0.86, 0.02]], [1, null]], h: [[0, ZERO], [0.42, [-0.14, 0.1, 0]], [0.8, [-0.14, 0.1, 0]], [1, ZERO]], roll: [[0, 0], [0.44, 0], [0.58, 0.55], [0.8, 0.55], [1, 0]], n: [[0, ZERO], [0.42, [-0.06, 0.06, 0]], [0.8, [-0.06, 0.05, 0]], [1, ZERO]] },
  // a hand drawn back, raked across, the head thrust in after it
  hit: { pel: [[0, ZERO], [0.3, [-0.28, 0.05, 0.1]], [0.52, [0.45, 0.02, -0.05]], [0.7, [0.35, 0, 0]], [1, ZERO]], n: [[0, ZERO], [0.3, [-0.45, 0.4, 0.22]], [0.52, [0.72, -0.05, -0.15]], [0.7, [0.55, -0.1, -0.1]], [1, ZERO]], h: [[0, ZERO], [0.3, [-0.2, 0.12, 0]], [0.52, [0.15, 0, 0.05]], [1, ZERO]], f: [[0, null], [0.3, [0.3, 0.95, -0.15]], [0.52, [1, 0.05, 0.15]], [0.7, [0.95, 0.05, 0.1]], [1, null]],
    L: [[0, [0, 0, 0, 0]], [0.3, [-0.5, 1.4, -0.35, 1]], [0.44, [0.55, 0.9, -0.1, 1]], [0.56, [0.75, 0.25, 0.95, 0.6]], [0.72, [0.35, 0.05, 1.05, 0.2]], [1, [0, 0, 0, 0]]], R: [[0, [0, 0, 0, 0]], [0.3, [-0.1, 0, 0.1, 0]], [0.5, [0.25, 0.1, 0.15, 0.3]], [0.7, [0.3, 0, 0.1, 0]], [1, [0, 0, 0, 0]]], l: [[0, ZERO], [0.52, [0.15, 0, 0]], [1, ZERO]], r: [[0, ZERO], [0.52, [0.25, 0, 0]], [1, ZERO]], jaw: [[0, 0.8], [0.3, 1.35], [0.55, 0.45], [1, 0.8]] },
  // both hands up over the head and down together
  smash: { pel: [[0, ZERO], [0.42, [-0.3, -0.1, 0]], [0.6, [0.18, 0.05, 0]], [1, ZERO]], n: [[0, ZERO], [0.42, [-0.65, 0.85, 0]], [0.6, [0.35, -0.12, 0]], [0.75, [0.3, -0.1, 0]], [1, ZERO]], h: [[0, ZERO], [0.42, [-0.25, 0.25, 0]], [0.6, [0.1, -0.05, 0]], [1, ZERO]], f: [[0, null], [0.42, [0.3, 0.95, 0]], [0.6, [0.95, -0.15, 0]], [1, null]], jaw: [[0, 0.8], [0.42, 1.4], [0.6, 0.7], [1, 0.8]],
    L: [[0, [0, 0, 0, 0]], [0.42, [-0.45, 1.9, 0.35, 1]], [0.58, [0.5, 0, 0.5, 0]], [0.78, [0.5, 0, 0.5, 0]], [1, [0, 0, 0, 0]]], R: [[0, [0, 0, 0, 0]], [0.42, [-0.45, 1.9, -0.35, 1]], [0.58, [0.5, 0, -0.5, 0]], [0.78, [0.5, 0, -0.5, 0]], [1, [0, 0, 0, 0]]] },
  // the strings cut: the head goes back, the arms go out from under it, and it's over on its side with its hands curling
  die: { pel: [[0, ZERO], [0.28, [-0.15, 0.1, 0]], [0.75, [0.1, -0.5, 0.3]], [1, [0.12, -0.52, 0.34]]], n: [[0, ZERO], [0.28, [-0.45, 0.4, -0.15]], [0.7, [-0.35, -0.55, 0.45]], [1, [-0.4, -0.6, 0.5]]], h: [[0, ZERO], [0.28, [-0.4, 0.2, 0]], [0.75, [-0.12, -0.15, -0.25]], [1, [-0.18, -0.18, -0.32]]], f: [[0, null], [0.28, [0.1, 1, 0.1]], [0.7, [0.7, 0.45, -0.7]], [1, [0.55, 0.35, -0.85]]], roll: [[0, 0], [0.4, 0.2], [1, 0.75]], jaw: [[0, 0.9], [0.28, 1.45], [1, 1.25]], up: [[0, [0, 1, 0]], [0.35, [0, 1, 0]], [0.8, [0, 0.4, 0.9]], [1, [0, 0.3, 0.95]]],
    L: [[0, [0, 0, 0, 0]], [0.28, [0.1, 1.0, -0.3, 1]], [0.75, [-0.35, 0.1, 0.05, 0.8]], [1, [-0.62, 0.05, 0.12, 1]]], R: [[0, [0, 0, 0, 0]], [0.28, [-0.2, 0.6, 0.35, 0.8]], [0.75, [0.0, 0.05, -1.25, 0.6]], [1, [-0.2, 0.05, -1.55, 1]]], l: [[0, ZERO], [0.4, ZERO], [1, [0.75, 0.05, -0.05]]], r: [[0, ZERO], [0.4, ZERO], [1, [0.35, 0, -1.15]]], sack: [[0, 1], [1, 0.72]] },
  // its mouth at the line, drinking: the belly fills with each swallow, one hand shifting its hold
  feed: { h: [[0, [0.06, -0.12, 0]], [0.25, [0.1, -0.2, 0]], [0.5, [0.04, -0.1, 0.02]], [0.75, [0.1, -0.2, 0]], [1, [0.06, -0.12, 0]]], f: [[0, [0.72, -0.7, 0.05]]], sack: [[0, 1], [0.3, 1.12], [0.55, 1.02], [0.8, 1.14], [1, 1]], L: [[0, [0, 0, 0, 0]], [0.5, [0, 0, 0, 0]], [0.7, [-0.06, 0.12, -0.14, 0]], [0.9, [0, 0, 0, 0]], [1, [0, 0, 0, 0]]], n: [[0, ZERO], [0.25, [0.05, -0.05, 0]], [0.5, ZERO], [0.75, [0.05, -0.05, 0]], [1, ZERO]] },
  // the throat fills, the head goes back; then forward, the jaw thrown open; and it hangs there, empty
  spit: { pel: [[0, ZERO], [0.38, [-0.15, 0, 0]], [0.5, [0.15, 0, 0]], [1, ZERO]], n: [[0, ZERO], [0.38, [-0.3, 0.2, 0]], [0.5, [0.35, -0.12, 0]], [0.75, [0.25, -0.15, 0]], [1, ZERO]], h: [[0, ZERO], [0.38, [-0.3, 0.12, 0]], [0.5, [0.25, -0.1, 0]], [0.75, [0.1, -0.12, 0]], [1, ZERO]], f: [[0, null], [0.38, [0.45, 0.9, 0]], [0.5, [1, 0.12, 0]], [0.75, [0.95, -0.3, 0]], [1, null]], sack: [[0, 1], [0.4, 1.38], [0.52, 0.78], [0.75, 0.72], [1, 1]], jaw: [[0, 0.8], [0.38, 0.5], [0.5, 1.5], [0.7, 1.2], [1, 0.8]], L: [[0, [0, 0, 0, 0]], [1, [0, 0, 0, 0]]] },
  bite: { pel: [[0, ZERO], [0.3, [0.3, 0, 0]], [1, ZERO]], n: [[0, ZERO], [0.12, [-0.15, 0.2, 0]], [0.38, [0.6, -0.1, 0]], [0.6, [0.4, 0, 0.1]], [1, ZERO]], h: [[0, ZERO], [0.12, [-0.2, 0.2, 0]], [0.38, [0.45, -0.1, 0]], [0.6, [0.2, 0.05, 0.2]], [1, ZERO]], f: [[0, null], [0.12, [0.6, 0.8, 0]], [0.38, [1, -0.05, 0]], [0.6, [0.9, 0.2, 0.4]], [1, null]], roll: [[0, 0], [0.12, 0], [0.38, 0.9], [0.6, -0.7], [1, 0]], jaw: [[0, 0.9], [0.2, 1.5], [0.4, 0.15], [0.7, 0.3], [1, 0.9]], L: [[0, [0, 0, 0, 0]], [0.35, [0.5, 0.5, 0.3, 0.8]], [0.6, [0.35, 0, 0.3, 0]], [1, [0, 0, 0, 0]]] },
  hurt: { pel: [[0, ZERO], [0.35, [-0.25, 0, 0.1]], [1, ZERO]], n: [[0, ZERO], [0.35, [-0.45, 0.1, 0.35]], [0.6, [-0.35, 0.1, 0.25]], [1, ZERO]], h: [[0, ZERO], [0.35, [-0.35, 0.1, 0.3]], [1, ZERO]], f: [[0, null], [0.35, [0.45, 0.6, 0.75]], [0.65, [0.6, 0.6, 0.5]], [1, null]], roll: [[0, 0], [0.35, -0.6], [1, 0]], jaw: [[0, 0.9], [0.35, 1.5], [1, 0.9]], L: [[0, [0, 0, 0, 0]], [0.35, [-0.1, 1.1, 0.55, 1]], [0.65, [0, 0.9, 0.5, 1]], [1, [0, 0, 0, 0]]] },
  // up on its back legs, arms out, screaming at the sky; then all of it down on both hands
  slam: { pel: [[0, ZERO], [0.15, [-0.15, -0.15, 0]], [0.45, [-0.2, 0, 0]], [0.62, [-0.2, 0.05, 0]], [0.7, [0.25, 0, 0]], [1, [0.2, 0, 0]]], n: [[0, ZERO], [0.15, [-0.25, -0.25, 0]], [0.45, [-1.0, 1.3, 0]], [0.62, [-1.05, 1.4, 0]], [0.7, [0.4, -0.35, 0]], [0.8, [0.35, -0.25, 0]], [1, [0.3, -0.2, 0]]], h: [[0, ZERO], [0.15, [0, -0.1, 0]], [0.45, [-0.55, 0.25, 0]], [0.62, [-0.55, 0.3, 0]], [0.7, [0.3, -0.25, 0]], [1, [0.2, -0.1, 0]]], f: [[0, null], [0.15, [0.95, -0.3, 0]], [0.42, [0.15, 1, 0]], [0.62, [0.1, 1, 0]], [0.7, [1, -0.1, 0]], [1, [0.95, 0.2, 0]]], jaw: [[0, 0.9], [0.15, 0.6], [0.4, 1.5], [0.62, 1.6], [0.72, 0.8], [1, 1.2]],
    L: [[0, [0, 0, 0, 0]], [0.15, [-0.2, 0, 0, 0]], [0.45, [-0.6, 2.2, -0.75, 1]], [0.6, [-0.7, 2.4, -0.6, 1]], [0.68, [0.55, 0, 0.35, 0]], [1, [0.55, 0, 0.35, 0]]], R: [[0, [0, 0, 0, 0]], [0.15, [-0.2, 0, 0, 0]], [0.45, [-0.6, 2.2, 0.75, 1]], [0.6, [-0.7, 2.4, 0.6, 1]], [0.68, [0.55, 0, -0.35, 0]], [1, [0.55, 0, -0.35, 0]]] },
  // out of the ground: the hands first, feeling round the edge; the crown of the head; then all of it, hauled up
  up: { y: [[0, 2.3], [0.22, 2.0], [0.5, 1.05], [0.62, 0.95], [1, 0]], pel: [[0, [0.5, 0, 0]], [0.5, [0.35, -0.5, 0]], [0.8, [0.1, -0.1, 0]], [1, ZERO]], f: [[0, [0.3, 0.95, 0]], [0.5, [0.35, 0.95, 0.1]], [0.7, [0.8, 0.5, 0]], [1, null]], roll: [[0, 0], [0.45, 0.4], [0.7, -0.3], [1, 0]], jaw: [[0, 0.6], [0.5, 1.4], [0.8, 1.2], [1, 0.9]], n: [[0, [-0.4, 0, 0]], [0.5, [-0.35, 0.1, 0.1]], [0.75, [0, 0.1, -0.1]], [1, ZERO]],
    L: [[0, [-0.75, -0.3, 0.3, 0.2]], [0.12, [-0.6, 0.3, 0.2, 1]], [0.24, [-0.35, 0, 0.1, 0]], [0.55, [-0.35, 0, 0.1, 0]], [0.68, [0.1, 0.4, 0, 0.8]], [0.8, [0, 0, 0, 0]], [1, [0, 0, 0, 0]]], R: [[0, [-0.8, -0.45, -0.3, 0]], [0.2, [-0.7, -0.2, -0.3, 0.3]], [0.32, [-0.5, 0.35, -0.1, 1]], [0.42, [-0.35, 0, -0.05, 0]], [0.75, [-0.35, 0, -0.05, 0]], [0.88, [0, 0.35, 0, 0.8]], [1, [0, 0, 0, 0]]] },
  // back down, head first: each hand in turn thrown up and raked back
  dig: { y: [[0, 0.75]], n: [[0, [0.15, -0.55, 0.08]], [0.5, [0.15, -0.55, -0.08]], [1, [0.15, -0.55, 0.08]]], f: [[0, [0.75, -0.65, 0]]], h: [[0, [0, -0.15, 0]]], L: [[0, [0.2, 0.75, 0, 1]], [0.25, [0.35, 0.55, 0.15, 0.4]], [0.5, [-0.75, 0.75, 0.1, 0]], [0.75, [-0.35, 1.4, -0.35, 1]], [1, [0.2, 0.75, 0, 1]]], R: [[0, [-0.75, 0.75, -0.1, 0]], [0.25, [-0.35, 1.4, 0.35, 1]], [0.5, [0.2, 0.75, 0, 1]], [0.75, [0.35, 0.55, -0.15, 0.4]], [1, [-0.75, 0.75, -0.1, 0]]] },
};
const MOUND = AN === 'under', SOIL = AN === 'up' || AN === 'dig' || MOUND;
if (AN && CLS !== 'bat') {
  const g = HAR ? 1.55 : BIG ? 1.2 : 1, tw = 2 * PI * T, len3 = (a, b) => hypot(...sub(a, b)), one = AN === 'dead' ? 'die' : AN === 'hit' && BIG ? 'smash' : AN, tt = AN === 'dead' ? 1 : T;
  if (CLS === 'leech' && AN !== 'feed') { P.grip = 0; P.wr = [[1.45, 0.2, -1.0], [0.95, 0.2, 1.05]]; P.neck = [0.6, 0.95, 0]; P.head = [1.0, 0.95, 0.03]; P.face = [0.95, -0.2, 0]; }
  if (DIG) P.wr = P.wr.map(([x, , z]) => [x, 0.3, z]);
  const joint = (t, u, s, armTo) => { const a = sub(P.neck, P.pel), [f, U2, Z2] = frameOf2(a, P.up), l = hypot(...a), ar = (q) => 0.16 * sin(PI * clamp(q)) * (BIG ? 1.6 : 1); return add(add(add(P.pel, f, t * l), U2, u + (armTo ? ar(t) : 0)), Z2, s); };
  const shAt = (i) => joint(0.84, BIG ? 0.12 : 0.03, (i ? 1 : -1) * S.sh, true), hipAt = (i) => joint(0.02, -0.02, (i ? 1 : -1) * S.hip, false);
  const La = [0, 1].map((i) => [len3(shAt(i), P.el[i]), len3(P.el[i], P.wr[i])]), Ll = [0, 1].map((i) => [len3(hipAt(i), P.kn[i]), len3(P.kn[i], P.an[i])]), av = (q, j) => (q[0][j] + q[1][j]) / 2;
  const la = [av(La, 0), av(La, 1)], ll = [av(Ll, 0), av(Ll, 1)], mid = (q) => { const x = av(q, 0), y = av(q, 1), z = (abs(q[0][2]) + abs(q[1][2])) / 2; return [[x, y, -z], [x, y, z]]; };
  const wr0 = P.grip ? P.wr.map((a) => a.slice()) : mid(P.wr), an0 = mid(P.an), pel0 = P.pel.slice(), nk0 = P.neck.slice(), hd0 = P.head.slice(), fc0 = P.face.slice(); fc0[2] = 0; hd0[2] = pel0[2] = nk0[2] = 0;
  const hy0 = [-(abs(P.hy[0]) + abs(P.hy[1])) / 2, (abs(P.hy[0]) + abs(P.hy[1])) / 2]; if (!P.grip) P.hy = hy0.slice(); { const f = (abs(P.fy[0]) + abs(P.fy[1])) / 2; P.fy = [-f, f]; }
  const ik = (a, b, l, pole) => { const d = sub(b, a), D = hypot(...d) || 1e-6, k = max(1, D / (0.985 * (l[0] + l[1]))), l1 = l[0] * k, l2 = l[1] * k, u = unit(d), x = clamp((D * D + l1 * l1 - l2 * l2) / (2 * D), -l1, l1), h = sqrt(max(0, l1 * l1 - x * x)), p = unit(add(pole, u, -dot(pole, u))); return add(add(a, u, x), p, h); };
  if (AN === 'walk') {
    const { A, duty, lift, sway, dip, twist } = GAIT, limb = (ph) => { const p = ((T + ph) % 1 + 1) % 1; if (p < duty) return [A - 2 * A * p / duty, 0]; const q = (p - duty) / (1 - duty), e = sst(0, 1, q); return [-A + 2 * A * e, sin(PI * q)]; };
    const H = [limb(0), limb(0.5)], K = [limb(0.58), limb(0.08)], c = 0.5 + duty / 2, lean = cos(2 * PI * (T - c)), beat = cos(4 * PI * (T - c)); // (lean: onto the right hand while the left goes)
    P.pel = add(pel0, [0, dip * 0.6 * beat, -sway * 0.5 * lean]); P.neck = add(nk0, [0.02 * beat, dip * beat, sway * lean]); P.head = add(hd0, [0.05 * g * beat, dip * 0.4 * beat, sway * 0.45 * lean]);
    P.wr = wr0.map((a, i) => add(a, [H[i][0], lift * H[i][1], (i ? 1 : -1) * 0.12 * g * H[i][1]])); P.lift = H.map((h) => h[1]); P.hy = hy0.map((y, i) => y * (1 - 0.5 * H[i][1]) + twist * lean);
    P.an = an0.map((a, i) => add(a, [K[i][0], lift * 0.6 * K[i][1], (i ? 1 : -1) * 0.1 * g * K[i][1]]));
    P.face = add(fc0, [0, 0, -twist * 0.5 * lean]); P.jaw = MAW ? 0.95 + 0.12 * sin(tw * 2 + 0.6) : 0.8; P.roll = MAW ? 0.42 * sin(tw + 0.9) : 0; if (HAR) P.face = add(P.face, [0, 0.22 + 0.12 * sin(tw), 0.12 * sin(tw + 2)]); // (the big one's head lolls)
    P.sack = 1 + 0.04 * beat;
  } else {
    const A = ANIM[one], v = (k, d) => kf(A[k], tt) ?? d, off = (k) => v(k, ZERO).map((q) => q * g);
    const n = off('n'), Fk = (A.f || [[0, null]]).map(([t, f]) => [t, f || fc0]);
    P.up = v('up', [0, 1, 0]); P.pel = add(pel0, off('pel')); P.neck = add(nk0, n); P.head = add(add(hd0, n), off('h')); P.face = kf(Fk, tt); P.jaw = v('jaw', MAW ? 0.95 : 0.8); P.roll = v('roll', 0); P.sack = v('sack', 1);
    for (const i of [0, 1]) { const q = v(i ? 'R' : 'L', [0, 0, 0, 0]); P.wr[i] = add(wr0[i], [q[0] * g, q[1] * g, q[2] * g]); P.lift[i] = q[3]; P.hy[i] = (P.grip ? P.hy[i] : hy0[i]) * (1 - 0.6 * q[3]); P.an[i] = add(an0[i], off(i ? 'r' : 'l')); }
    if (AN === 'idle') { const b = 0.03 * g * sin(tw); P.neck[1] += b; P.head[1] += b; P.sack += 0.03 * sin(tw); if (HAR) { P.head[2] += 0.18 * sin(tw); } }
    const y = v('y', 0) * g * (HAR ? 0.95 : 1); if (y) { for (const q of [P.pel, P.neck, P.head, ...P.an]) q[1] -= y; if (AN === 'dig') { P.pel[1] += 0.35; } }
  }
  if (MOUND) { P.pel = [-0.8, -3, 0]; P.neck = [0.2, -3, 0]; P.head = [0.5, -3, 0]; P.an = [[-1, -4, -1], [-1, -4, 1]]; const c = (ph) => sin(tw + ph); P.wr = [[0.12 + 0.16 * c(0), 0.02, -0.5], [0.12 + 0.16 * c(PI), 0.02, 0.5]]; P.hy = [0.1 + 0.15 * c(0), -0.1 + 0.15 * c(0)]; P.lift = [0, 0]; }
  for (const i of [0, 1]) { const s = i ? 1 : -1, side = AN === 'die' || AN === 'dead' ? sst(0.4, 0.9, tt) : 0; P.el[i] = ik(shAt(i), P.wr[i], la, add([0.12, 1, s * 0.75], [0.1, -0.35, i ? -0.2 : -1.2], side)); P.kn[i] = ik(hipAt(i), P.an[i], ll, add([0.45, 0.9, s * 0.95], [0.5, -0.4, i ? -0.4 : -0.6], side)); P.el[i][1] = max(P.el[i][1], AN === 'up' || MOUND || AN === 'dig' ? -9 : 0.14); P.kn[i][1] = max(P.kn[i][1], AN === 'up' || MOUND || AN === 'dig' ? -9 : 0.12); if (MOUND) P.el[i][1] = -1.2; }
}
function frameOf2(f, up) { const F = unit(f), s = unit(cross(F, up)), u = cross(s, F); return [F, u, s]; }

// ---------------------------------------------------------------------------------------------------- the field
const cone = (a, b, ra, rb = ra) => { const d = sub(b, a), l2 = dot(d, d) || 1e-9; return (x, y, z) => { const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2); return hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (ra + (rb - ra) * t); }; };
// an ellipsoid at c with axes f (forward), u (up), s (side) and radii r
const ell = (c, f, u, s, r) => (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], a = dot(p, f) / r[0], b = dot(p, u) / r[1], e = dot(p, s) / r[2], k0 = hypot(a, b, e); return k0 < 1e-4 ? -min(...r) : k0 * (k0 - 1) / hypot(a / r[0], b / r[1], e / r[2]); };
const frameOf = (f, up = [0, 1, 0]) => { const F = unit(f), s = unit(cross(F, up)), u = cross(s, F); return [F, u, s]; };
const headFrame = () => { const [f, u, s] = frameOf(P.face, abs(unit(P.face)[1]) > 0.8 ? [-1, 0.35, 0] : [0, 1, 0]), c = cos(P.roll), q = sin(P.roll); return [f, add(u.map((v) => v * c), s, q), add(s.map((v) => v * c), u, -q)]; }; // (looking straight up, its crown is behind it)
const groups = [];
function group(part, prims, k, pts, pad) { const c = pts.reduce((a, p) => add(a, p, 1 / pts.length), [0, 0, 0]), R = max(...pts.map((p) => hypot(...sub(p, c)))) + pad; groups.push({ part, prims, k, c, R }); }

const ax = sub(P.neck, P.pel), [F, U, Z] = frameOf(ax, P.up), len = hypot(...ax), at = (t, u = 0, s = 0) => add(add(add(P.pel, F, t * len), U, u), Z, s);
const arch = (t) => 0.16 * sin(PI * clamp(t)) * (BIG ? 1.6 : 1);                      // the back is bowed
const chestC = at(0.7, arch(0.7) - 0.1), top = (t) => at(t, arch(t) + lerp(0.13, 0.23, sst(0.1, 0.7, t)) * (BIG ? 1.75 : 1) - 0.02);
{ // the trunk: a big cage of ribs, a waist that isn't there, hip bones, shoulder blades, the spine standing out
  const c = S.chest, pr = [ell(chestC, F, U, Z, c), cone(at(0.0), at(0.45, arch(0.45)), 0.17 * S.spine, 0.12 * S.spine), cone(at(0.45, arch(0.45)), at(0.9, arch(0.9) - 0.05), 0.12 * S.spine, 0.17 * S.neck)];
  for (const s of [-1, 1]) { pr.push(ell(at(0.02, 0.03, s * S.hip * 0.9), F, U, Z, [0.2 * sqrt(S.leg), 0.17 * sqrt(S.leg), 0.12 * S.leg]), ell(at(0.78, arch(0.78) + c[1] * 0.66, s * c[2] * 0.62), F, unit(add(U, Z, s * 0.5)), unit(add(Z, U, -s * 0.5)), [0.27 * (BIG ? 1.6 : 1), 0.075 * (BIG ? 1.7 : 1), 0.12 * (BIG ? 1.9 : 1)])); }
  group(0, pr, 0.16, [at(-0.1), at(1), at(0.7, 0.3), at(0.7, -0.3)], 0.5 + (BIG ? 0.55 : 0));
  const knobs = []; for (let i = 0; i <= 15; i++) { const t = i / 15 * 1.02, q = top(t); knobs.push(ell(q, F, U, Z, [0.043 * S.spine, 0.062 * S.spine, 0.04 * S.spine])); }
  group(0, knobs, 0.05, [top(0), top(0.5), top(1)], 0.35);
}
const jawAt = (x, y, k = 1) => { const a = (1 - P.jaw) * 0.72 * k, c = cos(a), q = sin(a), X = x + 0.06, Y = y + 0.12; return [X * c - Y * q - 0.06, X * q + Y * c - 0.12]; }; // (the jaw, turned about its hinge)
const MAWJ = [[-0.06, -0.12, 0.16], [0.03, -0.5, 0.15], [0.26, -0.72, 0.09], [0.33, -0.75, 0.0]].map(([x, y, z]) => [...jawAt(x, y), z]);
{ // the neck and the head: a long smooth skull, sockets with the skin grown over them, a jaw, no eyes and no mouth
  const h = S.head, [f, u, s] = headFrame(), H = P.head, p = (a, b, c = 0) => add(add(add(H, f, a * h), u, b * h), s, c * h);
  const pr = [ell(p(-0.05, 0.05), f, u, s, [0.3 * h, 0.2 * h, 0.185 * h]), ell(p(0.16, -0.08), f, u, s, [0.17 * h, 0.17 * h, 0.12 * h]), cone(p(0.1, -0.14, -0.05), p(0.2, -0.24, 0), 0.07 * h, 0.05 * h), cone(p(0.1, -0.14, 0.05), p(0.2, -0.24, 0), 0.07 * h, 0.05 * h)];
  for (const c of [-1, 1]) pr.push(ell(p(0.14, -0.02, c * 0.11), f, u, s, [0.07 * h, 0.04 * h, 0.05 * h]));
  const j1 = jawAt(0.17, -0.5), j2 = jawAt(0.27, -0.55), jm = AN ? jawAt(0.24, -0.4) : [0.27, -0.42];
  if (CLS === 'spitter') for (const c of [-1, 1]) pr.push(cone(p(0.02, -0.12, c * 0.12), p(...j1, c * 0.09), 0.045 * h, 0.042 * h), cone(p(...j1, c * 0.09), p(...j2, 0), 0.05 * h, 0.05 * h));
  const gape = CLS === 'spitter' ? ell(p(0.27, (jm[1] - 0.12) / 2), f, u, s, [0.2 * h, max(0.05, (-0.12 - jm[1]) * 0.7) * h, 0.085 * h]) : null;
  if (MAW) {
    pr.length = 0; pr.push(ell(p(-0.17, 0.05), f, u, s, [0.42 * h, 0.18 * h, 0.165 * h]), cone(p(0.08, -0.01), p(0.4, -0.085), 0.12 * h, 0.06 * h));
    for (const c of [-1, 1]) { pr.push(cone(p(0.22, 0.03, c * 0.03), p(0.08, 0.075, c * 0.125), 0.028 * h, 0.03 * h), cone(p(0.17, -0.04, c * 0.15), p(-0.08, -0.1, c * 0.17), 0.04 * h, 0.05 * h)); // brow and cheekbone
      const J = MAWJ.map((q) => p(q[0], q[1], c * q[2])); for (let i = 0; i < 3; i++) pr.push(cone(J[i], J[i + 1], (0.05 - i * 0.004) * h, (0.046 - i * 0.004) * h));
      for (const [x, y, z, X, Y, Z2] of [[0.02, -0.1, 0.16, 0.03, -0.36, 0.155], [0.08, -0.1, 0.155, 0.06, -0.46, 0.15], [0.14, -0.09, 0.145, 0.1, -0.54, 0.135], [0.2, -0.1, 0.13, 0.15, -0.6, 0.12]].map((q) => { const [X, Y] = jawAt(q[3], q[4]); return [q[0], q[1], q[2], X, Y, q[5]]; })) pr.push(cone(p(x, y, c * z), p((x + X) / 2 - 0.02, (y + Y) / 2, c * 0.125), 0.018 * h, 0.006 * h), cone(p((x + X) / 2 - 0.02, (y + Y) / 2, c * 0.125), p(X, Y, c * Z2), 0.006 * h, 0.018 * h)); } // skin stretched across the cheek
    const holes = [-1, 1].map((c) => ell(p(0.17, 0.02, c * 0.105), unit(add(f, s, c * 0.75)), u, unit(add(s, f, -c * 0.75)), [0.13 * h, 0.062 * h, 0.062 * h])), dents = [-1, 1].flatMap((c) => [ell(p(0.405, -0.045, c * 0.03), unit(add(f, u, 0.9)), unit(add(u, f, -0.9)), s, [0.05 * h, 0.022 * h, 0.009 * h]), ell(p(-0.02, 0.05, c * 0.215), f, u, s, [0.11 * h, 0.085 * h, 0.06 * h])]);
    groups.push({ part: 1, k: 0.045 * h, c: p(0.05, -0.25), R: 0.9 * h, prims: pr, after: (d, x, y, z) => { for (const e of holes) d = -smin(-d, e(x, y, z), 0.03); for (const e of dents) d = -smin(-d, e(x, y, z), 0.03); return d; } });
  } else {
  const sock = [-1, 1].map((c) => ell(p(0.27, 0.035, c * 0.082), f, u, s, [0.085 * h, 0.06 * h, 0.055 * h])), slit = ell(p(0.33, -0.135), f, u, s, [0.05 * h, 0.011 * h, 0.085 * h]);
  groups.push({ part: 1, k: gape ? 0.05 : 0.09, c: H, R: (gape ? 0.8 : 0.5) * h, prims: pr, after: (d, x, y, z) => { for (const e of sock) d = -smin(-d, e(x, y, z), 0.07); if (gape) d = -smin(-d, gape(x, y, z), 0.03); else if (VAR !== 'mimic') d = -smin(-d, slit(x, y, z), 0.03); return d; } });
  }
  const n0 = at(0.95, 0.02); group(0, [cone(n0, p(-0.14, -0.02), 0.115 * S.neck, 0.085 * S.neck), cone(add(n0, Z, 0.08), p(-0.02, -0.1, 0.09), 0.035 * S.neck, 0.03 * S.neck), cone(add(n0, Z, -0.08), p(-0.02, -0.1, -0.09), 0.035 * S.neck, 0.03 * S.neck)], 0.07, [n0, H], 0.25);
}
if (CLS === 'leech') { const c = at(0.2, -0.02); const q = P.sack; group(6, [ell(c, F, U, Z, [0.72 * q, 0.5 * q, 0.66 * q]), ell(add(c, F, -0.42), F, U, Z, [0.42 * q, 0.4 * q, 0.5 * q])], 0.2, [add(c, F, -0.9), add(c, F, 0.75), add(c, Z, 0.7), add(c, Z, -0.7)], 0.15); }
if (CLS === 'spitter') { const c = mix(P.neck, P.head, 0.32); c[1] -= 0.3; c[0] += 0.08; const q = P.sack; group(6, [ell(c, [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.36 * q, 0.38 * q, 0.34 * q]), ell(add(c, [-0.02, 0.1, 0.24 * q]), [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.27 * q, 0.26 * q, 0.24 * q]), ell(add(c, [-0.02, 0.1, -0.24 * q]), [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.27 * q, 0.26 * q, 0.24 * q])], 0.1, [c], 0.85); }
const TIPS = [], SH = [];
const RIDERS = [];
if (HAR) { // the ones it carries: half sunk in its back, still reaching. part 7 is their black bodies, part 8 their white heads and hands
  let nth = 0; const lv = AN === 'dead' ? 0 : AN === 'die' ? 1 - T : 1;
  const rider = (t, side, dir, k, hands, face) => {
    if (AN) { const j = nth++, w = (n, ph) => sin(2 * PI * (n * T + ph + j * 0.37)) * lv; // (each in its own time, whole turns to a loop)
      dir = add(dir, [0.22 * w(1, 0), 0.05 * w(2, 0.3), 0.22 * w(1, 0.25)]); face = add(face, [0.3 * w(1, 0.6), 0.35 * w(1, 0.1), 0.4 * w(1, 0.4)]); hands = hands.map(([a, b, c], i) => [a + 0.16 * w(2, 0.5 * i), b + 0.2 * w(1, 0.2 + 0.45 * i), c + 0.28 * w(1, 0.7 * i)]);
      if (!lv) { dir = add(dir, [0, -0.6, 0]); hands = hands.map(([a, b, c], i) => [a * 0.75, b * 1.35, c - 0.2]); } }
    const D = unit(dir), B = at(t, arch(t) + 0.28, side), q = (a, b = 0, c = 0) => add(add(add(B, D, a * k), sd, b * k), fd, c * k), sd = unit(cross(D, [1, 0.01, 0])), fd = unit(cross(sd, D)), [f, u, w] = frameOf(face), H = q(0.98, 0, 0.12), h = 0.95 * k, p = (a, b, c = 0) => add(add(add(H, f, a * h), u, b * h), w, c * h);
    group(7, [cone(q(-0.3), q(0.2), 0.24 * k, 0.15 * k), ell(q(0.45), D, fd, sd, [0.34 * k, 0.17 * k, 0.24 * k]), cone(q(0.7), p(-0.12, -0.03), 0.08 * k, 0.07 * k)], 0.12 * k, [q(-0.3), H], 0.3 * k);
    const pr = [ell(p(-0.05, 0.05), f, u, w, [0.3 * h, 0.2 * h, 0.185 * h]), ell(p(0.16, -0.08), f, u, w, [0.17 * h, 0.17 * h, 0.12 * h])], so = [-1, 1].map((c) => ell(p(0.27, 0.035, c * 0.082), f, u, w, [0.09 * h, 0.065 * h, 0.058 * h])), mo = ell(p(0.3, -0.16), f, u, w, [0.08 * h, 0.05 * h, 0.05 * h]);
    groups.push({ part: 8, k: 0.08 * k, c: H, R: 0.45 * h, prims: pr, after: (d, x, y, z) => { for (const e of so) d = -smin(-d, e(x, y, z), 0.05 * k); return -smin(-d, mo(x, y, z), 0.03 * k); } });
    hands.forEach(([a, b, c, ex, ey], i) => { const s = i ? 1 : -1, sh = q(0.6, s * 0.24), W = q(a, b, c), E = add(mix(sh, W, 0.5), q(ex ?? 0.1, ey ?? s * 0.25, 0.0).map((v, j) => v - B[j])); const R = unit(sub(W, E));
      group(7, [cone(sh, E, 0.075 * k, 0.05 * k), cone(E, E, 0.062 * k), cone(E, W, 0.052 * k, 0.036 * k)], 0.05 * k, [sh, E, W], 0.12 * k);
      const s1 = unit(cross(R, unit([0.2, 1, 0.1]))), pf = [cone(W, add(W, R, 0.13 * k), 0.045 * k, 0.06 * k)], pt = [W]; for (let j = 0; j < 5; j++) { const an = (j - 1.9) * 0.36, d0 = unit(add(R.map((v) => v * cos(an)), s1, sin(an))), k0 = add(W, d0, 0.16 * k), k1 = add(add(k0, d0, 0.2 * k), [0, 0.03 * k, 0]), k2 = add(add(k0, d0, 0.42 * k), [0, -0.03 * k, 0]); pf.push(cone(k0, k1, 0.03 * k, 0.024 * k), cone(k1, k1, 0.031 * k), cone(k1, k2, 0.024 * k, 0.008 * k)); pt.push(k2); } group(8, pf, 0.025 * k, pt, 0.08 * k); });
    RIDERS.push(H);
  };
  rider(0.86, -0.38, [0.55, 0.8, -0.5], 0.92, [[1.2, -0.75, 0.35], [0.95, 0.75, 0.5]], [0.85, 0.3, -0.35]);
  rider(0.62, 0.55, [0.1, 0.75, 0.85], 0.86, [[1.35, -0.4, 0.55], [0.75, 0.95, 0.1]], [0.45, 0.45, 0.8]);
  rider(0.42, -0.5, [-0.25, 0.75, -0.85], 0.88, [[0.8, -0.95, 0.25], [1.4, 0.35, 0.3]], [0.3, 0.6, -0.8]);
  rider(0.2, 0.25, [-0.5, 0.95, 0.35], 0.8, [[1.3, -0.7, 0.1], [1.15, 0.85, -0.2]], [-0.3, 0.8, 0.45]);
  rider(0.02, -0.28, [-0.85, 0.6, -0.4], 0.74, [[1.0, -0.85, 0.2], [1.25, 0.55, 0.3]], [-0.8, 0.45, -0.3]);
}
for (const i of [0, 1]) { // the arms: two bones and big joints, a hand of five long fingers
  const s = i ? 1 : -1, sh = at(0.84, arch(0.84) + (BIG ? 0.12 : 0.03), s * S.sh), el = P.el[i], wr = P.wr[i], a = S.arm, b = S.fore; SH.push(sh);
  const m1 = add(mix(sh, el, 0.4), [0, 0.03, 0]), m2 = add(mix(el, wr, 0.32), [0, 0.02, s * 0.02]);
  group(2, [cone(at(0.8, arch(0.8), s * S.sh * 0.4), sh, 0.1 * a, 0.115 * a), cone(sh, m1, 0.105 * a, 0.082 * a), cone(m1, el, 0.082 * a, 0.055 * (BIG ? 2.6 : 1)), cone(el, el, 0.074 * (BIG ? 2.5 : 1)), cone(el, m2, 0.056 * b, 0.075 * b), cone(m2, wr, 0.075 * b, 0.044 * b)], 0.07 * sqrt(a), [sh, el, wr], 0.3 * a);
  // the hand: a narrow palm, fingers arched up off the ground at the knuckle, then down to the tip
  const hs = S.hand, air = P.reach === i, yaw = P.hy[i], fw = [cos(yaw), 0, sin(yaw)], sd = [-sin(yaw), 0, cos(yaw)], pr = [], pts = [wr];
  const up = AN ? P.lift[i] : 0, kn0 = add(add(wr, fw, 0.2 * hs), [0, air ? 0.04 : -0.02 + 0.03 * up, 0]);
  pr.push(cone(wr, wr, 0.056 * hs));
  for (let q = 0; q < 5; q++) {
    const th = q === 4, fan = th ? -s * 1.0 : (q - 1.5) * 0.24, dir = unit(add(mix(fw, fw, 0), sd, th ? -s * 1.15 : Math.tan(fan))), L0 = (th ? 0.36 : [0.5, 0.6, 0.62, 0.48][q]) * hs;
    const k = th ? add(add(wr, fw, 0.05 * hs), sd, -s * 0.05 * hs) : add(kn0, sd, (q - 1.5) * 0.062 * hs);
    let p1, p2, p3;
    if (P.grip) { const out = th ? [0, -0.1 * hs, 0] : [0, 0, 0]; p1 = add(add(k, dir, L0 * 0.36), add([0, 0.05 * hs, 0], out)); p2 = add(add(k, fw, L0 * 0.5), add(sd, sd, -1).map((v, j) => v + (j === 1 ? -0.13 * hs : (dir[j] - fw[j]) * L0 * 0.3))); p3 = add(p2, add([0, -0.1 * hs, 0], fw, -0.2 * hs)); }
    else if (air) { p1 = add(add(k, dir, L0 * 0.42), [0, 0.07, 0]); p2 = add(add(k, dir, L0 * 0.78), [0, 0.02 - 0.02 * q, 0]); p3 = add(add(k, dir, L0 * 1.05), [0, -0.12, 0]); }
    else { p1 = add(add(k, dir, L0 * 0.38), [0, 0.075 * hs, 0]); p2 = add(k, dir, L0 * 0.76); p2[1] = 0.075 * hs + 0.02; p3 = add(k, dir, L0 * 1.12); p3[1] = 0.022;
      if (up > 0) { const cl = 1 - 0.18 * up; p1 = mix(p1, add(add(k, dir, L0 * 0.4 * cl), [0, 0.06 * hs, 0]), up); p2 = mix(p2, add(add(k, dir, L0 * 0.74 * cl), [0, 0.0, 0]), up); p3 = mix(p3, add(add(k, dir, L0 * 0.98 * cl), [0, -0.17 * hs, 0]), up); } }
    const r = 0.03 * hs * (BIG ? 1.15 : 1) * (th ? 1.1 : 1);
    pr.push(cone(wr, k, 0.04 * hs, r * 1.25), cone(k, k, r * 1.42), cone(k, p1, r * 1.12, r * 0.92), cone(p1, p1, r * 1.22), cone(p1, p2, r * 0.9, r * 0.75), cone(p2, p2, r * 0.98), cone(p2, p3, r * 0.75, r * 0.22)); pts.push(k, p3); TIPS.push([p2, p3, r]);
  }
  group(3, pr, 0.028 * hs, pts, 0.12 * hs);
}
for (const i of [0, 1]) { // the legs, folded like a frog's, and long bare feet
  const s = i ? 1 : -1, hip = at(0.02, -0.02, s * S.hip), kn = P.kn[i], an = P.an[i], g = S.leg, m = add(mix(hip, kn, 0.35), [0, -0.02, 0]), m2 = add(mix(kn, an, 0.3), [-0.05, 0, 0]);
  group(4, [cone(hip, m, 0.12 * g, 0.1 * g), cone(m, kn, 0.1 * g, 0.06 * g), cone(kn, kn, 0.083 * g), cone(kn, m2, 0.06 * g, 0.07 * g), cone(m2, an, 0.07 * g, 0.042 * g), cone(an, an, 0.05 * g)], 0.07, [hip, kn, an], 0.25 * g);
  const y = P.fy[i], fw = [cos(y), 0, sin(y)], sd = [-sin(y), 0, cos(y)], pr = [cone(add(an, fw, -0.08 * g), add(an, fw, -0.08 * g), 0.05 * g)], pts = [an], b = an.slice(), ly = AN ? an[1] - 0.16 : 0; b[1] = 0.09 + ly;
  for (let q = 0; q < 5; q++) { const o = (q - 2) * 0.05 * g, k = add(add(b, fw, 0.3 * g), sd, o), t = add(add(b, fw, (0.52 - 0.02 * abs(q - 2)) * g), sd, o * 1.7); k[1] = 0.07 + ly; t[1] = 0.03 + ly * 0.8; pr.push(cone(an, k, 0.045 * g, 0.034 * g), cone(k, t, 0.032 * g, 0.014 * g)); pts.push(t); }
  group(5, pr, 0.05, pts, 0.15 * g);
}
// value noise and broken-stone cells
const h3 = (i, j, k, q = 0) => { let n = Math.imul(i + 7919, 374761393) ^ Math.imul(j + 104729, 668265263) ^ Math.imul(k + 1299709, 1274126177) ^ Math.imul(q, 97531); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), f = x - i, g = y - j, h = z - k, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), c = h * h * (3 - 2 * h), q = (l, m, n) => h3(i + l, j + m, k + n); return lerp(lerp(lerp(q(0, 0, 0), q(1, 0, 0), a), lerp(q(0, 1, 0), q(1, 1, 0), a), b), lerp(lerp(q(0, 0, 1), q(1, 0, 1), a), lerp(q(0, 1, 1), q(1, 1, 1), a), b), c); };
function cells(x, y, z) { const i = floor(x), j = floor(y), k = floor(z); let a = 9, b = 9, id = 0; for (let l = -1; l < 2; l++) for (let m = -1; m < 2; m++) for (let n = -1; n < 2; n++) { const I = i + l, J = j + m, K = k + n, d = hypot(I + h3(I, J, K, 1) - x, J + h3(I, J, K, 2) - y, K + h3(I, J, K, 3) - z); if (d < a) { b = a; a = d; id = h3(I, J, K, 4); } else if (d < b) b = d; } return [b - a, id]; }

let part = 0;
function bones(x, y, z) {
  let d = 9; part = 0;
  for (const g of groups) {
    const o = hypot(x - g.c[0], y - g.c[1], z - g.c[2]) - g.R; if (o > d + 0.2) continue; if (o > 0.35) { if (o < d) { d = o; part = g.part; } continue; }
    let e = 9; for (const f of g.prims) e = smin(e, f(x, y, z), g.k); if (g.after) e = g.after(e, x, y, z);
    if (e < d) part = g.part; d = d > 8 ? e : smin(d, e, g.part === 3 || g.part === 5 ? 0.03 : 0.1);
  }
  return d;
}
const inBody = (x, y, z) => { const p = [x - P.pel[0], y - P.pel[1], z - P.pel[2]]; return [dot(p, F) / len, dot(p, U), dot(p, Z)]; };
// the skin over the bones: ribs, sinews, or stone
function flesh(x, y, z) {
  let d = bones(x, y, z); if (abs(d) > 0.14) return d; const pt = part;
  if (pt === 0) { const [t, u, s] = inBody(x, y, z), m = sst(0.34, 0.5, t) * (1 - sst(0.88, 1.0, t)) * sst(0.05, 0.16, abs(s)) * (1 - sst(0.12, 0.3, u - arch(t)) * 0.3), w = 0.5 + 0.5 * cos((t * len + abs(s) * 0.35 - u * 0.3) * (BIG ? 34 : 46)); d += (0.034 * S.spine) * m * (0.45 - w); }
  if (pt === 2 || pt === 4) d += 0.006 * S.arm * (vn(x * 9, y * 9, z * 9) - 0.5);
  return d;
}
const crackMask = (x, y, z) => { // where a Shade is split: down the spine, over the ribs, up the neck and out along the limbs
  const [t, u, s] = inBody(x, y, z); return part === 0 ? max(1 - abs(s) / (BIG ? 0.5 : 0.24), 0.25) : part === 1 ? 0.62 : part === 2 || part === 4 ? 0.62 : 0; };
const CF = VAR === 'statue' ? (BIG ? 2.4 : 3.3) : BIG ? 3.6 : 5.2;
function skin(x, y, z) {
  let d = flesh(x, y, z); if (abs(d) > 0.13) return d; const pt = part;
  if (VAR === 'statue') { const w = 0.35 * vn(x * 5, y * 5, z * 5), small = pt === 3 || pt === 5, [e, id] = cells(x * CF * (small ? 2.2 : 1) + w, y * CF * (small ? 2.2 : 1) + w, z * CF * (small ? 2.2 : 1)); const k = small ? 0.3 : 1;
    d += k * ((id - 0.5) * 0.045 + 0.075 * (1 - sst(0.0, 0.085, e)) + 0.014 * (vn(x * 17, y * 17, z * 17) - 0.5)); }
  if (pt === 6) { const w = 0.45 * vn(x * 5, y * 5, z * 5), q = CLS === 'spitter' ? 5.6 : 3.9, [e] = cells(x * q + w, y * q + w, z * q - w); d += 0.07 * (1 - sst(0.02, CLS === 'spitter' ? 0.12 : 0.13, e)); }
  if (VAR === 'shade') { const m = crackMask(x, y, z); if (m > 0.2) { const w = 0.5 * vn(x * 7, y * 7, z * 7), [e] = cells(x * CF + w, y * CF + w, z * CF - w), q = sst(0.52, 0.75, m * 0.62 + 0.5 * vn(x * 2.3 + 5, y * 2.3, z * 2.3)); d += 0.055 * q * (1 - sst(0.0, 0.075, e)); } }
  part = pt; return d;
}
const inner = (x, y, z) => flesh(x, y, z) + (VAR === 'statue' ? 0.05 : 0.024) + (part === 3 || part === 5 || (SACK && part !== 6) ? 0.09 : 0);

// surface nets over a sparse grid, each vertex pulled onto the surface, with exact normals, convexity and occlusion
function polygonize(sdf, lo, hi, h, paint) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, B = 8, val = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const d = sdf(lo[0] + (i0 + B / 2) * h, lo[1] + (j0 + B / 2) * h, lo[2] + (k0 + B / 2) * h), skip = abs(d) > B * h * 0.87 * 1.5 + 0.06;
    for (let k = k0; k < min(nz, k0 + B); k++) for (let j = j0; j < min(ny, j0 + B); j++) for (let i = i0; i < min(nx, i0 + B); i++) val[id(i, j, k)] = skip ? d : sdf(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), V = [], I = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c8 = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { const v = val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; c8[c] = v; if (v < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0; for (const [a, b] of E) { const va = c8[a], vb = c8[b]; if ((va < 0) === (vb < 0)) continue; const t = va / (va - vb); sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); n++; }
    vid[id(i, j, k)] = V.length / 3; V.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = val[id(i, j, k)] < 0;
    if (v !== val[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], v);
    if (v !== val[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], v);
    if (v !== val[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], v);
  }
  const n = V.length / 3, N = new Float32Array(n * 3), C = new Float32Array(n * 3), e = h * 0.45;
  for (let q = 0; q < n; q++) {
    let x = V[q * 3], y = V[q * 3 + 1], z = V[q * 3 + 2], gx = 0, gy = 1, gz = 0;
    for (let it = 0; it < 2; it++) { gx = sdf(x + e, y, z) - sdf(x - e, y, z); gy = sdf(x, y + e, z) - sdf(x, y - e, z); gz = sdf(x, y, z + e) - sdf(x, y, z - e); const l = hypot(gx, gy, gz) || 1e-6; if (it < 1) { const d = clamp(sdf(x, y, z) / (l / (2 * e)), -h * 0.5, h * 0.5); x -= d * gx / l; y -= d * gy / l; z -= d * gz / l; } gx /= l; gy /= l; gz /= l; }
    V[q * 3] = x; V[q * 3 + 1] = y; V[q * 3 + 2] = z; N[q * 3] = gx; N[q * 3 + 1] = gy; N[q * 3 + 2] = gz;
    if (paint) { const o1 = clamp(sdf(x + gx * 0.05, y + gy * 0.05, z + gz * 0.05) / 0.05), o2 = clamp(bones(x + gx * 0.22, y + gy * 0.22, z + gz * 0.22) / 0.22); sdf(x, y, z); const c = paint(x, y, z, part, o1 * lerp(0.45, 1, o2), [gx, gy, gz]); C[q * 3] = c[0]; C[q * 3 + 1] = c[1]; C[q * 3 + 2] = c[2]; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (paint) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
// skin: pores and fine creases in the surface itself (no texture to stretch)
function skinMat(o) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: o.rough, metalness: 0, clearcoat: o.wet ?? 0, clearcoatRoughness: 0.35, sheen: o.sheen ?? 0, sheenColor: new THREE.Color(o.sheenColor ?? '#8a84a8'), sheenRoughness: 0.5 });
  m.envMapIntensity = o.env ?? 0.3;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vQ; float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float vno(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float skd(vec3 p){return ${(o.crease ?? 0.6).toFixed(2)}*abs(vno(p*vec3(16.,22.,22.))-.5)+${(o.pore ?? 0.3).toFixed(2)}*vno(p*58.)+.25*vno(p*7.);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb*=.72+.5*vno(vQ*6.)*.6+.35*vno(vQ*24.)*.7;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*${(!HERO && L_NIGHT ? o.own ?? 0 : 0).toFixed(3)};`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { float e=.006,d0=skd(vQ); vec3 g=vec3(skd(vQ+vec3(e,0,0))-d0,skd(vQ+vec3(0,e,0))-d0,skd(vQ+vec3(0,0,e))-d0)/e; normal=normalize(normal-${(o.bump ?? 0.02).toFixed(3)}*(mat3(viewMatrix)*g)); }`);
  };
  return m;
}
const LOOK = {
  crawler: { skin: '#b9b2ae', deep: '#4a3a40', tips: '#6b5357', mat: { rough: 0.5, wet: 0.3, sheen: 0.25, bump: 0.0075, own: 0.16 } },
  shade: { skin: '#0b0a0e', deep: '#020203', hand: '#cfc8c4', mat: { rough: 0.6, wet: 0.12, sheen: 0.5, sheenColor: '#3e3a5c', bump: 0.009, env: 0.18, own: 0.3 } },
  statue: { skin: '#5a5760', deep: '#141318', mat: { rough: 0.88, bump: 0.016, crease: 1.1, pore: 0.7, env: 0.2 } },
  mimic: { skin: '#17151a', deep: '#050406', mat: { rough: 0.42, wet: 0.45, sheen: 0.4, sheenColor: '#5c5670', bump: 0.008, env: 0.35, own: 0.3 } },
  mask: { skin: '#0b0a0e', deep: '#020203', pale: '#d2cbc6', mat: { rough: 0.55, wet: 0.18, sheen: 0.45, sheenColor: '#3e3a5c', bump: 0.008, env: 0.2, own: 0.3 } },
  dusk: { skin: '#0b0a0e', deep: '#020203', pale: '#c6beb9', mat: { rough: 0.52, wet: 0.25, sheen: 0.35, sheenColor: '#5a5474', bump: 0.008, env: 0.25, own: 0.22 } },
}[VAR];
const cSkin = lin(LOOK.skin), cDeep = lin(LOOK.deep), cHand = LOOK.hand && lin(LOOK.hand), cTip = LOOK.tips && lin(LOOK.tips), c3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function paleness(x, y, z, pt) { // how pale a mix is here, 0 to 1, with a ragged edge
  const n = 0.5 * (vn(x * 7, y * 7, z * 7) - 0.5) + 0.25 * (vn(x * 19, y * 19, z * 19) - 0.5), arm = (a, b) => { const i = z > 0 ? 1 : 0, w = P.wr[i], e = P.el[i], D = sub(w, e); return sst(a, b, dot(sub([x, y, z], e), D) / dot(D, D) + n); };
  if (pt === 3 || pt === 8) return 1; if (pt === 6 || pt === 7) return 0;
  if (pt === 1) return VAR === 'dusk' ? 1 : sst(-0.27, -0.08, dot(sub([x, y, z], P.head), unit(P.face)) / S.head + n * 0.35);
  if (pt === 2) return VAR === 'dusk' ? 1 : arm(0.45, 0.95);
  if (pt === 0 && VAR === 'dusk') return sst(0.42, 0.86, inBody(x, y, z)[0] + n * 0.7);
  return 0;
}
let sockAt = null;
function paint(x, y, z, pt, occ) {
  let c = cSkin;
  if (MAW && pt === 1) { if (!sockAt) { const [f, u, s] = headFrame(), h = S.head; sockAt = [-1, 1].map((k) => add(add(add(P.head, f, 0.12 * h), u, 0.02 * h), s, k * 0.075 * h)); } let q = 9; for (const a of sockAt) q = min(q, hypot(x - a[0], y - a[1], z - a[2]) / S.head); occ *= sst(0.045, 0.1, q); }
  if (MIX) { const q = paleness(x, y, z, pt); if (pt === 6) return c3([0.02, 0.008, 0.04], [0.13, 0.06, 0.2], occ); return c3(c3(cDeep, lin('#3a2c34'), q), c3(c, lin(LOOK.pale), q), sst(0.12, 0.85, occ)); }
  if (cHand) { let q = 0; for (const i of [0, 1]) { const w = P.wr[i], e = P.el[i], D = sub(w, e), t = ((x - e[0]) * D[0] + (y - e[1]) * D[1] + (z - e[2]) * D[2]) / dot(D, D); if ((pt === 2 || pt === 3) && (z > 0) === (i === 1)) q = max(q, pt === 3 ? 1 : sst(0.62, 1.0, t + 0.25 * (vn(x * 9, y * 9, z * 9) - 0.5))); } c = c3(c, cHand, q); if (q > 0.5) return c3(c3(cDeep, [0.16, 0.12, 0.14], 1), c, sst(0.1, 0.8, occ)); }
  if (cTip && (pt === 3 || pt === 5)) { let q = 9; for (const [a, b] of TIPS) q = min(q, hypot(x - b[0], y - b[1], z - b[2])); c = c3(cTip, c, sst(0.04, 0.42 * S.hand, q)); }
  if (PALE) { c = c3(c, lin('#7d6a78'), 0.45 * sst(0.45, 0.75, vn(x * 4, y * 4, z * 4 + 3))); if (pt === 5) c = c3(c, cTip, 0.4); }
  if (VAR === 'statue') c = c3(c, lin('#8e8a92'), 0.55 * sst(0.5, 0.8, vn(x * 3, y * 3, z * 3)));
  return c3(cDeep, c, sst(0.12, 0.85, occ));
}

// The Sapper's soil: a ring of clods round the hole it's coming out of or going down, or the mound heaving over it
function soil(L, G) {
  const m0 = new THREE.MeshStandardMaterial({ color: L_NIGHT ? '#c39a78' : '#5d4735', roughness: 1, vertexColors: true, envMapIntensity: 0.15 }), tw = 2 * PI * T, n = MOUND ? 620 : HAR ? 900 : 560, op = AN === 'up' ? 0.5 + 0.5 * sst(0, 0.5, T) : 1, hs = HAR ? 2.15 : 1, cx = HAR ? -0.35 : -0.1;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399, u = h3(i, 1, 2), big = h3(i, 3, 4) ** 3, d = MOUND ? 1.1 * sqrt(i / n) * (1 + 0.14 * u) : (0.6 + 0.85 * u ** 1.7) * op * hs, sz = (0.028 + 0.13 * big * (MOUND ? 1 : 1.25 - 0.8 * u)) * (HAR ? 1.7 : 1), ph = 2 * PI * h3(i, 5, 6);
    const lump = 1 + 0.35 * (vn(cos(a) * d * 2.2 + 9, 3, sin(a) * d * 2.2) - 0.5); let y = MOUND ? 0.46 * max(0, 1 - (d / 1.18) ** 2) * lump * (1 + 0.2 * sin(tw + ph * 0.25)) : 0.26 * hs * sin(PI * clamp((d / hs / op - 0.5) / 0.95)) * lump * op; const jg = MOUND ? 0.045 * sin(tw + ph) : 0;
    let x = cos(a) * (d + jg) + cx, z = sin(a) * (d + jg) * (MOUND ? 0.85 : 1); if (MOUND && i % 4 === 0) { x -= 0.75 * u + 0.35; z *= 0.42; y *= 0.6; } // (a short ridge behind it)
    if (AN === 'dig' && i % 11 === 0) { const q = (T * 2 + h3(i, 8, 1)) % 1, s = i % 2 ? 1 : -1; x = 0.7 - 2.5 * q; z = s * (0.8 + 0.6 * h3(i, 9, 2)); y = 0.4 + 1.4 * sin(PI * q); } // (thrown back over its shoulders)
    if (AN === 'up' && T < 0.6 && i % 5 === 0) { const q = clamp(T / 0.6), w = (0.4 + 1.35 * q * (0.4 + h3(i, 6, 2))) * hs, b = 2 * PI * h3(i, 2, 9); x = cos(b) * w + cx; z = sin(b) * w; y = 1.5 * hs * sin(PI * q) * u; }
    const g = new THREE.IcosahedronGeometry(sz, sz > 0.07 ? 3 : 1), gp = g.attributes.position, gc = new Float32Array(gp.count * 3), t = 0.6 + 0.7 * h3(i, 7, 7);
    for (let v = 0; v < gp.count; v++) { const X = gp.getX(v) / sz, Y = gp.getY(v) / sz, Z0 = gp.getZ(v) / sz, k = 0.62 + 0.42 * vn(X * 1.5 + i, Y * 1.5, Z0 * 1.5) + 0.26 * vn(X * 4 + i, Y * 4, Z0 * 4); gp.setXYZ(v, X * sz * k, Y * sz * k * 0.8, Z0 * sz * k); gc.fill(t * (0.45 + 0.75 * k), v * 3, v * 3 + 3); }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(gc, 3)); const m = L.mesh(g, m0, x, y + sz * 0.2, z, { parent: G, dirt: 0 }); m.rotation.set(i, i * 1.7, i * 0.6);
  }
  const f = new THREE.CircleGeometry(MOUND ? 0.9 : 0.84 * op * hs, 48); f.rotateX(-PI / 2); L.mesh(f, new THREE.MeshBasicMaterial({ color: MOUND ? '#0d0a07' : '#030202' }), cx, 0.004, 0, { parent: G, dirt: 0 });
  const h = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false })); h.renderOrder = -5; h.userData.decal = true; h.castShadow = h.receiveShadow = false; h.position.y = 0; G.add(h); // (an unseen floor: what's still under the ground stays unseen)
}

// The animations' bodies, kept (this browser's own store) while a frame is rendered at each time of day: only the light changes.
const kept = {}, KEY = () => { const q = new URLSearchParams(location.search); for (const k of ['tod', 'charge', 'accent', 'team', 'b']) q.delete(k); return 'http://mesh/' + q; };
if (AN) { const c = await caches.open('mesh'), m = await c.match(KEY()); if (m) { const b = await m.arrayBuffer(), h = new Uint32Array(b, 0, 12); let o = 48; for (const k of [0, 1]) if (h[k * 4 + 3]) kept[k] = ['position', 'normal', 'color', 'index'].map((n, j) => { const l = h[k * 4 + j], a = new (j === 3 ? Uint32Array : Float32Array)(b, o, l); o += l * 4; return a; }); } }
const making = {};
function meshed(k, f) {
  if (!AN) return f();
  if (kept[k]) { const g = new THREE.BufferGeometry(), [p, n, c, i] = kept[k]; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); if (c.length) g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(i, 1)); return g; }
  const g = f(), a = g.attributes; making[k] = [a.position.array, a.normal.array, a.color ? a.color.array : new Float32Array(0), Uint32Array.from(g.index.array)]; return g;
}
function keepMeshes() { if (!Object.keys(making).length) return; const h = new Uint32Array(12), L = []; for (const k of [0, 1]) if (making[k]) making[k].forEach((a, j) => { h[k * 4 + j] = a.length; L.push(a); }); caches.open('mesh').then((c) => c.put(KEY(), new Response(new Blob([h, ...L])))); }

export default function (L) {
  const K = molekit(L), { M } = L; L.seed(BIG ? 4400 : 4300);
  if (CLS === 'bat') return bat(L, K, { groups, cone, ell, frameOf, field: bones, partIs: () => part, polygonize, skinMat, add, sub, mix, unit, cross, dot, clamp, lerp, sst, vn, h3, cells, lin, smin, det: DET, HERO, AN, t: T, meshed, keepMeshes }, Q.get('look') || 'hands');
  if (CLS === 'deep') return deep(L, K, { groups, group, cone, ell, frameOf, bones, polygonize, skinMat, add, sub, mix, unit, cross, clamp, lerp, sst, vn, h3, cells, lin, smin, det: DET, GAME }, Q.get('look') || 'ring');
  const W = HAR ? 8.6 : DIG ? 6.4 : BIG ? 7.0 : 5.4, G = L.group(0, 0, 0), night = K.NIGHTISH, X = K.XTAL;
  if (Q.get('hero') === '3') relief(L); else if (HERO) stage(L, K); else K.camera(W);
  G.position.x = HERO ? (HAR ? 0.1 : -0.12) : DIG ? -0.7 : HAR ? 0 : -0.42;
  const zz = BIG ? 3.3 : DIG ? 2.7 : 2.3, lo = [HAR ? (AN ? -4.9 : -3.9) : AN ? -3.1 : -2.5, -0.08, AN ? -zz * (HAR ? 1.35 : 1.15) : -zz], hi = [HAR ? (AN ? 5 : 3.7) : DIG ? 3.7 : AN ? 3.5 : 3.1, HAR ? (AN ? 6.2 : 3.6) : BIG ? (AN ? 4.6 : 3.0) : AN ? 3.1 : 2.6, AN ? zz * (HAR ? 1.35 : 1.15) : zz], h = (HERO ? 0.017 : 0.021) * DET * (HAR ? 1.3 : BIG ? 1.2 : 1);
  if (Q.get('hero') === '3' && !Q.get('all')) { const c = P.head, q = S.head, hd = Q.get('on') === 'hand' ? P.wr[1] : null; lo.splice(0, 3, ...(hd ? [hd[0] - 0.5, -0.05, hd[2] - 1.3] : [c[0] - 0.36 * q, c[1] - 1.05 * q, c[2] - 0.6 * q])); hi.splice(0, 3, ...(hd ? [hd[0] + 1.9, 0.62, hd[2] + 1.3] : [c[0] + 0.9 * q, c[1] + 0.5 * q, c[2] + 0.6 * q])); }
  const body = new THREE.Mesh(meshed(0, () => polygonize((PALE && !SACK) || VAR === 'mimic' ? flesh : skin, lo, hi, h, paint)), skinMat(LOOK.mat)); body.castShadow = body.receiveShadow = true; G.add(body);
  if (VAR === 'shade' || VAR === 'statue' || SACK) { // the light inside, seen through the cracks
    const im = new THREE.MeshStandardMaterial({ color: '#2a1840', emissive: new THREE.Color('#9a5cff').multiplyScalar((night ? 1.5 : 0.75) * CH), roughness: 0.6 }); im.userData.glow = dimC(night ? '#8a48ff' : '#2c1a58');
    const m = new THREE.Mesh(meshed(1, () => polygonize(inner, lo, hi, h * 1.6)), im); m.castShadow = false; G.add(m);
  }
  keepMeshes();
  let onTo = (p, dir, n = 40) => { let q = add(p, dir, 0.9); for (let i = 0; i < n; i++) { const d = flesh(...q); if (d < 0.004) break; q = add(q, dir, -d * 0.8); } return q; };
  if (AN) onTo = (p, dir, n = 60) => { let q = p; for (let i = 0; i < n; i++) { const d = flesh(...q); if (d > -0.004) break; q = add(q, dir, max(0.006, -d * 0.7)); } return hypot(...sub(q, p)) > 0.75 * (BIG ? 2 : 1) ? add(p, dir, 0.05) : q; }; // (from the bone out, so no limb in the way catches it) // walk in from outside to the skin
  if (PALE && Q.get('hero') !== '3') { // the charge it has drunk shows through the skin: threads along the spine, down the neck and the arms
    const lit = K.glowMat('#a878ff', 0.8 * CH, dimC(night ? '#8a50ff' : '#22143e')), thread = (pts, r) => K.tube(G, pts, (t) => r * (1 - 0.6 * t), lit, { n: 60, radial: 6 });
    for (const s of [-1, 1]) for (let j = 0; j < (BIG ? 7 : 6); j++) { const t0 = 0.12 + j * (BIG ? 0.1 : 0.125), pts = []; for (let k = 0; k <= 6; k++) { const a = k / 6, dir = unit(add(U, Z, s * (0.12 + a * 1.5))), p = onTo(at(t0 + a * 0.08 + 0.03 * sin(k * 2 + j), arch(t0) - 0.05), dir); pts.push(add(p, dir, 0.0)); } thread(pts, 0.011 * (BIG ? 1.5 : 1)); }
    const sp = []; for (let k = 0; k <= 24; k++) sp.push(onTo(at(k / 24, arch(k / 24)), unit(add(U, Z, 0.16 * (k % 2 ? 1 : -1))))); thread(sp, 0.014 * (BIG ? 1.6 : 1));
  }
  if (VAR === 'statue') { // crystal grown out through the stone: the back, one shoulder, and half the face broken open
    const col = K.crust('#6a6670'), put = (p, dir, n, ln, r, sp) => { const q = onTo(p, unit(dir)); K.cluster(G, add(q, unit(dir), -0.05), unit(dir), n, ln, r, X, sp, { collarMat: col }); }, b = BIG ? 1.75 : 1;
    put(at(0.8, 0, 0.18 * b), add(add(U, Z, 0.7), F, -0.5), 7, 0.5 * b, 0.07 * b, 0.6); put(at(0.45, 0, -0.05), add(U, F, -0.6), 5, 0.34 * b, 0.05 * b, 0.55); put(at(0.12, 0, 0.05), add(U, F, -0.7), 4, 0.26 * b, 0.045 * b, 0.5);
    put(SH[0], add(U, Z, -1.1), 5, 0.36 * b, 0.055 * b, 0.6); put(P.el[1], [-0.3, 0.6, 1], 4, 0.24 * b, 0.04 * b, 0.5);
    const [f, u, s] = headFrame(); put(add(P.head, f, 0.06), add(add(s, f, 0.55), u, 0.35), 6, 0.13 * S.head, 0.034 * S.head, 0.7); put(P.head, add(u, s, 1.0), 5, 0.19 * S.head, 0.036, 0.6);
  }
  if (VAR === 'mimic') armor(L, K, G);
  if (CLS === 'leech' && HERO) { // the power line it is drinking from
    const y = 0.5, x = 1.52, wire = L.M.plain('#15161a', 0.5, 0.4), pts = [[x + 0.5, 0.03, -3.6], [x + 0.25, 0.04, -2.2], [x + 0.05, 0.22, -1.2], [x, y, -0.45], [x, y - 0.02, 0.45], [x + 0.03, 0.2, 1.25], [x - 0.1, 0.04, 2.1], [x - 0.5, 0.03, 3.6]]; K.tube(G, pts, () => 0.045, wire, { n: 160, radial: 12 });
    const lit = K.glowMat('#a878ff', 0.9, night ? '#8a50ff' : '#22143e'); for (const z of [-0.12, 0.0, 0.12]) { const h = L.mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 24), lit, x, y - 0.005, z, { parent: G, dirt: 0 }); }
  }
  if (CLS === 'spitter') { const [f, u] = headFrame(), m = L.mesh(new THREE.SphereGeometry(0.075, 24, 16), K.glowMat('#8a50e8', 0.8 * CH, dimC(night ? '#6a30d0' : '#3a2468')), 0, 0, 0, { parent: G, dirt: 0 }); m.position.set(...add(add(P.head, f, 0.02), u, -0.25)); m.scale.set(1, 1.7, 0.8); }
  if (SOIL) soil(L, G);
  if (HOLE) { const clod = skinMat({ rough: 0.95, bump: 0.02, crease: 1, pore: 0.7, env: 0.03 }); for (let i = 0; i < 130; i++) { const a = i * 2.399, d = 0.72 + 0.95 * h3(i, 1, 2) ** 1.4, s = 0.05 + 0.2 * h3(i, 3, 4) * (1.5 - d * 0.6); const g = new THREE.IcosahedronGeometry(s, 4), gp = g.attributes.position, gc = new Float32Array(gp.count * 3).fill(0.1); for (let j = 0; j < gp.count; j++) { const X = gp.getX(j) / s, Y = gp.getY(j) / s, Z0 = gp.getZ(j) / s, [e, id] = cells(X * 1.1 + i, Y * 1.1, Z0 * 1.1), k = 0.72 + 0.35 * id * sst(0, 0.25, e) + 0.12 * vn(X * 5 + i, Y * 5, Z0 * 5); gp.setXYZ(j, X * s * k, Y * s * k, Z0 * s * k); } g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(gc, 3)); const m = L.mesh(g, clod, -0.25 + cos(a) * d, s * 0.25, sin(a) * d * 1.05, { parent: G, dirt: 0 }); m.rotation.set(i, i * 1.7, i * 0.6); m.scale.y = 0.7; } }
  if (MAW) { // long uneven teeth, the sockets left empty
    const h = S.head, [f, u, w] = headFrame(), p = (a, b, c = 0) => add(add(add(P.head, f, a * h), u, b * h), w, c * h), nm = K.keratin('#c4b89e', 0.3), J = MAWJ;
    for (const c of [-1, 1]) { for (let i = 0; i < 9; i++) { const t = i / 8, r1 = h3(i, c + 2, 3), r2 = h3(i, c + 5, 8);
        const L1 = (0.05 + 0.19 * r1 * r1 + 0.05 * t) * h, x = 0.1 + 0.33 * t, z = 0.115 - 0.09 * t * t; K.claw(G, p(x, -0.1 - 0.03 * t, c * z), unit(add(add(u.map((v) => -v), f, 0.25 * (r2 - 0.3)), w, c * 0.12 * (r1 - 0.4))), f, L1, 0.015 * h, 0.012 * h, nm, 0.15);
        const e = t * 1.9 + 1.05, a = min(2, e | 0), b = mix(J[a], J[a + 1], min(1, e - a)), L2 = (0.05 + 0.2 * r2 * r2) * h; K.claw(G, p(b[0], b[1] + 0.02, c * max(b[2], 0.015)), unit(add(add(u, f, 0.12 + 0.3 * r1), w, c * 0.1 * (r2 - 0.5))), f, L2, 0.015 * h, 0.012 * h, nm, -0.15); } }
  }
  // nails
  if (VAR !== 'statue') { const nm = K.keratin(VAR === 'crawler' ? '#8d7b70' : '#b9ad9c', 0.35); for (const [a, b, r] of TIPS) { const d = unit(sub(b, a)); K.claw(G, add(b, d, -0.05), d, [0, 1, 0], 0.13 * S.hand, r * 0.55, r * 0.4, nm, 0.3); } }
}

// a dead Warbot's parts, bound on: hull plate down the back, skirts on the arms, its sensor strip for a face, its gun dragged behind
function armor(L, K, G) {
  const { M, TEAM } = L, b = BIG ? 1.75 : 1, night = K.NIGHTISH;
  const plateM = M.paint('#3a4046'), topM = M.paint('#525a62'), steel = M.plain('#626970', 0.3, 0.85), black = M.plain('#0b0c0d', 0.75, 0.3), dead = M.plain('#1d5866', 0.35, 0.2), eye = M.emit('#ff3a2a', night ? 1.7 : 1.6), wire = M.plain('#14100f', 0.6, 0.1);
  const seat = (p, f, u) => { const g = new THREE.Group(); g.position.set(...p); g.quaternion.copy(K.frame(new THREE.Vector3(...f), new THREE.Vector3(...u))); G.add(g); return g; };
  // a bevelled plate from an outline in (forward, side)
  const plate = (par, pts, th, mat, y = 0) => { const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 2 }); g.rotateX(-PI / 2); g.computeVertexNormals(); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.9 + 0.3, u.getY(i) * 0.9 + 0.2); return L.mesh(g, mat, 0, y, 0, { parent: par, dirt: 0.5, dirtH: 0.1 }); };
  const strip = (par, x0, z0, x1, z1, w, y, mat) => { const m = L.box(hypot(x1 - x0, z1 - z0), 0.02, w, mat, (x0 + x1) / 2, y, (z0 + z1) / 2, { parent: par, dirt: 0, cast: false }); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); return m; };
  const up = BIG ? 0.62 : 0.35;
  // the back: the wedge hull broken in two, one half slipped
  const B1 = seat(at(0.66, arch(0.66) + up), add(F, U, 0.1), add(U, Z, 0.12));
  plate(B1, [[0.62, 0], [0.4, -0.36], [-0.12, -0.4], [-0.26, -0.22], [-0.16, -0.08], [-0.3, 0.05], [-0.1, 0.4], [0.4, 0.36]].map((p) => p.map((q) => q * b)), 0.07 * b, plateM); plate(B1, [[0.54, 0], [0.36, -0.24], [0.02, -0.24], [0.02, 0.24], [0.36, 0.24]].map((p) => p.map((q) => q * b)), 0.03, topM, 0.075 * b);
  strip(B1, -0.05 * b, 0.33 * b, 0.36 * b, 0.31 * b, 0.025 * b, 0.1 * b, dead); strip(B1, -0.05 * b, -0.33 * b, 0.36 * b, -0.31 * b, 0.025 * b, 0.1 * b, dead); for (const x of [0.08, 0.15, 0.22]) strip(B1, x * b, -0.12 * b, x * b, 0.12 * b, 0.03 * b, 0.115 * b, black);
  const B2 = seat(at(0.12, arch(0.12) + up * 0.72), add(F, Z, -0.22), add(U, Z, -0.25));
  plate(B2, [[0.24, -0.2], [0.12, -0.02], [0.26, 0.14], [0.1, 0.3], [-0.3, 0.27], [-0.36, -0.18], [-0.1, -0.3]].map((p) => p.map((q) => q * b)), 0.06 * b, plateM); for (const z of [-0.12, 0, 0.12]) strip(B2, -0.26 * b, z * b, 0.04 * b, z * b, 0.035 * b, 0.075 * b, black);
  // shoulders and forearms: pieces of side skirt
  for (const i of [0, 1]) { const s = i ? 1 : -1, sh = SH[i], el = P.el[i], wr = P.wr[i], d1 = unit(sub(el, sh)), d2 = unit(sub(wr, el)), out = unit([0.1, 1, s * 0.6]);
    const A = seat(add(add(sh, d1, 0.1 * b), out, 0.15 * b), d1, out); plate(A, [[0.26, -0.12], [0.3, 0.1], [-0.12, 0.2], [-0.22, 0], [-0.14, -0.2]].map((p) => p.map((q) => q * b)), 0.05 * b, i ? topM : plateM); strip(A, -0.08 * b, 0.02, 0.2 * b, 0.0, 0.025 * b, 0.075 * b, dead);
    const o2 = unit(sub(out, d2.map((q) => q * dot(out, d2)))), C = seat(add(mix(el, wr, 0.42), o2, 0.085 * (BIG ? 2.7 : 1)), d2, o2); plate(C, [[0.34, -0.06], [0.34, 0.06], [-0.22, 0.12], [-0.3, 0], [-0.22, -0.12]].map((p) => p.map((q) => q * (BIG ? 1.5 : 1))), 0.04 * b, i ? plateM : topM);
    for (const t of [0.22, 0.34, 0.56, 0.66]) { const c = mix(el, wr, t), r = (BIG ? 0.235 : 0.1) * (1 - 0.25 * t); const h = L.hoop(r, 0.014 * b, wire, 0, 0, 0, { parent: G, dirt: 0 }); h.position.set(...c); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d2)); if (h.geometry.type === 'TorusGeometry' && !h.userData.flat) h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...d2)); }
  }
  // the face: the nose plate of the hull with the sensor strip lit red, tied over the head
  const [f, u, s] = headFrame(), h = S.head, H = seat(add(add(P.head, u, 0.2 * h), f, 0.04 * h), add(f, u, -0.35), add(u, f, 0.35));
  plate(H, [[0.36, 0], [0.26, -0.17], [-0.16, -0.22], [-0.28, -0.1], [-0.28, 0.1], [-0.16, 0.22], [0.26, 0.17]].map((p) => p.map((q) => q * h)), 0.05, topM); strip(H, 0.2 * h, -0.13 * h, 0.27 * h, 0, 0.035 * h, 0.085, eye); strip(H, 0.27 * h, 0, 0.2 * h, 0.13 * h, 0.035 * h, 0.085, eye);
  const V2 = seat(add(P.head, f, 0.3 * h), u, f); plate(V2, [[0.13, -0.17], [0.13, 0.17], [-0.12, 0.13], [-0.26, 0.04], [-0.26, -0.04], [-0.12, -0.13]].map((p) => p.map((q) => q * h)), 0.035, plateM); strip(V2, 0.035 * h, -0.13 * h, 0.035 * h, 0.13 * h, 0.05 * h, 0.075, eye);
  L.cyl(0.012, 0.34 * b, steel, -0.2 * h, 0.05, 0.13 * h, { parent: H, dirt: 0 });
  // the gun, held by the breech and trailed along the ground
  const w = P.wr[1], g0 = add(w, [0.18 * b, -0.14, 0.02]), g1 = add(g0, [-1.75 * (BIG ? 1.35 : 1), -0.1, 0.38]); g1[1] = 0.09; const R = seat(g0, sub(g1, g0), [0, 1, 0]), ln = hypot(...sub(g1, g0)), q = BIG ? 1.5 : 1;
  for (const z of [-0.06, 0.06]) L.box(ln, 0.07 * q, 0.045 * q, steel, ln / 2, 0, z * q, { parent: R, dirt: 0.2 }); L.box(ln * 0.96, 0.04 * q, 0.07 * q, black, ln / 2, -0.01, 0, { parent: R, dirt: 0 }); L.box(0.3 * q, 0.17 * q, 0.24 * q, topM, 0.0, -0.05, 0, { parent: R, dirt: 0.3 });
  for (let i = 0; i < 6; i++) L.box(0.045 * q, 0.13 * q, 0.2 * q, i % 3 ? dead : black, 0.35 * q + i * 0.21 * q, -0.03, 0, { parent: R, dirt: 0, cast: false });
  // torn cables hanging off it all
  const hang = (a, z, y) => K.tube(G, [a, add(add(a, z, 0.35), [0, -0.16, 0]), [a[0] + z[0] * 0.8, max(0.03, y * 0.5 + a[1] * 0.18), a[2] + z[2] * 0.9], [a[0] + z[0] * 1.5 - 0.15, 0.025, a[2] + z[2] * 1.3], [a[0] + z[0] * 2 - 0.4, 0.02, a[2] + z[2] * 1.1]], () => 0.018 * b, wire, { n: 24, radial: 7 });
  hang(at(0.3, arch(0.3) + up * 0.7, 0.2 * b), [-0.35, 0.02, 0.5], 0.5); hang(at(0.1, up * 0.6, -0.2 * b), [-0.7, 0.05, -0.25], 0.25); hang(at(0.9, 0.2, 0.25 * b), [0.2, 0.05, 0.4], 0.75); hang(at(0.0, up * 0.5, 0.08), [-0.9, 0, 0.15], 0.06);
  if (night) return;
}

// for a medal (tools/medals/): the head alone (on=hand: a hand; all=1: the whole body); cam= and at= from it, ahead, up, sideways in head sizes, fov; lit from the picture's upper left, on nothing
function relief(L) {
  const sc = L.getScene(), n = (k, d) => (Q.get(k) || d).split(',').map(Number), h = S.head, c = n('cam', '4,0.1,0'), o = n('at', '0,-0.25,0'), H = P.head, cam = new THREE.PerspectiveCamera(+(Q.get('fov') || 24), 1, 0.1, 80);
  const hd = Q.get('on') === 'hand', [f, u, w] = hd ? [[0, 1, 0], [1, 0, 0], [0, 0, 1]] : headFrame(), pt = (q) => add(add(add(hd ? P.wr[1] : H, f, q[0] * h), u, q[1] * h), w, q[2] * h); cam.up.set(...u); cam.position.set(...pt(c)); cam.lookAt(...pt(o)); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  const e = cam.matrixWorld.elements, dir = (x, y, z) => [0, 1, 2].map((i) => e[i] * x + e[4 + i] * y + e[8 + i] * z);
  const lamp = (k, x, y, z, sh) => { const l = new THREE.DirectionalLight('#ffffff', k), d = dir(x, y, z); l.position.set(...add(H, d, 14)); l.target.position.set(...H); sc.add(l, l.target); if (sh) { l.castShadow = true; l.shadow.mapSize.set(4096, 4096); const q = l.shadow.camera; q.left = q.bottom = -6; q.right = q.top = 6; q.near = 0.5; q.far = 40; l.shadow.bias = -0.0005; l.shadow.normalBias = 0.015; l.shadow.radius = 5; } };
  lamp(3.4, -0.6, 0.75, 0.5, true); lamp(0.9, 0.9, -0.1, 0.35); lamp(0.35, 0, -0.8, 0.5);
}

// the picture's stage: a cave floor in the dark, cold light from behind, a little violet from below
function stage(L, K) {
  const sc = L.getScene(), b = HAR ? 1.95 : BIG ? 1.32 : DIG ? 1.12 : 1, cam = new THREE.PerspectiveCamera(35, 1, 0.5, 60), cy = { crawler: 0.72, shade: 1.08, statue: 1.0, mimic: 0.95 }[MIX ? 'crawler' : VAR];
  cam.position.set(6.4 * b, (PALE ? 2.5 : 2.3) * b, (VAR === 'statue' ? 3.0 : 3.3) * b); cam.lookAt(0.25, cy * 0.86 * (HAR ? 1.7 : CLS === 'spitter' ? 1.2 : BIG ? 1.05 : 1), VAR === 'statue' ? -0.3 : -0.16); if (Q.get('hero') === '2') { const H = P.head, h = S.head; cam.fov = 26; cam.position.set(H[0] + 3.4 * h, H[1] - 0.1 * h, H[2] + 2.3 * h); cam.lookAt(H[0] + 0.02 * h, H[1] - 0.27 * h, H[2]); } // the face up close
  cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  const light = (hex, k, p, shadow) => { const l = new THREE.DirectionalLight(hex, k); l.position.set(...p); sc.add(l, l.target); if (shadow) { l.castShadow = true; l.shadow.mapSize.set(4096, 4096); const c = l.shadow.camera; c.left = c.bottom = -5; c.right = c.top = 5; c.near = 0.5; c.far = 30; l.shadow.bias = -0.0005; l.shadow.normalBias = 0.015; l.shadow.radius = 4; } return l; };
  light('#a9bdf0', 3.6, [-3.5, 7, -5.5], true); light('#7f93d8', 1.5, [-5, 3, 5]); light('#d8cfe8', PALE ? 0.75 : VAR === 'statue' ? 1.5 : 1.3, [7, 4.5, 4]); sc.add(new THREE.HemisphereLight('#26304a', '#1a1024', 0.7));
  const g = new THREE.PlaneGeometry(16, 16, 320, 320); g.rotateX(-PI / 2); const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), [e, id] = cells(x * 1.1, 0.5, z * 1.1), y = -0.03 + 0.05 * (vn(x * 2, 1, z * 2) - 0.6) + 0.022 * (vn(x * 9, 4, z * 9) - 0.7) - 0.035 * (1 - sst(0, 0.12, e)) + 0.02 * (id - 1); p.setY(i, min(y, 0.0)); const f = 1 - sst(1.4 * b, min(4.0 * b, 6.4), hypot(x + 0.2, z)), k = f * lerp(0.05, 0.13, vn(x * 3, 9, z * 3)) * sst(-0.02, 0.14, e + 0.05); col[i * 3] = k * 1.02; col[i * 3 + 1] = k * 0.96; col[i * 3 + 2] = k * 1.06; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = skinMat({ rough: 0.95, bump: 0.012, crease: 1, pore: 0.6, env: 0 }), o = new THREE.Mesh(g, m); m.specularIntensity = 0; m.clearcoat = 0; o.receiveShadow = true; L.getRoot().add(o);
}

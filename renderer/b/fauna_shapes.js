// Shared shapes for the wildlife sprite concepts (option A/C 3D renders in b/fauna.js and option B's painter, paint.js):
// wing feather layouts in planform (x forward, z out along the span, one side, z >= 0), the flight poses per frame, and
// the fold that bends a planform point into a pose. Units: s = the game's size for the kind (K.size * zoom).

const bez = (a, b, c, t) => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// A wing: leading edge (root -> tip), the primaries fanning from the hand, secondaries along the arm, two covert rows.
export const WINGS = {
  songbird: {
    root: [0.10, 0.04], le: [0.13, 0.40], tip: [-0.13, 0.84], wristZ: 0.36,
    pTE: [[-0.13, 0.84], [-0.30, 0.74], [-0.27, 0.46]], np: 7, pw: 0.12, sTE: [[-0.27, 0.46], [-0.29, 0.24], [-0.16, 0.05]], ns: 7, sw: 0.105,
    col: { cov: '#7a6146', covEdge: '#c9a874', bar: '#e8dcc4', flight: '#3a2c20', flightEdge: '#9c8466', tert: '#5a4430', tertEdge: '#d7b884' },
  },
  hawk: {
    root: [0.16, 0.07], le: [0.20, 0.44], tip: [-0.08, 0.91], wristZ: 0.44, fingers: 5,
    pTE: [[-0.08, 0.91], [-0.36, 0.86], [-0.36, 0.52]], np: 9, pw: 0.12, sTE: [[-0.36, 0.52], [-0.40, 0.28], [-0.24, 0.07]], ns: 10, sw: 0.1,
    col: { cov: '#6c4a32', covEdge: '#a67a52', bar: '#b88c62', flight: '#4a3426', flightEdge: '#6e5240', tert: '#5c3e2a', tertEdge: '#9a7050', barr: '#2e2018',
      pTip: '#241810', pBars: 'rgba(30,20,14,0.4)', sBars: 'rgba(30,20,14,0.35)', sTipDark: 'rgba(30,18,12,0.45)' },
  },
  // (Nov-Dec 2026, the full set) the vulture: long, broad, six fingers, held in a shallow V
  vulture: {
    root: [0.16, 0.07], le: [0.21, 0.50], tip: [-0.12, 1.06], wristZ: 0.50, fingers: 6,
    pTE: [[-0.12, 1.06], [-0.44, 0.98], [-0.44, 0.58]], np: 10, pw: 0.125, sTE: [[-0.44, 0.58], [-0.47, 0.30], [-0.28, 0.07]], ns: 11, sw: 0.1,
    col: { cov: '#3a2e26', covEdge: '#55463a', flight: '#4e443c', flightEdge: '#9a9082', tert: '#3e322a', tertEdge: '#6a5a4a', pTip: '#2a221c', sBars: 'rgba(20,14,10,0.18)' },
  },
  // the owl: broad, rounded, soft-edged; barred flight feathers
  owl: {
    root: [0.12, 0.05], le: [0.18, 0.44], tip: [-0.10, 0.92], wristZ: 0.42,
    pTE: [[-0.10, 0.92], [-0.30, 0.86], [-0.36, 0.52]], np: 8, pw: 0.15, sTE: [[-0.36, 0.52], [-0.38, 0.26], [-0.22, 0.05]], ns: 9, sw: 0.12,
    col: { cov: '#7c644a', covEdge: '#b89c74', flight: '#8a7254', flightEdge: '#d2bc96', tert: '#76604a', tertEdge: '#ccb48e', pBars: 'rgba(42,32,24,0.55)', sBars: 'rgba(42,32,24,0.45)', gTip: '#ccb48e' },
  },
  // the goose: long and pointed, grey-brown with pale edges, the flight feathers dark
  goose: {
    root: [0.12, 0.06], le: [0.18, 0.42], tip: [-0.16, 0.86], wristZ: 0.40,
    pTE: [[-0.16, 0.86], [-0.34, 0.70], [-0.30, 0.42]], np: 9, pw: 0.1, sTE: [[-0.30, 0.42], [-0.31, 0.24], [-0.18, 0.06]], ns: 9, sw: 0.09,
    col: { cov: '#7a6e60', covEdge: '#d2c6b0', flight: '#3a342e', flightEdge: '#8a7e6e', tert: '#6a5e50', tertEdge: '#d8ccb8', gTip: '#cfc3ae', sec: '#5a5046' },
  },
};
WINGS.songbird.col.gTip = WINGS.songbird.col.bar;
// (Batch 61) the crow and the raven: the hawk's planform, blunter, five fingers, glossy black with a violet-blue sheen
WINGS.crow = { ...WINGS.hawk, tip: [-0.1, 0.86], le: [0.19, 0.42], fingers: 5, col: { cov: '#26242e', covEdge: '#4a4860', bar: '#2a2834', gTip: '#3a3848', flight: '#1c1b22', flightEdge: '#4e4c60', tert: '#22202a', tertEdge: '#46445a', pTip: '#141318' } };
WINGS.gull = { ...WINGS.goose, root: [0.12, 0.05], le: [0.17, 0.46], tip: [-0.14, 0.98], wristZ: 0.44, pTE: [[-0.14, 0.98], [-0.3, 0.8], [-0.27, 0.46]], sTE: [[-0.27, 0.46], [-0.28, 0.25], [-0.17, 0.05]],
  col: { cov: '#bcc5c7', covEdge: '#d6dcdd', gTip: '#e6eaea', flight: '#1e2226', flightEdge: '#f4f4f0', sec: '#b0babd', secEdge: '#f4f4f0', tert: '#aab4b8', tertEdge: '#f4f4f0', pTip: '#16181a' } };
// (the heron) broad and rounded, slightly fingered: blue-grey coverts over near-black flight feathers
WINGS.heron = { ...WINGS.owl, root: [0.14, 0.06], le: [0.2, 0.5], tip: [-0.14, 1.04], wristZ: 0.48, fingers: 3,
  pTE: [[-0.14, 1.04], [-0.38, 0.96], [-0.43, 0.56]], np: 9, pw: 0.15, sTE: [[-0.43, 0.56], [-0.45, 0.28], [-0.27, 0.06]], ns: 11, sw: 0.12,
  col: { cov: '#8c96a0', covEdge: '#aab4bc', gTip: '#9aa4ae', flight: '#2c3036', flightEdge: '#525a62', sec: '#3c434a', secEdge: '#646c74', tert: '#7c8690', tertEdge: '#a2acb4', pTip: '#1e2126' } };
WINGS.raven = { ...WINGS.hawk, root: [0.17, 0.07], le: [0.21, 0.47], tip: [-0.12, 0.95], wristZ: 0.46, fingers: 5, col: { ...WINGS.crow.col, cov: '#202028', flight: '#18171e' } };
// the snowbird: the songbird's wing in snow-bunting colours (white panels, black primaries)
WINGS.snowbird = { ...WINGS.songbird, col: { cov: '#f2efe8', covEdge: '#ffffff', bar: '#ffffff', gTip: '#ffffff', flight: '#1e1a18', flightEdge: '#6a5e52', sec: '#f4f2ec', secEdge: '#c8c0b4', tert: '#3a2e26', tertEdge: '#c89a68' } };
// the junglebird (Emerald Caldera): the songbird's wing, black-green with a green gloss on the coverts and white inner tertials
WINGS.junglebird = { ...WINGS.songbird, col: { cov: '#173a2a', covEdge: '#2a6442', bar: '#22543a', gTip: '#387a50', flight: '#10201a', flightEdge: '#2f5a44', sec: '#14291f', secEdge: '#3a7a54', tert: '#1a3026', tertEdge: '#d8dccc' } };
WINGS.snowyowl = { ...WINGS.owl, col: { cov: '#f2f2ee', covEdge: '#ffffff', flight: '#eeede8', flightEdge: '#ffffff', tert: '#f0efea', tertEdge: '#ffffff', pBars: 'rgba(92,92,100,0.42)', sBars: 'rgba(92,92,100,0.3)', gTip: '#ffffff', spots: 'rgba(80,80,90,0.5)' } };

/** The feathers of one wing in planform: [{ kind, base:[x,z], tip:[x,z], w }], drawn in this order (under first). */
export function feathers(k) {
  const W = WINGS[k], out = [];
  const LE = (t) => bez(W.root, W.le, W.tip, t);
  // primaries: outermost first. Tips along pTE, bases near the wrist
  for (let i = 0; i < W.np; i++) {
    const u = i / (W.np - 1);
    let tip = bez(...W.pTE, u);
    const base = lerp(LE(0.52 + 0.06 * u), [LE(0.5)[0] - 0.09, LE(0.5)[1]], 0.5 + 0.3 * u);
    let w = W.pw * (0.8 + 0.4 * u);
    if (W.fingers && i < W.fingers) { // emarginated fingers: splayed and narrower at the end
      const spread = (W.fingers - i) * 0.018; tip = [tip[0] - spread * 0.4, tip[1] + spread * 0.25]; w *= 0.85;
    }
    out.push({ kind: 'p', i, base, tip, w, finger: !!(W.fingers && i < W.fingers) });
  }
  // secondaries: outer first; bases along the arm's leading edge, tips along sTE
  for (let j = 0; j < W.ns; j++) {
    const v = j / (W.ns - 1);
    const tip = bez(...W.sTE, v);
    const b0 = LE(0.48 * (1 - v) + 0.04);
    out.push({ kind: j >= W.ns - 2 ? 't' : 's', i: j, base: [b0[0] - 0.035, b0[1]], tip, w: W.sw * (j >= W.ns - 2 ? 1.25 : 1) });
  }
  // greater coverts (over the secondaries' and inner primaries' bases), then the lesser coverts by the leading edge
  const nG = W.ns + 3;
  for (let j = 0; j < nG; j++) {
    const v = j / (nG - 1), b0 = LE(0.6 * (1 - v) + 0.03), t0 = lerp(b0, bez(...W.sTE, Math.max(0, v * 1.25 - 0.25)), 0.5);
    out.push({ kind: 'g', i: j, base: [b0[0] - 0.02, b0[1]], tip: [t0[0], t0[1] - 0.01], w: W.sw * 0.85 });
  }
  const nL = W.ns + 4;
  for (let j = 0; j < nL; j++) {
    const v = j / (nL - 1), b0 = LE(0.66 * (1 - v) + 0.02);
    out.push({ kind: 'l', i: j, base: [b0[0] + 0.005, b0[1]], tip: [b0[0] - 0.11, b0[1] - 0.012], w: W.sw * 0.75 });
  }
  return out;
}

/** The planform outline of one wing (root front -> leading edge -> tip -> scalloped trailing edge -> root back). */
export function outline(k) {
  const W = WINGS[k], pts = [], F = feathers(k);
  for (let t = 0; t <= 1.0001; t += 1 / 24) pts.push(bez(W.root, W.le, W.tip, t));
  // the trailing edge: each flight feather's tip, with a notch between
  const tips = F.filter((f) => f.kind === 'p' || f.kind === 's' || f.kind === 't');
  let prev = null;
  for (const f of tips) {
    const d = [f.tip[0] - f.base[0], f.tip[1] - f.base[1]], L = Math.hypot(...d), n = [d[0] / L, d[1] / L], q = [-n[1], n[0]];
    const a = [f.tip[0] - n[0] * f.w * 0.5 + q[0] * f.w * 0.5, f.tip[1] - n[1] * f.w * 0.5 + q[1] * f.w * 0.5];
    const b = [f.tip[0] - n[0] * f.w * 0.5 - q[0] * f.w * 0.5, f.tip[1] - n[1] * f.w * 0.5 - q[1] * f.w * 0.5];
    const notch = f.finger ? 0.11 : 0.025;
    if (prev) pts.push([(prev[0] + a[0]) / 2 + n[0] * -notch, (prev[1] + a[1]) / 2 + n[1] * -notch]);
    pts.push(a, f.tip, b); prev = b;
  }
  pts.push([W.root[0] - 0.24 * (k === 'hawk' || k === 'vulture' ? 1.2 : 1), W.root[1]]);
  return pts;
}

// Flight poses per frame: a1 arm dihedral, a2 hand dihedral (rad, + up), sw arm sweep, hs hand sweep (+ swept back),
// roll (rad, + right wing down), tail spread 0..1, body pitch (rad).
export const POSES = {
  // a passerine's flap-and-bound: up, half-down, spread, down, recovery, wings shut (the bound)
  songbird: [
    { name: 'up', a1: 0.9, a2: 1.25, sw: 0.05, hs: 0.35, tail: 0.3 },
    { name: 'down1', a1: 0.35, a2: 0.45, sw: -0.05, hs: 0.05, tail: 0.5 },
    { name: 'spread', a1: -0.05, a2: -0.1, sw: -0.08, hs: -0.05, tail: 0.6 },
    { name: 'down2', a1: -0.6, a2: -0.85, sw: -0.12, hs: 0.0, tail: 0.5 },
    { name: 'recover', a1: 0.2, a2: 0.75, sw: 0.25, hs: 1.0, tail: 0.3 },
    { name: 'bound', a1: 0.25, a2: 0.25, sw: 0.85, hs: 1.9, tail: 0.0, fold: true },
  ],
  // a hawk: soaring glide, a flexed glide, the flap (up, down, low, recover), banked left and right
  hawk: [
    { name: 'soar', a1: 0.10, a2: 0.12, sw: -0.04, hs: -0.06, tail: 1.0 },
    { name: 'flex', a1: 0.05, a2: -0.02, sw: 0.10, hs: 0.42, tail: 0.6 },
    { name: 'up', a1: 0.75, a2: 0.95, sw: 0.06, hs: 0.38, tail: 0.6 },
    { name: 'down', a1: 0.05, a2: 0.0, sw: -0.08, hs: -0.06, tail: 0.7 },
    { name: 'low', a1: -0.5, a2: -0.65, sw: -0.12, hs: 0.0, tail: 0.7 },
    { name: 'recover', a1: 0.15, a2: 0.5, sw: 0.18, hs: 0.75, tail: 0.6 },
    { name: 'bankL', a1: 0.10, a2: 0.12, sw: -0.04, hs: 0.0, tail: 0.9, roll: -0.32 },
    { name: 'bankR', a1: 0.10, a2: 0.12, sw: -0.04, hs: 0.0, tail: 0.9, roll: 0.32 },
  ],
  // the vulture rocks on a held V and only now and then flaps, slowly: soar, rocked left and right, flexed, the flap
  vulture: [
    { name: 'soar', a1: 0.22, a2: 0.12, sw: -0.04, hs: -0.04, tail: 0.8 },
    { name: 'rockL', a1: 0.22, a2: 0.12, sw: -0.04, hs: 0.0, tail: 0.8, roll: -0.3 },
    { name: 'rockR', a1: 0.22, a2: 0.12, sw: -0.04, hs: 0.0, tail: 0.8, roll: 0.3 },
    { name: 'flex', a1: 0.12, a2: 0.0, sw: 0.08, hs: 0.35, tail: 0.6 },
    { name: 'up', a1: 0.6, a2: 0.75, sw: 0.05, hs: 0.3, tail: 0.6 },
    { name: 'down', a1: 0.05, a2: 0.0, sw: -0.06, hs: -0.05, tail: 0.7 },
    { name: 'low', a1: -0.4, a2: -0.5, sw: -0.1, hs: 0.0, tail: 0.7 },
    { name: 'recover', a1: 0.15, a2: 0.45, sw: 0.15, hs: 0.6, tail: 0.6 },
  ],
  // an owl's slow, deep beat, and its glide
  owl: [
    { name: 'glide', a1: 0.06, a2: 0.04, sw: -0.02, hs: 0.0, tail: 0.7 },
    { name: 'up', a1: 0.8, a2: 0.95, sw: 0.04, hs: 0.3, tail: 0.5 },
    { name: 'mid', a1: 0.35, a2: 0.35, sw: -0.04, hs: 0.05, tail: 0.6 },
    { name: 'down', a1: -0.15, a2: -0.25, sw: -0.08, hs: -0.04, tail: 0.6 },
    { name: 'low', a1: -0.55, a2: -0.75, sw: -0.1, hs: 0.05, tail: 0.6 },
    { name: 'recover', a1: 0.15, a2: 0.55, sw: 0.18, hs: 0.75, tail: 0.5 },
  ],
  // a goose's steady, deep beat
  goose: [
    { name: 'up', a1: 0.7, a2: 0.9, sw: 0.05, hs: 0.3, tail: 0.3 },
    { name: 'mid', a1: 0.35, a2: 0.4, sw: 0.0, hs: 0.1, tail: 0.3 },
    { name: 'spread', a1: 0.0, a2: -0.05, sw: -0.05, hs: -0.05, tail: 0.4 },
    { name: 'down', a1: -0.35, a2: -0.55, sw: -0.08, hs: 0.0, tail: 0.4 },
    { name: 'low', a1: -0.55, a2: -0.8, sw: -0.1, hs: 0.05, tail: 0.4 },
    { name: 'recover', a1: 0.1, a2: 0.45, sw: 0.2, hs: 0.7, tail: 0.3 },
  ],
};
POSES.snowbird = POSES.songbird; POSES.junglebird = POSES.songbird;
POSES.crow = POSES.hawk; POSES.raven = POSES.hawk;
// (Batch 61) the gull: the goose's steady beat on long narrow wings, and the landing (wings drawn in, tail fanned)
POSES.gull = [...POSES.goose, { name: 'land', a1: 0.35, a2: 0.7, sw: 0.3, hs: 0.95, tail: 1.0 }];
POSES.snowyowl = POSES.owl;
// (the heron) a slow, deep beat, in the order of the code's flap: spread on the downstroke, down, low, the upstroke flexed, up,
// coming down (the neck folded and the legs trailing are the heron's own, b/fauna_heron.js)
POSES.heron = [
  { name: 'spread', a1: 0.02, a2: -0.06, sw: -0.05, hs: -0.04, tail: 0.4 },
  { name: 'down', a1: -0.32, a2: -0.5, sw: -0.07, hs: 0.0, tail: 0.4 },
  { name: 'low', a1: -0.55, a2: -0.8, sw: -0.08, hs: 0.08, tail: 0.4 },
  { name: 'recover', a1: 0.05, a2: 0.45, sw: 0.22, hs: 0.8, tail: 0.3 },
  { name: 'up', a1: 0.68, a2: 0.85, sw: 0.06, hs: 0.3, tail: 0.3 },
  { name: 'mid', a1: 0.34, a2: 0.36, sw: 0.0, hs: 0.08, tail: 0.35 },
];


const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rot = (p, c, a) => { const dx = p[0] - c[0], dz = p[1] - c[1], C = Math.cos(a), S = Math.sin(a); return [c[0] + dx * C + dz * S, c[1] - dx * S + dz * C]; };

/** Bend planform point (x, z>=0) into pose P: returns [x, y, z] (y up). Arm and hand sweep back about the shoulder and wrist
 *  (positive = tips back), then rise at their dihedrals, blended across the wrist so the wing doesn't crease. */
export function fold(k, P, x, z) {
  const W = WINGS[k], sh = [W.root[0] - 0.05, W.root[1]], wz = W.wristZ, wr = [bez(W.root, W.le, W.tip, 0.45)[0] - 0.06, wz];
  // arm transform
  const arm = rot([x, z], sh, -P.sw);
  const wr2 = rot(wr, sh, -P.sw);
  const hand = rot([x - wr[0] + wr2[0], z - wr[1] + wr2[1]], wr2, -(P.hs));
  const b = sstep(wz - 0.05, wz + 0.05, z);
  const px = arm[0] * (1 - b) + hand[0] * b, pz = arm[1] * (1 - b) + hand[1] * b;
  // dihedral: lateral distance past the shoulder, arm part and hand part
  const zr = Math.max(0, pz - sh[1]), wzr = Math.max(0.0001, wr2[1] - sh[1]);
  const ra = Math.min(zr, wzr), rh = Math.max(0, zr - wzr) * b + 0;
  const ra2 = zr - rh;
  const y = ra2 * Math.sin(P.a1) + rh * Math.sin(P.a2);
  const zz = sh[1] + ra2 * Math.cos(P.a1) + rh * Math.cos(P.a2);
  return [px, y, zz];
}

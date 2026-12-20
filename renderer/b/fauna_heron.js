// The heron for b/fauna.js (ART_GUIDE Batch 63, style A "Rendered 3D"): Blackwater's grey heron, on its own rig because
// its neck changes shape with what it does. Units are the game's s (K.size * zoom); b/fauna.js grows them by G and sets the
// camera, and its feathered wing sheets (featherSheet, paintFeathers) and fauna_shapes' WINGS.heron and POSES.heron make
// the wings.
//   ?c=heron&pose=wade&f=0..13   side on from a little above, facing right, the feet at the frame's ground:
//                                0..5 a wading step (one stride of the code's leg swing), 6 standing, the S of the neck tucked;
//                                7..9 the strike (the neck shooting out to a long low sweep, the bill in the water at 9);
//                                10..11 coming back up with a fish; 12..13 taking off or landing (wings up, wings down,
//                                legs hanging)
//   ?c=heron&pose=fly&f=0..5     top-down in flight: the beat (POSES.heron), the neck folded back into the shoulders, the
//                                legs trailing past the tail
import { feathers, fold, POSES, WINGS } from './fauna_shapes.js';

export const HERON_FRAME = { wade: [2.1, 0.2, 0.6], fly: 2.4 };
export const HERON_FRAMES = { wade: 14, fly: 6 };
// the strike's reach per frame (the code's sin envelope, 0 tucked .. 1 the bill in the water) and whether a fish is held
const STRIKE = [0, 0, 0, 0, 0, 0, 0, 0.35, 0.7, 1, 0.7, 0.35, 0, 0];

export function heron(POSE, F, X) {
  const { L, THREE, K, root, mat, featherSheet, paintFeathers } = X;
  const TAU = Math.PI * 2;
  const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const vmat = (o = {}) => mat({ vertexColors: true, roughness: 0.88, ...o });
  const eyeM = () => { const m = mat({ color: '#070506', roughness: 0.12, metalness: 0.1 }); m.envMapIntensity = 1.3; return m; };
  const fly = POSE === 'fly', st = fly ? 0 : STRIKE[F] || 0, fish = !fly && (F === 10 || F === 11);
  const walking = !fly && F < 6, ph = (F % 6) / 6 * TAU, air = !fly && F >= 12;

  const slate = lin('#86929f'), flank = lin('#6e7a88'), pale = lin('#dfe3e7'), ink = lin('#2c3036');
  const G0 = new THREE.Group(); root.add(G0);
  if (!fly) G0.scale.set(1, 1.08, 1); // (the camera's tilt shortens what stands up: as tall on screen as the code's heron)

  /* ---------- the body: slim, grey above, pale below, a black shoulder patch ---------- */
  const Bd = new THREE.Group(); G0.add(Bd);
  if (fly) Bd.position.set(0, 0, 0);
  else { Bd.position.set(-0.08, air ? 0.5 : 0.47, 0); Bd.rotation.z = air ? 0.4 : 0.32; }
  const col = (x, a, s) => { let c = mix(mix(slate, flank, sst(0.25, 0.5, s)), pale, sst(0.6, 0.85, s) * sst(-0.05, 0.2, x));
    const sh = sst(0.3, 0.45, s) * (1 - sst(0.55, 0.7, s)) * sst(0.04, 0.12, x) * (1 - sst(0.2, 0.26, x)); return mix(c, ink, sh * 0.85); };
  const body = K.loft(Bd, [[-0.3, 0.01, 0.01, 0.01, 0.0], [-0.22, 0.05, 0.05, 0.05, 0.0], [-0.08, 0.085, 0.085, 0.09, 0.0], [0.08, 0.085, 0.08, 0.1, 0.0],
    [0.18, 0.065, 0.065, 0.08, 0.01], [0.25, 0.03, 0.035, 0.04, 0.02], [0.28, 0.005, 0.005, 0.005, 0.02]], vmat(), { lump: 0.012, na: 48, nx: 70, col, shade: (x, s) => 1 - 0.3 * sst(0.5, 1, s) });
  K.furShells(body, body.mesh.material, { n: 3, len: 0.012, comb: 0.5, scale: 10, tip: 0.15 });
  K.seg(Bd, [-0.33, 0.0, 0], 0.09, 0.02, 0.05, vmat({ color: '#5e6870' }), { rot: [0, 0, fly ? 0 : -0.1] }); // the short tail

  /* ---------- the wings: open in flight and on taking off, otherwise folded along the flanks ---------- */
  if (fly || air) {
    const P = fly ? POSES.heron[F] : F === 12 ? { a1: 0.72, a2: 1.0, sw: -0.38, hs: 0.55, tail: 0.5 } : { a1: -0.3, a2: -0.42, sw: -0.12, hs: 0.0, tail: 0.5 };
    const F2 = feathers('heron'), Wc = WINGS.heron.col;
    const pal = (f) => {
      if (f.kind === 'p') return { base: Wc.flight, fill: Wc.flight, tip: Wc.pTip, edge: Wc.flightEdge + 'aa' };
      if (f.kind === 's') return { base: Wc.sec, fill: Wc.sec, edge: Wc.secEdge + 'cc' };
      if (f.kind === 't') return { base: Wc.tert, fill: Wc.tert, edge: Wc.tertEdge };
      if (f.kind === 'g') return { base: Wc.cov, fill: Wc.cov, tip: Wc.gTip, edge: Wc.gTip };
      return { base: Wc.cov, fill: Wc.cov, edge: Wc.covEdge };
    };
    for (const sg of [-1, 1]) featherSheet([-0.55, 0.3, 0.0, 1.1], paintFeathers(F2, pal), (x, z) => { const r = fold('heron', P, x, Math.max(0, z)); return [r[0], r[1] + 0.04, sg * r[2]]; }, { parent: Bd, mirror: sg < 0 });
  } else {
    const wm = vmat({ color: '#7a8898', roughness: 0.85 }), pm = vmat({ color: '#2e3338' });
    for (const sg of [-1, 1]) {
      K.seg(Bd, [-0.04, 0.03, sg * 0.068], 0.22, 0.065, 0.035, wm, { lump: 0.012, rot: [sg * 0.08, 0, -0.04] });
      K.seg(Bd, [-0.27, 0.015, sg * 0.05], 0.12, 0.028, 0.026, pm, { rot: [0, 0, -0.08] });   // the primaries crossing over the tail
      K.seg(Bd, [0.13, -0.01, sg * 0.062], 0.05, 0.05, 0.03, vmat({ color: '#25292e' }));       // the black at the bend of the wing
    }
  }

  /* ---------- the neck and the head ---------- */
  const neckM = vmat({ color: '#bcc0c4', roughness: 0.9 }), paleM = vmat({ color: '#e4e8ec', roughness: 0.9 });
  let hp, hr;
  if (fly) {
    // folded back: a thick pale bulge in front of the breast, the head tight against it, the bill straight ahead
    K.seg(Bd, [0.25, 0.02, 0], 0.11, 0.06, 0.062, neckM, { lump: 0.01 });
    hp = [0.34, 0.05, 0]; hr = 0;
  } else {
    // the S: a tucked curve standing, straightening into one long low sweep as it strikes (the code's own points)
    const S = [[0.12, 0.54], [0.19, 0.6], [0.12, 0.67], [0.05, 0.74], [0.07, 0.83], [0.15, 0.875]];
    const R = [[0.12, 0.54], [0.24, 0.49], [0.36, 0.41], [0.46, 0.32], [0.55, 0.22], [0.62, 0.15]];
    const up = air ? -0.05 : 0, pts = S.map((p, i) => [p[0] + (R[i][0] - p[0]) * st, p[1] + (R[i][1] - p[1]) * st + up * (i / 5), 0]);
    K.tube(G0, pts, (t) => 0.042 - 0.016 * t, neckM, { n: 40, radial: 14 });
    // the dark streaks down the front of the neck
    const C = K.curve(pts, 30), dotM = vmat({ color: '#30343a' });
    for (let i = 3; i < 26; i += 2) { const a = C[i], b = C[i + 1], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, r = 0.042 - 0.016 * i / 30;
      K.seg(G0, [a[0] + ty / l * r * 0.92, a[1] - tx / l * r * 0.92, (i % 4 ? 1 : -1) * 0.006], 0.008, 0.006, 0.006, dotM, { lump: 0 }); }
    // the pale plumes hanging at the base of the neck
    if (st < 0.5) for (let k = 0; k < 4; k++) K.cone(G0, [0.14 + k * 0.01, 0.6 - k * 0.016, (k - 1.5) * 0.012], [0.15, -1, 0], 0.08, 0.012, paleM);
    const e = pts[5], d = [e[0] - pts[4][0], e[1] - pts[4][1]];
    hp = [e[0] + 0.03 * (1 - st) + d[0] * 0.3 * st, e[1] + d[1] * 0.3 * st, 0]; hr = -0.05 - 0.8 * st + (air ? 0.05 : 0);
  }
  const H = new THREE.Group(); H.position.set(...hp); H.rotation.z = hr; (fly ? Bd : G0).add(H);
  K.seg(H, [0, 0, 0], 0.072, 0.046, 0.04, paleM, { lump: 0.004 });
  K.seg(H, [-0.01, 0.024, 0], 0.068, 0.02, 0.042, vmat({ color: '#2a2e34' }), { lump: 0.004 });   // the black brow stripe
  for (const z of [-0.008, 0.008]) K.tube(H, [[-0.03, 0.02, z], [-0.12, 0.012, z * 2], [-0.21, -0.012, z * 3]], (t) => 0.009 * (1 - t * 0.7), vmat({ color: '#25292e' })); // the crest plumes
  const yel = mat({ color: '#f0d050', roughness: 0.2 });
  for (const sg of [-1, 1]) { L.sphere(0.009, yel, 0.036, 0.004, sg * 0.033, { parent: H }); L.sphere(0.005, eyeM(), 0.04, 0.004, sg * 0.039, { parent: H }); }
  const bill = mat({ color: '#d8b462', roughness: 0.4 });
  K.cone(H, [0.055, -0.006, 0], [1, -0.03, 0], 0.25, 0.021, bill, { seg: 16 });
  if (fish) {
    // a little silver fish across the bill near its tip
    const fm = mat({ color: '#c4d2d6', roughness: 0.25, metalness: 0.25 });
    K.seg(H, [0.25, -0.02, 0], 0.016, 0.055, 0.012, fm, { lump: 0, rot: [0, 0, -0.3] });
    K.cone(H, [0.265, -0.07, 0], [0.3, -1, 0], 0.03, 0.02, fm);
  }

  /* ---------- the legs: long and thin, the heel bending back; trailing past the tail in flight ---------- */
  const legM = vmat({ color: '#a8a296', roughness: 0.6 });
  function leg2(hip, foot, l1, l2, r) {
    const dx = foot[0] - hip[0], dy = foot[1] - hip[1], d0 = Math.hypot(dx, dy), d = Math.min(d0, (l1 + l2) * 0.995);
    const ux = dx / d0, uy = dy / d0, a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const sg = Math.sign(-uy || 1) === -1 ? 1 : -1; // (the heel toward -x)
    const knee = [hip[0] + ux * a - uy * h * sg, hip[1] + uy * a + ux * h * sg, (hip[2] + foot[2]) / 2], end = [hip[0] + ux * d, hip[1] + uy * d, foot[2]];
    K.limb(G0, hip, knee, r, r * 0.75, legM); K.limb(G0, knee, end, r * 0.75, r * 0.6, legM);
    return end;
  }
  function toes(f, down) {
    for (const a of [-0.35, 0, 0.35]) K.limb(G0, f, [f[0] + Math.cos(a) * 0.07 * Math.cos(down), f[1] - 0.07 * Math.sin(down), f[2] + Math.sin(a) * 0.05], 0.006, 0.004, legM);
    K.limb(G0, f, [f[0] - 0.035, f[1] - 0.01 * Math.sin(down), f[2]], 0.006, 0.004, legM);
  }
  if (fly) {
    for (const sg of [-1, 1]) { const a = [-0.2, -0.02, sg * 0.03], b = [-0.69, -0.02, sg * 0.034]; K.limb(Bd, a, b, 0.016, 0.01, legM);
      for (const t of [-0.3, 0, 0.3]) K.limb(Bd, b, [b[0] - 0.07, b[1], b[2] + t * 0.05], 0.006, 0.004, legM); }
  } else {
    for (const far of [true, false]) {
      const z = far ? -0.035 : 0.035, hip = [far ? -0.09 : -0.05, 0.47, z];
      let foot;
      if (air) foot = [hip[0] - (far ? 0.2 : 0.13), F === 12 ? 0.08 : 0.1, z];
      else {
        const sw = walking ? Math.sin(ph + (far ? Math.PI : 0)) : 0, lift = walking ? Math.max(0, Math.cos(ph + (far ? Math.PI : 0))) * 0.06 : 0;
        foot = [(far ? -0.14 : 0.086) + sw * 0.12, 0.012 + lift, z];
      }
      const end = leg2(hip, foot, 0.27, 0.25, 0.015);
      toes(end, air ? 0.9 : 0);
    }
  }
  // the room's reflections wash a grey bird pale: keep them faint
  root.traverse((o) => { if (o.isMesh && o.material && o.material.envMapIntensity !== undefined) o.material.envMapIntensity *= 0.3; });
}

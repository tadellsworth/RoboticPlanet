// A big bat-like Murmur that flies: four looks to pick from (the owner asked for directions, Dec 30 2026). Not in the game.
// Called by murmur_dark.js (c=bat), which lends its shapes and skin.
//   ?v=mask&c=bat&look=hands | shroud | lantern | listener   &hero=1 the 3/4 picture; without it the straight-down sprite, facing +x
// hands: its wings are its two hands, the fingers grown enormous. shroud: a hood and a torn cloak, and arms hanging out from under it.
// lantern: an open cage of ribs with Crystal burning in it, and the light runs out through the wings.
// its game frames: &a=fly|down|feed|fall|dead&t=0..1 (whitehands/suite.py): straight down, facing +x, the light in it by charge=.
// listener: no eyes, two white hands for ears, a hole of a mouth, and a robot in its feet.
import * as THREE from 'three';

export async function bat(L, K, T, look) {
  const { groups, cone, ell, frameOf, polygonize, skinMat, add, sub, mix, unit, cross, dot, clamp, lerp, sst, vn, h3, lin, smin, det, HERO, field, partIs, AN, t: TT = 0, meshed, keepMeshes } = T, { sin, cos, PI, hypot, max, min, abs, floor } = Math;
  groups.length = 0; const sc = L.getScene(), G = L.group(0, 0, 0), night = K.NIGHTISH, QS = new URLSearchParams(location.search);
  const C = {
    hands: { pitch: 1.0, head: 1.7, skull: 'maw', arm: 1.25, fing: 0.1, L: [4.5, 4.7, 4.0, 3.2], A: [-0.05, 0.34, 0.8, 1.32], up: [0.62, -0.5], tear: 0.5, scal: 0.3, chest: [0.86, 0.5, 0.5], bone: 1 },
    shroud: { pitch: 0.62, head: 1.05, skull: 'mask', arm: 1.05, fing: 0.055, L: [3.3, 3.5, 3.4, 3.2], A: [0.2, 0.6, 1.0, 1.4], up: [0.2, -0.75], tear: 0.95, scal: 0.1, chest: [0.8, 0.42, 0.5], bone: 0 },
    lantern: { pitch: 0.82, head: 1.35, skull: 'maw', arm: 0.95, fing: 0.06, L: [4.1, 4.4, 4.1, 3.5], A: [0.02, 0.42, 0.86, 1.32], up: [0.75, -0.25], tear: 0.3, scal: 0.2, chest: [1.05, 0.8, 0.7], bone: 1 },
    listener: { pitch: 0.72, head: 1.55, skull: 'hole', arm: 1.75, fing: 0.085, L: [4.0, 3.7, 3.0, 2.5], A: [-0.1, 0.42, 0.95, 1.45], up: [0.7, -0.75], tear: 0.35, scal: 0.4, chest: [0.95, 0.44, 0.6], bone: 0 },
  }[look];
  // ---- a moment of an animation (AN): how the wings, body and legs stand. s: a wing's own [left, right]
  const PO = AN ? pose(AN, TT) : null;
  function pose(a, t) {
    const w = 2 * PI * t, two = (v) => [v, v], mixP = (A, B, k) => Object.fromEntries(Object.keys(A).map((q) => [q, A[q].map ? A[q].map((v, i) => (v.map ? v.map((x, j) => lerp(x, B[q][i][j], k)) : lerp(v, B[q][i], k))) : lerp(A[q], B[q], k)]));
    if (a === 'fly') { const s = sin(w), l = sin(w - 0.95), b = 0.5 + 0.5 * cos(w); return { pitch: 0.1 + 0.05 * sin(w + 0.6), up: two([0.08 + 0.4 * s, -0.16 + 0.72 * l]), back: two(-0.1 + 0.26 * b), shut: two(0.2 * b), fold: two(0.16 * b), roll: 0, reach: 0, sway: 0.1 * sin(w + 2), face: [0.97, -0.15 + 0.05 * s, 0.03 * sin(w)], lv: 1 }; }
    if (a === 'feed') { const s = sin(w), l = sin(w - 0.8); return { pitch: 0.5 + 0.03 * s, up: two([0.52 + 0.1 * s, -0.95 + 0.2 * l]), back: two(-0.2 + 0.05 * s), shut: two(0.08), fold: two(0.12 + 0.03 * s), roll: 0, reach: 1, sway: 0.05 * sin(w * 2), face: [0.66, -0.75, 0.1 * sin(w)], lv: 1 }; }
    if (a === 'down') return mixP(pose('fly', 0), pose('feed', 0), sst(0, 1, t));
    const F0 = pose('fly', 0), mid = { pitch: 0.35, up: [[1.05, 0.55], [0.7, 0.95]], back: [0.35, 0.1], shut: [0.45, 0.2], fold: [0.5, 0.3], roll: 0.55, reach: 0.4, sway: 0.4, face: [0.7, 0.5, 0.5], lv: 0.35 }, end = { pitch: 0.05, up: [[0.1, -0.25], [0.35, -0.5]], back: [0.5, 0.42], shut: [0.92, 0.55], fold: [1.15, 0.7], roll: 0.5, reach: 0.25, sway: 0.5, face: [0.62, -0.3, 0.72], lv: 0 };
    if (a === 'dead') return end; return t < 0.5 ? mixP(F0, mid, sst(0, 1, t * 2)) : mixP(mid, end, sst(0, 1, t * 2 - 1));
  }
  const LV = PO ? PO.lv : 1;
  const Y0 = HERO ? { hands: 2.75, shroud: 3.0, lantern: 2.9, listener: 3.0 }[look] : 2.4, pitch = HERO ? C.pitch : PO ? PO.pitch : 0.1;
  const F = [cos(pitch), sin(pitch), 0], roll = PO ? PO.roll : 0, U = [-sin(pitch) * cos(roll), cos(pitch) * cos(roll), sin(roll)], Z = [sin(pitch) * sin(roll), -cos(pitch) * sin(roll), cos(roll)], LEN = 1.9, pel = [-0.9, Y0 - 0.4 * sin(pitch), 0], at = (t, u = 0, s = 0) => add(add(add(pel, F, t * LEN), U, u), Z, s);
  const put = (part, prims, k, pts, pad, after) => { const c = pts.reduce((a, p) => add(a, p, 1 / pts.length), [0, 0, 0]); groups.push({ part, prims, k, c, R: max(...pts.map((p) => hypot(...sub(p, c)))) + pad, after }); };
  const nails = [], sockets = [], teeth = []; // parts: 0 trunk, 1 white head, 2 arms, 3 white fingers, 4 dark limbs, 6 dark ribs of the wing
  const arch = (t) => 0.2 * sin(PI * clamp(t));

  // ---- the trunk
  const c = C.chest, cC = at(0.72, arch(0.7) - c[1] * 0.45);
  if (look !== 'lantern') put(0, [ell(cC, F, U, Z, c.map((v) => v * 0.9)), ell(add(add(cC, U, -c[1] * 0.4), F, 0.2), F, U, Z, [c[0] * 0.55, c[1] * 0.72, c[2] * 0.36])], 0.16, [cC], max(...c) + 0.25);
  put(0, [cone(at(-0.02), at(0.4, arch(0.4)), 0.13, 0.1), cone(at(0.4, arch(0.4)), at(1, arch(1)), 0.1, 0.17), ...[-1, 1].map((s) => ell(at(0, 0, s * 0.2), F, U, Z, [0.28, 0.2, 0.2]))], 0.14, [at(-0.1), at(1)], 0.45);
  for (let i = 0; i <= 13; i++) { const t = i / 13, q = at(t, arch(t) + (look === 'lantern' ? 0.16 : lerp(0.17, 0.26, sst(0.2, 0.7, t)))); put(look === 'lantern' ? 3 : 0, [cone(add(q, U, -0.08), add(add(q, U, 0.1), F, -0.09), 0.06, 0.028)], 0.05, [q], 0.24); }
  // ribs: bent rods from the spine round to the breastbone, thin skin between them (the lantern: nothing between them)
  const nR = look === 'lantern' ? 8 : 9;
  for (let i = 0; i < nR; i++) for (const s of [-1, 1]) { const t = lerp(0.36, 1.0, i / (nR - 1)), w = sst(-0.3, 0.55, i / (nR - 1)) * (1 - 0.22 * sst(0.6, 1, i / (nR - 1))), P = [];
    for (let k = 0; k <= 9; k++) { const a = lerp(0.12, look === 'lantern' ? 2.55 : 2.35, k / 9), r = 1.02; P.push(add(add(add(at(t, arch(t) - c[1] * 0.45), U, cos(a) * c[1] * w * r + (1 - w) * 0.15), Z, s * sin(a) * c[2] * w * r), F, -0.1 * k / 9 + 0.12 * sin(a))); }
    for (let k = 0; k < 9; k++) put(look === 'lantern' ? 3 : 7, [cone(P[k], P[k + 1], 0.05 - 0.0025 * k, 0.05 - 0.0025 * (k + 1))], 0.03, [P[k], P[k + 1]], 0.09); }
  if (look === 'lantern') for (let i = 0; i < 7; i++) { const t = -0.02 - i * 0.12; put(3, [cone(at(t, -0.03 * i * i * 0.5), at(t - 0.11, -0.03 * (i + 1) ** 2 * 0.5), 0.09 - 0.01 * i, 0.075 - 0.01 * i)], 0.03, [at(t, -0.03 * i * i * 0.5)], 0.3); }

  // ---- a hand: five long fingers between big joints
  const hand = (w, f, uu, k, o = {}) => { const s0 = unit(cross(f, uu)), n = unit(cross(s0, f)), cu = o.curl ?? 0.3, sp = o.spread ?? 0.26, part = o.part ?? 3;
    put(part, [cone(add(w, f, -0.1 * k), add(w, f, 0.16 * k), 0.06 * k, 0.085 * k), cone(add(w, f, 0.16 * k), add(add(w, f, 0.24 * k), s0, 0.1 * k), 0.07 * k, 0.05 * k), cone(add(w, f, 0.16 * k), add(add(w, f, 0.24 * k), s0, -0.1 * k), 0.07 * k, 0.05 * k)], 0.05 * k, [w], 0.42 * k);
    for (let q = 0; q < 5; q++) { const th = q === 4, an = th ? (o.side || 1) * 1.05 : (q - 1.5) * sp, d = unit(add(f.map((v) => v * cos(an)), s0, sin(an))), l = (th ? 0.62 : [0.92, 1.12, 1.1, 0.86][q]) * k * (o.long ?? 1) * (0.92 + 0.16 * h3(q, floor(w[2] * 30), 3)), r = 0.034 * k;
      let p = add(add(w, f, (th ? 0.06 : 0.22) * k), s0, th ? 0 : (q - 1.5) * 0.065 * k), a = -0.25 * cu; const P = [p]; for (const [m, b] of [[0.42, 0.5], [0.32, 1.0], [0.26, 1.1]]) { const dir = add(d.map((v) => v * cos(a)), n, -sin(a)); p = add(p, dir, l * m); P.push(p); a += cu * b; }
      for (let j = 0; j < 3; j++) { const m = mix(P[j], P[j + 1], 0.5), r0 = r * (1.2 - 0.2 * j), r1 = r * (1.0 - 0.2 * j); put(part, [cone(P[j], P[j], r0 * 1.2), cone(P[j], m, r0 * 0.95, r1 * 0.78), cone(m, P[j + 1], r1 * 0.78, j === 2 ? r * 0.35 : r1)], r * 0.6, [P[j], P[j + 1]], r * 2); }
      nails.push([P[2], P[3], r * 0.62, n, k]); } };
  // a limb of two bones
  const limb = (a, b, e, r, part = 4) => { for (const [p, q, r0, r1, bul] of [[a, b, r * 1.15, r * 0.62, 0.9], [b, e, r * 0.62, r * 0.42, 0.72]]) { const m = mix(p, q, 0.35); put(part, [cone(p, m, r0, r * bul), cone(m, q, r * bul, r1), cone(q, q, r1 * 1.3)], r * 0.7, [p, q], r * 1.6); } };

  // ---- the head
  const face = unit({ hands: [0.92, -0.38, 0.1], shroud: [0.86, -0.5, 0.06], lantern: [0.95, -0.28, 0.16], listener: [0.96, -0.22, 0.12] }[look]), hf = HERO ? face : unit(PO ? PO.face : [0.97, -0.15, 0]), h = C.head;
  const neckL = { hands: 0.6, shroud: 0.3, lantern: 0.85, listener: 0.6 }[look], n0 = at(1.0, arch(1) + 0.02), H = add(add(n0, unit(HERO ? add(F, [look === 'shroud' ? 0 : 1.1, 0, 0]) : F), neckL), [0.12, HERO ? 0.12 : 0, 0]), [f, u, s] = frameOf(hf), p = (a, b, q = 0) => add(add(add(H, f, a * h), u, b * h), s, q * h);
  put(0, [cone(n0, p(-0.16, -0.02), 0.2, 0.14), ...[-1, 1].map((q) => cone(add(n0, Z, q * 0.14), p(-0.04, -0.12, q * 0.1), 0.06, 0.05))], 0.08, [n0, H], 0.35);
  const carve = (holes, k) => (d, x, y, z) => { for (const [e, kk] of holes) d = -smin(-d, e(x, y, z), kk ?? k); return d; };
  if (C.skull === 'maw') { // the Brute's skull, longer: a jaw that hangs, skin stretched over the cheeks
    const lo = look === 'lantern' ? 1.28 : 1.1, wide = look === 'hands' ? 1.18 : 1.0, J = [[-0.06, -0.12, 0.16], [0.03, -0.5 * lo, 0.15], [0.26, -0.72 * lo, 0.09], [0.33, -0.75 * lo, 0]], pr = [ell(p(-0.17, 0.05), f, u, s, [0.42 * h * lo, 0.18 * h, 0.165 * h * wide]), cone(p(0.08, -0.01), p(0.42 * lo, -0.085), 0.12 * h, 0.06 * h)];
    for (const q of [-1, 1]) { pr.push(cone(p(0.22, 0.03, q * 0.03), p(0.08, 0.075, q * 0.125 * wide), 0.028 * h, 0.03 * h), cone(p(0.17, -0.04, q * 0.15), p(-0.08, -0.1, q * 0.17), 0.04 * h, 0.05 * h)); const B = J.map((v) => p(v[0], v[1], q * v[2])); for (let i = 0; i < 3; i++) pr.push(cone(B[i], B[i + 1], (0.05 - 0.004 * i) * h, (0.046 - 0.004 * i) * h));
      for (const [x, y, z, X, Y, Q2] of [[0.02, -0.1, 0.16, 0.03, -0.36, 0.155], [0.08, -0.1, 0.155, 0.06, -0.46, 0.15], [0.14, -0.09, 0.145, 0.1, -0.54, 0.135]]) { const m = p((x + X) / 2 - 0.02, (y + Y * lo) / 2, q * 0.125); pr.push(cone(p(x, y, q * z), m, 0.018 * h, 0.006 * h), cone(m, p(X, Y * lo, q * Q2), 0.006 * h, 0.018 * h)); }
      for (let i = 0; i < 9; i++) { const t = i / 8, r1 = h3(i, q + 2, 3), r2 = h3(i, q + 5, 8), e = t * 1.9 + 1.05, a = min(2, e | 0), b = mix(J[a], J[a + 1], min(1, e - a)); teeth.push([p(0.1 + 0.33 * t * lo, -0.1 - 0.03 * t, q * (0.115 - 0.09 * t * t)), unit(add(add(u.map((v) => -v), f, 0.25 * (r2 - 0.3)), s, q * 0.12 * (r1 - 0.4))), (0.06 + 0.21 * r1 * r1 + 0.05 * t) * h, 0.15], [p(b[0], b[1] + 0.02, q * max(b[2], 0.015)), unit(add(add(u, f, 0.12 + 0.3 * r1), s, q * 0.1 * (r2 - 0.5))), (0.06 + 0.2 * r2 * r2) * h, -0.15]); } }
    const holes = [-1, 1].flatMap((q) => [[ell(p(0.17, 0.02, q * 0.105), unit(add(f, s, q * 0.75)), u, unit(add(s, f, -q * 0.75)), [0.13 * h, 0.066 * h, 0.064 * h])], [ell(p(0.405 * lo, -0.045, q * 0.03), unit(add(f, u, 0.9)), unit(add(u, f, -0.9)), s, [0.05 * h, 0.022 * h, 0.009 * h])], [ell(p(-0.02, 0.05, q * 0.215 * wide), f, u, s, [0.11 * h, 0.085 * h, 0.06 * h])]]);
    for (const q of [-1, 1]) sockets.push([p(0.12, 0.02, q * 0.075), 0.045 * h, 0.1 * h]);
    put(1, pr, 0.045 * h, [p(0.05, -0.3)], 1.0 * h, carve(holes, 0.03));
  } else if (C.skull === 'mask') { // a long smooth face at the back of a hood: hollows where eyes would be, nothing where the mouth would be
    const pr = [ell(p(0, 0.06), f, u, s, [0.24 * h, 0.36 * h, 0.23 * h]), ell(p(0.06, -0.24), f, u, s, [0.17 * h, 0.34 * h, 0.14 * h]), cone(p(0.21, 0.02), p(0.24, -0.16), 0.022 * h, 0.034 * h)];
    put(1, pr, 0.09 * h, [p(0, -0.1)], 0.65 * h, carve([-1, 1].flatMap((q) => [[ell(p(0.24, 0.03, q * 0.1), f, u, s, [0.15 * h, 0.085 * h, 0.066 * h]), 0.06 * h], [ell(p(0.2, -0.24, q * 0.17), f, u, s, [0.1 * h, 0.14 * h, 0.06 * h]), 0.06 * h]]), 0.05 * h)); for (const q of [-1, 1]) sockets.push([p(0.14, 0.03, q * 0.1), 0.07 * h, 0.14 * h]);
  } else { // the listener: a broad blunt head, a round hole full of teeth, skin grown over where the eyes were
    const M = p(0.26, -0.24), mf = unit(add(f, u, -0.12)), pr = [ell(p(-0.05, 0.04), f, u, s, [0.5 * h, 0.22 * h, 0.2 * h]), ell(p(0.12, -0.16), f, u, s, [0.2 * h, 0.32 * h, 0.17 * h])];
    for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI, b = (i + 1) / 16 * 2 * PI, R = (v) => add(add(M, u, cos(v) * 0.34 * h), s, sin(v) * 0.15 * h); pr.push(cone(R(a), R(b), 0.024 * h)); }
    for (const q of [-1, 1]) pr.push(cone(p(0.3, 0.13, q * 0.02), p(0.1, 0.24, q * 0.17), 0.035 * h, 0.03 * h));
    for (let i = 0; i < 4; i++) for (const q of [-1, 1]) pr.push(cone(p(0.32 - i * 0.02, 0.12 + i * 0.012, q * 0.02), p(0.25 - i * 0.09, 0.2 + i * 0.05, q * 0.025), 0.014 * h, 0.012 * h));
    put(1, pr, 0.06 * h, [p(0.05, -0.02)], 0.8 * h, carve([[ell(add(M, f, -0.02 * h), mf, u, s, [0.34 * h, 0.31 * h, 0.128 * h]), 0.03 * h], ...[-1, 1].map((q) => [ell(p(0.2, 0.09, q * 0.18), f, u, s, [0.13 * h, 0.05 * h, 0.05 * h]), 0.07 * h])], 0.04)); sockets.push([add(M, f, -0.16 * h), 0.12 * h, 0.26 * h]);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 17 - 3 * r; i++) { const a = (i + 0.5 * r) / (17 - 3 * r) * 2 * PI, e = 1 - 0.13 * r, q = add(add(add(M, f, (0.02 - 0.11 * r) * h), u, cos(a) * 0.31 * e * h), s, sin(a) * 0.132 * e * h); teeth.push([q, unit(add(add(f.map((v) => v * 0.5), u, -cos(a) * 1.6 + 0.3 * (h3(i, r, 2) - 0.5)), s, -sin(a) * 0.7)), (0.05 + 0.13 * h3(i, r, 6) ** 1.5) * h, 0.2]); }
    for (const q of [-1, 1]) hand(p(-0.12, 0.2, q * 0.2), unit(add(add(u, s, q * 0.55), f, -0.12)), unit(add(f.map((v) => -v), s, q * 0.5)), 1.35, { curl: 0.42, spread: 0.15, side: q, long: 0.88 }); // its ears
  }

  // ---- the wings. A point of a wing is (x forward, o out, n up) from the shoulder, and the whole wing bends along o.
  const OW = 8, NB = 200, bend = (up) => { const tab = [[0, 0]]; for (let i = 1; i <= NB; i++) { const q = (i - 0.5) / NB, th = lerp(up[0], up[1], sst(0, 0.92, q)); tab.push([tab[i - 1][0] + cos(th) * OW / NB, tab[i - 1][1] + sin(th) * OW / NB]); } return tab; };
  const wp = HERO ? { hands: 0.42, shroud: 0.46, lantern: 0.42, listener: 0.3 }[look] : 0.05, Fw = [cos(wp), sin(wp), 0], Uw = [-sin(wp), cos(wp), 0], wing = [];
  for (const sd of [-1, 1]) {
    const si = sd > 0 ? 1 : 0, up = HERO ? C.up : PO ? PO.up[si] : [0.1, -0.12], tab = bend(up), bk = PO ? PO.back[si] : 0, sht = PO ? PO.shut[si] : 0, fo = PO ? PO.fold[si] : 0;
    const sh = at(0.86, arch(0.86) - 0.02, sd * c[2] * 0.62), W = ([x, o, n]) => { const k = clamp(o / OW, 0, 0.9999) * NB, i = floor(k), a = mix([...tab[i], 0], [...tab[i + 1], 0], k - i), th = lerp(up[0], up[1], sst(0, 0.92, o / OW)); return add(add(add(sh, Fw, x), Z, sd * (a[0] - n * sin(th))), Uw, a[1] + n * cos(th)); };
    const a = C.arm, el = [-0.35 - 0.1 * h3(sd + 3, 1, 1) - 0.45 * fo, 1.25 - 0.2 * fo, 0.12], wr = [0.62 - 0.12 * fo, 2.25 - 0.95 * fo, 0.05], E = W(el), R = W(wr), r = 0.15 * a;
    put(2, [cone(at(0.8, arch(0.8), sd * 0.2), sh, 0.2 * sqrtA(a), 0.2 * sqrtA(a)), ell(add(sh, U, 0.02), F, U, Z, [0.3, 0.22, 0.3])], 0.2, [sh], 0.75);
    limb(sh, E, R, r, 2); put(2, [cone(mix(sh, E, 0.15), add(cC, Z, sd * c[2] * 0.6), 0.13 * a, 0.2)], 0.1, [sh, cC], 0.4);
    // the fingers of the wing
    const pf = C.bone ? 3 : 6, fing = C.L.map((l, i) => { const an = lerp(C.A[i], 1.45 + 0.09 * i, sht) + bk, P = [wr], seg = [0.34, 0.36, 0.3]; let q = wr, b = an - 0.1; for (let j = 0; j < 3; j++) { q = add(q, [-sin(b), cos(b), (j === 0 ? 0.1 : -0.06)], l * seg[j]); P.push(q); b += 0.11 + 0.05 * i; } return P; });
    const along = (P, t) => { const v = clamp(t, 0, 1) * 3, i = min(2, floor(v)), w = v - i, p0 = P[max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[min(3, i + 2)]; return p1.map((_, k) => { const m1 = (p2[k] - p0[k]) * 0.35, m2 = (p3[k] - p1[k]) * 0.35, w2 = w * w, w3 = w2 * w; return (2 * w3 - 3 * w2 + 1) * p1[k] + (w3 - 2 * w2 + w) * m1 + (3 * w2 - 2 * w3) * p2[k] + (w3 - w2) * m2; }); };
    fing.forEach((P, i) => { const M = 15, r0 = C.fing * (i === 0 ? 1.1 : 1); for (let j = 0; j < M; j++) { const t0 = j / M, t1 = (j + 1) / M, rr = (t) => { const v = t * 3 % 1, jn = min(v, 1 - v); return r0 * lerp(1.1, t > 0.97 ? 0.12 : 0.42, t) * (0.72 + 0.62 * (t < 0.95 ? sst(0.16, 0, jn) : 0) + 0.05 * sin(v * PI)); }; const A = W(along(P, t0)), B = W(along(P, t1)); put(pf, [cone(A, B, rr(t0 + 0.001), rr(t1))], r0 * 0.4, [A, B], r0 * 1.7); } const A = W(along(P, 0.93)), B = W(along(P, 1)); nails.push([A, B, r0 * 0.42, Uw, 1.6]); });
    put(pf === 3 ? 3 : 2, [cone(R, R, C.fing * 1.75), ...fing.map((P) => cone(R, W(along(P, 0.06)), C.fing * 1.5, C.fing * 1.1))], C.fing, [R], 0.5);
    { const th = [0.75, -0.35, 0.18], A = W(add(wr, th, 0.45)), B = W(add(wr, add(th, [0.25, -0.2, -0.3]), 0.85)), k = look === 'listener' ? 1.6 : 1; put(3, [cone(R, A, 0.075 * k, 0.05 * k), cone(A, A, 0.062 * k), cone(A, B, 0.048 * k, 0.02 * k)], 0.04, [R, A, B], 0.15); nails.push([A, B, 0.035 * k, Uw, 1.5 * k]); }
    // ---- the legs, trailing, with hands for feet
    const re = PO ? PO.reach : 0, sw = PO ? PO.sway : 0, legK = mix([-0.72, -0.1, sd * 0.42 + sw * 0.5], [0.55, -0.5, sd * 0.95], re), legA = mix([-0.85, -0.15, sd * 0.02 + sw], [1.25, -0.75, sd * -0.12], re), footD = unit(mix([-1, -0.1, sd * 0.15], [0.8, -0.75, sd * -0.35], re));
    const hip = at(0, -0.02, sd * 0.22), low = HERO ? { hands: 1.1, shroud: 0.8, lantern: 0.95, listener: 1.25 }[look] : 0, kn = HERO ? add(hip, look === 'listener' ? [0.7, -0.12, sd * 0.72] : [0.2 - 0.3 * (sd > 0), -0.82 * low, sd * 0.24]) : add(hip, legK), an = HERO ? add(kn, look === 'listener' ? [-0.45, -0.85, sd * -0.36] : [-0.42, -0.85 * low, sd * 0.06]) : add(kn, legA);
    limb(hip, kn, an, look === 'listener' ? 0.12 : 0.1); hand(an, unit(HERO ? (look === 'listener' ? [0.25, -1, sd * 0.25] : [-0.25, -1, sd * 0.1]) : footD), unit(HERO ? [1, -0.3, 0] : [0, 1, 0]), look === 'listener' ? 1.05 : 0.72, { curl: look === 'listener' ? 0.62 : 0.4, side: sd, spread: look === 'listener' ? 0.42 : 0.28 });
    wing.push({ sd, sh, W, el, wr, E, R, fing, along, hip, kn, an });
  }
  function sqrtA(a) { return Math.sqrt(a); }

  // ---- what hangs out from under the shroud: arms, too many, all of them feeling downward
  if (look === 'shroud') for (let i = 0; i < 9; i++) { const sd = i % 2 ? 1 : -1, r1 = h3(i, 4, 4), r2 = h3(i, 6, 2), r3 = h3(i, 1, 9), a = at(0.88 - 0.1 * i, -0.45, sd * (0.18 + 0.3 * r1)); const dn = HERO ? 1 : 0.35, spr = HERO ? 0.42 + 0.7 * r1 : 1.1 + 1.0 * r1, b = add(a, [0.25 - 0.09 * i + 0.3 * r2, -0.62 * dn - 0.3 * r1 * dn, sd * spr]), e = add(b, [0.45 - 0.16 * i, (-0.62 - 0.5 * r3) * dn, sd * (HERO ? -0.12 + 0.5 * r2 : 0.7)]), d = unit(HERO ? [0.35 - 0.06 * i, -1, sd * 0.15] : [0.5 - 0.15 * i, -0.2, sd * 0.8]); limb(a, b, e, 0.075, 5); hand(e, d, unit([1, 0.3, 0.1]), 0.62 + 0.15 * r2, { curl: 0.16 + 0.3 * r1, side: sd, spread: 0.3, long: 1.15 }); }

  // ---- the skin over the bones, and its color
  const sdf = (x, y, z) => { const d = field(x, y, z); if (d > 0.1) return d; const pt = partIs(); return pt === 2 || pt === 4 || pt === 0 ? d + 0.012 * (vn(x * 9, y * 9, z * 9) - 0.5) * (d < 0.1 ? 1 : 0) + 0.008 * sin((x * 0.4 + y + abs(z)) * 46) * sst(0.45, 0.7, vn(x * 3, y * 3, z * 3)) : d; };
  const pale = lin('#d2cbc6'), dark = lin('#0b0a0e'), deepC = lin('#020203'), crev = lin('#3a2c34'), c3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const paint = (x, y, z, pt, occ) => { const n = 0.5 * (vn(x * 6, y * 6, z * 6) - 0.5) + 0.3 * (vn(x * 17, y * 17, z * 17) - 0.5), P = [x, y, z]; let q = pt === 1 || pt === 3 ? 1 : 0; const w = wing[z > 0 ? 1 : 0];
    if (pt === 1) { q = sst(look === 'shroud' ? -0.12 : -0.42, look === 'shroud' ? 0.02 : -0.16, dot(sub(P, H), f) / h + n * 0.35); for (const [a, r0, r1] of sockets) occ *= sst(r0, r1, hypot(...sub(P, a))); }
    if (pt === 2 && C.bone) q = sst(0.75, 0.1, hypot(...sub(P, w.R)) + n * 0.7); if (pt === 4) q = sst(0.55, 0.05, hypot(...sub(P, w.an)) + n * 0.5); if (pt === 5) q = sst(2.75, 1.5, y - (HERO ? 0 : 0.6) + n) * 0.95;
    if (pt === 3 && C.bone) { const o = hypot(...sub(P, w.R)); q = lerp(1, 0.8, sst(2.5, 5, o)); }
    return c3(c3(deepC, crev, q), c3(dark, pale, q), sst(0.12, 0.85, occ)); };
  const hx = HERO ? 0.024 : 0.03, lo = [AN ? -6 : -4.4, HERO ? 0.02 : AN ? -2.6 : 0.6, -6.9], hi = [4.4, HERO ? 6.6 : AN ? 7.4 : 4.0, 6.9];
  const body = new THREE.Mesh(meshed(0, () => polygonize(sdf, lo, hi, hx * det, paint)), skinMat({ rough: 0.55, wet: 0.18, sheen: 0.45, sheenColor: '#3e3a5c', bump: 0.008, env: 0.2, own: 0.24 })); body.castShadow = body.receiveShadow = true; G.add(body); keepMeshes();
  const nm = K.keratin('#b9ad9c', 0.35), tm = K.keratin('#c4b89e', 0.3); for (const [a, b, r, n, k] of nails) { const d = unit(sub(b, a)); K.claw(G, add(b, d, -0.05), d, n, 0.17 * k, r * 0.9, r * 0.6, nm, 0.35); } for (const [q, d, l, cv] of teeth) K.claw(G, q, d, f, l, 0.015 * h, 0.012 * h, tm, cv);

  // ---- the membrane: sheets between the fingers, sagging, torn, veined
  const inner = look === 'lantern', mem = skinMat({ rough: 0.5, wet: 0.35, sheen: 0.5, sheenColor: '#4a4270', bump: 0.012, crease: 1.1, pore: 0.4, env: 0.25, own: 0.3 }); mem.side = THREE.DoubleSide;
  { const was = mem.onBeforeCompile; mem.onBeforeCompile = (S) => { was(S); S.vertexShader = S.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tear; varying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=tear;'); S.fragmentShader = S.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;').replace('#include <color_fragment>', '#include <color_fragment>\n if(vT.x>0.) discard;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(.34,.13,.72)*vT.y;'); }; }
  const glowM = K.glowMat('#a878ff', 0.8, night ? '#8a50ff' : '#22143e'), veinM = inner ? K.glowMat(LV === 1 ? '#7a44e0' : '#' + new THREE.Color('#7a44e0').lerp(new THREE.Color('#1a1420'), 1 - LV).getHexString(), (night ? 0.42 : 0.4) * LV, LV < 0.02 ? '#000000' : night ? '#3c1c80' : '#140b28') : null;
  const sheet = (fn, o) => { // fn(u, t) -> world point and the way it billows; u from bone to bone, t from the wrist to the edge
    const nu = 90, nt = 170, V = [], Cc = [], Te = [], I = [], sd = o.seed, ty = 1.0; 
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= nu; i++) { const a = i / nu, t = j / nt, sc2 = (o.scal ?? C.scal) * (4 * a * (1 - a)) ** 0.8, tt = t * (1 - sc2 * t), [P, N] = fn(a, tt), be = (o.bill ?? 0.2) * sin(PI * a) * sin(PI * min(1, tt * 0.9 + 0.05)) ** 0.7, fold = 0.018 * sin(a * 34 + 5 * vn(tt * 3, sd, a * 2)) * sst(0.05, 0.35, tt) * sin(PI * a), q = add(P, N, be + fold);
      V.push(...q); const e = vn(a * 5 + sd * 9, tt * 3.2, sd), e2 = vn(a * 17 + sd * 3, tt * 7, sd + 4), e3 = vn(a * 46, tt * 14, sd * 2);
      const edge = t - (1 - C.tear * (0.04 + 0.52 * max(0, e - 0.42) + 0.26 * max(0, e2 - 0.45) + 0.07 * e3) * (o.rag ?? 1) * (0.35 + 0.65 * sin(PI * a))), hol = (0.36 + 0.32 * (1 - C.tear)) < 9 ? max(vn(a * 6 + sd * 5, tt * 8, 7) * 0.72 + e3 * 0.12 + 0.09 * tt * C.tear - (0.735 - 0.045 * C.tear), -1) * 1.4 : -1, inn = min(1, 9 * a, 9 * (1 - a), 8 * (tt - 0.1));
      Te.push(max(edge, inn > 0.9 && !o.whole ? hol : -1), o.lit ? o.lit(q, a, tt) : 0);
      const v = abs(vn(a * 9 + 3 * tt, tt * 5, sd + 11) - 0.5) * 2, v2 = abs(vn(a * 24, tt * 13, sd + 2) - 0.5) * 2, thin = 1 - 0.7 * sst(0.0, 0.14, min(a, 1 - a)), w = 0.75 + 0.5 * e2, vein = 1 + 1.7 * sst(0.11, 0, v) + 0.7 * sst(0.12, 0, v2) + 1.1 * thin * 0.4; Cc.push(0.0105 * w * vein * 1.25, 0.0072 * w * vein, 0.0125 * w * vein * 1.1); }
    const id = (i, j) => j * (nu + 1) + i; for (let j = 0; j < nt; j++) for (let i = 0; i < nu; i++) { const q = [id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)]; if (q.every((k) => Te[k * 2] > 0)) continue; I.push(q[0], q[1], q[2], q[1], q[3], q[2]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setAttribute('tear', new THREE.Float32BufferAttribute(Te, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mem); m.castShadow = m.receiveShadow = true; m.userData.pad = true; G.add(m);
    if (inner && o.veins !== 0) for (let k = 0; k < (o.veins ?? 4); k++) { const a0 = (k + 0.7) / ((o.veins ?? 4) + 0.4), run = (a1, t0, t1, w0, sdk) => { const pts = []; let a = a1; for (let j = 0; j <= 26; j++) { const t = lerp(t0, t1, j / 26); a = clamp(a1 + 0.16 * (vn(t * 2.4, sdk, 3) - 0.5) * sst(0, 0.3, j / 26), 0.05, 0.95); const jx = min(nt, round(t * nt)), ix = round(a * nu), kx = id(ix, jx); if (Te[kx * 2] > -0.02) break; pts.push([V[kx * 3], V[kx * 3 + 1] + (HERO ? -0.012 : 0.014), V[kx * 3 + 2]]); } if (pts.length > 4) K.tube(G, pts, (t) => w0 * (1 - 0.75 * t), veinM, { n: 70, radial: 5 }); }; run(a0, 0.06, 0.92, 0.015, sd * 10 + k); run(a0 + 0.07, 0.3, 0.78, 0.008, sd * 10 + k + 40); } };
  const round = Math.round, heart = add(cC, U, 0.05), lit = inner ? (q) => 0.11 * Math.exp(-((hypot(...sub(q, heart)) / 2.3) ** 1.3)) * (night ? 1 : 0.55) * LV : null;
  for (const w of wing) { const { W, fing, along, sh, E, R, hip, kn, an, sd } = w, n = Uw, S = sd > 0 ? 1 : 5;
    for (let i = 0; i < 3; i++) sheet((a, t) => { const q = mix(along(fing[i], t), along(fing[i + 1], t), a); return [W(q), n]; }, { seed: S + i, bill: 0.24, lit, veins: 3 });
    const armP = (a) => (a < 0.5 ? mix(R, E, a * 2) : mix(E, sh, a * 2 - 1)), side = (t) => (t < 0.55 ? mix(at(0.86, -0.05, sd * c[2] * 0.75), at(0.05, -0.05, sd * 0.26), t / 0.55) : mix(at(0.05, -0.05, sd * 0.26), HERO ? kn : an, (t - 0.55) / 0.45));
    sheet((a, t) => { const A = W(along(fing[3], t)), B = side(t), top = armP(a), base = mix(R, side(0), a); return [add(mix(A, B, a), sub(top, base), (1 - t) ** 1.5), n]; }, { seed: S + 3, bill: 0.16, lit, scal: C.scal * 0.9, veins: 5 });
    const nk = add(n0, Z, sd * 0.1); sheet((a, t) => [mix(armP(a), mix(R, nk, a), t * 0.62 * sin(PI * a) ** 0.6), n], { seed: S + 4, bill: 0.03, lit, scal: 0, rag: 0.15, veins: 0 });
    if (look === 'shroud') { // rags: the cloak goes on in long strips, off the edge and straight down
      for (let i = 0; i < 26; i++) { const pan = i % 4, a = h3(i, S, 1) * 0.86 + 0.07, t0 = 0.74 + 0.1 * h3(i, S, 2), ln = (HERO ? 1.0 : 0.8) + 1.5 * h3(i, S, 3) ** 1.5, wd = 0.09 + 0.16 * h3(i, S, 4); const base = (q) => { q = clamp(q, 0, 1); const t = t0 * (1 - C.scal * 4 * q * (1 - q)); return pan < 3 ? W(mix(along(fing[pan], t), along(fing[pan + 1], t), q)) : mix(W(along(fing[3], t)), side(t), q); };
        sheet((q, t) => { const b = base(a + (q - 0.5) * wd * (1 - 0.65 * t)), sw = 0.3 * sin(t * 3 + i) * t; return [add(b, HERO ? [-0.45 * t * ln * 0.6 + sw * 0.4, -ln * t, sw * 0.5] : [-ln * t, -0.35 * t, sd * 0.25 * t * ln + sw * 0.5]), [0.3, 0.2, sd * 0.3]]; }, { seed: i + S * 3, bill: 0.05, scal: 0, rag: 1.1, veins: 0 }); } } }
  if (look === 'shroud') { // the hood: from the shoulders up over the head, its front edge hanging past the face
    const seg2 = (a, t) => { const an = lerp(-2.25, 2.25, a), rim = p((HERO ? 0.36 : -0.02) - 0.12 * abs(sin(an * 0.5)), 0.03 + 0.06 * cos(an)), ring = (ce, r, ry) => add(add(ce, u, cos(an) * ry), s, sin(an) * r), A = ring(rim, 0.4 * h, 0.54 * h), B = ring(p(-0.12, 0.04), 0.42 * h, 0.52 * h), D = add(add(add(n0, F, -0.35), U, cos(an) * 0.42 - 0.02), Z, sin(an) * 0.78); return t < 0.45 ? mix(A, B, sst(0, 1, t / 0.45)) : mix(B, D, sst(0, 1, (t - 0.45) / 0.55)); };
    sheet((a, t) => [seg2(a, 1 - t), u], { seed: 77, bill: 0, scal: 0, rag: 0.25, veins: 0, whole: 1 }); }

  // ---- Crystal and light
  const spine = []; for (let k = 0; k <= 20; k++) spine.push(at(k / 20, arch(k / 20) + 0.235, 0.07 * (k % 2 ? 1 : -1))); if (!inner) K.tube(G, spine, (t) => 0.02 * (1 - 0.4 * t), glowM, { n: 60, radial: 6 });
  if (!inner) for (const w of wing) { for (let j = 0; j < 3; j++) { const pts = [], c0 = at(0.75 - 0.12 * j, arch(0.7) + 0.16, w.sd * 0.12), r = 0.15 * C.arm; for (let k = 0; k <= 12; k++) { const t = k / 12, b = t < 0.25 ? mix(c0, w.sh, t * 4) : t < 0.62 ? mix(w.sh, w.E, (t - 0.25) / 0.37) : mix(w.E, w.R, (t - 0.62) / 0.38); pts.push(add(add(b, Uw, (t < 0.2 ? 0.05 : r * lerp(1.1, 0.72, t))), Fw, (j - 1) * 0.06 + 0.03 * sin(k * 2 + j))); } K.tube(G, pts, (t) => 0.013 * (1 - 0.5 * t), glowM, { n: 70, radial: 6 }); } }
  if (inner) { // the heart: a knot of Crystal in the cage
    for (let i = 0; i < 17; i++) { const a = i * 2.399, y = 1 - 2 * (i + 0.5) / 17, r = Math.sqrt(1 - y * y), d = unit(add(add(F.map((v) => v * cos(a) * r), U, y), Z, sin(a) * r)); K.shard(G, add(heart, d, 0.04), d, 0.22 + 0.2 * h3(i, 2, 2), 0.075 + 0.03 * h3(i, 3, 2), { ...K.XTAL, k: 0.3 * LV, dayCore: 0.2 * LV }, 0.2); }
    const l = new THREE.PointLight('#9a5cff', (night || HERO ? 4.5 : 2) * LV, 7, 1.5); l.position.set(...heart); sc.add(l); }

  if (QS.get('hero') === '3') { // for a medal (tools/medals/): from the front, lit from the picture's upper left, on nothing; cam= and at= in world units
    const n = (k, d) => (QS.get(k) || d).split(',').map(Number), cam = new THREE.PerspectiveCamera(30, 1, 0.5, 80), lamp = (hex, k, q) => { const l = new THREE.DirectionalLight(hex, k); l.position.set(...q); sc.add(l, l.target); };
    cam.position.set(...n('cam', '20,3.4,0')); cam.lookAt(...n('at', '0,3.2,0')); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam); lamp('#ffffff', 3.6, [6, 9, 7]); lamp('#ffffff', 1.2, [6, 0, -8]); return;
  }
  // ---- for its size: a Warbot (in the listener's feet: the last anyone saw of it)
  if (HERO || QS.get('scale')) { const mod = await import('./rob_warbot.js'), hg = new THREE.Group(), grab = look === 'listener' && HERO, wl = wing[0], bot = L.group(0, 0, 0, 0, hg); mod.default({ ...L, useCamera() {}, getScene: () => new THREE.Scene(), getRoot: () => bot, group: (x = 0, y = 0, z = 0, ry = 0, q) => L.group(x, y, z, ry, q || bot) });
    const bx = new THREE.Box3().setFromObject(bot), sz = bx.getSize(new THREE.Vector3()), k = (grab ? 1.45 : 1.15) / max(sz.x, sz.z); bot.scale.setScalar(k); if (grab) { const m = mix(wing[0].an, wing[1].an, 0.5); hg.position.set(m[0] + 0.15, m[1] - 0.86, 0); hg.rotation.set(0.5, 0.5, -0.42); } else { hg.position.set(1.55, 0.01, HERO ? 2.5 : 0); hg.rotation.y = 2.5; } G.add(hg); hg.traverse((o) => { o.userData.pad = true; }); }
  if (!HERO) { K.camera(+(QS.get('w') || 13.6)); return; }
  // ---- the picture's stage: fog behind it, cold light from behind, a wet stone floor
  const cam = new THREE.PerspectiveCamera(36, 1, 0.5, 80); cam.position.set(15.7, 1.6, 4.95); cam.lookAt(-0.1, { hands: 3.3, shroud: 2.75, lantern: 3.6, listener: 3.3 }[look], { hands: 0.3, shroud: -0.1, lantern: 0.35, listener: 0.3 }[look]); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  const light = (hex, k, q, sh) => { const l = new THREE.DirectionalLight(hex, k); l.position.set(...q); sc.add(l, l.target); if (sh) { l.castShadow = true; l.shadow.mapSize.set(4096, 4096); const m = l.shadow.camera; m.left = m.bottom = -8; m.right = m.top = 8; m.near = 0.5; m.far = 40; l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; l.shadow.radius = 4; } };
  light('#a9bdf0', 3.4, [-5, 10, -7.5], true); light('#7f93d8', 1.8, [-6, 3, 7]); light('#d8cfe8', 1.3, [8, 4.5, 3]); sc.add(new THREE.HemisphereLight('#26304a', '#1a1024', 0.8));
  { const g = new THREE.PlaneGeometry(22, 22, 380, 380); g.rotateX(-PI / 2); const q = g.attributes.position, col = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), [e, id] = T.cells(x * 0.9, 0.5, z * 0.9); q.setY(i, min(0, -0.03 + 0.05 * (vn(x * 2, 1, z * 2) - 0.6) + 0.022 * (vn(x * 9, 4, z * 9) - 0.7) - 0.035 * (1 - sst(0, 0.12, e)) + 0.02 * (id - 1))); const k = (1 - sst(2.5, 8.5, hypot(x, z))) * lerp(0.05, 0.13, vn(x * 3, 9, z * 3)) * sst(-0.02, 0.14, e + 0.05); col.set([k * 1.02, k * 0.96, k * 1.06], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = skinMat({ rough: 0.95, bump: 0.012, crease: 1, pore: 0.6, env: 0 }); m.specularIntensity = 0; m.clearcoat = 0; const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.pad = true; L.getRoot().add(o); }
  { const tex = L.canvasTex(1024, (g2) => { const n = 1024, img = g2.createImageData(n, n), D = img.data; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = (x - 512) / 512, Y = (y - 512) / 512, k = Math.exp(-((X / 0.62) ** 2 + ((Y + 0.05) / 0.5) ** 2) * 1.5) * (0.62 + 0.5 * vn(X * 3 + 9, Y * 5, 2) + 0.25 * vn(X * 9, Y * 14, 5)), o = (y * n + x) * 4, j = h3(x, y, 1) * 1.5; D[o] = 5 + 74 * k + j; D[o + 1] = 5 + 78 * k + j; D[o + 2] = 9 + 116 * k + j; D[o + 3] = 255; } g2.putImageData(img, 0, 0); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ map: tex, depthWrite: false })); const d = unit([-14.7, 1.8, -4.7]); m.position.set(15.7 + d[0] * 28, 1.6 + d[1] * 28, 4.95 + d[2] * 28); m.lookAt(cam.position); m.renderOrder = -9; m.castShadow = m.receiveShadow = false; m.userData.pad = true; m.userData.decal = true; L.getRoot().add(m); }
}

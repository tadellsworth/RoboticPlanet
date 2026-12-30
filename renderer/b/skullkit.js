// A human skull, sculpted as a distance field from a real one's measurements (in cm: 14 wide, 21 high with its jaw, 18 long) and meshed.
// x to its left, y up, z the way it faces. skull(THREE, { jaw: how far it hangs open, h: the mesh's step }) → a geometry with its own shade in `color`.
const mix = (a, b, t) => a + (b - a) * t, cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const U = (a, b, k) => { const h = cl(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h); };          // melted together
const D = (a, b, k) => { const h = cl(0.5 - 0.5 * (a + b) / k); return mix(a, -b, h) + k * h * (1 - h); };         // b hollowed out of a
const E = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = Math.sqrt(a * a + b * b + d * d), p = a / r[0], q = b / r[1], s = d / r[2], k1 = Math.sqrt(p * p + q * q + s * s); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
const C = (x, y, z, a, b, r0, r1 = r0) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = cl((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(r0, r1, t); };
const chain = (x, y, z, P, r, k) => { let d = 1e9; for (let i = 0; i + 1 < P.length; i++) { const e = C(x, y, z, P[i], P[i + 1], r[i], r[i + 1]); d = i ? U(d, e, k) : e; } return d; };
// the teeth: along the arch from the middle back, [width, height]
const TOOTH = [[0.88, 1.08], [0.68, 0.98], [0.78, 1.12], [0.70, 0.88], [0.68, 0.84], [1.0, 0.78], [0.98, 0.72]], LOW = [[0.54, 0.92], [0.6, 0.94], [0.7, 1.08], [0.70, 0.9], [0.72, 0.86], [1.08, 0.78], [1.04, 0.72]];
const arch = (T, a, b, z0) => { const out = []; let th = 0, s = 0; const step = 0.002, P = (t) => [a * Math.sin(t), z0 + b * Math.cos(t)]; for (const [w, h] of T) { while (s < w / 2) { const p = P(th), q = P(th + step); s += Math.hypot(q[0] - p[0], q[1] - p[1]); th += step; } const p = P(th), q = P(th + step), L = Math.hypot(q[0] - p[0], q[1] - p[1]); out.push({ x: p[0], z: p[1], tx: (q[0] - p[0]) / L, tz: (q[1] - p[1]) / L, w, h }); s = -w / 2 + 0.0; } return out; };
const UP = arch(TOOTH, 2.95, 3.35, 3.35), DN = arch(LOW, 2.72, 3.12, 3.32);
function tooth(x, y, z, t, y0, dir, i) { // y0: the gum line, the crown away from it
  const dx = x - t.x, dz = z - t.z; if (dx * dx + dz * dz > 2.6 || Math.abs(y - y0) > 2.6) return 9; const u = dx * t.tx + dz * t.tz, v = -(dx * t.tz - dz * t.tx) * -1, q = (y - y0) * dir / t.h, m = cl(q);
  const w = t.w * 0.5 * (0.80 + 0.2 * Math.min(1, m * 1.8)) - 0.012, dp = (i < 2 ? mix(0.36, 0.13, m) : i === 2 ? mix(0.42, 0.2, m) : 0.46), hh = t.h * 0.5, r = i < 2 ? 0.13 : 0.2, tip = i === 2 ? Math.abs(u) * 0.55 : i > 2 ? 0.1 * Math.cos(u * 7) : 0;
  const a = Math.abs(u) - w + r, b = Math.abs(v + (i < 2 ? 0.08 * m : 0)) - dp + r, c = Math.abs((y - y0) * dir - hh + 0.25 + tip * 0.5) - hh - 0.25 + tip * 0.5 + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(0, Math.max(a, b, c)) - r;
}
function sdf(x, y, z, jaw) {
  x = Math.abs(x);
  let d = 1e9;
  if (y > -9 ) {
    d = U(E(x, y, z, [0, 3.3, -2.9], [6.6, 6.6, 8.6]), E(x, y, z, [0, 3.7, 1.0], [5.5, 5.5, 5.5]), 1.6);                 // the braincase and the forehead
    d = D(d, E(x, y, z, [7.35, 0.4, 3.9], [2.05, 3.6, 2.8]), 1.3);                                                        // the temples
    d = U(d, chain(x, y, z, [[0.5, 1.05, 6.05], [1.9, 1.95, 6.15], [3.5, 2.0, 5.75], [4.9, 1.2, 4.75], [5.15, -0.3, 4.15]], [0.62, 0.58, 0.5, 0.52, 0.48], 0.4), 0.75); // the brow, round to the outer rim
    d = U(d, E(x, y, z, [0, 1.35, 6.0], [1.3, 0.8, 0.75]), 0.8);
    d = U(d, chain(x, y, z, [[5.15, -0.3, 4.15], [5.1, -1.9, 4.3], [3.7, -2.45, 5.2], [2.1, -2.05, 5.85], [1.35, -0.9, 6.0], [0.95, 0.6, 5.95]], [0.48, 0.62, 0.52, 0.45, 0.42, 0.5], 0.4), 0.4); // the lower rim, up beside the nose
    d = U(d, E(x, y, z, [4.6, -2.7, 4.2], [1.45, 1.35, 1.35]), 0.7);                                                   // the cheekbone
    d = U(d, chain(x, y, z, [[5.2, -2.6, 3.7], [6.35, -2.5, 2.0], [6.75, -2.3, 0.0], [6.4, -1.9, -1.8]], [0.62, 0.42, 0.4, 0.5], 0.5), 0.5);
    d = U(d, chain(x, y, z, [[4.6, -3.2, 4.2], [3.0, -4.3, 4.6]], [1.05, 1.1], 0.5), 0.9);                                // its strut down to the jaw
    let m = U(E(x, y, z, [0, -3.7, 3.2], [2.7, 2.9, 3.0]), E(x, y, z, [0, -5.1, 3.45], [3.02, 1.25, 3.1]), 0.9);          // the upper jaw
    m = U(m, C(x, y, z, [1.65, -2.2, 5.6], [1.9, -5.2, 5.75], 0.45, 0.5), 0.8); d = U(d, m, 0.7);
    d = D(d, E(x, y, z, [3.1, -3.7, 6.3], [0.85, 0.9, 0.7]), 0.8);                                                     // the hollow under the cheekbone
    d = U(d, chain(x, y, z, [[0, 0.75, 6.1], [0, -0.35, 6.75], [0.12, -1.45, 7.35]], [0.52, 0.42, 0.34], 0.3), 0.45);      // the bridge of the nose
    d = U(d, C(x, y, z, [0.3, 0.2, 6.15], [0.85, -1.5, 6.5], 0.36, 0.3), 0.4);
    { // the sockets: squared rounds, their outer corners lower, narrowing toward the back
      const t = cl((6.6 - z) / 7.5), s = 1 - 0.45 * t * t, X = x - 3.22 + 0.7 * t, Y = y + 0.18 + 0.1 * t, a = X * 0.985 - Y * -0.17, b = Y * 0.985 + X * 0.17, q = Math.pow(Math.pow(Math.abs(a) / (1.92 * s), 2.7) + Math.pow(Math.abs(b) / (1.68 * s), 2.7), 1 / 2.7); d = D(d, Math.max((q - 1) * 1.65 * s, -3.5 - z), 0.3); }
    { // the nose: a pear, a thin wall down its middle
      const X = x, Y = y, a = Math.hypot(X - 0.56, Y + 3.45) - 0.66, bx = 0.1 - 0.42, by = -1.55 + 3.2, px = X - 0.42, py = Y + 3.2, t = cl((px * bx + py * by) / (bx * bx + by * by)), b = Math.hypot(px - bx * t, py - by * t) - mix(0.62, 0.3, t); d = D(d, Math.max(U(a, b, 0.35), 2.2 - z), 0.16);
      d = Math.min(d, Math.max(x - 0.07 - 0.05 * Math.sin(y * 3), Math.abs(y + 2.9) - 1.45, Math.abs(z - 4.2) - 1.15)); d = U(d, C(x, y, z, [0, -4.15, 5.7], [0, -4.0, 6.75], 0.32, 0.1), 0.25); }
    for (let i = 0; i < 7; i++) { const t = UP[i]; d = Math.min(d, tooth(x, y, z, t, -5.75, -1, i)); d = U(d, C(x, y, z, [t.x * 0.985, -5.7, t.z - 0.08], [t.x * 0.95, i === 2 ? -3.6 : -4.5, t.z - 0.42], t.w * 0.36, 0.12), 0.3); }
    d = U(d, C(x, y, z, [5.7, -3.0, -3.2], [5.2, -5.0, -2.8], 1.15, 0.55), 0.8);                                          // behind the ear
    d = Math.max(d, -5.6 - y > 0 && z < 0 ? 1 : -9);
    d += 0.045 * Math.exp(-Math.pow((z - 0.9 + 0.22 * Math.sin(x * 7) + 0.12 * Math.sin(x * 17)) / 0.07, 2)) * (y > 4 ? 1 : 0);
  }
  if (y < 0) { // the lower jaw, on its hinge
    const a = jaw * 0.35, hy = -2.4, hz = -0.9, ca = Math.cos(a), sa = Math.sin(a), Y0 = y - 0.3 - hy, Z0 = z - hz, Y = hy + Y0 * ca + Z0 * sa, Z = hz - Y0 * sa + Z0 * ca;
    let j = chain(x, Y, Z, [[0, -9.75, 5.35], [1.6, -9.75, 5.0], [3.5, -9.15, 2.9], [4.65, -8.3, 0.4], [4.95, -7.3, -0.7]], [0.82, 0.8, 0.82, 0.82, 0.8], 0.6);
    j = U(j, E(x, Y, Z, [0, -8.5, 3.25], [2.85, 0.95, 3.05]), 0.9); j = D(j, E(x, Y, Z, [0, -9, 0.9], [2.55, 3, 3.5]), 0.5);
    j = U(j, E(x, Y, Z, [0, -10.0, 5.75], [1.1, 0.8, 0.62]), 0.7); j = U(j, E(x, Y, Z, [1.2, -10.15, 5.35], [0.7, 0.45, 0.5]), 0.7); // the chin
    { const t = cl((Y + 7.6) / 4.6), cx = mix(4.95, 5.35, t), cz = mix(-0.35, -0.75, t), hz2 = mix(1.7, 1.55, t), a1 = Math.abs(x - cx) - 0.12, b1 = Math.abs(Z - cz) - hz2 + 0.4, c1 = Math.abs(Y + 5.3) - 2.5; let r = Math.hypot(Math.max(a1, 0), Math.max(b1, 0), Math.max(c1, 0)) + Math.min(0, Math.max(a1, b1, c1)) - 0.4; r = D(r, E(x, Y, Z, [5.3, -2.6, -0.3], [1, 1.0, 0.75]), 0.4); j = U(j, r, 0.7); }
    for (let i = 0; i < 7; i++) { const t = DN[i]; j = Math.min(j, tooth(x, Y, Z, t, -8.0, 1, i)); j = U(j, C(x, Y, Z, [t.x * 0.985, -8.1, t.z - 0.06], [t.x * 0.97, -9.0, t.z - 0.3], t.w * 0.34, 0.12), 0.28); }
    d = Math.min(d, j);
  }
  return d;
}
const bump = (x, y, z) => 0.006 * (Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 2.7 - z * 1.1) + 0.6 * Math.sin(x * 5.3 + z * 4.1) * Math.sin(y * 6.1 + x * 2));
export { mix, cl, U, D, E, C, chain };
const holes = (x, y, z) => { // (inside the sockets, the nose and the mouth: black)
  const X = Math.abs(x) - 3.15, Y = y + 0.15, in1 = cl((1.0 - Math.hypot(X / (X > 0 ? 1.95 : 2.35), Y / 2.0)) * 7) * cl((5.75 - z) / 0.9), in2 = cl((1 - Math.hypot(x / 1.35, (y + 2.9) / 1.75)) * 6) * cl((5.7 - z) / 1.0), in3 = y < -5 && z < 5 ? cl((2.0 - Math.abs(x)) * 2) * cl((5 - z) / 1.5) : 0, k = 1 - 0.985 * Math.max(in1, in2, in3);
  return [k, k, k];
};
export const skull = (THREE, { jaw = 0, h = 0.13 } = {}) => half(THREE, (x, y, z) => sdf(x, y, z, jaw), { h, x1: 8, y0: -12.6, y1: 10.6, z0: -12, z1: 8.2, bump, paint: holes });
/** A shape the same on both sides, from its distance field f: surface nets on one half, mirrored. paint(x, y, z) → its color there. */
export function half(THREE, f, { h, x1, y0, y1, z0, z1, bump, paint }) {
  const x0 = -2 * h, nx = Math.ceil(x1 / h) + 3, ny = Math.ceil((y1 - y0) / h), nz = Math.ceil((z1 - z0) / h), V = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k += 1) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { V[id(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h); const v = V[id(i, j, k)]; for (let q = Math.floor((Math.abs(v) - 3 * h) * 0.55 / h); q > 1 && i + 1 < nx; q--) V[id(++i, j, k)] = v; }
  const at = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], O = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, c >> 1 & 1, c >> 2]), ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const v = O.map(([a, b, c]) => V[id(i + a, j + b, k + c)]); let m = 0; for (const q of v) if (q < 0) m++; if (!m || m === 8) continue; let sx = 0, sy = 0, sz = 0, n = 0; for (const [a, b] of ED) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); sx += mix(O[a][0], O[b][0], t); sy += mix(O[a][1], O[b][1], t); sz += mix(O[a][2], O[b][2], t); n++; } at[id(i, j, k)] = P.length / 3; P.push(Math.max(0, x0 + (i + sx / n) * h), y0 + (j + sy / n) * h, z0 + (k + sz / n) * h); }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = V[id(i, j, k)] < 0; for (const [e, a, b] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) { if (V[id(i + e[0], j + e[1], k + e[2])] < 0 === s) continue; const q = [at[id(i, j, k)], at[id(i - a[0], j - a[1], k - a[2])], at[id(i - a[0] - b[0], j - a[1] - b[1], k - a[2] - b[2])], at[id(i - b[0], j - b[1], k - b[2])]]; if (q.some((n) => n < 0)) continue; if (s) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const n = P.length / 3, N = [], Cc = [], e = 0.045;
  for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], g = (a, b, c) => f(a, b, c) + bump(a, b, c); let a = g(x + e, y, z) - g(x - e, y, z), b = g(x, y + e, z) - g(x, y - e, z), c = g(x, y, z + e) - g(x, y, z - e); const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; N.push(a, b, c); let ao = 0; for (let s = 1; s <= 6; s++) { const r = 0.3 * s * s * 0.5; ao += Math.max(0, r - f(x + a * r, y + b * r, z + c * r)) / r / (1 + s * 0.12); } const q = Math.pow(cl(1 - ao * 0.24), 1.5);  const k = paint(x, y, z); Cc.push(q * k[0], q * k[1], q * k[2]); }
  const P2 = P.slice(), N2 = N.slice(), C2 = Cc.slice(), I2 = I.slice(); for (let i = 0; i < n; i++) { P2.push(-P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); N2.push(-N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); C2.push(Cc[i * 3], Cc[i * 3 + 1], Cc[i * 3 + 2]); } for (let i = 0; i < I.length; i += 3) I2.push(I[i] + n, I[i + 2] + n, I[i + 1] + n);
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3)); G.setIndex(I2); return G;
}

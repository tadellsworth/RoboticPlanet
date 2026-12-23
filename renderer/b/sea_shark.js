// SHARKS of the ocean floor map (concepts for the owner to choose from; nothing here is installed). Two or three patrol
// the map and circle wrecks and noisy fights. The same three styles as the other sea animals (sea_fish, sea_squid):
//   ?v=a  close to Earth   a white shark's build in deep-water colours: slate back, pale belly, five long gill slits
//   ?v=b  deep glow        a lean black deep-sea hunter: needle teeth, a pale eye, a line of living light down each flank
//   ?v=c  Ithaca's own     bone plates over coral skin, a jaw that opens sideways, two pairs of fins, a tail that forks
//   ?view=top (default)    straight down, orthographic, head to the right, 15 world units across (the attack sub's frame),
//                          transparent, no ground, no shadow;   ?f=0..7 the swimming cycle;   ?turn= a steady bend, radians
//   ?view=hero             3/4 perspective over the sea floor beside a Dry Suit warbot (b/rob_deep.js v=b), 2560 x 2248;
//                          also writes depth, the lamps' own depth and the camera (for post/ocean/shark_hero.py)
//   ?s= render scale   ?n= light samples   ?h= mesh cell
// How it is made: each shark is one distance field in its rest pose (straight along x, head at +x, y up), polygonised, so
// fins, jaws, gills and plates flow out of the body; the skin is painted in that rest space by a shader; then every
// vertex is carried along a bent spine, which is what makes it swim. Lit like the sub: its own multi-pass soft light.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const URL0 = location.href, Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const V = Q.get('v') || 'a', HERO = Q.get('view') === 'hero', SC = num('s', 1), F = num('f', 0), NS = num('n', HERO ? 20 : 18);
export const config = { pad: false, lights: false, ...(HERO ? { w: Math.round(2560 * SC), h: Math.round(2248 * SC) } : { size: Math.round(1024 * SC) }) };

const { abs, min, max, sqrt, hypot, sin, cos, tan, PI, pow, atan2, exp, sign, floor } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let _s = 77; const rnd = () => { _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a);
const hs = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const vn2 = (x, y) => { const i = floor(x), j = floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), w = h * h * (3 - 2 * h), q = (a, b) => hs(a + b * 57.3); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), w); };
const lin = (h) => new THREE.Color(h);

// ------------------------------------------------------------------------------------------------ distance fields
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, a, b, c) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / a / a, y / b / b, z / c / c); return k1 < 1e-5 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
// a smooth monotone curve through points [[x, v0, v1..], ..] (x rising), as a dense table with slopes
function curve(pts, n = 700) {
  const P = [...pts].sort((a, b) => a[0] - b[0]), m = P[0].length - 1, x0 = P[0][0], x1 = P[P.length - 1][0], D = [], out = { x0, x1, n, m, v: new Float32Array((n + 1) * m), d: new Float32Array((n + 1) * m) };
  for (let c = 1; c <= m; c++) { const s = []; for (let i = 0; i < P.length - 1; i++) s.push((P[i + 1][c] - P[i][c]) / (P[i + 1][0] - P[i][0])); const g = [s[0]]; for (let i = 1; i < P.length - 1; i++) { const h0 = P[i][0] - P[i - 1][0], h1 = P[i + 1][0] - P[i][0]; g.push(s[i - 1] * s[i] <= 0 ? 0 : (h0 + h1) * 3 / ((2 * h1 + h0) / s[i - 1] + (h1 + 2 * h0) / s[i])); } g.push(s[s.length - 1]); D.push(g); }
  let i = 0; for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n; while (i < P.length - 2 && x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h;
    for (let c = 0; c < m; c++) { const a = P[i][c + 1], b = P[i + 1][c + 1], da = D[c][i] * h, db = D[c][i + 1] * h; out.v[k * m + c] = a + t * (da + t * (3 * (b - a) - 2 * da - db + t * (2 * (a - b) + da + db))); out.d[k * m + c] = (da + t * (2 * (3 * (b - a) - 2 * da - db) + 3 * t * (2 * (a - b) + da + db))) / h; } }
  return out;
}
const look = (T, x, c) => { const q = clamp((x - T.x0) / (T.x1 - T.x0), 0, 1) * T.n, i = min(T.n - 1, floor(q)), t = q - i, m = T.m; return T.v[i * m + c] * (1 - t) + T.v[(i + 1) * m + c] * t; };
// the body: half width w, height t above and b below its centre line cy, a superellipse of power p in section
let BODY, PW = 2;
function bodyD(x, y, z) {
  const T = BODY, X = clamp(x, T.x0 + 0.004, T.x1 - 0.004), q = (X - T.x0) / (T.x1 - T.x0) * T.n, i = min(T.n - 1, floor(q)), f = q - i, a = i * 4, v = T.v, d = T.d;
  const w = v[a] * (1 - f) + v[a + 4] * f, cy = v[a + 3] * (1 - f) + v[a + 7] * f, up = y > cy, c = up ? 1 : 2, h = v[a + c] * (1 - f) + v[a + 4 + c] * f;
  const A = abs(z) / w, B = abs(y - cy) / h; let k; if (PW === 2) k = hypot(A, B); else k = pow(pow(A, PW) + pow(B, PW), 1 / PW);
  let r; if (k < 0.05) r = -min(w, h) * 0.95; else { const ga = PW === 2 ? A / k : pow(A / k, PW - 1), gb = PW === 2 ? B / k : pow(B / k, PW - 1); r = (k - 1) / hypot(ga / w, gb / h, (ga * min(A, 1.25) * d[a] / w + gb * min(B, 1.25) * d[a + c] / h) * 0.9); }
  const o = abs(x - X); return o > 0.004 ? hypot(max(r, 0), o) : r;
}
const sec = (x) => ({ w: look(BODY, x, 0), t: look(BODY, x, 1), b: look(BODY, x, 2), cy: look(BODY, x, 3) });
// a point on the bare body: x along it, a = 0 on the back, PI/2 on the +z flank, PI under the belly
const onBody = (x, a) => { const s = sec(x), ca = cos(a), sa = sin(a), e = 2 / PW; return [x, s.cy + (ca > 0 ? s.t : s.b) * sign(ca) * pow(abs(ca), e), s.w * sign(sa) * pow(abs(sa), e)]; };

// a fin: leading and trailing edge as curves over the span, a wing section, an edge radius; curl bends it across the span
const foil = (c) => 2 * (1.4845 * sqrt(c) - 0.63 * c - 1.758 * c * c + 1.4215 * c * c * c - 0.518 * c * c * c * c);
function mkFin(o) { const n = 240, le = curve(o.le, n), te = curve(o.te, n), th = curve(o.th || [[0, 0.1], [1, 0.03]], n), G = { ...o, n, L: new Float32Array(n + 1), E: new Float32Array(n + 1), Z: new Float32Array(n + 1), H: new Float32Array(n + 1), W: new Float32Array(n + 1), kl: new Float32Array(n + 1), kt: new Float32Array(n + 1) }, tp = o.tp ?? 0.24, e0 = o.e ?? 0.028;
  for (let i = 0; i <= n; i++) { const s = i / n, t = max(0, (s - 1 + tp) / tp), q = pow(max(0, 1 - t * t), 0.72), T = te.v[i] + (o.rag ? o.rag * (vn2(s * 5 + (o.seed || 0), 3) - 0.5) * sst(0.08, 0.35, s) : 0) + (o.nick || []).reduce((a, [c, w, d]) => a + d * exp(-(((s - c) / w) ** 2)), 0), ch = max(0.01, le.v[i] - T);
    G.L[i] = T + ch * (0.22 + 0.78 * q); G.E[i] = T + ch * 0.22 * (1 - q); G.Z[i] = lerp(te.v[i], G.E[i], 0.12); G.H[i] = th.v[i] * (0.15 + 0.85 * q); G.W[i] = e0 * (0.45 + 0.55 * min(1, q * 1.6)); }
  for (let i = 0; i <= n; i++) { const a = max(0, i - 1), b = min(n, i + 1), d = (b - a) / n * o.span; G.kl[i] = max(0.3, 1 / hypot(1, (G.L[b] - G.L[a]) / d)); G.kt[i] = max(0.3, 1 / hypot(1, (G.E[b] - G.E[a]) / d)); }
  return G; }
const FO = { c: 0, s: 0 };                                                    // where on the fin the last finD call landed
function finD(G, x, v, w) {
  const s = clamp(v / G.span, 0, 1), q = s * G.n, i = min(G.n - 1, floor(q)), f = q - i, le = G.L[i] * (1 - f) + G.L[i + 1] * f, te = G.E[i] * (1 - f) + G.E[i + 1] * f, T = G.H[i] * (1 - f) + G.H[i + 1] * f, ch = max(0.02, le - te), c = (le - x) / ch;
  const a = abs(w - (G.curl || 0) * s * s), dv = v > G.span ? v - G.span : v < 0 ? -v : 0, e = G.W[i]; FO.c = clamp((le - x) / max(0.02, le - G.Z[i] * (1 - f) - G.Z[i + 1] * f), 0, 1); FO.s = s;
  if (c >= 0 && c <= 1) { const far = sst(0.03, 0.16, a - T * foil(c)), d = a - T * foil(c) * (far > 0 ? lerp(1, sst(0, 0.30, c) * sst(1, 0.62, c), far) : 1);   // (away from the skin the wing section has no corners, so the root flows into the back)
    return (dv > 0 ? hypot(max(d, 0), dv) : d * (0.92 + 0.08 * far)) - e; }
  return hypot(c < 0 ? (x - le) * G.kl[i] : (te - x) * G.kt[i], a, dv) - e;
}
// fins in the body's space: paired ones hang from a root line at (y, |z|) and slope down by an angle; median ones stand
const FINS = [];
const paired = (o) => { const G = mkFin(o), ca = cos(o.drop), sa = sin(o.drop); FINS.push({ G, k: o.k ?? 0.25, kind: o.kind, at: (x, y, z) => { const a = (o.side ? z * o.side : abs(z)) - o.z, b = y - o.y; return finD(G, x + (o.dx ? o.dx * sign(z) : 0), a * ca - b * sa, a * sa + b * ca); } }); };
const median = (o) => { const G = mkFin(o), d = o.down ? -1 : 1, ca = cos(o.cant || 0), sa = sin(o.cant || 0); FINS.push({ G, k: o.k ?? 0.2, kind: o.kind, at: (x, y, z) => { const a = (y - o.y) * d, b = z - (o.z || 0); return finD(G, x, a * ca + b * sa, b * ca - a * sa); } }); };

// surface nets (as b/attacksub.js): the zero surface as a mesh, vertices pulled onto it, exact normals, edges and hollows
// (grid lines may stand closer where detail needs it: fine = { x: [from, to], y, z, h })
function axis(lo, hi, h, rg, hf) { const o = [lo]; let x = lo; while (x < hi) { const d = rg ? max(rg[0] - x, x - rg[1], 0) : 9; x += lerp(hf || h, h, clamp(d / 0.25, 0, 1)); o.push(x); } return o; }
function polygonize(sdf, lo, hi, h, fine = {}) {
  const GX = axis(lo[0], hi[0], h, fine.x, fine.h), GY = axis(lo[1], hi[1], h, fine.y, fine.h), GZ = axis(lo[2], hi[2], h, fine.z, fine.h), nx = GX.length, ny = GY.length, nz = GZ.length, B = 8;
  const val = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const i1 = min(nx, i0 + B), j1 = min(ny, j0 + B), k1 = min(nz, k0 + B), ax = GX[i0], bx = GX[i1 - 1], ay = GY[j0], by = GY[j1 - 1], az = GZ[k0], bz = GZ[k1 - 1];
    const d = sdf((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), skip = abs(d) > hypot(bx - ax, by - ay, bz - az) * 0.5 * 2.1 + h;
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) val[id(i, j, k)] = skip ? d : sdf(GX[i], GY[j], GZ[k]);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], HL = [];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c8 = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { const v = val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; c8[c] = v; if (v < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) { const va = c8[a], vb = c8[b]; if ((va < 0) === (vb < 0)) continue; const t = va / (va - vb); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    vid[id(i, j, k)] = P.length / 3; { const X = GX[i + 1] - GX[i], Y = GY[j + 1] - GY[j], Z = GZ[k + 1] - GZ[k]; P.push(GX[i] + sx / n * X, GY[j] + sy / n * Y, GZ[k] + sz / n * Z); HL.push(max(X, Y, Z)); }
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = val[id(i, j, k)] < 0;
    if (v !== val[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], v);
    if (v !== val[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], v);
    if (v !== val[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], v);
  }
  const n = P.length / 3, N = new Float32Array(n * 3), C = new Float32Array(n * 2), r = 0.07;
  for (let q = 0; q < n; q++) {
    const h = HL[q], e = min(0.008, h * 0.3); let x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], gx = 0, gy = 1, gz = 0; const x0 = x, y0 = y, z0 = z;
    for (let it = 0; it < 3; it++) {
      gx = sdf(x + e, y, z) - sdf(x - e, y, z); gy = sdf(x, y + e, z) - sdf(x, y - e, z); gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      const l = hypot(gx, gy, gz) || 1e-6; if (it < 2) { const d = clamp(sdf(x, y, z) / (l / (2 * e)), -h * 0.5, h * 0.5); x -= d * gx / l; y -= d * gy / l; z -= d * gz / l; } gx /= l; gy /= l; gz /= l;
    }
    if (hypot(x - x0, y - y0, z - z0) > h) { x = x0; y = y0; z = z0; }
    P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z; N[q * 3] = gx; N[q * 3 + 1] = gy; N[q * 3 + 2] = gz;
    let ax = -gz, ay = 0, az = gx; let l = hypot(ax, az); if (l < 0.1) { ax = 1 - gx * gx; ay = -gx * gy; az = -gx * gz; l = hypot(ax, ay, az); } ax /= l; ay /= l; az /= l;
    const bx = gy * az - gz * ay, by = gz * ax - gx * az, bz = gx * ay - gy * ax;
    C[q * 2] = (sdf(x + ax * r, y + ay * r, z + az * r) + sdf(x - ax * r, y - ay * r, z - az * r) + sdf(x + bx * r, y + by * r, z + bz * r) + sdf(x - bx * r, y - by * r, z - bz * r)) / (4 * r);
    C[q * 2 + 1] = clamp(1 - (sdf(x + gx * 0.09, y + gy * 0.09, z + gz * 0.09) / 0.09 + sdf(x + gx * 0.3, y + gy * 0.3, z + gz * 0.3) / 0.3) / 2, 0, 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aCv', new THREE.BufferAttribute(C, 2)); g.setIndex(I);
  return g;
}

// ------------------------------------------------------------------------------------------------ the spine
// rest x -> a frame on the bent spine. Swimming: a wave runs back along the body, growing toward the tail; the tail's
// lobes trail behind their root. The hero pose is a glide out of a turn: a real S, nose dropped, rolled toward us.
const XA = -7.6, XB = 7.0, NSP = 420, SP = [];
const POSE = { dz: 0, dx: 0, lag: 0 };
function spine() {
  const ph = F / 8 * 2 * PI, turn = num('turn', 0);
  for (let i = 0; i <= NSP; i++) { const x = lerp(XA, XB, i / NSP), u = clamp((6.1 - x) / 12.2, -0.08, 1.12); let yaw, pitch = 0, roll = 0;
    if (HERO) { const H = HP; yaw = look(H.Y, clamp(u, -0.08, 1.12), 0); pitch = H.pitch + H.pc * (u - 0.3) + H.ps * sin(2 * PI * u); roll = H.roll + H.rc * (0.35 - u); }
    else { const A = { a: 0.46, b: 0.52, c: 0.44 }[V], k = { a: 0.86, b: 1.08, c: 0.9 }[V], uu = max(0, u); yaw = (0.055 + A * pow(uu, 1.55)) * sin(ph - 2 * PI * k * u + 0.9) + turn * (0.42 - u); const rs = { a: 0.24, b: 0.24, c: 0.10 }[V]; roll = rs * sin(ph - 2 * PI * 0.55 * u + 0.4) * (0.55 + 0.45 * sst(0.0, 0.35, u)) + (V === 'c' ? 0.10 : 0.62) * sst(0.70, 1.0, u) * sin(ph - 2 * PI * k * 0.92 + 0.9 + 0.5); }
    SP.push({ x, yaw, pitch, roll, p: [0, 0, 0] }); }
  const f3 = (o) => { const cy = cos(o.yaw), sy = sin(o.yaw), cp = cos(o.pitch), sp = sin(o.pitch), T = [cy * cp, sp, sy * cp], S = [-sy, 0, cy], U = [S[1] * T[2] - S[2] * T[1], S[2] * T[0] - S[0] * T[2], S[0] * T[1] - S[1] * T[0]], c = cos(o.roll), s = sin(o.roll); o.T = T; o.U = U.map((v, i) => v * c + S[i] * s); o.S = S.map((v, i) => v * c - U[i] * s); };
  SP.forEach(f3); const i0 = Math.round((1.4 - XA) / (XB - XA) * NSP), dx = (XB - XA) / NSP;
  for (let i = i0 + 1; i <= NSP; i++) SP[i].p = SP[i - 1].p.map((v, c) => v + (SP[i].T[c] + SP[i - 1].T[c]) / 2 * dx);
  for (let i = i0 - 1; i >= 0; i--) SP[i].p = SP[i + 1].p.map((v, c) => v - (SP[i].T[c] + SP[i + 1].T[c]) / 2 * dx);
  if (!HERO) { let m = 0, n = 0; SP.forEach((o) => { if (o.x > -6 && o.x < 6) { const w = 1 + max(0, o.x) * 0.2; m += o.p[2] * w; n += w; } }); POSE.dz = -m / n; POSE.dx = 1.4 + num('dx', { a: 0, b: 0.35, c: 0 }[V]); }
  const tl = SP[Math.round((-4.8 - XA) / (XB - XA) * NSP)]; POSE.lag = -sin(tl.yaw - SP[i0].yaw * (HERO ? 1 : 0)) * (HERO ? HP.lag : 1);
}
function bend(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal; geo.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(P.array), 3)); if (N) geo.setAttribute('aN', new THREE.BufferAttribute(new Float32Array(N.array), 3));
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); let z = P.getZ(i); const q = clamp((x - XA) / (XB - XA), 0, 0.99999) * NSP, k = floor(q), t = q - k, A = SP[k], B = SP[k + 1];
    if (x < -4.2) z += POSE.lag * (y > 0 ? 0.62 : 0.4) * pow(min(1.4, abs(y) / 1.7), 1.7) * sst(-4.2, -5.2, x) * (V === 'c' ? 0.4 : 1);
    const v = [0, 1, 2].map((c) => lerp(A.p[c], B.p[c], t) + lerp(A.U[c], B.U[c], t) * y + lerp(A.S[c], B.S[c], t) * z); P.setXYZ(i, v[0] + POSE.dx, v[1], v[2] + POSE.dz);
    if (N) { const s = max(0.4, 1 - (B.yaw - A.yaw) / ((XB - XA) / NSP) * z), a = N.getX(i) / s, b = N.getY(i), c = N.getZ(i), n = [0, 1, 2].map((e) => A.T[e] * a + A.U[e] * b + A.S[e] * c), l = hypot(...n) || 1; N.setXYZ(i, n[0] / l, n[1] / l, n[2] / l); } }
  P.needsUpdate = true; geo.boundingSphere = null; geo.boundingBox = null; return geo;
}
const place = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); bend(g); return new THREE.Vector3().fromBufferAttribute(g.attributes.position, 0); };

// ------------------------------------------------------------------------------------------------ skin
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return (vn(p)*.5+vn(p*2.03+3.1)*.25+vn(p*4.1+7.7)*.125+vn(p*8.3+1.3)*.0625)/.9375;}
float seg(vec3 p,vec3 a,vec3 b){vec3 q=p-a,d=b-a;float t=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*t)/(.25+.75*sin(3.14159*clamp(t,.02,.98)));}
float fray(float u,float fw){float i=floor(u),a=h31(vec3(i,3.,7.)),b=h31(vec3(i,11.,2.)),f=abs(fract(u)-.5-(a-.5)*.45),w=.10+.16*b;return smoothstep(w+max(.08,fw),w*.25,f)*(.35+.65*b)*(1.-smoothstep(.55,1.3,fw));}
float sl(vec3 p,float x,float y,float h,float c,float l){float q=(p.y-y)/h,k=clamp(q,-1.,1.);return length(vec2(p.x-(x-c*k*k+l*k),max(0.,abs(p.y-y)-h)))*(1.+1.6*smoothstep(.6,1.,abs(q)));}`;
const uSL = { value: new THREE.Vector3(0, -50, 0) }, uG = { value: 0 }, uE = { value: 1 };                                                       // living light on (lamp pass) or off (the soft light passes)
// In the paint code: P, N the rest position and normal; rel -1 belly .. 1 back; fin 0 body .. 1 fin, fc leading .. trailing
// edge, fs root .. tip; cav mouth, gil gill slits; X the look's own extras. It sets pc (colour), rgh, H (relief), thn
// (how much light comes through), trc (that light's colour), em (living light).
function skinMat(o) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0, clearcoat: o.cc ?? 0.35, clearcoatRoughness: o.ccr ?? 0.28, specularIntensity: o.spec ?? 0.8 }); m.envMapIntensity = o.env ?? 0.2;
  const U = { uE, uG, uSL, uP: { value: o.part || 0 }, ...(ORG ? { uO: { value: ORG } } : {}), uSa: { value: (o.scars || [[[0, 90, 0], [0, 91, 0]]]).map((s) => new THREE.Vector3(...s[0])) }, uSb: { value: (o.scars || [[[0, 90, 0], [0, 91, 0]]]).map((s) => new THREE.Vector3(...s[1])) } }, ns = U.uSa.value.length;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aP; attribute vec3 aN; attribute vec2 aCv; attribute vec4 aS; attribute vec4 aX; varying vec3 vRP; varying vec3 vRN; varying vec2 vC; varying vec4 vS; varying vec4 vX;').replace('#include <common>', '#include <common>\nuniform vec3 uSL;').replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias', 'shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias * (aS.y>.15&&dot(shadowWorldNormal,uSL-worldPosition.xyz)<0.?-9.:1.)')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP=aP; vRN=aN; vC=aCv; vS=aS; vX=aX;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRP; varying vec3 vRN; varying vec2 vC; varying vec4 vS; varying vec4 vX; uniform float uE; uniform float uP; uniform float uG; ${ORG?`uniform vec4 uO[${ORG.length}];`:''} uniform vec3 uSa[${ns}]; uniform vec3 uSb[${ns}]; float gTh=0.; vec3 gTc=vec3(0.); vec3 gRaw=vec3(0.); float gRg=.45; float gH=0.; float gGr=0.; float gFl=0.; vec3 gEm=vec3(0.); float gWr=0.;` + NOISE)
      .replace('#include <map_fragment>', `
        vec3 P=vRP, N=normalize(vRN), X=vX.zww; X=vec3(vX.z,vX.w,0.); float rel=vS.x, fin=vS.y, fc=vS.z, fs=vS.w, cav=vX.x, gil=smoothstep(.044,.018,(${SLITS})+(vn(vRP*18.)-.5)*.010)*step(.02,vX.y)*(1.-smoothstep(.02,.1,vS.y));
        
#define RAY(a) (sin(a)*(1.-smoothstep(.7,1.9,fwidth(a))))
#define FRAY(n,wb) fray(fc*float(n)+(fb(vec3(fs*2.2,fc*5.,P.x*.6))-.5)*float(wb),fwidth(fc*float(n)))
        float n1=fb(P*.8+2.), n2=fb(P*vec3(2.0,3.4,3.4)+5.), n3=fb(P*vec3(5.,9.,9.)+9.), nf=vn(P*26.)*.6+vn(P*57.)*.4; vec3 pc=vec3(.5), trc=vec3(.1), em=vec3(0.); float rgh=.45, H=0., thn=0., wr=0., grn=.006, alp=1.;
        float scar=0.; for(int i=0;i<${ns};i++){ float d=seg(P,uSa[i],uSb[i]); scar=max(scar,smoothstep(.020,.006,d+(n3-.5)*.030+(nf-.5)*.008)); }
        ${o.paint}
        ${V === 'b' ? 'gFl=max(web,smoothstep(.02,.5,fin)*.95);' : o.film ? 'gFl=web;' : 'gFl=0.;'}
        if(uP<.5?alp<.985:alp>=.985) discard; diffuseColor.a=uP<.5?1.:alp;
        pc*=1.-min(.9,.72*vC.y); diffuseColor.rgb*=max(pc,0.); gTh=thn; gTc=trc; gRg=rgh; gH=H; gGr=grn; gEm=em; gWr=wr;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gRg,.1,1.);')
      .replace('#include <normal_fragment_maps>', `
        { vec3 sp=-vViewPosition, sx=dFdx(sp), sy=dFdy(sp); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); vec2 dh=vec2(dFdx(gH),dFdy(gH)); vec3 g=sign(dt)*(dh.x*r1+dh.y*r2); normal=normalize(abs(dt)*normal-g);
          for(int o=0;o<2;o++){ float fr=o==0?15.:37.; vec3 q=vRP*fr; float fw=length(fwidth(q)), k=clamp(1.3-fw,0.,1.)*gGr*(o==0?1.4:.8)*fr; if(k>0.){ vec2 e=vec2(.35,0.); vec3 gr=vec3(vn(q+e.xyy)-vn(q-e.xyy),vn(q+e.yxy)-vn(q-e.yxy),vn(q+e.yyx)-vn(q-e.yyx))/.7*k; gr=(viewMatrix*vec4(gr,0.)).xyz; normal=normalize(normal-gr+dot(gr,normal)*normal); } } }`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif(uG>.5) gl_FragColor=vec4(pow(clamp(gEm,0.,1.),vec3(1./2.2)),1.);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-.9*gFl; material.specularColor*=1.-.75*gFl;')
      .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.6));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEm*uE;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment + `
        void RE_Skin(const in IncidentLight l,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial mt,inout ReflectedLight rl){ RE_Direct_Physical(l,gp,gn,gv,gc,mt,rl);
          float nl=dot(gn,l.direction); rl.directDiffuse+=mix(l.color,gRaw,.75)*gTh*gTc*(max(0.,-nl)*.9+.12)*RECIPROCAL_PI;           // light coming through a fin
          rl.directDiffuse+=l.color*gWr*max(0.,(nl+.45)/1.45-max(nl,0.))*BRDF_Lambert(mt.diffuseColor); }                              // light carried under pale skin
        #undef RE_Direct
        #define RE_Direct RE_Skin`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/(get(?:Point|Spot|Directional)LightInfo\([^;]*\);)/g, '$1 gRaw=directLight.color;'));
  };
  m.customProgramCacheKey = () => 'shark' + V + (o.key || ''); return m;
}

// ------------------------------------------------------------------------------------------------ the three animals
let SDF, CAVD = () => 9, GILD = () => 9, EXTRA = () => [0, 0], HP = {}, FINE = {}, CAVX = null, ORG = null, SKIN = {}, DRESS = () => {}, LO, HI, BARE = bodyD;
const rot2 = (x, y, a) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)];
// slits: x positions, height range, curve; returns distance to the nearest slit's sheet
let SLITS = '9.';
const slits = (list) => { SLITS = list.map((s) => `sl(P,${[s.x, s.y, s.h, s.c, s.l].map((v) => v.toFixed(4)).join(',')})`).reduce((a, b) => `min(${a},${b})`); return (x, y, z) => { let d = 9; for (const s of list) { const q = (y - s.y) / s.h; if (abs(q) < 1.35) { const c = x - (s.x - s.c * (q * q) + s.l * q); d = min(d, hypot(c, max(0, abs(y - s.y) - s.h))); } } return d; }; };

// -------------------------------- a: close to Earth
function white() {
  BODY = curve([[-5.35, 0.03, 0.05, 0.05, 0.02], [-5.0, 0.10, 0.19, 0.19, 0.01], [-4.55, 0.17, 0.23, 0.23, 0], [-4.0, 0.21, 0.27, 0.27, 0], [-3.3, 0.30, 0.38, 0.37, 0], [-2.5, 0.40, 0.53, 0.52, 0], [-1.5, 0.57, 0.75, 0.72, 0], [-0.5, 0.75, 0.96, 0.92, 0], [0.5, 0.90, 1.13, 1.08, 0], [1.5, 1.01, 1.22, 1.18, 0], [2.4, 1.09, 1.19, 1.15, 0], [3.2, 1.05, 1.09, 1.04, 0], [4.0, 0.96, 0.93, 0.87, 0], [4.7, 0.80, 0.75, 0.66, 0], [5.2, 0.62, 0.575, 0.47, 0], [5.65, 0.41, 0.38, 0.28, 0.01], [5.95, 0.22, 0.20, 0.145, 0.02], [6.1, 0.06, 0.06, 0.05, 0.025]]);
  paired({ kind: 1, y: -0.56, z: 0.74, drop: 0.40, span: 2.75, k: 0.34, curl: -0.12, le: [[0, 2.98], [0.12, 2.90], [0.25, 2.70], [0.5, 2.20], [0.75, 1.52], [0.92, 0.94], [1, 0.60]], te: [[0, 1.46], [0.08, 1.44], [0.2, 1.62], [0.35, 1.66], [0.55, 1.42], [0.75, 1.0], [0.92, 0.66], [1, 0.54]], th: [[0, 0.15], [0.3, 0.10], [1, 0.022]], nick: [[0.47, 0.012, 0.07]] });
  median({ kind: 2, y: 0.78, span: 1.80, k: 0.42, le: [[0, 2.66], [0.15, 2.20], [0.28, 1.76], [0.42, 1.42], [0.6, 1.06], [0.78, 0.74], [0.92, 0.50], [1, 0.36]], te: [[0, 0.06], [0.14, 0.12], [0.22, 0.26], [0.30, 0.44], [0.42, 0.56], [0.6, 0.51], [0.78, 0.38], [1, 0.24]], th: [[0, 0.16], [0.2, 0.125], [0.5, 0.07], [1, 0.03]], nick: [[0.66, 0.03, 0.04]] });
  median({ kind: 2, y: 0.40, span: 0.36, k: 0.12, le: [[0, -2.78], [0.5, -2.98], [1, -3.2]], te: [[0, -3.34], [0.3, -3.22], [1, -3.27]], th: [[0, 0.05], [1, 0.015]] });
  median({ kind: 2, y: -0.40, span: 0.36, k: 0.12, down: 1, le: [[0, -2.92], [0.5, -3.12], [1, -3.34]], te: [[0, -3.48], [0.3, -3.36], [1, -3.41]], th: [[0, 0.05], [1, 0.015]] });
  paired({ kind: 1, y: -0.62, z: 0.34, drop: 0.72, span: 0.80, k: 0.2, le: [[0, -0.62], [0.5, -0.95], [1, -1.36]], te: [[0, -1.52], [0.2, -1.36], [0.6, -1.34], [1, -1.44]], th: [[0, 0.07], [1, 0.02]] });
  median({ kind: 3, y: 0.0, span: 2.02, k: 0.20, le: [[0, -4.22], [0.12, -4.44], [0.3, -4.82], [0.55, -5.34], [0.8, -5.88], [1, -6.38]], te: [[0, -5.20], [0.10, -5.24], [0.22, -5.36], [0.4, -5.58], [0.6, -5.88], [0.78, -6.16], [1, -6.50]], th: [[0, 0.12], [0.3, 0.075], [0.8, 0.045], [1, 0.03]], nick: [[0.80, 0.022, 0.10]] });
  median({ kind: 3, y: 0.0, span: 1.62, k: 0.20, down: 1, le: [[0, -4.26], [0.15, -4.52], [0.4, -4.98], [0.7, -5.48], [1, -5.92]], te: [[0, -5.20], [0.12, -5.24], [0.4, -5.44], [0.7, -5.74], [1, -6.04]], th: [[0, 0.12], [0.3, 0.075], [1, 0.03]] });
  // the mouth hangs open a little under the snout: the jaw is the same body, turned about the corner of the mouth
  const HX = 4.62, HY = -0.44, SL = 0.155, GA = HERO ? num('ga', 0.20) : 0.03, JX = 5.34, yU = (x) => HY + (x - HX) * SL - 0.075 * exp(-max(0, x - HX) / 0.13), lap = (x) => 0.075 * sst(HX + 0.13, HX - 0.03, x) - 0.012;
  const jaw = (x, y, z) => { const g = GA * sst(HX - 0.12, HX + 0.30, x), ca = cos(g), sa = sin(g), dx = x - HX, dy = y - HY, X = HX + dx * ca - dy * sa, Y = HY + dx * sa + dy * ca; const o = smin(bodyD(X + 0.05, Y, z * 1.06), ell(X - 4.86, Y + 0.45, z, 0.62, 0.165, 0.50), 0.16); return { X, Y, o, d: smax(smax(o, Y - yU(X) - lap(X), 0.04), X - JX + z * z * 0.5, 0.12) }; };
  const cavity = (x, y, z) => { const r = 0.42, my = yU(HX + r) - r * GA / 2, dx = x - HX - r, dy = y - my, c = cos(GA / 2), s = sin(GA / 2); return ell(dx * c - dy * s, dx * s + dy * c, z, 0.48, r * GA / 2 + 0.11, 0.38); };
  // how far inside the lips a point lies: 0 on the skin, 1 deep in the mouth
  CAVX = (x, y, z) => { if (x < HX - 0.05 || x > 5.75 || y > 0 || y < -0.95) return 0; const j = jaw(x, y, z), up = bodyD(x, y, z), q = abs(j.d) < abs(smax(up, yU(x) - lap(x) - y, 0.04)) ? smax(j.o, j.X - JX + z * z * 0.5, 0.12) : up; return clamp((-q - 0.02) / 0.20, 0, 1) * sst(HX + 0.02, HX + 0.10, x); };
  const G5 = [3.72, 3.53, 3.34, 3.15, 2.97].map((x, i) => ({ x, y: -0.06 - i * 0.02, h: 0.68 - abs(i - 1.5) * 0.03, c: 0.16, l: 0.05 })), gs = slits(G5);
  GILD = (x, y, z) => (abs(z) > 0.3 ? gs(x, y, z) : 9);
  BARE = bodyD;
  SDF = (x, y, z) => { let d = bodyD(x, y, z); const az = abs(z);
    if (x > 2.5 && x < 4.3 && abs(d) < 0.4 && az > 0.3) { // gills: each flap stands a little proud and ends in a slit
      const m = sst(0.86, 0.6, abs(y + 0.09)); let r = 0; for (const s of G5) { const q = (y - s.y) / s.h, t = (x - (s.x - s.c * q * q + s.l * q)) / 0.19; if (t > 0 && t < 1) r = max(r, (1 - t) * (1 - t)); } d -= 0.045 * r * m; d = smax(d, -max(gs(x, y, z) - 0.028, -d - 0.12), 0.02); }
    if (x > 4.0 && x < 6.3) { const q = sst(HX - 0.06, HX + 0.02, x), u = q > 0 ? lerp(d, smax(d, yU(x) - lap(x) - y, 0.04), q) : d; d = x > HX - 0.30 ? smin(u, jaw(x, y, z).d, 0.035) : d; d = smax(d, -cavity(x, y, z), 0.05);
      d -= 0.03 * exp(-((hypot(x - 5.12, y - 0.20, az - 0.60) / 0.2) ** 2));                                                                 // the brow round the eye
      d = smax(d, -(hypot(x - 5.13, y - 0.17, az - 0.665) - 0.095), 0.03);
      d = smax(d, -ell(x - 5.72, y + 0.10, az - 0.30, 0.085, 0.022, 0.06), 0.02); }                                                         // nostrils
    if (x < -3.3 && x > -5.6) d = smin(d, ell(x + 4.45, y, z, 0.95, 0.075, 0.40), 0.12);                                                      // the keels before the tail
    for (const f of FINS) d = smin(d, f.at(x, y, z), f.k);
    return d; };
  EXTRA = (x, y, z) => [0, x > -1.9 && x < 3.6 && abs(z) > 0.3 ? (SDF(x, y + 0.08, z) - SDF(x, y - 0.08, z)) / 0.16 : y < -0.4 ? -1 : 1];
  LO = [-6.75, -1.95, -3.45]; HI = [6.3, 2.75, 3.45]; FINE = { x: [2.85, 5.9], y: [-0.95, 0.60], z: [-1.12, 1.12] };
  SKIN = { cc: 0.28, ccr: 0.38, spec: 0.6, scars: [[[4.62, 0.44, 0.70], [3.80, 0.66, 0.80]], [[4.52, 0.33, 0.75], [3.98, 0.50, 0.87]], [[4.66, 0.56, 0.61], [4.10, 0.76, 0.66]], [[1.7, 0.55, 0.93], [0.9, 0.30, 1.02]], [[1.5, 0.42, 0.98], [0.95, 0.20, 1.04]], [[-1.0, 0.45, 0.60], [-1.9, 0.30, 0.50]], [[2.6, 0.9, -0.7], [1.8, 0.85, -0.76]], [[0.95, 1.72, 0.07], [0.75, 1.3, 0.08]], [[5.5, 0.28, 0.33], [5.1, 0.42, 0.45]]],
    paint: `
      vec3 back=mix(vec3(.082,.108,.120),vec3(.135,.150,.145),n1)*(.62+.75*n2); back*=1.-.35*smoothstep(.55,1.,rel)*(1.-fin); back=mix(back,vec3(.045,.058,.066),smoothstep(.54,.70,n3)*.55); back=mix(back,back*vec3(1.55,1.45,1.30)+.012,smoothstep(.50,.72,fb(P*vec3(1.1,1.9,1.9)+31.))*.5*(1.-fin)); back*=mix(1.,.62,smoothstep(.62,.95,rel)*(1.-fin)*smoothstep(5.,3.,P.x));
      vec3 bel=mix(vec3(.62,.655,.62),vec3(.52,.50,.44),smoothstep(.45,.7,n1))*(.80+.34*n2);
      float ln=-.24+.16*smoothstep(4.2,5.6,P.x)-.10*smoothstep(-1.,-4.,P.x)+.05*sin(P.x*2.1+1.); ${HERO ? '' : 'back=mix(vec3(dot(back,vec3(.33))),back,.55)*vec3(.52,.61,.71)*mix(1.25,.90,smoothstep(.30,.85,rel));'} float up=smoothstep(-.035,.045,rel-ln+(n2-.5)*.42+(n3-.5)*.22+(nf-.5)*.05);
      float fk=vX.z; if(fin>.02){ float pecs=step(.5,fk)*step(fk,1.5); float top=smoothstep(-.42,.42,vX.w+(n2-.5)*.3); float tip=smoothstep(.72,.93,fs+(n2-.5)*.16); float fu=mix(1.,max(top,tip),pecs); up=mix(up,fu,smoothstep(.05,.5,fin)); }
      pc=mix(bel,back,up); pc=mix(pc,back*.55,up*(1.-up)*2.*smoothstep(.45,.62,n3)*.8*(1.-fin));
      pc=mix(pc,pc*1.5+.02,smoothstep(.86,1.,fc)*smoothstep(.75,1.,fin)*smoothstep(.22,.4,fs)*.6);                                                       // worn trailing edges
      pc=mix(pc,vec3(.34,.36,.35),scar*.65);
      ${HERO ? '' : `{ float fk2=step(1.5,vX.z)*step(vX.z,2.5)*fin, tp=smoothstep(-.1,.5,P.x)*smoothstep(2.35,1.7,P.x); pc=mix(pc,vec3(.010,.014,.020),fk2); pc=mix(pc,vec3(.17,.23,.27),fk2*smoothstep(.02,-.05,P.z+.015)*.9); pc*=1.-.72*tp*(1.-fin)*smoothstep(-.02,.05,P.z)*smoothstep(.50,.16,P.z+.10*n2)*step(.0,rel); float pe=step(.5,vX.z)*step(vX.z,1.5)*fin; pc=mix(pc,vec3(.40,.47,.48),pe*max(smoothstep(.86,.97,fc),smoothstep(.10,.03,fc)*.8)*smoothstep(.1,.3,fs)); }`}
      float fl=smoothstep(.66,.74,vn(P*9.+3.))*up; pc=mix(pc,pc*1.35+.012,fl*.35);                                // pale flecks on the back
      vec3 gum=mix(vec3(.30,.075,.070),vec3(.44,.20,.18),n2), deep=vec3(.030,.006,.008); if(cav>0.){ vec3 mo=mix(gum,deep,smoothstep(.30,.72,cav)); pc=mix(pc,mo,smoothstep(.0,.22,cav)); }
      pc*=1.-.88*gil;
      float ry=RAY(fc*96.+fs*5.+n2*2.); thn=fin*smoothstep(.05,.6,fc)*(.35+.65*fs)*(.88+.12*ry)*1.1; trc=vec3(.34,.30,.24);
      grn=.0021; H=(n3-.5)*.004*(1.-fin)+ry*.0022*fin+scar*.012; rgh=mix(.46,.52,1.-up)+(n3-.5)*.18-.06*fin; rgh=mix(rgh,.25,smoothstep(.1,.4,cav)); wr=.35*(1.-up);` };
  HP = { yc: [0.06, 0.40, 0.06, -0.80, -0.78, -0.12], ps: 0.07, pitch: -0.05, pc: 0.10, roll: 0.25, rc: 0.35 };
  DRESS = (K) => {
    for (const s of [-1, 1]) K.eye([5.13, 0.17, s * 0.60], [0.22, 0.10, s], 0.108, 'black');
    // teeth: broad flat triangles standing shoulder to shoulder in the gums, a second row behind them, slimmer ones below
    const zb = (x, y) => { const c = sec(x), q = clamp(-(y - c.cy) / c.b, 0, 1); return c.w * sqrt(1 - q * q); };
    const line = (f, x0, x1) => { const p = []; for (let i = 0; i <= 300; i++) { const x = x0 + (x1 - x0) * pow(i / 300, 2); p.push([x, f(x)]); } p[0][1] = 0; const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { len: L[300], at: (t) => { const s = t * L[300]; let i = 1; while (i < 300 && L[i] < s) i++; const a = p[max(0, i - 6)], b = p[min(300, i + 6)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: p[i][0], z: p[i][1], tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l }; } }; };
    let xf = 5.4; while (xf < 5.9 && zb(xf, yU(xf)) > 0.01) xf += 0.002;
    const UP = line((x) => zb(x, yU(x)), xf, HX + 0.12), LOW = line((x) => min(zb(x + 0.05, yU(x)) / 1.06, sqrt(max(0, 2 * (JX - x)))), JX, HX + 0.14);
    for (const s of [-1, 1]) for (let r = 0; r < 2; r++) { const N = 11; for (let i = 0; i < N; i++) { const t = (i + 0.5 + r * 0.5) / (N + r * 0.5), a = UP.at(t), k = 1 - 0.55 * t * t, ins = 0.050 + r * 0.055, x = a.x - a.tz * ins, z = max(0.028, a.z + a.tx * ins); K.tooth([x, yU(x) + 0.012, s * z], [-0.02 - 0.20 * r, -1, -s * (0.04 + 0.12 * r)], (0.165 - r * 0.045) * k * (i ? 1 : 0.86), UP.len / N * 0.50 * (r ? 0.8 : 1), [a.tx, 0, s * a.tz], 0, 0.26); } }
    const back = (X, Y) => { const g = GA * sst(HX - 0.12, HX + 0.30, X), c = cos(g), q = sin(g), dx = X - HX, dy = Y - HY; return [HX + dx * c + dy * q, HY - dx * q + dy * c]; };
    for (const s of [-1, 1]) { const N = 11; for (let i = 0; i < N; i++) { const t = (i + 0.5) / N, a = LOW.at(t), k = 1 - 0.5 * t * t, ins = 0.058, X = a.x - a.tz * ins, z = max(0.026, a.z + a.tx * ins), p = back(X, yU(X) - 0.030); K.tooth([p[0], p[1], s * z], [sin(GA) * 0.7 - 0.05, 1, -s * 0.06], 0.125 * k, LOW.len / N * 0.42, [a.tx, 0, s * a.tz], 0, 0.30); } }
  };
}

// -------------------------------- b: deep glow
function black() {
  BODY = curve([[-6.55, 0.015, 0.03, 0.02, 0.16], [-6.0, 0.035, 0.08, 0.06, 0.12], [-5.2, 0.065, 0.13, 0.11, 0.06], [-4.4, 0.115, 0.19, 0.16, 0.02], [-3.4, 0.20, 0.29, 0.25, 0], [-2.2, 0.33, 0.44, 0.40, 0], [-0.8, 0.50, 0.62, 0.58, 0], [0.6, 0.66, 0.78, 0.74, 0], [2.0, 0.76, 0.86, 0.82, 0], [3.2, 0.77, 0.80, 0.76, 0], [4.2, 0.72, 0.68, 0.64, 0], [5.0, 0.60, 0.50, 0.47, -0.01], [5.6, 0.43, 0.32, 0.29, -0.02], [5.95, 0.25, 0.18, 0.16, -0.03], [6.15, 0.06, 0.05, 0.05, -0.03]]);
  paired({ kind: 1, y: -0.34, z: 0.44, drop: 0.26, span: 2.78, k: 0.26, curl: -0.18, le: [[0, 2.78], [0.2, 2.62], [0.45, 2.20], [0.7, 1.54], [0.88, 0.90], [1, 0.22]], te: [[0, 1.45], [0.15, 1.30], [0.35, 1.12], [0.6, 0.76], [0.8, 0.40], [1, 0.02]], th: [[0, 0.10], [0.3, 0.055], [1, 0.016]], nick: [[0.33, 0.035, 0.07], [0.52, 0.03, 0.09], [0.69, 0.03, 0.07], [0.83, 0.025, 0.05]], e: 0.018 });
  median({ kind: 2, y: 0.52, span: 1.36, k: 0.30, le: [[0, 1.30], [0.14, 1.02], [0.38, 0.58], [0.64, 0.10], [0.86, -0.38], [1, -0.80]], te: [[0, -0.66], [0.15, -0.58], [0.4, -0.54], [0.7, -0.68], [1, -0.95]], th: [[0, 0.10], [0.4, 0.05], [1, 0.014]], nick: [[0.42, 0.04, 0.07], [0.62, 0.035, 0.06], [0.79, 0.03, 0.04]], e: 0.018 });
  median({ kind: 2, y: 0.20, span: 1.12, k: 0.22, le: [[0, -1.95], [0.3, -2.42], [0.6, -2.92], [0.85, -3.40], [1, -3.80]], te: [[0, -3.45], [0.15, -3.36], [0.4, -3.40], [0.7, -3.64], [1, -3.94]], th: [[0, 0.07], [0.4, 0.04], [1, 0.012]], nick: [[0.45, 0.04, 0.06], [0.68, 0.035, 0.05]], e: 0.017 });
  median({ kind: 2, y: -0.16, span: 0.74, k: 0.2, down: 1, le: [[0, -2.55], [0.5, -3.1], [1, -3.85]], te: [[0, -3.85], [0.3, -3.72], [1, -3.98]], th: [[0, 0.05], [1, 0.012]], nick: [[0.55, 0.05, 0.05]], e: 0.017 });
  paired({ kind: 1, y: -0.36, z: 0.20, drop: 0.55, span: 1.04, k: 0.2, le: [[0, -0.70], [0.5, -1.12], [1, -1.80]], te: [[0, -1.78], [0.3, -1.72], [1, -1.94]], th: [[0, 0.06], [1, 0.012]], nick: [[0.5, 0.05, 0.05]], e: 0.017 });
  median({ kind: 3, y: 0.06, span: 1.72, k: 0.18, le: [[0, -4.20], [0.15, -4.72], [0.35, -5.34], [0.6, -6.02], [0.85, -6.66], [1, -7.06]], te: [[0, -5.72], [0.08, -5.84], [0.2, -5.98], [0.4, -6.24], [0.6, -6.56], [0.85, -6.96], [1, -7.18]], th: [[0, 0.09], [0.3, 0.05], [1, 0.012]], nick: [[0.34, 0.035, 0.08], [0.56, 0.035, 0.07], [0.76, 0.03, 0.05]], e: 0.017 });
  median({ kind: 3, y: 0.0, span: 1.05, k: 0.16, down: 1, le: [[0, -4.30], [0.3, -4.85], [0.6, -5.35], [1, -5.98]], te: [[0, -5.76], [0.2, -5.72], [0.5, -5.86], [1, -6.12]], th: [[0, 0.08], [1, 0.012]], nick: [[0.45, 0.05, 0.06]], e: 0.017 });
  const HX = 4.35, HY = -0.20, SL = 0.075, GA = HERO ? 0.34 : 0.10, yU = (x) => HY + (x - HX) * SL, ca = cos(GA), sa = sin(GA);
  const jaw = (x, y, z) => { const dx = x - HX, dy = y - HY, X = HX + dx * ca - dy * sa, Y = HY + dx * sa + dy * ca; return smax(smax(bodyD(X - 0.02, Y, z * 1.03), Y - yU(X) + 0.012, 0.05), X - 6.1, 0.1); };
  const cavity = (x, y, z) => { const r = 0.80, my = yU(HX + r) - r * GA / 2, dx = x - HX - r, dy = y - my, c = cos(GA / 2), s = sin(GA / 2); return ell(dx * c - dy * s, dx * s + dy * c, z, 0.88, r * GA / 2 + 0.075, 0.40); };
  CAVD = (x, y, z) => (x > 3.9 ? cavity(x, y, z) : 9);
  const G6 = [3.72, 3.52, 3.32, 3.12, 2.93, 2.75].map((x, i) => ({ x, y: -0.12 - i * 0.012, h: 0.46 - abs(i - 2) * 0.025, c: 0.14, l: 0.09 })), gs = slits(G6);
  GILD = (x, y, z) => (abs(z) > 0.2 ? gs(x, y, z) : 9);
  SDF = (x, y, z) => { let d = bodyD(x, y, z); const az = abs(z);
    if (x > 2.3 && x < 4.2 && abs(d) < 0.4 && az > 0.2) { const m = sst(0.64, 0.4, abs(y + 0.15)); let r = 0; for (const s of G6) { const q = (y - s.y) / s.h, t = (x - (s.x - s.c * q * q + s.l * q)) / 0.2; if (t > 0 && t < 1) r = max(r, (1 - t) * (1 - t)); } d -= 0.065 * r * m; d = smax(d, -max(gs(x, y, z) - 0.028, -d - 0.12), 0.02); }
    if (x > 3.8) { const u = smax(d, x > HX ? yU(x) - y : -9, 0.04), j = jaw(x, y, z); d = x > HX - 0.35 ? smin(x > HX ? u : d, j, 0.03) : d; d = smax(d, -cavity(x, y, z), 0.04);
      d -= 0.030 * exp(-((hypot((x - 5.02) * 0.7, y - 0.14, az - 0.50) / 0.22) ** 2)); d = smax(d, -(hypot(x - 5.06, y - 0.12, az - 0.590) - 0.118), 0.05); d = smax(d, -ell(x - 5.78, y - 0.04, az - 0.24, 0.07, 0.03, 0.06), 0.02); }
    d -= 0.03 * exp(-((atan2(az, y) / 0.16) ** 2)) * sst(-3.5, 0, x) * sst(5.2, 3.5, x);                                                      // a ridge down the back
    for (const f of FINS) d = smin(d, f.at(x, y, z), f.k);
    return d; };
  LO = [-7.4, -1.5, -3.45]; HI = [6.4, 2.05, 3.45]; FINE = { x: [4.3, 6.1], y: [-0.7, 0.4], z: [-0.65, 0.65] };
  const LC = Q.get('lc') || (HERO ? '#b4eaa4' : '#b0efa0'), c = lin(LC), LG = `vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`;
  // the line of light: it starts a clear gap behind the eye, sweeps up over the gills and shoulders, sinks along the flank
  const LA = curve([[-6.4, 1.5], [-4, 1.40], [-2, 1.20], [0, 0.98], [1.8, 0.84], [3.2, 0.90], [4.4, 1.10], [5, 1.2]]), lineA = (x) => look(LA, x, 0) * (HERO ? 1 : 0.80);
  // light organs under the skin: x, radius, brightness; large at the shoulders, small at the tail, a bigger one now and then
  const EL = HERO ? 2.5 : 2.3; ORG = []; { const K = HERO ? 1 : num('ok', 1.75), ph = F / 8 * 2 * PI; let x = 4.22, i = 0; while (x > -6.1) { const t = (4.22 - x) / 10.3, big = i % 4 === 1, rr = lerp(0.058, 0.020, pow(t, 0.7)) * (big ? 1.55 : 0.74 + 0.3 * hs(i * 3.1)) * K * (i ? 1 : 0.8), pu = 0.5 + 0.5 * cos((x - 2.9) * 1.25 + (HERO ? 0 : ph)); ORG.push(new THREE.Vector4(x, rr, (big ? 1 : 0.62) * lerp(1, 0.62, t) * (0.42 + 0.58 * pu), 0)); const nb = (i + 1) % 4 === 1, r2 = lerp(0.058, 0.020, pow(t, 0.7)) * (nb ? 1.55 : 0.85) * K; x -= (rr + r2) * EL + 0.045 * K + 0.07 * hs(i * 1.3 + 5); i++; } }
  SKIN = { film: true, cc: HERO ? 0.30 : 0.42, ccr: 0.30, spec: HERO ? 0.6 : 0.85, env: 0.25, scars: [[[4.2, 0.45, 0.45], [3.4, 0.62, 0.42]], [[1.6, 0.4, 0.62], [0.9, 0.15, 0.68]], [[-0.4, 0.4, 0.42], [-1.3, 0.25, 0.36]]],
    paint: `
      float ll=X.y, ow=1.-smoothstep(.05,.3,fin);
      pc=mix(vec3(.010,.0125,.0135),vec3(.021,.024,.025),n1)*(.55+.9*n2); pc=mix(pc,vec3(.045,.055,.056),smoothstep(.55,.72,n3)*.35*(1.-fin)); ${HERO ? '' : 'pc*=mix(1.,.45,smoothstep(.15,.7,rel)*(1.-fin));'}
      pc=mix(pc,vec3(.16,.18,.17),scar*.7); pc=mix(pc,vec3(.004),gil); if(cav>0.){ vec3 mo=mix(vec3(.105,.062,.058),vec3(.012,.008,.009),smoothstep(.2,.7,cav)); pc=mix(pc,mo,smoothstep(.06,.25,cav)); }
      // fins: black skin at the root, then a smoky film over uneven rays that run out to the edge
      float ry=max(FRAY(11,1.6),.45*FRAY(27,2.4))*smoothstep(.06,.2,fc), web=fin*smoothstep(.04,.5,fc+fs*.30)*smoothstep(.02,.34,fs+fc*.12); vec3 film=mix(vec3(.012,.015,.015),vec3(.050,.058,.053),smoothstep(.2,1.,fc)*(.5+.5*fs))*(.7+.6*n2);
      pc=mix(pc,film,web); pc=mix(pc,vec3(.006,.008,.008),ry*web*.85); pc=mix(pc,vec3(.16,.185,.165),smoothstep(.93,1.,fc)*web*.45);
      alp=1.-web*(1.-.80*ry)*mix(.12,.56,smoothstep(.2,1.,fc)); thn=web*(1.-.92*ry)*(.12+.88*fc*fc)*(.35+1.1*n2)*${HERO ? '1.25' : '.8'}; trc=vec3(.150,.150,.095);
      float core=0., ring=0., halo=0., hot=0.; if(abs(ll)<.6){ for(int i=0;i<${ORG.length};i++){ vec4 o=uO[i]; vec2 q=vec2(P.x-o.x,ll); q=vec2(q.x/${EL.toFixed(2)},q.y-q.x*.16)/o.y; float d=length(q+(vec2(vn(P*22.),vn(P*22.+9.))-.5)*.16); core+=exp(-pow(d/.74,3.))*o.z; hot+=exp(-d*d*4.5)*o.z; ring=max(ring,smoothstep(2.1,1.25,d)*smoothstep(.45,1.0,d)); halo+=exp(-d*d*.30)*o.z; } }
      float on=ow*(1.-gil)*step(cav,.01)*smoothstep(4.55,4.15,P.x)*smoothstep(-6.4,-5.6,P.x), ln=exp(-ll*ll*${HERO ? '2200.' : '520.'})*(.55+.45*vn(P*vec3(3.,1.,1.))), wash=exp(-ll*ll*26.);
      pc=mix(pc,vec3(.0022,.003,.003),ring*on*.9); pc*=1.-.5*core*on; em=(${LG}*(core*${HERO ? '.60' : '.95'}+min(halo,1.2)*${HERO ? '.060' : '.085'}+ln*${HERO ? '.16' : '.17'}+wash*${HERO ? '.014' : '.016'})+vec3(.80,.92,.70)*hot*${HERO ? '.36' : '.55'})*on; em+=${LG}*web*pow(smoothstep(.82,1.,fc),2.)*smoothstep(.15,.7,fs)*${HERO ? '.018' : '.10'};
      grn=.004*(1.-min(1.,core*on))*(1.-.85*web); H=(n3-.5)*.010*(1.-fin)+scar*.01+(ring*.012-min(1.,core)*.010)*on; rgh=.42+(n3-.5)*.22+.06*fin; rgh=mix(rgh,.25,smoothstep(.1,.4,cav)); wr=0.;` };
  // signed distance from the line, measured on the skin
  EXTRA = (x, y, z) => { const a = lineA(x), p = onBody(x, a), q = onBody(x, a + 0.02), u = q[1] - p[1], w = q[2] - p[2], l = hypot(u, w) || 1; return [0, ((y - p[1]) * u + (abs(z) - p[2]) * w) / l]; };
  HP = { yc: [0.06, 0.40, 0.06, -0.80, -0.78, -0.12], ps: 0.07, pitch: -0.05, pc: 0.10, roll: 0.25, rc: 0.4 };
  DRESS = (K) => {
    for (const s of [-1, 1]) K.eye([5.06, 0.12, s * 0.488], [0.22, -0.22, s], 0.104, 'pale');
    const wid = (x, y) => { const sc = sec(x), q = clamp(abs(y - sc.cy) / (y > sc.cy ? sc.t : sc.b), 0, 0.999); return sc.w * sqrt(1 - q * q); };
    const bk = (X, Y) => { const dx = X - HX, dy = Y - HY; return [HX + dx * ca + dy * sa, HY - dx * sa + dy * ca]; };
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const t = (i + 0.35 + 0.22 * sin(i * 2.7)) / 8, x = 6.03 - 1.36 * pow(t, 1.15), y = yU(x), z = max(0.03, wid(x, y) - 0.05), l = [0.20, 0.46, 0.17, 0.34, 0.13, 0.26, 0.12, 0.10][i]; K.tooth([x - 0.02, y + 0.02, s * z], [0.12, -1, s * 0.05], l, 0.020 + l * 0.05, [-1, 0, s * 0.5], 0.16); }
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const t = (i + 0.55 + 0.2 * sin(i * 3.1 + 1)) / 8.4, X = 6.05 - 1.34 * pow(t, 1.15), Y = yU(X), z = max(0.035, wid(X, Y) - 0.055), p = bk(X, Y - 0.03), l = [0.50, 0.18, 0.32, 0.14, 0.24, 0.12, 0.15, 0.08][i]; K.tooth([p[0], p[1], s * z], [0.02 + sa, 1, s * 0.06], l, 0.020 + l * 0.05, [-1, 0, s * 0.5], -0.16); }
    // what the organs throw on the skin round them
    for (const s of [-1, 1]) for (const X of [3.6, 2.2, 0.6, -1.4, -3.6]) { const p = onBody(X, lineA(X)); K.glow([p[0], p[1] + 0.14, s * (p[2] + 0.16)], LC, (HERO ? 0.10 : 0.2) * (X > 0 ? 1 : 0.6), 1.3); }
  };
}

// -------------------------------- c: Ithaca's own
function plated() {
  PW = 2.25;
  BODY = curve([[-5.35, 0.03, 0.05, 0.05, 0.02], [-5.0, 0.10, 0.14, 0.14, 0.01], [-4.5, 0.18, 0.21, 0.20, 0], [-3.9, 0.25, 0.28, 0.27, 0], [-3.2, 0.34, 0.38, 0.36, 0], [-2.3, 0.48, 0.52, 0.48, 0], [-1.2, 0.68, 0.70, 0.66, 0], [0, 0.88, 0.88, 0.82, 0], [1.2, 1.03, 1.01, 0.94, 0], [2.3, 1.13, 1.06, 1.0, 0], [3.1, 1.13, 1.0, 0.95, 0], [3.9, 0.98, 0.82, 0.78, 0], [4.6, 0.72, 0.60, 0.58, 0], [5.2, 0.45, 0.42, 0.40, -0.03], [5.7, 0.245, 0.25, 0.25, -0.08], [6.05, 0.12, 0.13, 0.14, -0.13], [6.25, 0.03, 0.03, 0.04, -0.17]]);
  paired({ kind: 1, y: -0.40, z: 0.74, drop: 0.34, span: 2.72, k: 0.26, curl: -0.14, le: [[0, 3.06], [0.15, 2.98], [0.35, 2.62], [0.6, 1.94], [0.82, 1.10], [1, 0.18]], te: [[0, 1.42], [0.1, 1.38], [0.3, 1.22], [0.55, 0.84], [0.8, 0.36], [1, -0.02]], th: [[0, 0.17], [0.3, 0.11], [1, 0.028]], nick: [[0.27, 0.045, 0.13], [0.44, 0.04, 0.15], [0.60, 0.04, 0.13], [0.76, 0.035, 0.10]], e: 0.02 });
  paired({ kind: 1, y: -0.12, z: 0.56, drop: 0.06, span: 1.72, k: 0.22, curl: -0.08, le: [[0, 0.14], [0.2, -0.04], [0.5, -0.50], [0.8, -1.14], [1, -1.72]], te: [[0, -1.24], [0.2, -1.24], [0.5, -1.36], [0.8, -1.62], [1, -1.84]], th: [[0, 0.12], [1, 0.024]], nick: [[0.34, 0.05, 0.11], [0.56, 0.05, 0.10], [0.77, 0.04, 0.07]], e: 0.02 });
  // two blades on the back, one ahead of the other, each leaning its own way
  median({ kind: 2, y: 0.68, z: 0.06, cant: 0.42, span: 1.62, k: 0.26, le: [[0, 2.36], [0.25, 1.86], [0.55, 1.22], [0.8, 0.60], [1, 0.02]], te: [[0, 0.40], [0.2, 0.36], [0.5, 0.20], [0.8, -0.02], [1, -0.12]], th: [[0, 0.13], [1, 0.024]], nick: [[0.36, 0.045, 0.13], [0.56, 0.045, 0.12], [0.76, 0.035, 0.08]], e: 0.02 });
  median({ kind: 2, y: 0.54, z: -0.06, cant: -0.42, span: 1.50, k: 0.26, le: [[0, 1.10], [0.25, 0.62], [0.55, 0.02], [0.8, -0.56], [1, -1.10]], te: [[0, -0.74], [0.2, -0.76], [0.5, -0.92], [0.8, -1.12], [1, -1.22]], th: [[0, 0.12], [1, 0.024]], nick: [[0.36, 0.045, 0.12], [0.56, 0.045, 0.11], [0.76, 0.035, 0.07]], e: 0.02 });
  // the tail forks: two broad crescents canted over to each side, a small rudder under them
  for (const s of [-1, 1]) median({ kind: 3, y: 0.0, z: 0, cant: s * num('cant', HERO ? 0.72 : 0.92), span: 2.34, k: 0.18, le: [[0, -4.14], [0.12, -4.40], [0.3, -4.80], [0.55, -5.40], [0.8, -6.04], [1, -6.62]], te: [[0, -5.42], [0.12, -5.46], [0.3, -5.62], [0.55, -5.96], [0.8, -6.38], [1, -6.74]], th: [[0, 0.12], [0.3, 0.08], [1, 0.022]], nick: [[0.34, 0.04, 0.11], [0.52, 0.04, 0.11], [0.70, 0.035, 0.09], [0.85, 0.03, 0.05]], e: 0.02 });
  median({ kind: 3, y: -0.06, span: 1.02, k: 0.16, down: 1, le: [[0, -3.95], [0.4, -4.52], [1, -5.42]], te: [[0, -5.15], [0.4, -5.20], [1, -5.54]], th: [[0, 0.08], [1, 0.02]], nick: [[0.5, 0.05, 0.07]], e: 0.018 });
  // the plates: a casque over head and shoulders, then rings that lap backward to the tail
  const PB = [6.6, 2.62, 1.56, 0.58, -0.34, -1.20, -1.98, -2.68, -3.29, -3.82, -4.28];
  const plate = (x, y, z) => { const s = sec(clamp(x, -5, 6)), a = atan2(abs(z) / s.w, (y - s.cy) / (y > s.cy ? s.t : s.b)), xs = x + 0.42 * exp(-((a / 0.55) ** 2)) - 0.10 * a * a * 0.5; if (xs < PB[PB.length - 1]) return [0, 0, a, 0]; let k = 0; while (k < PB.length - 2 && xs < PB[k + 1]) k++; const L = PB[k] - PB[k + 1], t = clamp((PB[k] - xs) / L, 0, 1);
    const e = k === 0 ? 1.95 + 0.25 * sst(3.4, 4.6, x) : 1.86 - 0.42 * pow(abs(t * 1.7 - 0.85), 3) - 0.12 * k / 10; return [t, k, a, sst(e, e - 0.10, a), L]; };
  const sut = (x, a) => min(min(abs(a) * 0.9, abs(a - 0.95 - 0.18 * sin(x * 2)) * 0.8), min(abs(x - 3.35 + a * 0.35), abs(x - 4.62 - a * 0.10)));
  const OA = HERO ? 0.24 : 0.105 + 0.03 * sin(F / 8 * 2 * PI), HX = 4.35, open = (x) => max(0, x - HX) * tan(OA);
  const cavity = (x, y, z) => ell(x - 4.98, y + 0.02, z, 0.86, 0.40, 0.24 + 0.14);
  CAVD = (x, y, z) => (x > 3.9 ? min(cavity(x, y, z), x > HX ? abs(z) - open(x) - 0.03 : 9) : 9);
  const G4 = [[2.36, 0.10], [2.06, 0.10], [1.76, 0.09]].map(([x]) => ({ x, y: -0.44, h: 0.30, c: 0.10, l: 0.10 })), gs = slits(G4); GILD = (x, y, z) => (abs(z) > 0.3 ? gs(x, y, z) : 9);
  const EYES = [[4.16, 1.09, 0.098, 1], [3.76, 0.80, 0.072, 1], [3.60, 1.10, 0.060, 1], [4.16, 1.09, 0.098, -1], [3.76, 0.80, 0.072, -1]].map(([x, a, r, s]) => { const p = onBody(x, a); return { p: [p[0] + 0.02, p[1] + 0.085 * cos(a), s * (p[2] + 0.085 * sin(a))], r, s, a }; });
  SDF = (x, y, z) => { const az = abs(z); let d = bodyD(x, y, az - (x > HX ? open(x) : 0));
    if (abs(d) < 0.5) { const [t, k, a, on, L] = plate(x, y, z); if (on > 0) { let r = k === 0 ? 0.030 + 0.085 * sst(0.015, 0.13, sut(x, a)) * sst(6.2, 5.2, x) + 0.05 * sst(0.80, 1, t) : 0.02 + 0.115 * pow(t, 1.3) * min(1, L / 0.7) + 0.13 * exp(-((a / 0.15) ** 2)) * t; if (k === 0) r += 0.10 * exp(-(((a - 0.60) / 0.14) ** 2)) * sst(2.7, 3.4, x) * sst(5.6, 4.6, x) + 0.115 * exp(-(((a - 0.84 + (x - 4.16) * 0.16) / 0.095) ** 2)) * sst(3.45, 3.85, x) * sst(4.85, 4.45, x); d -= r * on * (k === 0 ? 1 : 1 - 0.9 * sst(0.985, 1, t)); }
      if (x > 1.4 && x < 2.8 && az > 0.3) d = smax(d, -max(gs(x, y, z) - 0.028, -d - 0.12), 0.02); }
    if (x > 3.6) { d = smax(d, -max(az - open(x) - 0.012, HX + 0.05 - x), 0.05); d = smax(d, -cavity(x, y, z), 0.05); }
    if (x > 2.9 && x < 4.8) for (const e of EYES) { const q = hypot(x - e.p[0], y - e.p[1], z - e.p[2]); if (q < 0.6) { d -= 0.07 * exp(-((q / (e.r * 1.7)) ** 2)); d = smax(d, -(q - e.r * 1.02), 0.03); } }
    for (const f of FINS) d = smin(d, f.at(x, y, z), f.k);
    return d; };
  EXTRA = (x, y, z) => { const [t, k, a, on] = plate(x, y, z); return [on > 0.5 ? 1 + t * 0.98 + k * 2 : 0, a]; };
  LO = [-6.95, -1.45, -3.6]; HI = [6.35, 2.4, 3.6]; FINE = { x: [4.3, 6.2], y: [-0.6, 0.6], z: [-0.6, 0.6] };
  SKIN = { film: true, cc: 0.3, ccr: 0.35, spec: 0.7, scars: [[[4.0, 0.70, 0.55], [3.2, 0.95, 0.42]], [[3.5, 0.5, 0.95], [2.9, 0.75, 0.86]], [[0.4, 0.75, 0.55], [-0.2, 0.62, 0.62]], [[2.9, 0.95, -0.5], [2.75, 0.55, -0.95]]],
    paint: `
      float pl=smoothstep(.5,.95,X.x), t=fract((X.x-1.)*.5)*2./.98, kk=floor((X.x-1.)*.5); t=clamp(t,0.,1.);
      vec3 coral=mix(vec3(.52,.110,.060),vec3(.70,.23,.130),n1)*(.62+.72*n2), bone=mix(vec3(.45,.315,.175),vec3(.62,.47,.30),n1)*(.55+.72*n2), umb=vec3(.070,.030,.027);
      vec3 sk=mix(coral,vec3(.62,.33,.21)*(.7+.5*n2),smoothstep(-.45,-.95,rel)); sk=mix(sk,umb,smoothstep(.54,.68,n3+.18*smoothstep(-.4,.4,rel)-.05)*.75);
      float gl=.5+.5*sin(t*30.+n2*5.); vec3 b2=bone*(.90+.10*gl*smoothstep(.2,.8,t)); b2=mix(b2,vec3(.62,.17,.095)*(.7+.6*n2),smoothstep(.35,1.,t+(n2-.5)*.6)*.78*step(.5,kk)); b2=mix(b2,umb,smoothstep(.13,.0,t)*.85*step(.5,kk)); b2=mix(b2,umb*1.4,smoothstep(.56,.72,n3+.10*sin(P.x*3.1))*.5); { float sd=smoothstep(.62,.30,X.y+(n2-.5)*.75+(n3-.5)*.35)*step(.5,kk)*smoothstep(1.02,.70,t+(n2-.5)*.25); b2=mix(b2,umb*1.5+vec3(.03,.012,.008)*n3,sd*.86); float sp2=smoothstep(.30,.12,abs(X.y-1.18-.1*sin(kk*2.))+(n2-.5)*.4)*step(.5,kk)*smoothstep(.85,.45,abs(t-.4)*2.); b2=mix(b2,umb*2.,sp2*.55); }
      if(kk<.5){ float a=X.y; float su=min(min(a*.9,abs(a-.95-.18*sin(P.x*2.))*.8),min(abs(P.x-3.35+a*.35),abs(P.x-4.62-a*.10))); float sl=smoothstep(.085,.012,su+(n3-.5)*.05); b2=mix(b2,umb,sl*.9); gl*=.6; float mask=smoothstep(.34,.12,abs(a-1.02-.05*sin(P.x*3.))+(n2-.5)*.22)*smoothstep(2.9,3.5,P.x)*smoothstep(5.6,4.7,P.x); b2=mix(b2,umb*1.2,mask*.88); b2=mix(b2,vec3(.42,.13,.08),smoothstep(4.7,6.1,P.x)*.65); b2=mix(b2,vec3(.60,.18,.10)*(.6+.8*n2),smoothstep(1.35,1.95,a+(n2-.5)*.5)*.55); b2=mix(b2,vec3(.55,.24,.17)*(.7+.6*n2),smoothstep(.20,.07,su+(n2-.5)*.12)*(1.-sl)*.5); }
      pc=mix(sk,b2,pl*(1.-fin));
      float sp=max(smoothstep(.19,.11,fc),smoothstep(.90,.98,fs))*fin; float ry=max(FRAY(13,1.5),.5*FRAY(31,2.0)), web=fin*(1.-sp)*smoothstep(.05,.30,fs+fc*.1); vec3 mem=mix(vec3(.44,.095,.052),vec3(.24,.036,.030),smoothstep(.3,.95,fc+(n2-.5)*.3))*(.75+.5*n2); mem=mix(mem,vec3(.66,.36,.22)*(.6+.5*n2),ry*.9); mem=mix(mem,vec3(.76,.50,.36),smoothstep(.95,1.,fc)*.6); vec3 fcx=mix(mem,bone*1.05,sp); pc=mix(pc,fcx,smoothstep(.15,.6,fin));
      alp=1.-web*(1.-.85*ry)*mix(.16,.55,smoothstep(.2,.95,fc))*smoothstep(.16,.50,fs);
      pc=mix(pc,vec3(.74,.68,.57),scar*.6*pl); if(cav>0.){ vec3 mo=mix(vec3(.40,.13,.10),vec3(.05,.008,.010),smoothstep(.2,.7,cav)); pc=mix(pc,mo,smoothstep(.15,.45,cav)); } pc*=1.-.88*gil;
      thn=fin*(1.-sp)*(.45+.55*fs)*(1.-.6*ry)*.55; trc=vec3(.95,.26,.13);
      grn=.0085*(1.-.8*web); H+=(n3-.5)*.016*(1.-fin)+gl*.005*smoothstep(.2,.8,t)*pl*(1.-fin)+scar*.012; rgh=mix(.36,.52,pl)+(n3-.5)*.2; rgh=mix(rgh,.22,smoothstep(.1,.4,cav)); wr=.4*(1.-pl);` };
  HP = { yc: [0.06, 0.40, 0.06, -0.80, -0.78, -0.12], ps: 0.07, pitch: -0.05, pc: 0.10, roll: 0.25, rc: 0.35 };
  DRESS = (K) => {
    for (const e of EYES) { const n = [0.28, cos(e.a) * 0.9, e.s * sin(e.a)], l = hypot(...n); K.eye(e.p.map((v, i) => v - n[i] / l * e.r * 0.28), n, e.r, 'gold'); }
    // shearing blades on the inner edges of the two half jaws, above and below, closing toward each other
    for (const s of [-1, 1]) for (const u of [1, -1]) for (let i = 0; i < 8; i++) { const x = 5.98 - i * 0.165, sc = sec(x), h = (u > 0 ? sc.t : sc.b), y = sc.cy + u * h * 0.80, z = open(x) + 0.03, k = (0.55 + 0.45 * sin(PI * min(1, (i + 1) / 7))) * (i % 2 ? 0.72 : 1); K.tooth([x, y, s * z], [-0.22, -u * 0.40, -s], 0.27 * k, 0.082 * k, [-1, u * 0.35, s * 0.22], 0.05); }
    for (const s of [-1, 1]) K.tooth([6.16, -0.14, s * (open(6.16) + 0.05)], [0.35, -0.25, -s * 0.9], 0.30, 0.10, [0, 1, 0], 0.0);
  };
}
({ a: white, b: black, c: plated })[V]();
for (const k of ['pitch', 'pc', 'ps', 'roll', 'rc', 'lag']) HP[k] = num('h_' + k, HP[k] ?? { ps: 0, lag: 0.25 }[k]);
if (Q.get('yc')) HP.yc = Q.get('yc').split(',').map(Number);
HP.Y = curve([-0.08, 0, 0.18, 0.40, 0.65, 0.85, 1, 1.12].map((u, i) => [u, i === 0 ? HP.yc[0] : i === 7 ? HP.yc[5] : HP.yc[i - 1]]));
spine();

// ------------------------------------------------------------------------------------------------ the scene
let RIG = null; const LAMPS = [], RIM = [];
export default async function (L) {
  const scene = L.getScene(), root = L.getRoot(), INFO = { v: V, lamps: [], photo: [] };
  // ---- the Dry Suit warbot, taken from its own scene as it stands
  let bot = null, botLamps = [];
  if (HERO && num('bot', 1)) {
    history.replaceState(null, '', '?b=rob_deep&v=b&r=warbot'); const had = new Set(scene.children), hadR = new Set(root.children), mk = [];
    const mod = await import('./rob_deep.js?for=shark'); mod.default({ ...L, TOD: 'day', mark: (n, x, y, z, p) => { const o = L.mark(n, x, y, z, p); mk.push([n, o]); return o; }, useCamera: () => {}, pointLight: () => ({}) }); history.replaceState(null, '', URL0);
    for (const o of [...scene.children]) if (!had.has(o) && (o.isLight || o.isObject3D && !o.isGroup)) scene.remove(o);
    bot = new THREE.Group(); for (const o of [...root.children]) if (!hadR.has(o)) bot.add(o); root.add(bot); botLamps = mk.filter(([n]) => n.startsWith('lamp')).map(([, o]) => o);
    bot.traverse((o) => { if (o.isMesh) { const m = o.material; if (m.userData.glow && m.emissiveIntensity) { if (!m.userData.cut) { m.userData.cut = 1; m.emissiveIntensity *= 0.85; } } } });
  }
  // ---- the body
  const t0 = performance.now(), H = num('h', HERO ? 0.021 : 0.026), geo = polygonize(SDF, LO, HI, H, { ...FINE, h: H * 0.6 }), P = geo.attributes.position, n = P.count, S = new Float32Array(n * 4), X = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), s = sec(x), b = bodyD(x, y, z); let bd = 9, bf = null, c = 0, q = 0; for (const f of FINS) { const d = f.at(x, y, z); if (d < bd) { bd = d; bf = f; c = FO.c; q = FO.s; } }
    const fin = bd < 0.24 ? sst(0.02, V === 'c' ? 0.24 : 0.34, b) * sst(0.24, 0.02, bd) : 0; S[i * 4] = clamp((y - s.cy) / (y > s.cy ? s.t : s.b), -1.5, 1.5); S[i * 4 + 1] = fin; S[i * 4 + 2] = c; S[i * 4 + 3] = q;
    const cv = CAVD(x, y, z), gi = GILD(x, y, z), ex = EXTRA(x, y, z); X[i * 4] = CAVX ? CAVX(x, y, z) : cv < 0.03 ? clamp((0.03 - cv) / 0.2, 0, 1) + (cv < 0.02 ? 0.12 : 0) : 0; X[i * 4 + 1] = fin > 0.1 ? 0 : (gi < 0.14 && abs(b) < 0.25 ? 1 : 0); X[i * 4 + 2] = V === 'a' ? (bf && fin > 0.01 ? bf.kind : 0) : ex[0]; X[i * 4 + 3] = ex[1]; }
  geo.setAttribute('aS', new THREE.BufferAttribute(S, 4)); geo.setAttribute('aX', new THREE.BufferAttribute(X, 4)); bend(geo);
  const G = new THREE.Group(); root.add(G); const skin = new THREE.Mesh(geo, skinMat(SKIN)); skin.castShadow = skin.receiveShadow = true; G.add(skin); let film = null; if (SKIN.film) { film = new THREE.Mesh(geo, skinMat({ ...SKIN, part: 1 })); film.material.transparent = true; film.receiveShadow = true; film.renderOrder = 5; film.userData.film = true; G.add(film); } INFO.verts = n; INFO.ms = Math.round(performance.now() - t0);
  const live = ORG ? skinMat(SKIN) : null; if (live) live.onBeforeCompile = ((f) => (s) => { f(s); s.fragmentShader = s.fragmentShader.replace('if(uP<.5?alp<.985:alp>=.985) discard;', ''); })(live.onBeforeCompile); if (live) live.customProgramCacheKey = () => 'sharklive' + V;
  // ---- eyes, teeth, light organs
  const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; G.add(o); return o; };
  const glowM = {}, teeth = [], beads = {};
  const eyeTex = (kind) => { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'), st = { black: [[0, '#010102'], [0.42, '#020304'], [0.50, '#101a20'], [0.60, '#0a1014'], [1, '#05070a']], pale: [[0, '#aebbb3'], [0.16, '#a2afa7'], [0.26, '#84928a'], [0.34, '#55615b'], [0.41, '#1f2725'], [0.47, '#070b0a'], [1, '#040606']], gold: [[0, '#050302'], [0.22, '#070302'], [0.26, '#8a4a10'], [0.31, '#b9761f'], [0.36, '#4a2408'], [0.42, '#120704'], [0.50, '#0c0503'], [1, '#160a07']] }[kind];
    const q = g.createLinearGradient(0, 0, 0, 256); for (const [a, b] of st) q.addColorStop(a, b); g.fillStyle = q; g.fillRect(0, 0, 256, 256); if (kind === 'gold') for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${i % 2 ? '255,255,240' : '10,20,10'},${R(0.08, 0.3)})`; g.lineWidth = R(0.6, 2); const x = R(0, 256); g.beginPath(); g.moveTo(x, 44); g.lineTo(x + R(-4, 4), 118); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const eyeM = {}; const K = {
    eye(p, dir, r, kind) { const g = new THREE.SphereGeometry(r, 48, 32); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize())); g.translate(...p); bend(g);
      if (!eyeM[kind]) { const t = eyeTex(kind), m = new THREE.MeshPhysicalMaterial({ map: t, color: kind === 'pale' && HERO ? '#8f9691' : '#ffffff', roughness: kind === 'pale' ? 0.3 : 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }); m.envMapIntensity = kind === 'black' ? 0.45 : 0.6; if (kind !== 'black') { m.emissive = lin(kind === 'pale' ? '#d6e6d6' : '#e0a24a'); m.emissiveMap = t; m.emissiveIntensity = kind === 'pale' ? (HERO ? 0.22 : 0.75) : (HERO ? 0.10 : 0.35); m.userData.glow = kind === 'pale' ? (HERO ? '#1c211d' : '#54705a') : '#2a1a08'; } eyeM[kind] = m; }
      add(g, eyeM[kind]); INFO.photo.push(place(p).toArray()); },
    // a tooth: base point, direction, length, half width along w, a curl toward +x (or back)
    tooth(p, dir, len, hw, w, curl = 0, flat = 0) { const D = new THREE.Vector3(...dir).normalize(), W = new THREE.Vector3(...w).normalize(); W.addScaledVector(D, -W.dot(D)).normalize(); const T = new THREE.Vector3().crossVectors(D, W), th = flat ? hw * flat : max(hw * 0.38, 0.014), pos = [], idx = [], n = 5, m = 8;
      for (let i = 0; i <= n; i++) { const t = i / n, k = flat ? (1 - t) * (1 + 0.35 * t) : 1 - pow(t, 1.25), c = curl * len * t * t, sk = flat ? 0.26 : 0.12; for (let j = 0; j < m; j++) { const a = j / m * 2 * PI, q = new THREE.Vector3(...p).addScaledVector(D, len * (t * (1 + sk) - sk)).addScaledVector(W, cos(a) * hw * k).addScaledVector(T, sin(a) * th * k); q.x += c; pos.push(q.x, q.y, q.z); if (i < n) { const o = i * m + j, r = i * m + (j + 1) % m; idx.push(o, r, o + m, r, r + m, o + m); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); teeth.push(g); },
    bead(p, r, sc, col, k) { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(...sc); g.translate(...p); (beads[k] = beads[k] || []).push(g); beads.col = col; },
    glow(p, col, k, reach) { const q = place(p), l = new THREE.PointLight(col, k, reach, 1.6); l.position.copy(q); G.add(l); LAMPS.push(l); INFO.photo.push(q.toArray()); },
  };
  DRESS(K);
  if (teeth.length) { const g = mergeGeometries(teeth); g.computeVertexNormals(); bend(g); const m = new THREE.MeshPhysicalMaterial({ color: { a: '#e6e2d2', b: '#c9d6cf', c: '#ede0c4' }[V], roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.15, side: THREE.DoubleSide }); m.envMapIntensity = 0.5; add(g, m); }
  for (const k of Object.keys(beads)) if (k !== 'col') { const g = mergeGeometries(beads[k]); bend(g); const c = lin(beads.col), m = new THREE.MeshStandardMaterial({ color: '#0a0c0a', emissive: c.clone().lerp(lin('#ffffff'), 0.10), emissiveIntensity: +k * (HERO ? 1.35 : 1.25), roughness: 0.4 }); m.envMapIntensity = 0; m.userData.glow = '#' + c.clone().multiplyScalar(+k * (HERO ? 0.8 : 0.6)).getHexString(); add(g, m, false); }

  // ------------------------------------------------------------------------------------------------ camera, floor, lamps
  const FY = -num('alt', 4.6), D3 = (a) => new THREE.Vector3(...a);
  if (!HERO) { const W = 15, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 60); cam.position.set(0, 30, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam); }
  else {
    const az = num('az', 52) * PI / 180, el = num('el', 17) * PI / 180, d = num('d', { a: 15.7, b: 16.0, c: 17.7 }[V]), at = [num('at0', { a: -0.95, b: -1.05, c: -1.86 }[V]), num('at1', -1.45), num('at2', V === 'c' ? 0.86 : 0.6)], cam = new THREE.PerspectiveCamera(num('fov', 42), config.w / config.h, 0.5, 220); cam.position.set(at[0] + cos(az) * cos(el) * d, at[1] + sin(el) * d, at[2] + sin(az) * cos(el) * d); cam.lookAt(...at); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
    INFO.cam = { pos: cam.position.toArray(), view: cam.matrixWorldInverse.elements, proj: cam.projectionMatrix.elements, floor: FY };
    // the floor (as the sub's): rippled silt with the game's own ground in it, low dunes, half-sunk stones
    const tx = await new THREE.TextureLoader().loadAsync('/art/tiles/ground.webp'), c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.filter = 'saturate(0.4) brightness(1.15)'; g.drawImage(tx.image, 0, 0, 1024, 1024); const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const B0 = [num('bx', -1.9), num('bz', 2.0)], BA = num('ba', 16) * PI / 180, BP = num('bp', 0.06), BS = 0.72, near = (x, z) => sst(5.6, 3.2, hypot(x - B0[0], z - B0[1]));
    // the robot's running gear in its own frame: half length, inner and outer edge of each skirt, the hem's height
    const FT = { x0: -94 / 25.6, x1: 88 / 25.6, zi: 46 / 25.6, zo: 79 / 25.6, y: 0.1 }; if (bot) { for (const k in FT) FT[k] *= BS; INFO.foot = { ...FT, x: B0[0], z: B0[1], a: BA }; }
    const loc = (x, z) => { const dx = x - B0[0], dz = z - B0[1]; return [dx * cos(BA) - dz * sin(BA), dx * sin(BA) + dz * cos(BA)]; };
    const box = (px, pz, x0, x1, z0, z1) => { const a = max(x0 - px, px - x1), b = max(z0 - pz, pz - z1); return a > 0 && b > 0 ? hypot(a, b) : max(a, b); };   // signed distance to a rectangle
    const skirtD = (x, z) => { const [a, b] = loc(x, z); return box(a, abs(b), FT.x0, FT.x1, FT.zi, FT.zo); };
    const dent = (x, z) => { if (!bot) return 0; const [a, b] = loc(x, z), d = box(a, abs(b), FT.x0, FT.x1, FT.zi, FT.zo), n = vn2(x * 3.1 + 7, z * 3.1), back = sst(FT.x0 + 0.3, FT.x0 - 0.4, a) * sst(FT.x0 - 7, FT.x0 - 1.5, a), c = abs(abs(b) - (FT.zi + FT.zo) / 2), hw = (FT.zo - FT.zi) / 2;
      return -0.10 * sst(0.05, -0.12, d) + (0.07 + 0.08 * n) * exp(-(((d - 0.13) / 0.13) ** 2)) + back * (-0.13 * sst(hw + 0.05, hw - 0.15, c) + 0.07 * exp(-(((c - hw - 0.08) / 0.12) ** 2)) + 0.02 * sin(a * 16) * sst(hw, hw - 0.2, c)); };
    const slope = (x, z) => loc(x, z)[0] * tan(BP);
    const ground = (x, z) => { const q = near(x, z), big = vn2(x * 0.11 + 9, z * 0.11 + 4) * 1.5 + vn2(x * 0.31, z * 0.31) * 0.45, rp = sin((x * 0.42 + z) * 4.6 + vn2(x * 0.35 + 3, z * 0.35) * 9) * 0.055 * sst(0.25, 0.65, vn2(x * 0.2 + 40, z * 0.2)), sm = vn2(x * 2.2, z * 2.2) * 0.07 + vn2(x * 6, z * 6) * 0.03; return lerp(big - 0.95 + rp, slope(x, z), q) + sm + dent(x, z); };
    const gm = new THREE.PlaneGeometry(90, 90, 760, 760); gm.rotateX(-PI / 2); { const p = gm.attributes.position, u = gm.attributes.uv, cl = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const f = (v) => v * (0.30 + 0.70 * pow(abs(v) / 45, 0.8)); const x = f(p.getX(i)) + B0[0] * 0.8, z = f(p.getZ(i)) + B0[1] * 0.8; p.setXYZ(i, x, FY + ground(x, z), z); u.setXY(i, x / 40 * 2.6, z / 40 * 2.6); let k = 1; if (bot) { const [a, b] = loc(x, z), d = skirtD(x, z), u = box(a, abs(b), FT.x0, FT.x1, 0, FT.zi); k = (1 - 0.86 * exp(-((max(0, d) / 0.20) ** 1.2))) * (1 - 0.38 * exp(-max(0, d) / 0.8)) * (1 - 0.5 * sst(1.1, -0.9, u)); } cl[i * 3] = cl[i * 3 + 1] = cl[i * 3 + 2] = k; } gm.setAttribute('color', new THREE.BufferAttribute(cl, 3)); gm.computeVertexNormals(); }
    const sand = new THREE.MeshStandardMaterial({ map, roughness: 0.95, color: '#cfd0c4', vertexColors: true }); sand.envMapIntensity = 0; const fl = new THREE.Mesh(gm, sand); fl.receiveShadow = true; fl.userData.floor = true; root.add(fl);
    const stone = new THREE.MeshStandardMaterial({ color: '#4a4c49', roughness: 0.9 }); stone.envMapIntensity = 0; _s = 991;
    for (let i = 0; i < 130; i++) { const big = i < 9, r = big ? R(0.35, 0.9) : R(0.05, 0.18), a = R(0, 6.28), q = R(3, 20), x = cos(a) * q, z = sin(a) * q; if (near(x, z) > 0.02 || (big && hypot(x - 6, z - 6) < 5)) continue; let ge = new THREE.IcosahedronGeometry(1, big ? 12 : 4), p = ge.attributes.position, sd = R(0, 99); for (let k = 0; k < p.count; k++) { const X = p.getX(k), Y = p.getY(k), Z = p.getZ(k), n = 0.72 + 0.5 * vn2(X * 1.6 + sd, Z * 1.6 + Y * 1.3) + 0.14 * vn2(X * 5 + sd, Y * 5 + Z * 4) + (big ? 0.05 * vn2(X * 14 + sd, Y * 13 + Z * 12) : 0); p.setXYZ(k, X * n * r * 1.25, Y * n * r * 0.72, Z * n * r); } ge.deleteAttribute('normal'); ge.deleteAttribute('uv'); ge = mergeVertices(ge, 1e-4); ge.computeVertexNormals(); ge.rotateY(R(0, 6)); ge.translate(x, FY + ground(x, z) + r * 0.12, z); const o = new THREE.Mesh(ge, stone); o.castShadow = o.receiveShadow = true; o.userData.floor = true; root.add(o); }
    // the robot on the floor under the shark, its two lamps turned up at it
    if (bot) { bot.scale.setScalar(BS); bot.position.set(B0[0], FY - FT.y - 0.05, B0[1]); bot.rotation.set(0, BA, BP, 'YZX'); bot.updateMatrixWorld(true);
      const tgt = [D3([num('tx', 2.2), num('ty', -0.2), num('tz', 0.3)]), D3([num('ux', 3.6), num('uy', 0.0), num('uz', 1.0)])];
      botLamps.slice(0, 2).forEach((o, i) => { const g = o.parent; g.position.y += num('lift', 0.26); g.position.x += 0.10; g.updateMatrixWorld(true); const c = g.getWorldPosition(new THREE.Vector3()), dv = tgt[i].clone().sub(c).normalize(), pq = g.parent.getWorldQuaternion(new THREE.Quaternion()); g.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dv))); g.updateMatrixWorld(true);
        const p = o.getWorldPosition(new THREE.Vector3()), rr = p.distanceTo(c) / 0.6; p.addScaledVector(dv, rr * 0.12); const s = new THREE.SpotLight('#eefdf4', num('spot', { a: 150, b: 62, c: 88 }[V]), 60, num('cone', 0.46), 0.9, 1.75); s.position.copy(p); s.target.position.copy(tgt[i]); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0008; s.shadow.normalBias = 0.02; s.shadow.radius = 3; s.shadow.camera.near = 0.3; scene.add(s, s.target); LAMPS.push(s); uSL.value.copy(p); INFO.lamps.push({ p: p.toArray(), d: dv.toArray(), r: rr, ang: num('cone', 0.46) });
        const b = new THREE.PointLight('#eefdf4', 2.2, 3.0, 1.8); b.position.copy(p).addScaledVector(dv, 0.35); scene.add(b); LAMPS.push(b); });
      for (const [x, y, z, k] of [[0, 1.0, 1.0, 5], [0, 1.0, -1.0, 4], [1.8, 0.8, 0, 5]]) { const l = new THREE.PointLight('#38d4ff', k, 5, 1.8), q = bot.localToWorld(D3([x * 2, y * 1.6, z * 3.6])); l.position.copy(q); scene.add(l); LAMPS.push(l); }
      // what the lit silt throws back up under the belly
      const bn = new THREE.PointLight('#9fd8c8', num('bounce', 16), 12, 1.4); bn.position.set(2.5, FY + 1.2, 2.2); scene.add(bn); LAMPS.push(bn); }
  }
  L.extra.cam = 'data:,' + btoa(JSON.stringify(INFO));

  // ------------------------------------------------------------------------------------------------ light
  // as the sub's: pass 1 the lamps, living light and a trace of reflection; then NS passes of the dark water's own light (a
  // dome with soft shadows), a soft key and cool rims, averaged and tone mapped
  const dir = (c, i, cast, m) => { const l = new THREE.DirectionalLight(c, i); l.visible = false; scene.add(l, l.target); if (cast) { l.castShadow = true; l.shadow.mapSize.set(m, m); const q = l.shadow.camera, e = HERO ? 11 : 8; q.left = q.bottom = -e; q.right = q.top = e; q.near = 1; q.far = 70; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; l.shadow.radius = 2; } return l; };
  const key = dir('#b9d3dc', 1, true, 2048), dome = dir('#ffffff', 1, true, 1536), rims = [dir('#8fe0f4', 1), dir('#6fb8f0', 1), dir(HERO ? '#ffeedd' : '#9fe6f2', 1)];
  const re = L.getRenderer(), draw = re.render.bind(re); let done = false;
  re.render = (sc, cam) => { if (done) { if (ORG) { skin.material = live; uG.value = 1; } if (film) film.visible = false; return draw(sc, cam); } done = true;
    const w = re.domElement.width, h = re.domElement.height, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), acc = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false });
    const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const bl = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, k: { value: new THREE.Vector4(1, 1, 1, 1) } }, vertexShader: vs, fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec4 k;void main(){vec4 c=texture2D(t,u);gl_FragColor=vec4(min(c.rgb,vec3(12.))*k.rgb,c.a*k.a);}', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bl); quad.frustumCulled = false; qs.add(quad);
    const mats = new Set(), clear = []; sc.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { mats.add(m); if (m.isShaderMaterial || m.isMeshBasicMaterial) clear.push(o); } }); const save = [...mats].map((m) => [m, m.envMapIntensity, m.emissiveIntensity]);
    const addPass = (k) => { bl.uniforms.k.value.set(...k); re.setRenderTarget(acc); re.autoClear = false; draw(qs, qc); re.autoClear = true; };
    re.setRenderTarget(acc); re.setClearColor(0, 0); re.clear();
    re.setRenderTarget(rt); draw(sc, cam); addPass([1, 1, 1, 1]);
    uE.value = 0; for (const l of LAMPS) l.visible = false; for (const o of clear) o.visible = false; for (const [m] of save) { m.envMapIntensity = 0; if (m.emissiveIntensity !== undefined) m.emissiveIntensity = 0; }
    const Kk = num('amb', HERO ? 0.95 : { a: 0.60, b: 0.46, c: 0.62 }[V]), KD = HERO ? [-0.25, 0.85, 0.25] : [-0.62, 0.72, -0.6]; key.visible = dome.visible = true; for (const r of rims) r.visible = true;
    const set = (l, d) => { const n = hypot(...d); l.position.set(...d.map((v) => v / n * 34)); };
    if (HERO) { const f = new THREE.Vector3(); cam.getWorldDirection(f); const sd = new THREE.Vector3(0, 1, 0).cross(f).normalize(); set(rims[0], [f.x * 0.9 + sd.x * 0.7, 0.75, f.z * 0.9 + sd.z * 0.7]); set(rims[1], [f.x * 0.8 - sd.x * 0.9, 0.35, f.z * 0.8 - sd.z * 0.9]); set(rims[2], [-f.x * 0.7 + sd.x * 0.3, 0.5, -f.z * 0.7 + sd.z * 0.3]); }
    else { set(rims[0], [-0.25, 0.20, -1]); set(rims[1], [0.1, 0.14, 1]); set(rims[2], [-1, 0.2, -0.1]); }
    const rk = num('rim', HERO ? { a: 1, b: 1.6, c: 1 }[V] : { a: 0.9, b: 1.25, c: 0.9 }[V]);
    rims[0].intensity = (HERO ? 2.3 : 2.4) * Kk * rk; rims[1].intensity = (HERO ? 1.5 : 1.5) * Kk * rk; rims[2].intensity = (HERO ? num('fill', { a: 0.8, b: 0.75, c: 1.2 }[V]) : 0.9) * Kk; key.intensity = (HERO ? 1.1 : 3.4) * Kk;
    const up_ = new THREE.Color(HERO ? '#3f8096' : '#6fa3b4'), si = new THREE.Color(HERO ? '#1a4354' : '#2f5566'), dn = new THREE.Color(HERO ? '#17383c' : '#0a1c24');
    for (let i = 0; i < NS; i++) {
      const y = 1 - (i + 0.5) / NS * 1.45, r = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + 0.4; set(dome, [cos(a) * r, y, sin(a) * r]); const c = y > 0 ? si.clone().lerp(up_, y) : si.clone().lerp(dn, min(1, -y * 2)); dome.color.copy(c); dome.intensity = 4 * PI * 0.725 * (HERO ? 0.5 : 0.33) * Kk;
      const j = i * 2.39996, q = 0.13 * sqrt((i + 0.5) / NS); set(key, [KD[0] + cos(j) * q, KD[1], KD[2] + sin(j) * q]);
      re.setRenderTarget(rt); draw(sc, cam); addPass([1 / NS, 1 / NS, 1 / NS, 0]);
    }
    uE.value = 1; for (const [m, e, k] of save) { m.envMapIntensity = e; if (k !== undefined) m.emissiveIntensity = k; } for (const l of [key, dome, ...rims]) l.visible = false; for (const o of clear) o.visible = true;
    const tm = new THREE.ShaderMaterial({ uniforms: { t: { value: acc.texture }, e: { value: num('exp', 1) } }, vertexShader: vs, depthTest: false, transparent: true, blending: THREE.NoBlending, fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float e;
      vec3 rrt(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.4329510)+.238081;return a/b;}
      vec3 aces(vec3 c){const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c*=e/.6;return clamp(O*rrt(I*c),0.,1.);}
      void main(){vec4 c=texture2D(t,u);float a=clamp(c.a,0.,1.);vec3 q=a>.001?c.rgb/a:vec3(0.);q=aces(q);q=mix(q*12.92,1.055*pow(q,vec3(1./2.4))-.055,step(.0031308,q));gl_FragColor=vec4(q*a,a);}` });
    quad.material = tm; re.setRenderTarget(null); re.setClearColor(0, 0); const tz = re.toneMapping; re.toneMapping = THREE.NoToneMapping; draw(qs, qc); re.toneMapping = tz; };
  RIG = { L, scene, root, draw, bot, INFO };
}

// for the water (hero): distance from the camera, R + G/255 of 120 units, B = 1 on the shark, .75 on the robot, .5 on the
// floor; and the same seen from between the robot's lamps ('lamp'), so the beam can be dark behind the shark
export function after() {
  if (!HERO) return; const { L, scene, root, draw, bot, INFO } = RIG, re = L.getRenderer();
  const mk = (id) => new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p;void main(){vec4 q=modelViewMatrix*vec4(position,1.);p=q.xyz;gl_Position=projectionMatrix*q;}', fragmentShader: `varying vec3 p;void main(){float d=clamp(length(p)/120.,0.,.9999)*255.;gl_FragColor=vec4(floor(d)/255.,fract(d),${id},1.);}`, side: THREE.DoubleSide }), a = mk('1.'), b = mk('.5'), c = mk('.75');
  scene.traverse((o) => { if (o.isMesh) o.visible = !o.userData.decal; }); if (bot) bot.traverse((o) => { if (o.isMesh) o.userData.bot = true; }); root.traverse((o) => { if (o.isMesh) o.material = o.userData.floor ? b : o.userData.bot ? c : a; });
  const shot = (cam, w, h, name) => { const rt = new THREE.WebGLRenderTarget(w, h); re.setClearColor(0xffff00, 0); re.setRenderTarget(rt); draw(scene, cam); const buf = new Uint8Array(w * h * 4); re.readRenderTargetPixels(rt, 0, 0, w, h, buf); re.setRenderTarget(null); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); L.extra[name] = cv.toDataURL('image/png'); };
  shot(L.getCamera(), re.domElement.width, re.domElement.height, 'depth');
  if (INFO.lamps.length) { if (bot) bot.visible = false; const l = INFO.lamps, p = l[0].p.map((v, i) => (v + l[1].p[i]) / 2), d = l[0].d.map((v, i) => v + l[1].d[i]), cam = new THREE.PerspectiveCamera(90, 1, 0.2, 100); cam.position.set(...p); cam.lookAt(p[0] + d[0], p[1] + d[1], p[2] + d[2]); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); shot(cam, 512, 512, 'lamp'); INFO.lampcam = { pos: p, view: cam.matrixWorldInverse.elements, proj: cam.projectionMatrix.elements }; L.extra.cam = 'data:,' + btoa(JSON.stringify(INFO)); }
}

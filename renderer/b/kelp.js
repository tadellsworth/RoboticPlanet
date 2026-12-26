// The ocean floor's KELP: the Fiber plant and the cover of the sea-floor map (three looks for the owner to pick from; c is in the game: view=game).
//   ?v=a  Giant Kelp    tall forest ropes off rocky holdfasts, gas floats and long toothed blades, tops streaming over
//   ?v=b  Ribbon Bed    wide low ruffled ribbons lying over in the current, wine red and dark green, pale edges
//   ?v=c  Lantern Kelp  jointed stalks arching over with strings of softly glowing gold-green bulbs
//   ?g=0..3 just cut (stubs on their holdfasts) | shoots | half grown | full    ?s= seed    ?f=0..3 sway frame
//   ?view=clump (default: one clump, transparent) | hero (3/4 shot with a warbot inside) | map | stages (the game view,
//   in layers cut at the robots' places so they can stand between the plants: extra passes L0.. and shadow)
//   ?view=game  what the game draws (look c only; tools/render_kelp.sh): one tile's plants from above in the deep's own light,
//   an extra pass: shadow (theirs on the floor).  &cut=0..2 how much of a full-grown one is cut
//   &bd= how far the stalks bend over (1 as in the mock-ups)
//   &torn=1 the same plants after a blast: stalks snapped, leaves in shreds, lanterns gone or out, all of it dark, bits on
//   the floor;  &torn=2 the same coming back: longer again, green again, few and small lanterns
//   &hide=1 the hiding kelp: taller, thicker, nearly black; passes dark (its lanterns out), lit0 and lit1 (each half of them lit)
// The current runs to the right and a little up the screen: everything leans and streams that way.
import * as THREE from 'three';
const q = new URLSearchParams(location.search);
const V = q.get('v') || 'a', G = +(q.get('g') ?? 3), SEED = +(q.get('s') || 1), F = +(q.get('f') || 0), VIEW = q.get('view') || 'clump';
const SS = +(q.get('ss') || 2);
const SIZE = { game: [768, 768], clump: [768, 768], hero: [1280, 1124], map: [1280, 900], stages: [1280, 360] }[VIEW];
export const config = { pad: false, lights: false, w: SIZE[0] * SS, h: SIZE[1] * SS };

// ---------- small maths ----------
const rng = sd => { let s = (sd * 7919 + 13) >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const h3 = (x, y, z) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const sm = t => t * t * (3 - 2 * t), cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => sm(cl((x - a) / (b - a)));
function noise(x, y, z = 0) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z); let r = 0;
  for (let i = 0; i < 8; i++) { const a = i & 1, b = i >> 1 & 1, c = i >> 2; r += h3(X + a, Y + b, Z + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); } return r; }
const v3 = (x, y, z) => [x, y, z], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const STILL = VIEW === 'stages' || VIEW === 'clump' || VIEW === 'game'; let C, CS, BEND = 1; const UP = [0, 1, 0], flow = (x, z, k) => { if (STILL) { C = [Math.cos(0.30), 0, -Math.sin(0.30)]; CS = [Math.sin(0.30), 0, Math.cos(0.30)]; BEND = +(q.get('bd') || 1); return; } const a = 0.30 + (noise(x / 17 + 40, z / 15 + 3) - 0.5) * k; C = [Math.cos(a), 0, -Math.sin(a)]; CS = [Math.sin(a), 0, Math.cos(a)]; BEND = 0.72 + 0.56 * noise(x / 13 + 7, z / 11 + 21); }; flow(0, 0, 0); // the current, across it, up
let GY = null, OY = 0; const FEET = [];                          // the sea floor's height under the plants (the hero's floor rolls), and what stands on it: x, z, radius
const plant = (x, z) => { OY = GY ? GY(x, z) : 0; };
const SX = { a: [128, 416, 706, 1000], b: [104, 372, 652, 958], c: [112, 405, 690, 978] }[V]; const PH = F * Math.PI / 2;                                    // the sway's phase

// ---------- mesh building: every part of one material goes into one buffer ----------
class Buf {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; this.k = 0; this.ao = null; }
  v(p, n, u, v, c) { const a = this.ao ? this.ao(p) : 1; this.p.push(p[0], p[1] + (GY ? (p[1] < 4 ? mix(GY(p[0], p[2]), OY, step(0.5, 4, p[1])) : OY) : 0), p[2]); this.n.push(n[0], n[1], n[2]); this.t.push(u, v); this.c.push(c[0] * a, c[1] * a, c[2] * a); return this.k++; }
  // a grid of points nr x nc -> smooth surface; wrap: the last column joins the first (they are the same points)
  grid(P, nr, nc, uv, col, flip = false, wrap = false) {
    const b0 = this.k;
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
      const at = (y, x) => P[y * nc + x], c0 = wrap && c === 0 ? nc - 2 : Math.max(0, c - 1), c1 = wrap && c === nc - 1 ? 1 : Math.min(nc - 1, c + 1);
      const dr = sub(at(Math.min(nr - 1, r + 1), c), at(Math.max(0, r - 1), c)), dc = sub(at(r, c1), at(r, c0));
      let n = cross(dc, dr); if (dot(n, n) < 1e-10) { const o = r ? r - 1 : 1; n = [0, 0, 0]; for (let k = 0; k < nc - 1; k++) n = add(n, cross(sub(at(o, k + 1), at(o, k)), mul(sub(at(o, k), at(r, c)), r ? -1 : 1))); } n = nrm(n); if (flip) n = mul(n, -1); const t = uv(r, c); this.v(P[r * nc + c], n, t[0], t[1], col(r, c));
    }
    for (let r = 0; r < nr - 1; r++) for (let c = 0; c < nc - 1; c++) { const a = b0 + r * nc + c, b = a + 1, d = a + nc, e = d + 1; flip ? this.i.push(a, d, b, b, d, e) : this.i.push(a, b, d, b, e, d); }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i.length > 65000 || this.k > 65000 ? new THREE.Uint32BufferAttribute(this.i, 1) : this.i); return g; }
}
function path(p, L, n, dir) { const o = [p]; let d = null; for (let i = 0; i < n; i++) { d = nrm(dir((i + 0.5) / n, d, p)); p = add(p, d, L / n); o.push(p); } return o; }
function frames(pts, N0) { // tangents and a normal carried along without twisting
  const T = pts.map((_, i) => nrm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]))), N = []; let n = N0;
  for (const t of T) { n = nrm(add(n, t, -dot(n, t))); N.push(n); } return { T, N };
}
// a round cord through pts; rad(t), col(t, a)
function tube(B, pts, rad, seg, col, o = {}) {
  const { T, N } = frames(pts, o.n0 || [0.3, 0.1, 1]), P = [], nr = pts.length, nc = seg + 1;
  for (let r = 0; r < nr; r++) { const S = cross(T[r], N[r]), t = r / (nr - 1); for (let c = 0; c < nc; c++) { const a = (c % seg) / seg * 6.2832, R = rad(t, a); P.push(add(add(pts[r], N[r], Math.cos(a) * R), S, Math.sin(a) * R)); } }
  B.grid(P, nr, nc, (r, c) => [c / seg * (o.uk || 1), r / (nr - 1) * (o.vk || 4)], (r, c) => col(r / (nr - 1), c / seg * 6.2832), false, true);
  if (o.cap) { const e = nr - 1, n = T[e], c0 = B.v(add(pts[e], n, 0.02), n, 0.5, 0.5, o.cap), k = []; for (let c = 0; c < seg; c++) k.push(B.v(P[e * nc + c], n, 0.5, 0.5, mul(o.cap, c % 2 ? 0.8 : 0.95))); for (let c = 0; c < seg; c++) B.i.push(c0, k[c], k[(c + 1) % seg]); }
  return { T, N };
}
// a living blade: a thin lens in section with a raised midrib, cupped, corrugated and ruffled at its edges
const US = { std: [-1, -0.62, -0.2, 0, 0.2, 0.62, 1], ruf: [-1, -0.93, -0.8, -0.6, -0.36, -0.1, 0.1, 0.36, 0.6, 0.8, 0.93, 1], thin: [-1, -0.4, 0, 0.4, 1] };
function ribbon(B, pts, o) {
  const us = US[o.us || 'std'], nr = pts.length, nc = us.length, fr = frames(pts, o.n0 || UP), T = fr.T, N = [], S = [];
  let L = 0; const s = [0]; for (let i = 1; i < nr; i++) s.push(L += len(sub(pts[i], pts[i - 1])));
  for (let i = 0; i < nr; i++) { const a = o.twist ? o.twist(i / (nr - 1)) : 0, n = fr.N[i], b = cross(T[i], n); N.push(add(mul(n, Math.cos(a)), b, Math.sin(a))); S.push(cross(T[i], N[i])); }
  const th = o.th ?? 0.05, rf = o.rf || 1, ra = o.ruf || 0, cup = o.cup || 0, ph = o.ph || 0, edgeL = [], edgeR = [];
  const mid = (i, u) => { const t = i / (nr - 1), w = o.w(t), au = Math.abs(u), e = Math.pow(au, 1.8) * Math.min(1, w * 1.6);
    const rz = ra * e * (Math.sin(rf * s[i] + ph + (u > 0 ? 0 : 2.1)) * (0.75 + 0.5 * Math.sin(s[i] * 0.7 + ph)) + 0.3 * Math.sin(rf * 1.83 * s[i] + ph * 1.7 + (u > 0 ? 1 : 0)));
    const rx = 1 + (ra ? 0.10 * au * Math.sin(rf * s[i] * 1.31 + ph + (u > 0 ? 4 : 1)) : 0);
    return add(add(pts[i], S[i], u * w * rx), N[i], cup * u * u * w + rz + (o.cor || 0) * Math.cos(u * 8 + 1) * w); };
  for (const sd of [1, -1]) {
    const P = []; for (let i = 0; i < nr; i++) for (const u of us) P.push(add(mid(i, u), N[i], sd * th * ((1 - u * u) + (Math.abs(u) < 0.12 ? (o.rib ?? 0.9) : 0)) * (1 - 0.6 * i / nr)));
    B.grid(P, nr, nc, (r, c) => [us[c] * 0.5 + 0.5, s[r] * (o.vk || 0.09) + (o.v0 || 0)], (r, c) => o.col(r / (nr - 1), us[c], sd), sd < 0);
    if (sd > 0) for (let i = 0; i < nr; i++) { edgeL.push(P[i * nc]); edgeR.push(P[i * nc + nc - 1]); }
  }
  if (o.teeth) for (const [E, q2] of [[edgeL, -1], [edgeR, 1]]) for (let i = 1; i < nr - 1; i++) { const t = (i + 0.5) / (nr - 1); if (t < 0.12 || t > 0.93) continue;
    for (let k = 0; k < 1; k++) { const a = lerp(E[i], E[i + 1], 0.05), b = lerp(E[i], E[i + 1], 0.5), tip = add(add(b, S[i], q2 * o.teeth), T[i], o.teeth * 1.25), c = o.col(t, q2, 1);
      for (const sd of [1, -1]) { const n = mul(N[i], sd), x = B.v(a, n, 0.02, s[i] * 0.09, c), y = B.v(b, n, 0.02, s[i] * 0.09, c), z = B.v(tip, n, 0.02, s[i] * 0.09, mul(c, 1.15)); (q2 * sd > 0) ? B.i.push(x, y, z) : B.i.push(x, z, y); } } }
}
// the Ribbon Bed's leaf: a long strap with a firm midrib and flat shoulders whose margins break into soft ruffles, the tip rounded off
const FR = { hi: [-1, -0.965, -0.91, -0.84, -0.76, -0.67, -0.56, -0.42, -0.26, -0.11, -0.05, 0, 0.05, 0.11, 0.26, 0.42, 0.56, 0.67, 0.76, 0.84, 0.91, 0.965, 1], lo: [-1, -0.93, -0.82, -0.69, -0.5, -0.25, -0.07, 0, 0.07, 0.25, 0.5, 0.69, 0.82, 0.93, 1] };
let HI = false;
function frond(BU, line, L, o) { // line(s) the centre line at s along it
  const us = FR[HI ? 'hi' : 'lo'], n = Math.max(10, Math.round(L * (HI ? 7.5 : 3.8)) + 6), nr = n + 1, nc = us.length, ts = [], pts = []; for (let i = 0; i <= n; i++) { const q2 = i / n, t = mix(q2, 1 - (1 - q2) * (1 - q2), 0.45); ts.push(t); pts.push(line(t * L)); }
  const T = pts.map((_, i) => nrm(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)]))), N = [], S = [], X = o.side;
  for (let i = 0; i < nr; i++) { const a = o.roll(ts[i]); let m = add(mul(UP, Math.cos(a)), X, Math.sin(a)); m = nrm(add(m, T[i], -dot(m, T[i]))); N.push(m); S.push(cross(T[i], m)); }
  const k1 = o.k, ph = o.ph, W = o.w, wave = (s, q2) => Math.tanh(1.05 * (Math.sin(k1 * s + ph + q2 * 2.1 - PH) + 0.55 * Math.sin(k1 * 0.57 * s + ph * 1.7 + q2 * 1.3) + 0.22 * Math.sin(k1 * 1.62 * s + ph * 0.6 + q2 * 3.7 - PH)));
  const wid = t => { const e = cl((t - 0.74) / 0.26); return W * (0.10 + 0.90 * step(0, o.neck || 0.2, t)) * Math.pow(Math.max(0, Math.cos(e * Math.PI / 2)), 0.56) * (1 + 0.06 * Math.sin(t * 9 + ph)); };
  const ruf = (s, u, w) => { const au = Math.abs(u), g = Math.pow(step(0.46, 1.02, au), 1.3); return g * o.ruf * Math.min(1, w / W * 1.15) * (wave(s, u > 0 ? 1 : 0) - 0.30); }; // (they fall more than they rise, so a leaf's margin does not come up through the one above)
  for (const sd of [1, -1]) { const P = [];
    for (let i = 0; i < nr; i++) { const w = wid(ts[i]), s = ts[i] * L; for (const u of us) { const au = Math.abs(u), th = (o.th || 0.05) * (1 - 0.75 * au) * (1 - 0.5 * ts[i]) + 0.10 * Math.exp(-u * u * 260) * (1 - 0.7 * ts[i]) * Math.min(1, w); P.push(add(add(pts[i], S[i], u * w * (1 - 0.05 * step(0.5, 1, au) * wave(s + 0.8, u > 0 ? 1 : 0))), N[i], ruf(s, u, w) + 0.10 * w * u * u + sd * th)); } }
    BU.grid(P, nr, nc, (r, c) => [us[c] * 0.5 + 0.5, ts[r] * L * 0.055 + o.v0], (r, c) => o.col(ts[r], us[c], ts[r] * L, wave(ts[r] * L, us[c] > 0 ? 1 : 0)), sd < 0); }
}
// a pear-shaped body (a gas float, a lantern bulb) from p along d; prof(t) its half-width, 0..1
function pear(B, p, d, L, R, col, prof, seg = 12, nr = 12) {
  const pts = []; for (let i = 0; i <= nr; i++) { const t = (1 - Math.cos(i / nr * Math.PI)) / 2; pts.push(add(p, d, t * L)); }
  const N0 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP, T = nrm(d), n = nrm(add(N0, T, -dot(N0, T))), S = cross(T, n), P = [];
  for (let r = 0; r <= nr; r++) { const t = (1 - Math.cos(r / nr * Math.PI)) / 2, w = prof(t) * R; for (let c = 0; c <= seg; c++) { const a = (c % seg) / seg * 6.2832; P.push(add(add(pts[r], n, Math.cos(a) * w), S, Math.sin(a) * w)); } }
  B.grid(P, nr + 1, seg + 1, (r, c) => [c / seg, r / nr], (r, c) => col((1 - Math.cos(r / nr * Math.PI)) / 2, c / seg * 6.2832), false, true);
}
const PEAR = t => Math.pow(Math.sin(Math.PI * Math.pow(cl(t, 0.0001, 0.9999), 0.62)), 0.75);
function rock(B, x, y, z, rx, ry, rz, sd, cols) {
  const nr = 16, nc = 23, P = [], K = []; const r0 = rng(sd * 31 + 5), ox = r0() * 50;
  for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { const a = (c % (nc - 1)) / (nc - 1) * 6.2832, b = r / (nr - 1) * Math.PI, d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
    const f = 0.72 + 0.55 * noise(d[0] * 1.3 + ox, d[1] * 1.3, d[2] * 1.3) + 0.16 * noise(d[0] * 4 + ox, d[1] * 4, d[2] * 4) + 0.06 * noise(d[0] * 11 + ox, d[1] * 11, d[2] * 11);
    P.push([x + d[0] * f * rx, y + d[1] * f * ry, z + d[2] * f * rz]); const k = noise(d[0] * 3 + ox, d[1] * 3 + 7, d[2] * 3), l = 0.7 + 0.6 * noise(d[0] * 9 + ox, d[1] * 9, d[2] * 9);
    K.push(mul(k > 0.6 && d[1] > -0.1 ? cols[1] : cols[0], l * (0.55 + 0.45 * step(-0.5, 0.6, d[1])))); }
  B.grid(P, nr, nc, (r, c) => [c / nc * 2, r / nr * 2], (r, c) => K[r * nc + c], false, true);
}

// ---------- textures and materials ----------
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function bump(hc, s) { const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, o = canvas(w, h), g = o.getContext('2d'), d = g.createImageData(w, h), H = (x, y) => src[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (H(x + 1, y) - H(x - 1, y)) * s, b = (H(x, y + 1) - H(x, y - 1)) * s, l = Math.hypot(a, b, 1), i = (y * w + x) * 4; d.data[i] = (-a / l * 0.5 + 0.5) * 255; d.data[i + 1] = (b / l * 0.5 + 0.5) * 255; d.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return o; }
const T2 = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
// the blades' skin: a (corrugated, rib, pale crust), b (fine veins, a pale rim that comes and goes), c (plain strap)
function skin(kind) {
  const W = 256, H = 1024, c = canvas(W, H), g = c.getContext('2d'), hc = canvas(W, H), hg = hc.getContext('2d'), r = rng(kind.charCodeAt(0));
  g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, W, H); hg.fillStyle = '#808080'; hg.fillRect(0, 0, W, H);
  const n = kind === 'a' ? 46 : 60;
  for (let i = 0; i < n; i++) { const x0 = r() * W, a = 3 + r() * 9, f = 1 + Math.floor(r() * 3), p = r() * 6.28, lw = kind === 'a' ? 3 + r() * 9 : 1.5 + r() * 4, up = r() < 0.5, y0 = r() * H, l = H * (0.25 + r() * 0.5);
    for (const dy of [-H, 0, H]) { for (const [q2, st] of [[g, up ? `rgba(255,255,240,${0.03 + r() * 0.06})` : `rgba(0,0,0,${0.05 + r() * 0.10})`], [hg, up ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)']]) { q2.strokeStyle = st; q2.lineWidth = lw; q2.lineCap = 'round'; q2.beginPath(); for (let y = 0; y <= l; y += 16) q2.lineTo(x0 + a * Math.sin((y0 + y) / H * 6.2832 * f + p), y0 + y + dy); q2.stroke(); } } }
  for (let i = 0; i < 120; i++) { const x = r() * W, y = r() * H, s = 6 + r() * 34, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(${r() < 0.6 ? '20,14,6' : '255,236,190'},${0.1 + r() * 0.14})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
  // the midrib
  const mr = g.createLinearGradient(W * 0.42, 0, W * 0.58, 0); mr.addColorStop(0, 'rgba(0,0,0,0)'); mr.addColorStop(0.3, 'rgba(0,0,0,0.28)'); mr.addColorStop(0.5, 'rgba(255,240,200,0.42)'); mr.addColorStop(0.7, 'rgba(0,0,0,0.28)'); mr.addColorStop(1, 'rgba(0,0,0,0)');
  if (kind !== 'b') { g.fillStyle = mr; g.fillRect(0, 0, W, H); }
  if (kind === 'a') for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, s = 3 + r() * 10; for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(238,232,205,${0.2 + r() * 0.4})`; g.beginPath(); g.arc(x + (r() + r() - 1) * s, y + (r() + r() - 1) * s * 1.6, 0.8 + r() * 1.5, 0, 7); g.fill(); } }
  if (kind === 'b') { for (let i = 0; i < 260; i++) { const d = r() < 0.5 ? -1 : 1, x = W / 2 + d * (10 + r() * 60), y = r() * H, a = 3 + r() * 7; hg.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)'; hg.beginPath(); hg.ellipse(x, y, a, a * 2.6, d * 0.35, 0, 7); hg.fill(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.55 ? `rgba(20,8,8,${0.05 + r() * 0.12})` : `rgba(255,236,205,${0.05 + r() * 0.12})`; g.beginPath(); g.ellipse(r() * W, r() * H, 0.8 + r() * 2.2, 1.5 + r() * 5, 0, 0, 7); g.fill(); } }
  return { map: T2(c, true), nor: T2(bump(hc, kind === 'a' ? 2.4 : kind === 'b' ? 1.7 : 1.1), false) };
}
function grit() { const n = 256, c = canvas(n, n), g = c.getContext('2d'), h = canvas(n, n), hg = h.getContext('2d'), r = rng(77); g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, n, n); hg.fillStyle = '#808080'; hg.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) { const x = r() * n, y = r() * n, s = 0.6 + r() * 2.6, k = r() < 0.5; g.fillStyle = k ? `rgba(0,0,0,${r() * 0.3})` : `rgba(255,255,245,${r() * 0.28})`; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); hg.fillStyle = k ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.3)'; hg.beginPath(); hg.arc(x, y, s, 0, 7); hg.fill(); }
  const a = T2(c, true), b = T2(bump(h, 2.2), false); a.wrapS = b.wrapS = THREE.RepeatWrapping; return { map: a, nor: b }; }
// light passing through a thin blade: what falls on its far side comes out on this one, richer in colour
const CH = THREE.ShaderChunk.lights_physical_pars_fragment, HIT = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
function thin(m, k, tint, sp = 1) {
  const t = new THREE.Color(tint); m.shadowSide = THREE.FrontSide;
  m.onBeforeCompile = s => { s.uniforms.uTr = { value: new THREE.Vector3(t.r * k, t.g * k, t.b * k) };
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', 'uniform vec3 uTr;\n' + CH.replace(HIT, HIT + `
      float thr = saturate( ( dot( - geometryNormal, directLight.direction ) + 0.15 ) / 1.15 ) * ( 0.65 + 0.35 * pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 3.0 ) );
      reflectedLight.directDiffuse += thr * directLight.color * uTr * RECIPROCAL_PI * sqrt( material.diffuseColor + 0.0005 ) * ( 0.35 + 1.6 * material.diffuseColor );`)); };
  const f0 = m.onBeforeCompile; m.onBeforeCompile = s => { f0(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * ( 1.0 - 0.94 * smoothstep( 0.014, 0.046, length( fwidth( vNormalMapUv ) ) ) );')); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n material.specularColor *= ${sp.toFixed(3)}; material.specularF90 *= ${sp.toFixed(3)};`); };
  m.customProgramCacheKey = () => 'thin' + sp; return m;
}
function veins() { const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'), r = rng(41); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const x0 = (i + 0.5) / 9 * W, p = r() * 6, X = y => x0 + 7 * Math.sin(y / H * 5 + p); g.strokeStyle = 'rgba(40,44,6,0.62)'; g.lineWidth = 7; g.beginPath(); for (let y = 0; y <= H; y += 8) g.lineTo(X(y), y); g.stroke();
    for (let y = 30; y < H - 20; y += 26 + r() * 14) for (const d of [-1, 1]) { g.strokeStyle = `rgba(40,44,6,${0.22 + r() * 0.2})`; g.lineWidth = 2 + r() * 2; g.beginPath(); g.moveTo(X(y), y); g.quadraticCurveTo(X(y) + d * 14, y + 14, X(y) + d * 30, y + 16 + r() * 18); g.stroke(); } }
  const t = T2(c, true); t.wrapS = THREE.RepeatWrapping; return t; }
function bulbMat(core, rim, k, gl = 1) { // a lantern: a hot heart seen through a coloured skin
  const m = new THREE.MeshStandardMaterial({ color: '#2a2c10', emissive: '#ffffff', emissiveIntensity: k, emissiveMap: veins(), roughness: 0.42, metalness: 0, vertexColors: true }), a = new THREE.Color(core), b = new THREE.Color(rim); m.envMapIntensity = 0.5;
  m.onBeforeCompile = s => { s.uniforms.uA = { value: a }; s.uniforms.uB = { value: b };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uA, uB;').replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n float fc = pow( saturate( dot( normal, geometryViewDir ) ), 1.5 ); totalEmissiveRadiance *= mix( uB, uA, smoothstep( 0.45, 1.0, fc ) ) * ( 0.10 + 0.50 * fc * fc + 0.95 * pow( fc, 8.0 ) ) * vColor;'); };
  m.customProgramCacheKey = () => 'bulb' + core; m.userData.glow = '#' + b.clone().lerp(a, 0.5).multiplyScalar(gl).getHexString(); return m;
}

// Robots hidden in the stand push the plants apart: of the blades that would cross one in front, a share is gone, a few are thin, the rest are solid.
let tintOf, PARTS = [], LAYER = 0, SOFT = null, PROJ = null; const PS = +(q.get('ps') || 0.2);
function pick(pts, key = 'leaf') {
  if (V === 'b') { for (const a of PARTS) if (LAYER > a.i) for (const p of pts) { const [X, Y] = PROJ(p); if (((X - a.x) / 52) ** 2 + ((Y - a.y) / 42) ** 2 < 1) return null; } return B[key]; } // (coverB lays the ones across the robot)
  for (const a of PARTS) if (LAYER > a.i) for (const p of pts) { const [X, Y] = PROJ(p); if (((X - a.x) / 46) ** 2 + ((Y - a.y) / 38) ** 2 < 1) { const e = pts[pts.length - 1], h = h3(pts[0][0] * 90, pts[0][2] * 90, e[0] * 90 + e[1] * 7); return h < a.pd ? null : h > 1 - PS * (1 - a.pd) && key === 'leaf' ? SOFT : B[key]; } } return B[key]; }

// ---------- the plants ----------
let B, R0, LAMPS, GROW = 1;      // buffers by material, the materials, the lanterns' places
const BR = '#2c2115';
function stub(p, d, h, r, body, face, lean = 0.2) { const pts = path(p, h, 4, t => add(d, C, lean * t)); tube(B.stem, pts, t => r * (1 - 0.12 * t), 9, t => mul(body, 0.75 + 0.4 * t), { cap: face }); return pts[4]; }
// roots gripping a rock: cords off a knot, forking down over it to the sand
let HOLD = null; // (the game view of the Ribbon Bed: stones lie under every leaf, whichever plant is in front)
function holdfast(x, z, r, sz, col, rk) {
  const RB = HOLD ? HOLD.rock : B.rock, SB = HOLD ? HOLD.stem : B.stem;
  const n = 2 + (r() < 0.4 ? 1 : 0);
  for (let i = 0; i < n; i++) { const a = r() * 6.28, d = i ? sz * (0.7 + r() * 0.5) : 0, s = sz * (i ? 0.35 + r() * 0.35 : 1); rock(RB, x + Math.cos(a) * d, s * 0.10, z + Math.sin(a) * d, s * (0.9 + r() * 0.35), s * 0.62, s * (0.8 + r() * 0.35), r() * 9999 | 0, rk); }
  FEET.push([x, z, sz * 2.0]); const top = sz * 0.62, m = 13 + (r() * 4 | 0);
  for (let i = 0; i < m; i++) {
    const a = i / m * 6.2832 + (r() - 0.5) * 0.4, d = [Math.cos(a), 0, Math.sin(a)], w = (0.13 + r() * 0.09) * Math.min(1.1, 0.45 + sz * 0.5), L = sz * (1.35 + r() * 0.8), wob = r() * 6;
    const go = (p, a2, L2, w2, fork) => { const D = [Math.cos(a2), 0, Math.sin(a2)], pts = path(p, L2, 8, (t, _, pp) => [D[0] + 0.35 * Math.sin(t * 7 + wob), pp[1] > 0.12 ? -0.15 - 1.5 * t : -0.02, D[2] + 0.35 * Math.cos(t * 6 + wob)]);
      const e = pts.length - 1; tube(SB, pts.map((p2, j) => [p2[0], Math.max(0.03, p2[1]) - 0.16 * Math.pow(j / e, 4), p2[2]]), t => w2 * (1.25 - 1.0 * t) * (1 + 0.18 * Math.sin(t * 17 + wob)), 6, t => mul(col, 0.7 + 0.7 * t)); if (fork) go(pts[4], a2 + (r() < 0.5 ? 0.7 : -0.7), L2 * 0.5, w2 * 0.6, false); };
    go(add([x, top, z], d, sz * 0.2), a, L, w, true);
  }
  return top;
}
const jit = (c, r, k = 0.25) => { const v = 1 + (r() - 0.5) * 2 * k, w = (r() - 0.5) * 0.12; return [c[0] * v * (1 + w), c[1] * v, c[2] * v * (1 - w)]; };

// a: Giant Kelp
const PA = { leaf: ['#665e14', '#746012', '#916814', '#4d5418', '#5e4610', '#403f12', '#6d7020'].map(hex), stem: hex('#6a4a1e'), float: ['#9a6a1c', '#7c4e16', '#94803a'].map(hex), rk: [hex('#474b49'), hex('#7a5c62')], cut: hex('#d9c98f') };
function bladeA(p, d0, L, w, r, k = 1) {
  const c0 = jit(PA.leaf[r() * PA.leaf.length | 0], r), tipc = lerp(c0, hex('#a87a1c'), 0.15 + r() * 0.45), tg = nrm(add(add(C, UP, -0.34 + r() * 0.62), CS, (r() - 0.5) * 1.05)), ph = r() * 6.28, fl = 0.22 + r() * 0.2, roll = (r() - 0.5) * 1.7;
  const n = Math.round(9 + L * 0.75), pts = path(p, L, n, t => { const m = Math.pow(cl(t * 1.5), 0.8), d = lerp(d0, tg, m); return add(add(d, UP, fl * t * Math.sin(t * 5.5 + ph + PH)), CS, fl * 0.8 * t * Math.sin(t * 4.4 + ph * 1.7 + PH)); });
  const v0 = r() * 9, BU = pick(pts); if (!BU) return;
  ribbon(BU, pts, { w: t => w * (0.10 + 0.9 * step(0, 0.2, t)) * Math.pow(cl(1.02 - t), 0.55) * 1.15, n0: nrm(add(mul(UP, Math.cos(roll)), CS, Math.sin(roll))), twist: t => (r2 => r2 * t)(Math.sin(ph) * 0.9) + 0.25 * Math.sin(t * 5 + ph + PH), th: 0.05, rib: 1.2,
    ruf: 0.17 * k, rf: 2.3, ph: ph + PH, cup: 0.22, cor: 0.05, teeth: 0.13 * k, v0, col: (t, u) => mul(lerp(c0, tipc, sm(t)), (0.62 + 0.5 * t) * (1 + 0.22 * Math.abs(u))) });
}
function clumpA(x, z, g, sd, o = {}) {
  flow(x, z, 0.9); const r = rng(sd + 101), n = o.n || [0, 7, 6, 5][g], H = [0, 7.5, 17, 29.5][g] * (o.k || 1), a0 = r() * 6.28, feet = [[x, z, 1.5, 0], [x + Math.cos(a0) * 3.1, z + Math.sin(a0) * 2.6, 1.15, 0]];
  for (const f of feet) f[3] = holdfast(f[0], f[1], r, f[2], hex('#4a3216'), PA.rk);
  if (g < 2) for (let i = 0; i < 8; i++) { const f = feet[i % 2], a = r() * 6.28, d = r() * f[2] * 0.75; stub([f[0] + Math.cos(a) * d, f[3] - 0.3, f[1] + Math.sin(a) * d], nrm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]), 1.1 + r() * 2.0, 0.32, mul(PA.stem, 1.35), PA.cut); }
  if (g === 0) { for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = 2 + r() * 3; const p = [x + Math.cos(a) * d, 0.12, z + Math.sin(a) * d], q2 = r() * 6.28; const c0 = jit(PA.leaf[r() * 7 | 0], r), L = 2.5 + r() * 2.5; ribbon(B.leaf, path(p, L, 9, t => [Math.cos(q2 + t), 0.08 * Math.cos(t * 7), Math.sin(q2 + t)]), { w: t => 0.6 * Math.pow(cl(1.02 - t), 0.5) * (0.3 + 0.7 * step(0, 0.2, t)), ruf: 0.12, rf: 3, teeth: 0.1, col: t => mul(c0, 0.7 + 0.3 * t) }); } return; }
  for (let i = 0; i < n; i++) {
    const f = feet[i % 3 === 2 ? 1 : 0], a = i / n * 6.2832 + r(), d = f[2] * (0.25 + r() * 0.5), L = H * (0.72 + 0.42 * r()), p0 = [f[0] + Math.cos(a) * d, f[3] - 0.35, f[1] + Math.sin(a) * d], w = r() * 6.28, out = [Math.cos(a), 0, Math.sin(a)], bend = BEND * ([0, 0.6, 0.85, 1.35][g] + (r() - 0.5) * 0.35) * (1 + 0.07 * Math.sin(PH + w));
    const ns = Math.max(8, Math.round(L * 0.9)), pts = path(p0, L, ns, t => { const th = 0.05 + bend * Math.pow(t, 2.3); return add(add(add(mul(UP, Math.cos(th)), C, Math.sin(th)), out, 0.24 * (1 - t) * (g === 1 ? 2 : 1)), CS, 0.15 * Math.sin(t * 6 + w + PH) * t); });
    tube(B.stem, pts, (t, aa) => (0.27 - 0.14 * t) * (1 + 0.1 * Math.sin(aa * 2 + t * 40)), 8, t => mul(lerp(PA.stem, hex('#8a7026'), t), 0.55 + 0.6 * t), { vk: L * 0.5 });
    const gap = [0, 1.0, 1.3, 1.6][g], m = Math.floor((L - 1.6) / gap), kL = [0, 0.42, 0.72, 1][g];
    for (let j = 0; j < m; j++) {
      const s = (1.5 + j * gap) / L, fi = s * ns, k0 = Math.min(ns - 1, Math.floor(fi)), p = lerp(pts[k0], pts[k0 + 1], fi - k0), T = nrm(sub(pts[k0 + 1], pts[k0])), sd2 = j % 2 ? 1 : -1;
      const az = nrm(add(add(mul(CS, sd2 * (0.75 + r() * 0.5)), C, r() * 0.9 - 0.25), UP, 0.1 + r() * 0.4)), d1 = nrm(add(az, T, 0.45)), pet = 0.4, q2 = add(p, d1, pet);
      if (r() < (g === 3 ? (s < 0.32 ? 0.45 : 0.10) : 0.07)) continue;
      tube(B.stem, [p, lerp(p, q2, 0.5), q2], () => 0.07, 5, () => mul(PA.stem, 1.1));
      let q3 = q2; if (g >= 2) { const fc = jit(PA.float[r() * 3 | 0], r, 0.2), fl = (0.95 + r() * 0.35) * (g === 3 ? 1 : 0.8), fr = fl * 0.33; pear(B.fl, add(q2, d1, -0.1), d1, fl, fr, t => mul(fc, 0.6 + 0.5 * t), PEAR, 10, 9); q3 = add(q2, d1, fl - 0.18); }
      const env = 0.66 + 0.45 * Math.sin(Math.PI * cl(s * 1.05)) + (s > 0.8 ? 0.15 : 0); bladeA(q3, d1, 7.4 * kL * env * (0.8 + r() * 0.45), 0.84 * Math.sqrt(kL) * (0.85 + r() * 0.35), r, kL);
    }
    const e = pts[ns], T = nrm(sub(e, pts[ns - 1])); for (let j = 0; j < 4; j++) bladeA(e, nrm(add(add(T, CS, (j - 1.5) * 0.35), UP, (r() - 0.5) * 0.4)), (g === 3 ? 9.5 : 7) * kL * (0.75 + r() * 0.45), 0.8 * Math.sqrt(kL), r, kL);
  }
}

// b: Ribbon Bed. Every leaf climbs steadily toward its tip, so the ones from upstream lie over the ones from downstream like combed hair, and the same swell runs through them all
const PB = { wine: ['#702233', '#5c1c2c', '#7a322f', '#4f1b28', '#5c2738'].map(hex), mid: ['#7a4030', '#6b4a34', '#5e2f36'].map(hex), green: ['#46583a', '#525f34', '#394d3a', '#5e643c'].map(hex), edge: [hex('#f0cdb4'), hex('#d8dcae')], stem: hex('#5a3a2c'), rk: [hex('#50565a'), hex('#6c6460')], cut: hex('#ecd2ae') };
// The bed is laid leaf by leaf, from the downstream end up: each one rests on those already under it, so no margin comes up through the leaf above
let JOBS = [], SNAP = null;
function settle(gap = VIEW === 'hero' ? 0.34 : 0.36, top = VIEW === 'hero' ? 5.4 : 7.5) {
  const H = new Map(), cs = 0.55, key = (x, z) => Math.round(x / cs) * 4096 + Math.round(z / cs); JOBS.sort((a, b) => b.ord - a.ord);
  for (const j of JOBS) { const n = Math.ceil(j.L / 0.5), need = [], cells = [];
    for (let i = 0; i <= n; i++) { const p = j.line(i / n * j.L), rl = j.rollF(i / n), a = Math.sin(rl), c = Math.cos(rl); let m = 0; const row = []; if (i / n * j.L > 1.4) for (let u = -0.9; u < 0.95; u += 0.2) { const x = p[0] + j.X[0] * u * j.w * c, z = p[2] + j.X[2] * u * j.w * c, y = p[1] - u * j.w * a, k = key(x, z), h = H.get(k); row.push(k, y); if (h !== undefined) m = Math.max(m, h + gap - y); } need.push(m); cells.push(row); }
    let q2 = need.map((_, i) => Math.max(...need.slice(Math.max(0, i - 6), i + 7))); for (let t = 0; t < 3; t++) q2 = q2.map((_, i) => { let v = 0, k = 0; for (let d = -4; d <= 4; d++) { v += q2[cl(i + d, 0, n)]; k++; } return v / k; }); q2 = q2.map((v, i) => (v < top * 0.6 ? v : top * (0.6 + 0.4 * Math.tanh((v / top - 0.6) / 0.4))) * step(0.3, 3.2, i / n * j.L));
    cells.forEach((row, i) => { for (let k = 0; k < row.length; k += 2) H.set(row[k], Math.max(H.get(row[k]) ?? -9, row[k + 1] + q2[i])); });
    j.build(s2 => { const f = cl(s2 / j.L) * n, i = Math.min(n - 1, Math.floor(f)); return add(j.line(s2), UP, mix(q2[i], q2[i + 1], f - i)); }); }
  JOBS = [];
}
const LFB = [1.3, 4.7, 13.5, 25], WFB = [0.42, 0.42, 0.60, 1.18];
function leafB(p, g, r, o) {
  const { k, c0, ed, ek, ph, st, i } = o;
  const L = LFB[g] * k * (0.80 + 0.36 * r()), w = WFB[g] * (o.at ? 0.80 : 0.80 + 0.36 * r()), yaw = (r() - 0.5) * [0, 0.5, 0.30, 0.30][g], pile = (((p[0] - o.x) * CS[0] + (p[2] - o.z) * CS[2]) * 0.16 + Math.floor(i / 3) * 0.55 + st * 0.5) * [0, 0.3, 0.8, 1][g], D = nrm(add(C, CS, yaw)), H0 = [0, 0.7, 1.2, 1.7][g] * (0.92 + 0.16 * r()), up = [0, 0.42, 0.24, 0.215][g] * (0.95 + 0.10 * r()), amp = [0, 0.10, 0.34, 0.52][g], roll = 0.22 + (r() - 0.5) * 0.16, tw = (r() - 0.5) * 0.26, j = (r() - 0.5) * 0.36;
  const mk = p => s => { const e = step(0.6, [1, 3, 6, 8][g], s), q2 = add(add(add(p, D, Math.max(0, s - 0.55 * (1 - Math.exp(-s / 1.6)))), UP, H0 * (1 - Math.exp(-s / (H0 * 1.15))) + up * s * (1 - 0.22 * s / L)), CS, 0), xf = q2[0] * C[0] + q2[2] * C[2], zf = q2[0] * CS[0] + q2[2] * CS[2];
    return add(add(q2, UP, pile * step(0.8, 5, s) + amp * e * Math.sin(xf * 0.66 + zf * 0.16 - PH + j)), CS, amp * 1.15 * e * Math.sin(xf * 0.43 + zf * 0.10 - PH * 1 + j * 1.6)); };
  if (o.at) for (let q2 = 0; q2 < 6; q2++) { const [X, Y] = PROJ(mk(p)(o.at.s)); p = [p[0] + (o.at.X - X) / o.at.px, p[1], p[2] + (o.at.Y - Y) / o.at.px / 0.8387]; } // aimed across a hidden robot
  if (o.at) { const s2 = 0.62 + r() * 0.3; p[1] = holdfast(p[0], p[2], r, s2, hex('#6a4834'), PB.rk) - 0.2; }
  const line = mk(p), ptsC = []; for (let q2 = 0; q2 <= 30; q2++) ptsC.push(line(q2 / 30 * L)); const BU = o.at ? (o.at.soft ? SOFT : B.leaf) : pick(ptsC); if (!BU) return;
  const back = SNAP(), oy = OY, hi = HI, X = CS, St = B.stem, ruf1 = r(), v1 = r() * 9, k9 = r(); const rollF = t => roll + tw * t + 0.12 * Math.sin(t * L * 0.5 + ph * 0.4 - PH); JOBS.push({ line, L, w, rollF, X, ord: p[0] * C[0] + p[2] * C[2] - i * 0.01, build: line => { back(); OY = oy; HI = hi;
  tube(St, [0, 0.25, 0.5, 0.75, 1].map(t => line(t * Math.min(2.4, L * 0.22))), t => mix(0.17, 0.07, t) * (g === 1 ? 0.7 : 1), 7, t => mul(lerp(PB.stem, c0, t), 1.1));
  frond(BU, line, L, { side: X, roll: rollF, k: [0, 3.0, 2.8, 2.3][g] * (0.9 + 0.2 * k9), ph, w, ruf: [0, 0.11, 0.27, 0.50][g] * (0.85 + 0.3 * ruf1), neck: [0, 0.4, 0.26, 0.20][g], v0: v1,
    col: (t, u, s, wv) => { const au = Math.abs(u), e = Math.pow(step(0.74, 1.0, au), 1.3) * ek * (0.62 + 0.55 * noise(s * 0.45 + ph * 9, u > 0 ? 3 : 8)), rib = Math.exp(-u * u * 190) * (1 - 0.6 * t), body = lerp(lerp(c0, PB.mid[1], 0.35 * (1 - step(0, 0.35, t))), mul(c0, 1.28), step(0.4, 1, t));
      return mul(lerp(lerp(body, ed, e), lerp(ed, c0, 0.45), rib * 0.40), (0.72 + 0.34 * step(0, 0.3, t)) * (1 + 0.16 * wv * step(0.4, 0.9, au)) * (1 - 0.16 * Math.exp(-Math.pow((au - 0.17) / 0.09, 2)))); } }); } });
}
function coverB(a, off, soft, sd) { // one leaf laid across a hidden robot, off pixels aside of its middle
  const [x, z] = a.xz; flow(x - 6, z + 3, 0.75); const r = rng(sd), n = [C[2] * 0.8387 - 0.16, -C[0]], l = Math.hypot(n[0], n[1]), h = r(), gn = noise(x / 12 + 60, z / 10 + 8) * 1.5 - 0.42, green = h < gn, c0 = jit(green ? PB.green[r() * 4 | 0] : h < gn + 0.12 ? PB.mid[r() * 3 | 0] : PB.wine[r() * 5 | 0], r, 0.18);
  tintOf(sd, 3); leafB([x - 9, 0.3, z + 4], 3, r, { x: x - 9, z: z + 4, k: 0.95, gn, h, c0, ed: jit(PB.edge[green ? 1 : 0], r, 0.12), ek: 0.10 + 0.66 * r(), ph: r() * 6.28, st: (off % 5) / 5, i: 1, at: { X: a.x - n[0] / l * off, Y: a.y - n[1] / l * off, s: 9.5, px: 12.8, soft } });
}
function clumpB(x, z, g, sd, o = {}) {
  flow(x, z, 0.75); const r = rng(sd + 303), k = o.k || 1, nf = 3, feet = [], a0 = r() * 6.28, n = o.n || [10, 9, 4, 6][g], st = rng(sd + 9)() - 0.5, gn = o.gn ?? noise(x / 12 + 60, z / 10 + 8) * 1.5 - 0.42;
  for (let i = 0; i < nf; i++) { const a = a0 + i * 2.1 + (r() - 0.5) * 0.5, d = 2.0 + r() * 1.3, s = 0.62 + r() * 0.3, fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d * 0.9; feet.push([fx, fz, s, holdfast(fx, fz, r, s, hex('#6a4834'), PB.rk)]); }
  for (let i = 0; i < n; i++) {
    const f = feet[i % nf], a = i * 2.4 + r(), d = f[2] * (0.15 + 0.5 * r()), p = [f[0] + Math.cos(a) * d, f[3] - 0.2, f[1] + Math.sin(a) * d], ph = r() * 6.28, h = r(), green = h < gn, c0 = jit(h > gn - 0.09 && h < gn + 0.09 ? PB.mid[r() * 3 | 0] : green ? PB.green[r() * 4 | 0] : PB.wine[r() * 5 | 0], r, 0.18), ed = jit(PB.edge[green ? 1 : 0], r, 0.12), ek = 0.10 + 0.66 * r();
    if (g === 0) { // cut: a stout stalk with a pale face, and on some a torn end of the leaf
      const e = stub(p, nrm([Math.cos(a) * 0.35 + C[0] * 0.25, 1, Math.sin(a) * 0.35 + C[2] * 0.25]), 0.7 + r() * 0.8, 0.19, mul(PB.stem, 1.5), PB.cut, 0.3); if (r() < 0.35) { const L = 0.9 + r() * 1.0, D = nrm(add(C, CS, (r() - 0.5) * 0.9)); frond(B.leaf, s => add(add(add(e, UP, -0.1), D, s * 0.9), UP, 0.32 * s - 0.12 * s * s), L, { side: CS, roll: () => 0.3 + (h - 0.5) * 0.8, k: 2.6, ph, w: 0.32, ruf: 0.12, neck: 0.5, v0: r() * 9, col: (t, u) => mul(lerp(c0, PB.cut, 0.45 * step(0.80, 1, t)), 0.62 + 0.2 * t) }); } continue; }
    leafB(p, g, r, { x, z, k, gn, h, c0, ed, ek, ph, st, i });
  }
  if (g === 0 && r() < 0.5) { const a = r() * 6.28, d = 1 + r() * 3, a2 = r() * 6.28, c0 = jit(r() < gn ? PB.green[r() * 4 | 0] : PB.wine[r() * 5 | 0], r), D = [Math.cos(a2), 0, Math.sin(a2)], X2 = [-Math.sin(a2), 0, Math.cos(a2)]; frond(B.leaf, s => add(add([x + Math.cos(a) * d, 0.22, z + Math.sin(a) * d], D, s), X2, 0.4 * Math.sin(s * 0.9)), 3 + r() * 2.5, { side: X2, roll: () => 0.1, k: 2.2, ph: a, w: 0.62, ruf: 0.13, neck: 0.3, v0: a, col: (t, u) => lerp(c0, PB.edge[0], 0.5 * Math.pow(step(0.72, 1, Math.abs(u)), 1.4)) }); }
}

// c: Lantern Kelp
const HID = VIEW === 'game' && !!+(q.get('hide') || 0), MAPV = VIEW !== 'game'; // (the game's own pictures: more of the lanterns ripe, and bigger, to read from high up)
const RIPE = MAPV ? [0.27, 0.58, 0.4, 0.75] : HID ? [0.46, 0.46, 0.9, 0.9] : [0.42, 0.72, 0.6, 0.9], BIG = MAPV ? 1 : HID ? 1.32 : 1.42, WIDE = MAPV ? 1 : HID ? 1.35 : 1.15;
const TORN = VIEW === 'game' ? +(q.get('torn') || 0) : 0, SHRED = [1, 0.52, 0.78][TORN];
const TIP = hex(HID ? '#5c8468' : TORN === 1 ? '#7a6c40' : TORN ? '#86903e' : '#a2a548');
const PC = HID ? { leaf: ['#23473f', '#1b3a37', '#2b5144', '#20423c', '#35563f'].map(hex), stem: hex('#36483c'), joint: hex('#202c26'), rk: [hex('#33393a'), hex('#38423c')], cut: hex('#e2dfae'), green: ['#3a4a30', '#40482c', '#33452f'].map(hex) } :
  TORN === 1 ? { leaf: ['#4f5a3e', '#475038', '#6a6238', '#4c5a48', '#746238'].map(hex), stem: hex('#6e6a40'), joint: hex('#45442a'), rk: [hex('#454b49'), hex('#50584a')], cut: hex('#c8c094'), green: ['#5a5a30', '#645830', '#4e5830'].map(hex) } :
  { leaf: ['#3a5a3a', '#2f4c34', '#4c6636', '#3a5c48', '#5c6c34'].map(hex), stem: hex('#76803e'), joint: hex('#4a5428'), rk: [hex('#454b49'), hex('#566048')], cut: hex('#e2dfae'), green: ['#7d8a3a', '#8e8a34', '#66793a'].map(hex) };
const LP = t => Math.pow(Math.sin(Math.PI * Math.pow(cl(t, 0.0001, 0.9999), 1.5)), 0.78);
// a pear-shaped lantern, full of gas, riding up on its string out of a ragged husk; age: 2 ripe and burning, 1 an ember, 0 green
function bulb(p, d, s, age, r) {
  s *= BIG; if (TORN) { const h = h3(p[0] * 9 + 5, p[1] * 9, p[2] * 9); if (h < (TORN === 1 ? 0.72 : 0.45)) { for (let i = 0; i < 6; i++) r(); return; } age = TORN === 1 ? 0 : h < 0.8 ? 1 : 0; s *= TORN === 1 ? 0.8 : 0.62; }
  if (!pick([p, add(p, d, 2.4 * s)], 'stem')) { for (let i = 0; i < 6; i++) r(); return; } const Lb = 2.5 * s, Rb = 0.78 * s, k = [1, 0.8, 1.05][age] * (0.85 + r() * 0.3), half = HID && h3(p[0] * 7, p[1] * 7, p[2] * 7) < 0.5 ? 1 : 0, B0 = age === 2 ? (half ? B.bulb2 : B.bulb) : age ? B.dim : B.fl, gc = jit(PC.green[r() * 3 | 0], r, 0.2);
  pear(B0, add(p, d, 0.05 * s), d, Lb, Rb, t => { const q2 = k * (0.30 + 0.85 * step(0.10, 0.62, t)); return age ? [q2, q2, q2] : mul(gc, q2); }, LP, HI ? 26 : 16, HI ? 18 : 12);
  // the husk: five pointed lobes grown over the shoulder
  const T = nrm(d), n = nrm(add(UP, T, -dot(UP, T) + 1e-4)), S = cross(T, n), sg = HI ? 30 : 15, P = [], a1 = r() * 6, hc = mul(PC.stem, 0.45 + r() * 0.3); for (let i = 0; i <= 6; i++) for (let c = 0; c <= sg; c++) { const a = (c % sg) / sg * 6.2832, l = 0.20 + 0.24 * Math.pow(Math.abs(Math.cos((a + a1) * 2.5)), 0.8), t = i / 6 * l, w = Rb * LP(Math.max(0.012, t)) * 1.05 + (0.03 + 0.10 * Math.pow(i / 6, 3)) * s; P.push(add(add(add(p, T, 0.03 * s + t * Lb), n, Math.cos(a) * w), S, Math.sin(a) * w)); }
  B.stem.grid(P, 7, sg + 1, (i, c) => [c / sg, i / 6], (i, c) => mul(hc, 0.6 + 0.7 * i / 6), false, true);
  tube(B.stem, path(add(p, d, Lb), 1.1 * s, 4, t => add(add(d, C, t), UP, -0.1)), t => 0.05 * (1.2 - t), 4, () => mul(PC.stem, 0.8)); if (age) LAMPS.push([...add(p, d, 1.5 * s), s * (age === 2 ? 1 : 0.22), half]);
}
// its leaf: long, thin and wavy, trailing down the current well past the lanterns
function strap(p, d0, L, w, r) {
  w *= WIDE; const hs = TORN ? h3(p[0] * 11, p[1] * 11 + 3, p[2] * 11) : 1, rag = TORN === 1 ? hs : 0; if (TORN) { L *= Math.min(1, SHRED * (0.45 + 1.1 * hs)); w *= TORN === 1 ? 0.72 : 0.9; }
  const c0 = jit(PC.leaf[r() * PC.leaf.length | 0], r), ph = r() * 6.28, tg = nrm(add(add(C, UP, -0.20 + r() * 0.34), CS, (r() - 0.5) * 0.55)), roll = (r() - 0.35) * 1.5, wv = 0.42 + r() * 0.25, pts = path(p, L, Math.round(10 + L * 1.5), t => add(add(lerp(d0, tg, Math.pow(cl(t * 2.0), 0.8)), UP, wv * step(0, 0.5, t) * Math.sin(t * L * 0.72 + ph - PH)), CS, wv * 0.8 * step(0, 0.5, t) * Math.sin(t * L * 0.55 + ph * 2 - PH)));
  const v0 = r() * 9, BU = pick(pts); if (!BU) return;
  ribbon(BU, pts, { us: HI ? 'ruf' : 'std', w: t => w * (0.22 + 0.78 * step(0, 0.25, t)) * (TORN === 1 ? Math.max(0.05, Math.pow(cl(1.01 - t), 0.28) * (1 - 0.62 * Math.pow(Math.abs(Math.sin(t * 5.3 + rag * 9)), 5))) : Math.pow(cl(1.01 - t), 0.6)) * 1.15, n0: nrm(add(mul(UP, Math.cos(roll)), CS, Math.sin(roll))), twist: t => Math.sin(ph) * 1.1 * t + 0.4 * Math.sin(t * 5 + ph - PH), th: 0.035, rib: 1.4, ruf: 0.20 * Math.min(1, w * 1.8), rf: 1.9, ph: ph - PH, cup: TORN === 1 ? 0.55 : 0.22, v0, col: (t, u) => mul(lerp(c0, TIP, 0.55 * t), (0.68 + 0.5 * t) * (1 + 0.35 * u * u)) });
}
function clumpC(x, z, g, sd, o = {}) {
  flow(x, z, 0.8); const r = rng(sd + 707), top = holdfast(x, z, r, 1.15, hex('#3c3c20'), PC.rk), n = o.n || [6, 5, 5, 5][g], H = [0, 7, 16, 27][g] * (o.k || 1), sg = 2.9;
  if (g < 2) for (let i = 0; i < (g ? 3 : 6); i++) { const a = i * 1.05 + r(), d = 0.3 + r() * 1.3, h = 1.1 + r() * 1.4, p = [x + Math.cos(a) * d, top - 0.35, z + Math.sin(a) * d], q2 = nrm([Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3]); stub(p, q2, h, 0.30, PC.stem, PC.cut, 0.1); }
  if (g === 0) { for (let i = 0; i < 2; i++) { const a = r() * 6.28; strap([x + Math.cos(a) * 1.5, top * 0.5, z + Math.sin(a) * 1.5], [Math.cos(a), 0.4, Math.sin(a)], 3 + r() * 2, 0.42, r); } const a = r() * 6.28, p = [x + Math.cos(a) * 2.2, 0.55, z + Math.sin(a) * 1.8]; bulb(p, nrm([Math.cos(a), -0.1, Math.sin(a)]), 0.42, 1, r); return; }
  for (let i = 0; i < n; i++) {
    const gone = i < (o.cut || 0), B1 = B, nl = LAMPS.length; if (gone) { B = {}; for (const k in R0) B[k] = new Buf(); } // (a stalk that is cut: worked out all the same, so the others stand as they did, and a stub in its place)
    const a = i / n * 6.2832 + r(), d = 0.3 + r() * 0.8, L = H * (0.76 + 0.4 * r()), w = r() * 6.28, out = [Math.cos(a), 0, Math.sin(a)], bend = BEND * ([0, 0.6, 1.0, 1.55][g] + (r() - 0.5) * 0.4), sw = [0, 0.25, 0.32, 0.40][g], rk = 0.5 * (Math.sin(PH + w) - Math.sin(w)); // the stalk rocks, the leaves ripple
    const ns = Math.max(8, Math.round(L * 1.5)), pts = path([x + Math.cos(a) * d, top - 0.35, z + Math.sin(a) * d], L, ns, t => { const e = step(0, 0.35, t), th = 0.05 + bend * Math.pow(t, 2.1) + sw * e * Math.sin(t * 7.2 + w + rk); return add(add(add(mul(UP, Math.cos(th)), C, Math.sin(th)), out, 0.3 * (1 - t)), CS, sw * 1.15 * e * Math.sin(t * 5.6 + w * 1.7 + rk)); });
    const hv = TORN ? h3(i * 13 + sd % 977, sd % 641, 7) : 1, F1 = TORN === 1 ? 0.16 + 0.42 * hv : TORN ? 0.5 + 0.34 * hv : 1, kn = Math.max(2, Math.round(ns * F1)), none = () => { B = {}; for (const k in R0) B[k] = new Buf(); }; // (how much of it still stands)
    const R = t => (0.33 - 0.25 * Math.pow(t, 0.8)) * [0, 0.7, 0.85, 1][g], J = t => Math.pow(Math.abs(Math.cos(t * L / sg * Math.PI)), 9); if (TORN) { const f = kn / ns; tube(B.stem, pts.slice(0, kn + 1), t => R(t * f) * (1 + 0.42 * J(t * f)) * (TORN === 2 ? 1 - 0.6 * t * t : 1), 8, t => mul(lerp(PC.stem, hex(TORN === 1 ? '#7a7040' : '#96964a'), t * f), 0.5 + 0.6 * t * f), { vk: L * 0.4 * f, cap: TORN === 1 ? PC.cut : undefined });
      if (TORN === 1) { const e = pts[kn], T = nrm(sub(e, pts[kn - 1])); for (let k = 0; k < 3; k++) { const a = hv * 40 + k * 2.1; tube(B.stem, path(add(add(e, CS, Math.cos(a) * R(f) * 0.7), UP, Math.sin(a) * R(f) * 0.7), 0.7 + 0.8 * h3(k, i, sd % 97), 3, t => add(add(T, CS, Math.cos(a) * 0.5 * t), UP, Math.sin(a) * 0.5 * t)), t => 0.10 * (1.1 - t), 4, () => mul(PC.cut, 0.8)); } } } // (its fibres stand out where it broke)
    else tube(B.stem, pts, t => R(t) * (1 + 0.42 * J(t)), HI ? 12 : 8, t => lerp(mul(lerp(PC.stem, hex('#96964a'), t), 0.5 + 0.6 * t), mul(PC.joint, 0.5 + 0.6 * t), J(t) * 0.8), { vk: L * 0.4 });
    const m = Math.floor(L / sg);
    for (let j = 1; j <= m; j++) {
      const s = Math.min(0.999, j * sg / L), lost = TORN && !gone && s > kn / ns, B2 = B, n2 = LAMPS.length; if (lost) none(); const fi = s * ns, k0 = Math.min(ns - 1, Math.floor(fi)), p = lerp(pts[k0], pts[k0 + 1], fi - k0), T = nrm(sub(pts[k0 + 1], pts[k0])), sd2 = (i + j) % 2 ? 1 : -1;
      const d1 = nrm(add(add(mul(CS, sd2 * (0.8 + r() * 0.4)), C, 0.3 + r() * 0.6), UP, s < 0.5 ? 0.35 : -0.1)); if (g < 3 || s < 0.5 || r() < 0.5) strap(p, d1, [0, 4.2, 6.6, s < 0.5 ? 9 : 10.5][g] * (0.7 + r() * 0.5), [0, 0.42, 0.50, 0.58][g] * (0.8 + r() * 0.45), r); if (s < 0.5 && r() < 0.8) strap(p, nrm(add(mul(CS, -sd2), UP, 0.4)), [0, 4, 6, 8.5][g] * (0.7 + r() * 0.5), 0.5, r);
      if (g >= 2 && s > (g === 3 ? 0.34 : 0.5) && ((i + j) % 2 || s > 0.9) && (g < 3 || r() < 0.76)) { // its string of lanterns, floating up and streaming off above the leaves
        const nb = g === 3 ? 1 + (r() < 0.36 ? 1 : 0) : 1, Ls = 1.5 + nb * 3.0, sag = 0.22 + r() * 0.40, d2 = nrm(add(add(mul(CS, -sd2 * (0.5 + r() * 0.7)), C, 0.9), UP, 0.1)), st = path(p, Ls, 12, t => add(add(lerp(d2, C, t), UP, sag * (0.5 + 0.8 * t) + 0.12 * Math.sin(t * 6 - PH + w)), CS, 0.2 * Math.sin(t * 5 + w - PH)));
        tube(B.stem, st, () => 0.06, 5, () => mul(PC.stem, 0.7)); for (let b = 0; b < nb; b++) { const f = (b + 0.8) / nb * 11, k = Math.min(11, Math.floor(f)), pp = lerp(st[k], st[k + 1], f - k), dd = nrm(add(add(nrm(sub(st[k + 1], st[k])), UP, 0.30), CS, (r() - 0.5) * 0.5)), q2 = r(), age = g === 3 ? (q2 < RIPE[0] ? 2 : q2 < RIPE[1] ? 1 : 0) : (q2 < 0.5 ? 1 : 0); bulb(pp, dd, (g === 3 ? 1 : 0.72) * (age === 2 ? 1.0 + 0.35 * r() : age ? 0.68 + 0.36 * r() : 0.50 + 0.36 * r()), age, r); }
      }
      if (lost) { B = B2; LAMPS.length = n2; }
    }
    const B3 = B, n3 = LAMPS.length; if (TORN && !gone) none(); const e = pts[ns], T = nrm(sub(e, pts[ns - 1])); if (g > 1) for (const k of r() < 0.5 ? [-1] : [1]) strap(e, nrm(add(add(T, CS, k * 0.5), UP, -0.3)), [0, 0, 6, 10][g] * (0.8 + r() * 0.4), 0.5, r); const q3 = r(); bulb(e, nrm(add(T, UP, 0.8)), g === 3 ? 0.95 + 0.35 * r() : g === 2 ? 0.62 : 0.42, g === 3 ? (q3 < RIPE[2] ? 2 : q3 < RIPE[3] ? 1 : 0) : 1, r); if (TORN && !gone) { B = B3; LAMPS.length = n3; const c = rng(sd * 5 + i * 77), p = pts[kn], d = nrm(sub(p, pts[kn - 1])); if (TORN === 2) for (const k of [-1, 1]) strap(p, nrm(add(add(d, CS, k * 0.6), UP, 0.2)), [0, 3, 5, 7][g], 0.46, c); }
    if (gone) { B = B1; LAMPS.length = nl; const c = rng(sd * 3 + i * 41), f = c() * 6.28; stub([x + Math.cos(a) * (0.5 + d), top - 0.35, z + Math.sin(a) * (0.5 + d)], nrm([Math.cos(a) * 0.4 + C[0] * 0.3, 1, Math.sin(a) * 0.4]), 2.0 + c() * 1.6, 0.40, PC.stem, PC.cut, 0.15); if (c() < 0.6) strap([x + Math.cos(f) * 1.2, top * 0.5, z + Math.sin(f) * 1.2], [Math.cos(f), 0.5, Math.sin(f)], 3 + c() * 2, 0.4, c); }
  }
}
const CLUMP = { a: clumpA, b: clumpB, c: clumpC };

// ---------- the scene ----------
export default async function (L) {
  const scene = L.getScene(), root = L.getRoot(), rend = L.getRenderer(); rend.shadowMap.type = THREE.PCFSoftShadowMap; rend.toneMappingExposure = 1;
  // what a wet blade mirrors: dim teal water, a softly lit patch overhead
  const es = new THREE.Scene(), eg = new THREE.SphereGeometry(10, 32, 16), ec = []; for (let i = 0; i < eg.attributes.position.count; i++) { const p = new THREE.Vector3().fromBufferAttribute(eg.attributes.position, i).normalize(), t = cl(p.y * 0.5 + 0.5), k = Math.pow(cl(p.dot(new THREE.Vector3(-0.45, 0.8, 0.35).normalize())), 14) * 5; ec.push(0.01 + 0.10 * t * t + k * 0.55, 0.03 + 0.30 * t * t + k * 0.8, 0.04 + 0.36 * t * t + k * 0.8); }
  eg.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3)); es.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); scene.environment = new THREE.PMREMGenerator(rend).fromScene(es, 0.02).texture;
  const sk = skin(V), gr = grit(), std = (o, e) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...o }); m.envMapIntensity = e; return m; };
  const TR = { a: ['#f2bc3c', 1.35], b: ['#e89a68', 1.05], c: ['#d6d060', 1.7] }[V];
  R0 = { leaf: thin(std({ map: sk.map, normalMap: sk.nor, roughness: { a: 0.54, b: 0.50, c: 0.44 }[V] }, { a: 0.45, b: 0.34, c: 0.5 }[V]), TR[1], TR[0], { a: 0.62, b: 0.42, c: 0.7 }[V]), stem: std({ map: gr.map, normalMap: gr.nor, roughness: 0.6 }, 0.5), fl: thin(std(V === 'c' ? { roughness: 0.36, map: veins() } : { roughness: 0.22 }, V === 'c' ? 0.6 : 0.9), 1.3, V === 'c' ? '#e2e070' : '#ffb63a'), rock: std({ map: gr.map, normalMap: gr.nor, roughness: 0.9 }, 0.35), bulb: bulbMat('#ffdf6a', '#7f981a', 1.3), dim: bulbMat('#d8b040', '#5c6a1a', 0.42, 0.16) }; if (HID) R0.bulb2 = bulbMat('#ffdf6a', '#7f981a', 1.3);
  const fresh = () => { B = {}; for (const k in R0) B[k] = new Buf(); SOFT = new Buf(); };
  LAMPS = [];
  SNAP = () => { const a = TN, b = OPEN; return () => { TN = a; OPEN = b; }; }; const flush = (tag) => { if (JOBS.length) settle(); const out = []; if (SOFT.k) { const m = new THREE.Mesh(SOFT.geo(), R0.leaf); m.castShadow = m.receiveShadow = true; m.userData.tag = tag; m.userData.soft = true; root.add(m); out.push(m); } for (const k in B) if (B[k].k) { const m = new THREE.Mesh(B[k].geo(), R0[k]); m.castShadow = !/^(bulb|dim)/.test(k); m.receiveShadow = true; m.userData.tag = tag; root.add(m); out.push(m); } return out; };
  // darker low down inside a stand, where the plants shade each other
  let TN = 1, OPEN = false; tintOf = (sd, g = 3) => { OPEN = g < 2; TN = 0.72 + 0.5 * (((sd * 0.6180339) % 1 + 1) % 1); }; const shade = (lo, h) => { for (const k of ['leaf', 'fl', 'stem', 'rock']) B[k].ao = SOFT.ao = p => TN * (OPEN ? mix(0.75, 1, step(0, 1.2, p[1])) : mix(lo, 1, step(0.2, h, p[1]))); };
  const catcher = (op) => { const g = new THREE.PlaneGeometry(400, 400); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: op, color: 0x000608 })); m.receiveShadow = true; m.userData.decal = true; root.add(m); return m; };
  // where a holdfast sits on the sand: a soft dark patch under it
  const contact = (k = 0.8) => { const c = canvas(64, 64), g = c.getContext('2d'), gd = g.createRadialGradient(32, 32, 0, 32, 32, 32); gd.addColorStop(0, `rgba(0,4,6,${k})`); gd.addColorStop(0.42, `rgba(0,4,6,${k * 0.72})`); gd.addColorStop(1, 'rgba(0,4,6,0)'); g.fillStyle = gd; g.fillRect(0, 0, 64, 64); const mt = new THREE.MeshBasicMaterial({ map: T2(c, true), transparent: true, depthWrite: false, toneMapped: false }), G2 = new THREE.PlaneGeometry(2, 2); G2.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(G2, mt, FEET.length), M4 = new THREE.Matrix4(); FEET.forEach(([x, z, s], i) => im.setMatrixAt(i, M4.makeScale(s * 1.15, 1, s * 1.15).setPosition(x + s * 0.12, 0.02 + i * 1e-4, z + s * 0.05))); im.userData.decal = true; im.frustumCulled = false; root.add(im); return im; };
  const dirL = (col, k, p, ext, map = 4096, soft = 4) => { const l = new THREE.DirectionalLight(col, k); l.position.set(...p); l.castShadow = true; l.shadow.mapSize.set(map, map); const c = l.shadow.camera; c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.near = 1; c.far = 220; l.shadow.bias = -0.0007; l.shadow.normalBias = 0.02; l.shadow.radius = soft; scene.add(l, l.target); return l; };
  const spot = (col, k, p, tgt, ang, pen, o = {}) => { const l = new THREE.SpotLight(col, k, o.dist || 0, ang, pen, o.decay ?? 1.2); l.position.set(...p); l.target.position.set(...tgt); if (o.cast !== false) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = 0.6; l.shadow.camera.far = o.far || 90; l.shadow.bias = -0.0008; l.shadow.radius = 3; } scene.add(l, l.target); return l; };
  const ortho = (W, H, cx = 0, cy = 0) => { const el = 57 * Math.PI / 180, cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 500), t = new THREE.Vector3(cx, 0, 0).add(new THREE.Vector3(0, Math.cos(el), -Math.sin(el)).multiplyScalar(cy)); cam.position.set(t.x, t.y + Math.sin(el) * 200, t.z + Math.cos(el) * 200); cam.lookAt(t); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam); return cam; };
  const lanterns = (k, dist, cell, max, half) => { const m = new Map(); for (const [x, y, z, s, hf] of LAMPS) { if (half !== undefined && hf !== half) continue; const q2 = [x, y, z].map(c => Math.round(c / cell)).join(), e = m.get(q2) || [0, 0, 0, 0]; e[0] += x * s; e[1] += y * s; e[2] += z * s; e[3] += s; m.set(q2, e); }
    [...m.values()].sort((a, b) => b[3] - a[3]).slice(0, max).forEach(e => { const l = new THREE.PointLight('#dccb5c', k * Math.sqrt(e[3]), dist, 1.5); l.position.set(e[0] / e[3], e[1] / e[3], e[2] / e[3]); scene.add(l); }); };

  if (VIEW === 'clump') {
    fresh(); shade(0.45, 14); HI = true; CLUMP[V](0, 0, G, SEED, V === 'b' ? { gn: 0.36, n: [9, 10, 6, 9][G] } : {}); flush(0); catcher(0.55); contact();
    scene.add(new THREE.HemisphereLight(0x7fb6c0, 0x1c2a28, V === 'b' ? 1.9 : 0.9)); dirL(0xfff2dc, V === 'b' ? 4.6 : 3.4, [-40, 80, 38], 34); const b = new THREE.DirectionalLight(0x9fe0d8, 1.3); b.position.set(30, 26, -50); scene.add(b);
    if (V === 'c') lanterns(9, 16, 5, 6);
    ortho(34, 34, V === 'b' ? 11.6 : 10.2, V === 'b' ? 5.4 : 9.6);
  }
  // ---- the game's sprites: the plants of one tile, the tile's middle on the floor at the middle of the scene, 768 px = 36 units
  if (VIEW === 'game') {
    const cut = +(q.get('cut') || 0), F3 = [[[-3.0, 1.8, 4], [2.6, -0.4, 3]], [[-2.6, -1.4, 4], [1.8, 2.4, 3]], [[-3.2, 0.2, 3], [0.8, -2.8, 3], [2.2, 2.6, 2]]], H3 = [[[-3.4, 2.2, 5], [3.4, 0.6, 4], [-0.6, -3.6, 4]], [[-3.0, -1.4, 5], [1.0, 3.0, 4], [3.8, -2.2, 4]], [[-3.8, 0.4, 4], [0.4, -2.4, 5], [2.8, 2.8, 4]]],
      young = [[-2.9, 1.6, 4], [2.5, 1.2, 3], [0.2, -2.2, 3]].map(([x, z, n], i) => { const a = SEED * 2.1; return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a), n]; });
    const ft = G < 2 && !HID ? young : (HID ? H3 : F3)[(SEED - 1) % 3], K = +(q.get('k') || (HID ? 1 : 0.8));
    fresh(); shade(HID ? 0.34 : TORN === 1 ? 0.75 : 0.42, HID ? 17 : 14);
    let left = [0, 0.42, 0.74][cut] * ft.reduce((a, f) => a + f[2], 0); // (cut plant by plant, the first one last)
    ft.slice().reverse().forEach(([x, z, n], j) => { const c = Math.min(n, Math.round(left)); left -= c; tintOf(SEED * 7 + j * 3, G); if (HID) TN *= 0.92; CLUMP[V](x, z, G, SEED * 131 + j * 17, { k: K * (0.9 + 0.14 * (j % 2)), n: G < 2 ? 0 : n, cut: c }); });
    if (TORN === 1) { const c = rng(SEED * 911 + G); for (let i = 0; i < [0, 4, 8, 13][G]; i++) { const a = c() * 6.28, d = 2.5 + c() * [0, 4, 6, 7.5][G], x = 2.6 + Math.cos(a) * d * 0.9, z = -1.6 + Math.sin(a) * d * 0.55, b = c() * 6.28, L = 2.5 + c() * 4.5, w = 0.34 + 0.22 * c(), col = mul(PC.leaf[c() * PC.leaf.length | 0], 0.8 + 0.4 * c()), k = (c() - 0.5) * 1.4, ph = c() * 6;
      if (i % 4 === 3) { tube(B.stem, path([x, 0.22, z], L * 0.8, 8, t => [Math.cos(b + k * t * 0.4), 0, Math.sin(b + k * t * 0.4)]), t => 0.24 - 0.08 * t, 7, () => mul(PC.stem, 0.8), { cap: PC.cut }); continue; } // (a length of stalk)
      ribbon(B.leaf, path([x, 0.16, z], L, 12, t => [Math.cos(b + k * t), 0.05 * Math.sin(t * 8 + ph), Math.sin(b + k * t)]), { us: 'ruf', w: t => w * Math.pow(Math.sin(Math.PI * cl(t * 0.9 + 0.07)), 0.5) * (1 - 0.5 * Math.pow(Math.abs(Math.sin(t * 4 + ph)), 5)), n0: UP, twist: t => 0.3 * Math.sin(t * 5 + ph), th: 0.03, rib: 1.2, ruf: 0.10, rf: 1.9, ph, cup: 0.3, v0: c() * 9, col: () => col }); } }
    flush(0); const sh = catcher(1), ct = contact(0.7), meshes = []; root.traverse(o => { if (o.isMesh && !o.userData.decal) meshes.push(o); });
    if (HID) { scene.add(new THREE.HemisphereLight(0x5f9aa8, 0x0a1a1e, 0.55)); dirL(0xb4dcdc, 1.5, [-40, 80, 38], 34); const b = new THREE.DirectionalLight(0x58c8d0, 1.5); b.position.set(30, 26, -50); scene.add(b); }
    else { scene.add(new THREE.HemisphereLight(0x78b4c0, 0x14282a, 0.75)); dirL(0xf2f0dc, 2.3, [-40, 80, 38], 34); const b = new THREE.DirectionalLight(0x7fd8d8, 1.1); b.position.set(30, 26, -50); scene.add(b); }
    const own = (h) => { const n = scene.children.length; lanterns(+(q.get('lk') || (HID ? 13 : 10)), 17, 5, HID ? 6 : 8, h); return scene.children.slice(n); }, lights = HID ? [own(0), own(1)] : [own()];
    const cam = ortho(36, 36, 9, 10), snap = n => { root.updateMatrixWorld(true); rend.render(scene, cam); L.extra[n] = rend.domElement.toDataURL('image/png'); }, mats = meshes.map(m => m.material);
    const hid = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); hid.shadowSide = THREE.FrontSide; meshes.forEach(m => { m.material = hid; }); snap('shadow'); meshes.forEach((m, i) => { m.material = mats[i]; }); sh.visible = ct.visible = false;
    if (HID) { // the lanterns out, then each half of them lit by itself
      const bs = [R0.bulb, R0.bulb2], col = bs[0].color.getHex(), on = (h, y) => { bs[h].emissiveIntensity = y ? 1.3 : 0.02; bs[h].color.set(y ? col : '#141a10'); bs[h].envMapIntensity = y ? 0.5 : 0.3; lights[h].forEach(l => { l.visible = y; }); };
      on(0, false); on(1, false); snap('dark'); on(0, true); snap('lit0'); on(0, false); on(1, true); snap('lit1'); on(0, true);
    }
  }
  // ---- the game view: a picture W x H at 128 px a tile (12.8 px a unit), in layers cut at the robots' places
  if (VIEW === 'map' || VIEW === 'stages') {
    const PX = VIEW === 'map' ? 12.8 : 9.2, [W, H] = SIZE, zs = Math.sin(57 * Math.PI / 180), at = (X, Y) => [(X - W / 2) / PX, (Y - H / 2) / PX / zs], cam = ortho(W / PX, H / PX);
    const cuts = (q.get('cuts') || '').split(',').filter(Boolean).map(Number), feet = [], r = rng(SEED * 7 + 5), gapPx = { a: 116, b: 84, c: 116 }[V];
    if (VIEW === 'map') {
      // a natural blob about 6 x 4 tiles; right of the wavering cut line only stubs are left, a few already shooting
      const hide = JSON.parse(q.get('hide') || '[]'), clear = JSON.parse(q.get('clear') || '[]'), HR = { a: [84, 66], b: [86, 64], c: [84, 62] }[V], edge = Y => (V === 'b' ? 610 : 730) - (Y - 420) * 0.55 + 34 * Math.sin(Y * 0.024 + 1.2);
      let row = 0; for (let Y = 262; Y < 770; Y += gapPx * 0.8, row++) for (let X = 100; X < 1080; X += gapPx) {
        const x = X + (row % 2) * gapPx / 2 + (r() - 0.5) * gapPx * 0.6, y = Y + (r() - 0.5) * gapPx * 0.55, dx = (x - 575) / 395, dy = (y - 512) / 222, d = Math.sqrt(dx * dx + dy * dy), n = noise(x / 90 + 3, y / 90 + SEED);
        const sd = r() * 1e6 | 0, gg = r(), kk = r(); if (d > 0.80 + 0.42 * n) continue; const rim = d > 0.72 + 0.3 * n; let g = 3; if (V === 'b' && hide.some(([hx, hy]) => Math.hypot((x - hx + 55) / 105, (y - hy - 45) / 62) < 1)) continue; if (hide.some(([hx, hy]) => Math.hypot((x - hx) / HR[0], (y - hy - 8) / HR[1]) < 1)) continue; if (clear.some(([hx, hy]) => Math.hypot(x - hx, (y - hy) * 1.15) < { a: 74, b: 50, c: 66 }[V] || (V === 'b' && x > hx - 60 && x < hx + 40 && y > hy && y < hy + 62))) continue; if (x > edge(y)) g = x > edge(y) + (V === 'b' ? 330 : 190) && gg < 0.35 ? 1 : 0; else if (rim && gg < 0.16) g = 2;
        feet.push([x, y, g, sd, (rim ? 0.72 : 0.84) + kk * 0.24]);
      }
    } else for (let g = 0; g < 4; g++) { const cx = SX[g], cy = 282, N = { a: 5, b: 7, c: 4 }[V]; for (let i = 0; i < N; i++) { const a = i * 2.4 + 0.6, d = Math.sqrt((i + 0.35) / N); feet.push([cx + Math.cos(a) * d * 72, cy + Math.sin(a) * d * 40, g, 40 + i * 17 + SEED, (V === 'a' ? 0.86 : 0.93) + r() * 0.12, 0.30]); } }
    feet.sort((a, b) => a[1] - b[1]);
    const layerOf = y => { let k = 0; for (const c of cuts) if (y > c) k++; return k; }, meshes = [];
    PROJ = p => [W / 2 + p[0] * PX, H / 2 + (p[2] * zs - p[1] * Math.cos(57 * Math.PI / 180)) * PX]; PARTS = JSON.parse(q.get('hide') || '[]').map(([x, y, pd]) => ({ x, y, pd: pd ?? 0.6, xz: at(x, y), i: cuts.findIndex(c => Math.abs(c - y - 14) < 0.5) }));
    if (V === 'b' && cuts.length) HOLD = { rock: new Buf(), stem: new Buf() };
    for (let k = 0; k <= cuts.length; k++) { LAYER = k; fresh(); shade(V === 'b' ? 0.55 : 0.30, V === 'b' ? 4.5 : 17); if (HOLD) HOLD.rock.ao = HOLD.stem.ao = B.stem.ao; for (const [X, Y, g, sd, kk, gn] of feet) if (layerOf(Y) === k) { const [x, z] = at(X, Y); tintOf(sd, g); CLUMP[V](x, z, g, sd, { k: kk, gn, n: VIEW === 'stages' && V === 'b' ? [0, 8, 3, 4][g] : 0 }); } if (V === 'b') PARTS.forEach((a, j) => { if (a.i === k - 1) JSON.parse(q.get('covers') || '[-62,-30,4,38,70,98]').forEach((o, m) => coverB(a, o, m === (j ? 3 : 1), 5000 + j * 100 + m * 7)); }); meshes.push(flush(k)); }
    if (HOLD) { fresh(); B.rock = HOLD.rock; B.stem = HOLD.stem; meshes.push(flush(0)); HOLD = null; }
    // light: the dim water, a broad work light from the upper left, and the lamps standing in the picture
    scene.add(new THREE.HemisphereLight(0x5fa6b4, 0x0e2226, V === 'b' ? 1.15 : VIEW === 'map' ? 0.62 : 0.75)); if (V === 'b') { const l = new THREE.DirectionalLight(0x86c8c8, 0.75); l.position.set(-50, 60, 20); scene.add(l); } const amb = dirL(0x8fd0d8, VIEW === 'map' ? 0.75 : 0.7, [-50, 90, 34], 74, 4096, 5);
    if (VIEW === 'map') {
      const [gx, gz] = at(470, 500), K = { a: 1, b: 0.98, c: 0.34 }[V]; spot('#fff0d8', 3700 * K, [gx - 34, 82, gz + 30], [gx + 10, 5, gz + 2], 0.47, 1, { far: 200, decay: 1.6 });
      for (const [X, Y, c, k] of JSON.parse(q.get('lamps') || '[]')) { const [x, z] = at(X, Y), l = new THREE.PointLight(c, k, 46, 1.35); l.position.set(x, 4.5, z); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.004; l.shadow.camera.near = 0.8; l.shadow.radius = 2; scene.add(l); }
      for (const [X, Y, X2, Y2, c, k] of JSON.parse(q.get('beams') || '[]')) { const [x, z] = at(X, Y), [x2, z2] = at(X2, Y2); spot(c, k, [x, 2.4, z], [x2, 4, z2], 0.42, 0.7, { far: 80, decay: 1.2 }); }
      if (V === 'c') lanterns(5, 22, 9, 16);
    } else { for (const X of SX) { const [x, z] = at(X + 34, 245); spot('#fff0d8', { a: 1500, b: 1250, c: 720 }[V], [x - 16, 46, z + 24], [x + 1, 6, z], 0.40, 1, { far: 110, decay: 1.45 }); } if (V === 'c') lanterns(7, 18, 7, 12); }
    const hid = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); hid.shadowSide = THREE.FrontSide; const occ = new THREE.MeshBasicMaterial({ colorWrite: false });
    root.updateMatrixWorld(true); const all = meshes.flat(), mats = all.map(m => m.material), snap = n => { rend.render(scene, cam); L.extra[n] = rend.domElement.toDataURL('image/png'); };
    const sh = catcher(1), ct = contact(), off = []; scene.traverse(o => { if (o.isLight && o.castShadow && !o.isDirectionalLight) off.push(o); }); all.forEach(m => { m.material = hid; }); off.forEach(l => { l.castShadow = false; }); snap('shadow'); off.forEach(l => { l.castShadow = true; }); sh.visible = ct.visible = false; rend.render(scene, cam); rend.shadowMap.autoUpdate = false;
    if (cuts.length) for (let k = 0; k <= cuts.length; k++) { all.forEach((m, i) => { m.material = m.userData.tag === k && !m.userData.soft ? mats[i] : hid; }); snap('L' + k); if (!all.some(m => m.userData.tag === k && m.userData.soft)) continue;
      all.forEach((m, i) => { const own = m.userData.soft && m.userData.tag === k; m.material = own ? mats[i] : m.userData.tag >= k ? occ : hid; m.renderOrder = own ? 1 : 0; }); snap('S' + k); }
    all.forEach((m, i) => { m.material = mats[i]; });
  }
  // ---- the 3/4 beauty shot: a warbot in the grove, its lamp on
  if (VIEW === 'hero') {
    const cam = new THREE.PerspectiveCamera(+(q.get('fov') || 33), SIZE[0] / SIZE[1], 0.5, 400), P = JSON.parse(q.get('cam') || '[10,14,60]'), T = JSON.parse(q.get('look') || '[2.5,11.4,0]'); cam.position.set(...P); cam.lookAt(...T); cam.updateMatrixWorld(); L.useCamera(cam);
    const fog = '#04161b'; scene.fog = new THREE.FogExp2(fog, V === 'b' ? 0.0072 : 0.0085);
    // the water behind: blue-green round the grove, black beyond
    const bc = canvas(512, 512), bg = bc.getContext('2d'); bg.fillStyle = '#01070a'; bg.fillRect(0, 0, 512, 512); const gd = bg.createRadialGradient(250, 262, 10, 250, 262, 250); gd.addColorStop(0, '#0c4450'); gd.addColorStop(0.30, '#082e38'); gd.addColorStop(0.62, '#03151b'); gd.addColorStop(1, '#01070a'); bg.fillStyle = gd; bg.fillRect(0, 0, 512, 512);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshBasicMaterial({ map: T2(bc, true), fog: false, toneMapped: false })); back.position.set(-6, 6, -120); back.userData.decal = true; root.add(back);
    // the sea floor: rippled silt
    const tx = await new THREE.TextureLoader().loadAsync('/out/kelp/w/ground.png'); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.MirroredRepeatWrapping; tx.anisotropy = 16; tx.repeat.set(5, 5);
    const gg = new THREE.PlaneGeometry(260, 260, 200, 200); gg.rotateX(-Math.PI / 2); const gp = gg.attributes.position; GY = (x, z) => (noise(x * 0.06 + 9, z * 0.06) - 0.5) * 2.2 * step(6, 26, Math.hypot(x, z - 4)) + (noise(x * 0.3, z * 0.3 + 4) - 0.5) * 0.25 - 0.05; for (let i = 0; i < gp.count; i++) gp.setY(i, GY(gp.getX(i), gp.getZ(i))); gg.computeVertexNormals();
    const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: tx, bumpMap: tx, bumpScale: 3, roughness: 0.95, color: V === 'b' ? '#8d96a2' : '#8b9c9e' })); gm.material.envMapIntensity = 0.3; gm.receiveShadow = true; root.add(gm);
    // the sand darkens under whatever stands on it (painted once the grove is planted)
    const cc = canvas(2048, 2048), cg2 = cc.getContext('2d'); cg2.fillStyle = '#fff'; cg2.fillRect(0, 0, 2048, 2048); const ctex = new THREE.CanvasTexture(cc); ctex.anisotropy = 16;
    gm.material.onBeforeCompile = m => { m.uniforms.uC = { value: ctex }; m.vertexShader = m.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vXZ = position.xz;'); m.fragmentShader = m.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uC; varying vec2 vXZ;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= texture2D( uC, vec2( vXZ.x + 40.0, 40.0 - vXZ.y ) / 80.0 ).r;'); };
    const ground = () => { for (const [x, z, s] of FEET) { const X = (x + 40) * 25.6, Y = (z + 40) * 25.6, d = s * 1.25 * 25.6, g = cg2.createRadialGradient(X, Y, 0, X, Y, d); g.addColorStop(0, 'rgba(0,0,0,0.86)'); g.addColorStop(0.45, 'rgba(0,0,0,0.62)'); g.addColorStop(1, 'rgba(0,0,0,0)'); cg2.fillStyle = g; cg2.fillRect(X - d, Y - d, 2 * d, 2 * d); } ctex.needsUpdate = true; };
    // the warbot (its own scene, b/rob_warbot.js, built into this one)
    const bot = L.group(+(q.get('bx') || 4), 0.05, +(q.get('bz') || 7), +(q.get('ba') || -0.42)); bot.scale.setScalar(0.78); { const mod = await import('./rob_warbot.js'); mod.default({ ...L, useCamera() {}, getScene: () => new THREE.Scene(), getRoot: () => bot, group: (x = 0, y = 0, z = 0, ry = 0, p) => L.group(x, y, z, ry, p || bot) }); }
    // its lamps on the nose, and the beam
    const lm = L.M.emit('#f3fbf2', 5), hp = [4.35, 1.15, 0]; for (const s of [-1, 1]) { L.cyl(0.34, 0.5, L.M.plain('#15181a', 0.5, 0.6), 3.55, 1.2, s * 1.05, { parent: bot, seg: 18, dirt: 0 }).rotation.z = -Math.PI / 2; const d = L.cyl(0.29, 0.06, lm, 4.04, 1.2, s * 1.05, { parent: bot, seg: 20, dirt: 0, cast: false }); d.rotation.z = -Math.PI / 2; } bot.updateMatrixWorld(true);
    const wp = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(bot.matrixWorld).toArray(), h0 = wp(5.6, 1.0, 0), h1 = wp(20, 3.4, -5.5); L.mark('lampA', 4.1, 1.2, 1.05, bot); L.mark('lampB', 4.1, 1.2, -1.05, bot); L.mark('aim', 20, 3, 0, bot);
    spot('#f2fbee', +(q.get('beam') || (V === 'b' ? 230 : 420)), h0, h1, 0.66, 1, { far: 70, decay: 1.0 }); { const l = L.pointLight('#cfeee6', V === 'b' ? 26 : 60, ...wp(6.2, 1.8, 0), 20); l.decay = 1.4; }
    const cone = new THREE.CylinderGeometry(0.4, 8.2, 24, 48, 24, true); cone.rotateZ(Math.PI / 2); cone.translate(12, 0, 0); const cg = new THREE.Mesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#9fd8d0') } }, vertexShader: 'varying vec3 vn, vv; varying float t; void main(){ t = position.x / 24.0; vec4 m = modelViewMatrix * vec4(position, 1.0); vn = normalMatrix * normal; vv = -m.xyz; gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform vec3 c; varying vec3 vn, vv; varying float t; void main(){ float f = pow(abs(dot(normalize(vn), normalize(vv))), 2.2); gl_FragColor = vec4(c * f * 0.20 * pow(1.0 - t, 1.6), 1.0); }' })); cg.position.set(4.3, 1.25, 0); cg.rotation.z = 0.09; cg.userData.decal = true; bot.add(cg);
    // the grove: thick behind, thinning where the warbot stands, a few plants before it
    fresh(); shade(V === 'b' ? 0.5 : 0.34, V === 'b' ? 5 : 15); const r = rng(SEED * 13 + 3), gap = { a: 8.2, b: 6.6, c: 8.8 }[V], lane = (x, z) => { const [bx, , bz] = [bot.position.x, 0, bot.position.z], dx = x - bx, dz = z - bz; if (V === 'b' && dx > -19 && dx < 5 && Math.abs(dz + dx * 0.22) < 2.9) return true; return Math.hypot(dx / 5.4, dz / 4) < 1 || (dz > 0 && dz < 40 && Math.abs(dx - dz * 0.12 - 1.5) < 6 + dz * 0.05); };
    if (!q.get('dbg')) for (let z = -84; z < 17; z += gap * 0.85) for (let x = -70; x < 70; x += gap) { const X = x + (r() - 0.5) * gap * 0.7, Z = z + (r() - 0.5) * gap * 0.6, sd = r() * 1e6 | 0, a = r(), kk = r(), n = noise(X / 14 + 5, Z / 14 + SEED), far = Z < -44;
      const e = Math.hypot((X + 9) / 25, (Z + 9) / 21); if (far ? n < 0.56 || a < 0.35 : e > 0.72 + 0.5 * n) continue; if (lane(X, Z)) continue; if (Z > 9 && a < 0.45) continue;
      const g = !far && e > 0.62 + 0.45 * n && a > 0.72 ? 2 : 3; tintOf(sd, g); plant(X, Z); HI = Z > (V === 'b' ? -7 : -16); CLUMP[V](X, Z, g, sd, { k: (V === 'b' ? 0.9 : 0.78) + 0.24 * kk, n: V === 'b' && g === 3 ? 4 : 0 }); }
    HI = true;
    for (const [x, z, g, k] of JSON.parse(q.get('front') || '[]')) tintOf(x * 3.7 + z, g), plant(x, z), CLUMP[V](x, z, g, (x * 91 + z * 17 | 0) + 900, { k });
    tintOf(0.3, 0); for (let i = 0; i < 22; i++) { const x = (r() - 0.5) * 60, z = r() * 40 - 14, s = 0.2 + r() * r() * 1.2; if (Math.hypot((x - bot.position.x - 5) / 14, (z - bot.position.z - 3) / 8) < 1) continue; FEET.push([x, z, s * 1.5]), rock(B.rock, x, s * 0.02, z, s * 1.2, s * 0.6, s, i * 77 + 3, [hex('#7b827c'), hex('#8d7f7c')]); }
    flush(0); ground();
    scene.add(new THREE.HemisphereLight(0x3f8a98, 0x0c1c1e, { a: 0.7, b: 1.0, c: 0.42 }[V])); if (V === 'b') { const l = new THREE.DirectionalLight(0x86c8c8, 0.6); l.position.set(-50, 50, 30); scene.add(l); } const K = V === 'c' ? 0.26 : 1; spot('#f4f2da', 4000 * K, [-26, 60, 42], [-3, 9, -2], +(q.get('key') || 0.33), 1, { far: 170, decay: 1.6 }); const rim = new THREE.DirectionalLight(0x4fc0c0, { a: 0.42, b: 0.7, c: 0.6 }[V]); rim.position.set(24, 30, -60); scene.add(rim); L.pointLight('#38d4ff', 5, ...wp(0, 2.6, 0), 9);
    if (V === 'c') lanterns(9, 26, 8, 16);
  }
}

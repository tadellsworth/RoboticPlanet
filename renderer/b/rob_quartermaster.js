// Quartermaster (COBALT's supply vehicle), three looks; the owner picked v=a (installed, Dec 23 2026). A supply truck behind a flood
// barrier: robots near it never run out of Ammo or charge, and it lays paved road behind it as it drives. No gun.
//   ?v=a   "Breakwater": a long eight-wheeled truck, one tall ribbed wave of cobalt steel right across the nose, an
//          open bed of ammo crates and a row of Fuel drums, a steel road roller at the tail
//   ?v=b   "Floodgate": a flatbed under a wide V of eight hinged floodgate leaves, swung out on hydraulic rams and
//          carried on small wheels, wider than it is long; Fuel drums down the spine, a ramp of paving slabs at the tail
//   ?v=c   "Caisson": a low tracked hull inside a dock of concrete barrier slabs (front and both sides), a round
//          carousel of shells turning in the middle, a hot paver screed at the tail
//   ?f=k        driving frame k (0..3): tyres and tracks roll a quarter pitch a frame (the roller, the slab ramp's
//               rollers and the carousel turn a quarter of theirs)
//   ?part=      truck (default) | brake (the lit brake lenses alone)
//   ?view=hero  a 3/4 perspective presentation view of the same model (2048 render, 1024 after compose)
// Top-down, orthographic, facing +x, no ground and no shadow, 10 world units across the frame (256 px after compose),
// as the robots; coordinates in robkit px (1 px = 1/25.6 unit), x forward, y across (= world z). The cargo is drawn as
// the game draws the goods: olive ammo boxes with a yellow band, white-lidded Fuel drums with a rose rim, pale paving.
// Marks: store (the cargo's middle), tail (where the road is laid), nose, lamp0.. (the sodium cargo lamps).
import { lancer } from './lancertruck.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
const Q = new URLSearchParams(location.search);
const HERO = Q.get('view') === 'hero';
export const config = { pad: false, size: HERO ? 2048 : 512 };

export default function (L) {
  const { M, TEAM, THREE } = L;
  const v = Q.get('v') || 'a', part = Q.get('part') || 'truck';
  L.seed(4127);
  const V = lancer(L), { R, k, m } = V, { f, rect, rr, poly, ext, disc, strip, track, tyre, grime, hazard, eye, G } = R;

  // ---------------------------------------------------------------- paints
  // work-worn paint for the barriers and their steel: rain and rust streaks from the crest down, chips to bare metal at
  // the edges, tide lines and caked dust at the foot. On a barrier's face the texture's top is the crest (sweep, face).
  const wornC = {};
  function worn(hex, o = {}) {
    const key = hex + JSON.stringify(o); if (wornC[key]) return wornC[key];
    const t = L.canvasTex(1024, (g, n) => {
      const r = (a, b) => a + (b - a) * L.rnd(), fade = (x, y, w, h, c, a0, a1) => { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(${c},${a0})`); q.addColorStop(1, `rgba(${c},${a1})`); g.fillStyle = q; g.fillRect(x, y, w, h); };
      g.fillStyle = hex; g.fillRect(0, 0, n, n);
      L.blotches(g, n, 190, 14, 80, 0.09); L.blotches(g, n, 60, 10, 50, 0.045, '215,222,230'); L.blotches(g, n, 34, 12, 60, 0.13, '112,72,40');
      for (let i = 0; i < 90; i++) fade(r(0, n), r(-40, n * 0.5), r(2, 11), r(90, 520), ['18,20,24', '92,56,32', '205,212,214'][i % 3], r(0.1, 0.32), 0);
      if (o.tide !== false) {
        for (const y of [0.66, 0.74, 0.81]) { g.strokeStyle = `rgba(196,198,188,${r(0.14, 0.3)})`; g.lineWidth = r(2, 5); g.beginPath(); for (let x = 0; x <= n; x += 16) g.lineTo(x, n * y + Math.sin(x / n * Math.PI * 4 + y * 30) * 7 + r(-2, 2)); g.stroke(); }
        fade(0, n * 0.64, n, n * 0.36, '66,54,40', 0, 0.5); fade(0, n * 0.86, n, n * 0.14, '150,118,80', 0, 0.55);
      }
      for (let i = 0; i < (o.chips ?? 150); i++) {                                       // chips, thickest along the crest
        const x = r(0, n), y = i % 3 ? Math.pow(L.rnd(), 2) * 90 : r(0, n), w = r(2, i % 7 ? 7 : 15), h = w * r(0.3, 0.7), pts = Array.from({ length: 7 }, (_, j) => { const q = j / 7 * Math.PI * 2, e = r(0.5, 1.15); return [x + Math.cos(q) * w * e, y + Math.sin(q) * h * e]; });
        const blob = (dy, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([a, e]) => g.lineTo(a, e + dy)); g.closePath(); g.fill(); };
        fade(x - w * 0.4, y, w * 0.8, r(14, 70), '96,54,28', 0.4, 0); blob(1.6, `rgba(58,34,22,${r(0.5, 0.8)})`); blob(0, `rgba(132,138,142,${r(0.35, 0.75)})`);
      }
      for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(220,225,230,${r(0.06, 0.22)})`; g.lineWidth = r(0.8, 2); const x = r(0, n), y = r(0, n); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r(-60, 60), y + r(-14, 14)); g.stroke(); }
      L.speckle(g, n, 14000, 0.13);
    });
    const q = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0.28, vertexColors: true }); q.envMapIntensity = 0.55; return (wornC[key] = q);
  }
  const cobalt = worn('#3c4f74'), cobaltHi = worn('#516a94', { chips: 240 }), cobaltP = worn('#475f88', { tide: false, chips: 110 });
  const crestM = worn('#a7afb3', { tide: false, metal: 0.45, rough: 0.52, chips: 60 });
  const galv = worn('#87939c', { metal: 0.4, rough: 0.55 });
  const conc = worn('#acaca4', { metal: 0, rough: 0.93, chips: 50 }), concHi = M.rough('#c3c2b9'), pave = M.rough('#9da0a0');
  const olive = M.paint('#4c5631', { panelW: 512, panelH: 512 }), oliveHi = M.paint('#5d6a3a', { rivets: false });
  const band = M.plain('#c79a2e', 0.75, 0.05), iron = M.plain('#26292b', 0.6, 0.5);
  const rose = M.paint('#7d3a47', { rivets: false }), lid = M.paint('#b9b2a4', { rivets: false });
  const brass = M.plain('#c08f3e', 0.32, 0.75), copper = M.plain('#a5562e', 0.4, 0.7), tipM = M.plain('#40464d', 0.4, 0.7);
  const rubber = M.plain('#17181a', 0.95), drumSt = M.plain('#8f979d', 0.4, 0.8), chrome = M.chrome;
  const haz = hazard('#dc9a34'), asph = M.rough('#2b2b2d');
  const sodium = M.emit('#ff962a', 1.5), sodiumSoft = eye('#ff8a20', 1.3, 0.35);

  // ---------------------------------------------------------------- modelling helpers
  // a plan curve with outward normals and running length: fn(t) -> [x, y], t from -1 to 1
  function mkPath(fn, N, so = () => 1, sh = () => 1, t0 = -1, t1 = 1) {
    const P = []; let s = 0, q = null;
    for (let i = 0; i <= N; i++) {
      const t = t0 + (t1 - t0) * i / N, e = 1e-3, [x, y] = fn(t), [xa, ya] = fn(t - e), [xb, yb] = fn(t + e);
      const dx = xb - xa, dy = yb - ya, l = Math.hypot(dx, dy); if (q) s += Math.hypot(x - q[0], y - q[1]); q = [x, y];
      P.push({ x, y, nx: dy / l, ny: -dx / l, s, so: so(t), sh: sh(t), t });
    }
    return P;
  }
  const at = (P, s) => { let i = 0; while (i < P.length - 2 && P[i + 1].s < s) i++; const a = P[i], b = P[i + 1], q = (s - a.s) / (b.s - a.s || 1), o = {}; for (const c of Object.keys(a)) o[c] = a[c] + (b[c] - a[c]) * q; return o; };
  // a straight run between two px points, its outward normal on the left of travel turned to face `out`
  function run(x1, y1, x2, y2, out, so = 1, sh = 1) {
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy); let nx = dy / l, ny = -dx / l;
    if (nx * out[0] + ny * out[1] < 0) { nx = -nx; ny = -ny; }
    return [{ x: x1, y: y1, nx, ny, s: 0, so, sh, t: 0 }, { x: x2, y: y2, nx, ny, s: l, so, sh, t: 1 }];
  }
  // sweep a profile [[offset px outward, height], ...] along a path; closed solids are capped at both ends
  function sweep(P, prof, mat, o = {}) {
    const n = P.length, mm = prof.length, closed = o.closed !== false, cols = closed ? mm + 1 : mm, pos = [], uv = [], idx = [];
    const ps = [0]; for (let j = 1; j < cols; j++) { const a = prof[j - 1], b = prof[j % mm]; ps.push(ps[j - 1] + Math.hypot((b[0] - a[0]) * k, b[1] - a[1])); }
    for (const p of P) for (let j = 0; j < cols; j++) {
      const [of, h] = prof[j % mm], off = of * p.so + (o.mod ? o.mod(p.s, j % mm) : 0);
      pos.push((p.x + p.nx * off) * k, (o.y0 ?? 0) + h * p.sh, (p.y + p.ny * off) * k); if (o.face) uv.push(p.s * k / 4 + (o.u ?? 0), j < o.face ? 0.995 * ps[j] / ps[o.face - 1] : 0.995 - (ps[j] - ps[o.face - 1]) / 4); else uv.push(p.s * k / 2, ps[j] / 2);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1; idx.push(a, b, c, b, d, c); }
    if (closed) {
      const tri = THREE.ShapeUtils.triangulateShape(prof.map(([x, y]) => new THREE.Vector2(x * k, y)), []);
      const cap = (i, flip) => { const b0 = pos.length / 3; for (let j = 0; j < mm; j++) { const a = (i * cols + j) * 3; pos.push(pos[a], pos[a + 1], pos[a + 2]); uv.push(prof[j][0] * k / 2, prof[j][1] / 2); } for (const [a, b, c] of tri) idx.push(b0 + a, b0 + (flip ? c : b), b0 + (flip ? b : c)); };
      // (the caps' winding is settled with the sides': see the volume test)
      const vA = volume(pos, idx) > 0; cap(0, vA); cap(n - 1, !vA);
      if (volume(pos, idx) < 0) for (let i = 0; i < idx.length; i += 3) { const q = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = q; }
    }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g = toCreasedNormals(g, o.crease ?? 0.6);
    const mat2 = closed ? mat : Object.assign(mat.clone(), { side: THREE.DoubleSide, userData: { ...mat.userData } });
    return L.mesh(g, mat2, 0, 0, 0, R.O(Object.assign({ dirt: 0.35, dirtH: 1.1 }, o)));
  }
  function volume(p, idx) { let s = 0; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; s += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return s; }
  // a round bar between two points (px, px, height), standing in the vehicle's own space
  function rod(a, b, r, mat, o = {}) {
    const A = new THREE.Vector3(a[0] * k, a[2], a[1] * k), B = new THREE.Vector3(b[0] * k, b[2], b[1] * k), d = B.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.seg ?? 16, 1);
    const q = L.mesh(g, mat, 0, 0, 0, R.O(Object.assign({ dirt: 0 }, o))); q.position.copy(A).add(B).multiplyScalar(0.5); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return q;
  }
  // a hydraulic ram: fat barrel, chrome rod, clevis balls at both ends
  function ram(a, b, r = 0.12, cut = 0.56) {
    const c = a.map((q, i) => q + (b[i] - q) * cut);
    rod(a, c, r, M.plain('#3a4046', 0.45, 0.6)); rod(c.map((q, i) => q - (b[i] - a[i]) * 0.03), c, r * 1.22, iron); rod(c, b, r * 0.5, chrome);
    for (const p of [a, b]) L.sphere(r * 1.15, iron, p[0] * k, p[2], p[1] * k, R.O({ dirt: 0 }));
  }
  function wheel(x, y, Rp, W, o = {}) {
    tyre(x, y, Rp, W, o); const s = Math.sign(y), h = Rp * k + (o.y0 ?? 0), z = (y + s * W * 0.47) * k;
    L.hcyl(Rp * 0.56 * k, 0.05, M.plain('#4a5057', 0.5, 0.6), x * k, h, z, R.O({ axis: 'z', dirt: 0.4 })); L.hcyl(Rp * 0.24 * k, 0.1, m.steel, x * k, h, z, R.O({ axis: 'z', dirt: 0 }));
  }

  // ---------------------------------------------------------------- the cargo
  // an ammo box, w along x and d along y (px): olive steel, pressed lid, the yellow band, corner irons, latches
  function crate(cx, cy, w, d, y0, h, o = {}) {
    const g = L.group(cx * k, y0, cy * k, o.a ?? 0, G), p = { parent: g }, x0 = -w / 2, z0 = -d / 2, along = o.along ?? (d > w);
    ext(rr(x0 + 0.6, z0 + 0.6, w - 1.2, d - 1.2, 1.2), 0, h - 0.1, olive, { ...p, bevel: 0.03, dirt: 0.5, dirtH: 0.5 });
    if (o.open) {                                                                      // lid off: brass and dark tips in rows
      ext(rr(x0 + 2.4, z0 + 2.4, w - 4.8, d - 4.8, 1), h - 0.1, 0.03, M.plain('#0e0f10', 0.9), { ...p, bevel: 0.005, dirt: 0 });
      for (const [a, b, c, e] of [[x0, z0, w, 2.6], [x0, -z0 - 2.6, w, 2.6], [x0, z0, 2.6, d], [-x0 - 2.6, z0, 2.6, d]]) rect(a, b, c, e, h - 0.12, 0.13, oliveHi, { ...p, dirt: 0 });
      const nx = Math.max(2, Math.floor((w - 6) / 5.6)), nz = Math.max(2, Math.floor((d - 6) / 5.6));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = (i - (nx - 1) / 2) * (w - 6) / nx, y = (j - (nz - 1) / 2) * (d - 6) / nz;
        L.cyl(2.35 * k, 0.12, brass, x * k, h - 0.08, y * k, { ...p, seg: 14, dirt: 0 }); L.cyl(2.0 * k, 0.03, copper, x * k, h + 0.04, y * k, { ...p, seg: 14, dirt: 0 }); L.cyl(1.7 * k, 0.17, tipM, x * k, h + 0.07, y * k, { ...p, seg: 14, rTop: 0.35 * k, dirt: 0 });
      }
      return g;
    }
    ext(rr(x0, z0, w, d, 1.6), h - 0.13, 0.13, oliveHi, { ...p, bevel: 0.035, dirt: 0 });
    // the pressed lid: a sunk field either side of the band
    const B = o.band ?? 4.6, bandAt = o.bandAt ?? 0;
    if (along) { rect(x0 - 0.15, bandAt - B / 2, w + 0.3, B, h - 0.42, 0.435, band, { ...p, dirt: 0.15 }); for (const s of [-1, 1]) { const a = s < 0 ? z0 + 2.4 : bandAt + B / 2 + 1.6, e = (s < 0 ? bandAt - B / 2 - 1.6 : -z0 - 2.4) - a; if (e > 2) rect(x0 + 2.4, a, w - 4.8, e, h, 0.02, olive, { ...p, dirt: 0 }); } }
    else { rect(bandAt - B / 2, z0 - 0.15, B, d + 0.3, h - 0.42, 0.435, band, { ...p, dirt: 0.15 }); for (const s of [-1, 1]) { const a = s < 0 ? x0 + 2.4 : bandAt + B / 2 + 1.6, e = (s < 0 ? bandAt - B / 2 - 1.6 : -x0 - 2.4) - a; if (e > 2) rect(a, z0 + 2.4, e, d - 4.8, h, 0.02, olive, { ...p, dirt: 0 }); } }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      rect(sx < 0 ? x0 - 0.3 : -x0 - 2.7, sz < 0 ? z0 - 0.3 : -z0 - 2.7, 3, 3, 0, h + 0.03, iron, { ...p, dirt: 0.2 });
    }
    for (const sz of [-1, 1]) for (const q of [-0.26, 0.26]) rect(q * w - 1, sz < 0 ? z0 - 0.9 : -z0 - 0.3, 2, 1.2, h - 0.26, 0.2, m.steel, { ...p, dirt: 0 });
    return g;
  }
  // a Fuel drum standing up: rose steel with rolled hoops, a white lid inside a rolled rim, two bungs
  function fdrum(cx, cy, r, y0, h, turn = 0) {
    L.cyl(r * 0.95 * k, h, rose, cx * k, y0, cy * k, R.O({ seg: 36, dirt: 0.35, dirtH: 0.5 }));
    for (const q of [0.33, 0.66]) L.hoop(r * 0.95 * k, 0.035, rose, cx * k, y0 + h * q, cy * k, R.O());
    disc(cx, cy, r * 0.88, y0 + h, 0.02, lid, { seg: 36 });
    L.hoop(r * 0.92 * k, 0.05, rose, cx * k, y0 + h + 0.02, cy * k, R.O());
    L.hoop(r * 0.66 * k, 0.014, M.plain('#8c867a', 0.7, 0.2), cx * k, y0 + h + 0.022, cy * k, R.O());
    disc(cx + Math.cos(turn) * r * 0.52, cy + Math.sin(turn) * r * 0.52, r * 0.17, y0 + h + 0.01, 0.06, iron, { seg: 14 });
    disc(cx - Math.cos(turn) * r * 0.55, cy - Math.sin(turn) * r * 0.55, r * 0.09, y0 + h + 0.01, 0.05, iron, { seg: 12 });
  }
  let lampN = 0;
  // a sodium cargo lamp: a short post, a hooded amber tube turned to the goods, and its warm pool on them
  function lamp(x, y, yb, h, o = {}) {
    const s = -Math.sign(y);
    L.cyl(0.035, h, iron, x * k, yb, y * k, R.O({ dirt: 0, seg: 10 })); rect(x - 4.4, y - 1.7, 8.8, 3.4, yb + h, 0.13, iron, { dirt: 0 });
    rect(x - 3.6, y + (s > 0 ? 1.2 : -3.4), 7.2, 2.2, yb + h - 0.01, 0.1, sodium, { dirt: 0, cast: false });
    L.pointLight('#ff9a3a', o.i ?? 1.5, x * k, yb + h + 0.1, (y + s * 5) * k, 2.6);
    L.mark('lamp' + lampN++, x * k, yb + h + 0.1, y * k, G);
  }
  // a rubber hose through points (px, px, height)
  const hose = (pts, r = 0.045, mat = rubber) => L.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, h]) => new THREE.Vector3(x * k, h, y * k))), 40, r, 8), mat, 0, 0, 0, R.O({ dirt: 0 }));
  const strap = (x1, y1, x2, y2, h) => strip(x1, y1, x2, y2, 1.5, h, 0.022, rubber);

  // ======================================================================== A: Breakwater
  function breakwater() {
    // ---- eight wheels standing clear of the hull, a chassis between them, a guard over each pair with a team strip
    const ax = [36, 6, -30, -58];
    for (const x of ax) for (const s of [-1, 1]) wheel(x, s * 41, 14.5, 18, { blocks: 14 });
    rect(-82, -20, 150, 40, 0.42, 0.5, m.dark, { dirt: 0.3 });
    for (const x of ax) L.hcyl(0.12, 66 * k, m.pipe, x * k, 0.56, 0, R.O({ axis: 'z' }));
    for (const s of [-1, 1]) for (const [a, b] of [[-73, -15], [-9, 51]]) {
      ext(poly([[a, s * 30], [a + 5, s * 40], [b - 5, s * 40], [b, s * 30]]), 1.12, 0.1, m.top, { bevel: 0.03 });
      strip(a + 8, s * 36.6, b - 8, s * 36.6, 2.6, 1.23, 0.02, m.glow);
    }
    // ---- the wave: a concave face from the toe up to a crest that curls forward, tallest amidships, swept back to the
    // tips; sheet piling between eleven frames, a keel stem in the middle
    const so = t => 1 - 0.46 * Math.pow(Math.abs(t), 2.1), sh = t => 1 - 0.2 * t * t, bow = t => [75 - 47 * t * t, 67 * t];
    const P = mkPath(bow, 200, so, sh), S = P[P.length - 1].s;
    const face = [[36, 0.16], [36, 0.34], [29.5, 0.46], [22.5, 0.66], [16, 0.96], [10.8, 1.36], [7.2, 1.82], [5.4, 2.28], [5.6, 2.62], [7.4, 2.86]];
    // the piling: stations on the corners of a trapezoid wave, so its folds stay crisp
    const NP = 22, sp = [], amp = [];
    for (let i = 0; i < NP; i++) for (const [q, a] of [[0.06, -1.7], [0.42, -1.7], [0.58, 1.7], [0.94, 1.7]]) { sp.push(at(P, S * (i + q) / NP)); amp.push(a); }
    const pile = [P[0], ...sp, P[P.length - 1]], ampAt = new Map(pile.map((p, i) => [p.s, amp[i - 1] ?? 0]));
    sweep(pile, [...face, [2, 2.9], [-3, 2.8], [-3, 0.4], [2, 0.16]], cobalt, { mod: (s, j) => (j > 1 && j < 9 ? ampAt.get(s) : 0), crease: 0.3, dirt: 0.25, dirtH: 0.8, face: 10 });
    const thick = (e, j0 = 1, j1 = 9) => [...face.slice(j0, j1 + 1).map(([o2, h]) => [o2 + e, h + e * k * 0.6]), ...face.slice(j0, j1 + 1).reverse().map(([o2, h]) => [o2 - 1.5, h])];
    for (let i = 0; i <= 10; i++) { const s = S * (0.018 + 0.964 * i / 10), w = i === 5 ? 3.6 : 2.1; sweep([at(P, Math.max(0, s - w)), at(P, Math.min(S, s + w))], thick(i === 5 ? 5.4 : 4), i === 5 ? crestM : cobaltHi, { dirt: 0.3, dirtH: 0.7, crease: 0.3, face: 9, u: i * 0.13 }); }
    // the crest: a plated walkway in five lengths, bolted seams, hazard ends, lifting eyes; the toe blade
    sweep(P, [[9.8, 2.82], [9.4, 2.98], [6.5, 3.08], [-3.5, 3.08], [-5.8, 2.98], [-5.8, 2.7], [8.4, 2.74]], crestM, { dirt: 0.1, crease: 0.5 });
    sweep(P, [[2.4, 3.084], [0.2, 3.084]], M.plain('#5c646a', 0.6, 0.5), { closed: false, dirt: 0 });
    for (const q of [0.2, 0.36, 0.5, 0.64, 0.8]) { sweep([at(P, S * q - 1.1), at(P, S * q + 1.1)], [[10.2, 2.8], [9.8, 3.02], [6.8, 3.13], [-3.8, 3.13], [-6.2, 3.0], [-6.2, 2.7]], m.steel, { dirt: 0, crease: 0.4 }); }
    sweep(P, [[39, 0.1], [38, 0.3], [33, 0.44], [30, 0.44], [30, 0.1]], M.plain('#6d7479', 0.45, 0.8), { dirt: 0.5, dirtH: 0.4, crease: 0.5 });
    for (const s of [-1, 1]) { const a = s < 0 ? 0 : S - 15; sweep([at(P, a), at(P, a + 7.5), at(P, a + 15)], [[10, 3.0], [6.7, 3.11], [-3.7, 3.11], [-6, 3.0]], haz, { closed: false, dirt: 0 }); }
    // the back of the wave: stiffener plates, a waling, the push frame, the rams and hoses that work it
    for (let i = 1; i < 14; i++) { const p = at(P, S * i / 14); if (Math.abs(p.y) < 30) continue;
      sweep([at(P, S * i / 14 - 1), at(P, S * i / 14 + 1)], [[-2, 0.4], [-2, 2.7], [-6, 2.6], [-15 * p.so, 0.5]], m.top, { dirt: 0.4 }); }
    sweep(P, [[-3, 1.5], [-3, 1.72], [-7, 1.72], [-7, 1.5]], m.steel, { dirt: 0.1 });
    for (const s of [-1, 1]) {
      ram([10, s * 27, 1.0], [38, s * 50, 1.7], 0.13); ram([52, s * 12, 0.9], [68, s * 14, 2.1], 0.11);
      L.beam([44 * k, 0.7, s * 24 * k], [62 * k, 0.6, s * 40 * k], 0.22, 0.26, m.armor, R.O({ dirt: 0.3 }));
      hose([[20, s * 25, 1.5], [24, s * 34, 1.9], [30, s * 40, 1.7], [36, s * 46, 1.9]]); hose([[20, s * 22, 1.5], [26, s * 34, 2.05], [34, s * 41, 1.6], [38, s * 47, 1.8]], 0.035, M.plain('#5a2a1e', 0.8));
    }
    // ---- the cab, low behind the wave
    const C = V.cab({ x0: 20, xf: 60, xc: 47, hw: 31, nf: 17, y0: 0.5, yt: 1.56, roof: [26, -19, 17, 38], grime: 23 });
    V.hatch(33, 9, 6, C.yu + 0.07); V.beacon(24, -24, C.yu); V.mast(36, -11, C.yu + 0.07);
    V.stack(0.62, -1.42, 2.7);
    // ---- the bed: tub, slatted floor, side walls
    const yf = 1.14, yw = 1.6;
    ext(poly([[17, -32], [-70, -32], [-73, -29], [-73, 29], [-70, 32], [17, 32]]), 0.62, yf - 0.62, m.armor, { bevel: 0.05 });
    rect(-70, -29, 86, 58, yf, 0.02, M.plain('#24272a', 0.8, 0.3), { dirt: 0 });
    for (const s of [-1, 1]) { ext(rr(-73, s < 0 ? -33 : 29.5, 90, 3.5, 1), yf - 0.05, yw - yf, m.top, { bevel: 0.03 }); for (const x of [-70, -47.5, -24, -1, 14]) rect(x - 1.4, s * 31.2 - 2.6, 2.8, 5.2, yf, yw - yf + 0.06, m.steel, { dirt: 0 }); }
    // an amber light trough down the aisle between the two rows of boxes
    rect(-70, -2.2, 70, 4.4, yf + 0.02, 0.1, iron, { dirt: 0 }); rect(-69, -1, 68, 2, yf + 0.12, 0.04, sodium, { dirt: 0, cast: false });
    const X = [-59.5, -36, -12.5];
    crate(X[0], -16, 21.5, 24, yf + 0.02, 0.86); crate(X[0], 16, 21.5, 24, yf + 0.02, 0.62, { open: true });
    crate(X[1], -16, 21.5, 24, yf + 0.02, 0.62); crate(X[1], -16, 19, 21, yf + 0.64, 0.5, { a: 0.09 });
    crate(X[1], 16, 21.5, 24, yf + 0.02, 0.86);
    crate(X[2], -16, 21.5, 24, yf + 0.02, 0.72, { open: true }); crate(X[2], 16, 21.5, 24, yf + 0.02, 0.62); crate(X[2] + 0.5, 16, 19, 21, yf + 0.64, 0.42, { a: -0.07 });
    for (const [x, y, h] of [[X[0], -16, 0.9], [X[1], 16, 0.9]]) for (const d of [-6.5, 6.5]) strap(x + d, y - 12, x + d, y + 12, yf + h - 0.008);
    for (const y of [-19.6, 0, 19.6]) fdrum(8, y, 9.4, yf + 0.02, 0.98, y * 0.3 + 0.8);
    for (const s of [-1, 1]) rect(-2.4, s * 9.8 - 1, 20, 2, yf + 0.02, 0.7, m.steel, { dirt: 0.2 });
    for (const s of [-1, 1]) { lamp(-24.2, s * 31, yw - 0.1, 0.9); lamp(-71, s * 31, yw - 0.1, 0.7); }
    grime(-73, -33, 92, 66, yw + 0.02, 0.5, 41);
    // side lockers and an air tank slung between the wheel pairs
    for (const s of [-1, 1]) { ext(rr(-22, s < 0 ? -37 : 31, 12, 6, 1), 0.5, 0.5, m.top, { bevel: 0.03 }); rect(-17, s * 37 - 0.4, 3, 0.8, 0.72, 0.1, m.steel, { dirt: 0 }); }
    // ---- the tail: a hopper of paving mix, a spray bar, the road roller in its hazard yoke
    ext(rr(-83, -30, 11, 60, 1.5), 0.62, 0.72, m.armor, { bevel: 0.04 }); rect(-81.4, -28, 7.8, 56, 1.33, 0.02, asph, { dirt: 0 });
    for (const y of [-21, -7, 7, 21]) rect(-81.6, y - 0.8, 8.2, 1.6, 1.34, 0.03, m.steel, { dirt: 0 });
    const RR = 14.5, rx = -96, W = 92, N = 18, rp = Math.PI * 2 / N;
    const dr = L.group(rx * k, RR * k + 0.02, 0, 0, G); dr.rotation.z = -f * rp / 4;
    const dg = new THREE.CylinderGeometry(RR * k - 0.02, RR * k - 0.02, W * k, 56, 1); dg.rotateX(Math.PI / 2); L.mesh(dg, drumSt, 0, 0, 0, { parent: dr, dirt: 0 });
    for (let i = 0; i < N; i++) { const b = new THREE.BoxGeometry(0.05, 0.045, W * k * 0.98); b.translate(0, RR * k - 0.015, 0); const q = L.mesh(b, M.plain('#5b6268', 0.5, 0.6), 0, 0, 0, { parent: dr, dirt: 0 }); q.rotation.z = i * rp; }
    for (const s of [-1, 1]) {
      L.hcyl(RR * k + 0.02, 0.07, M.plain('#3a4046', 0.5, 0.6), 0, 0, s * W / 2 * k, { axis: 'z', parent: dr, dirt: 0 });
      ext(poly([[-74, s * 48.5], [-74, s * 54], [-104, s * 54], [-108, s * 51], [-104, s * 48.5]]), 0.42, 0.72, haz, { bevel: 0.03 });
      L.hcyl(5 * k, 0.12, m.steel, rx * k, RR * k, s * 54.5 * k, R.O({ axis: 'z', dirt: 0 }));
      V.brake(-76, s * 41 - 4, 4, 8, 1.3); rect(-77.5, s * 51.2 - 2, 3.4, 4, 1.14, 0.12, m.glow, { dirt: 0, cast: false });
    }
    rect(-79, -54, 7, 108, 0.62, 0.42, m.armor, { dirt: 0.2 });
    L.hcyl(1.5 * k, 92 * k, m.pipe, -82.2 * k, 1.42, 0, R.O({ axis: 'z', dirt: 0 }));
    L.mark('store', -36 * k, 2.0, 0, G); L.mark('tail', -110 * k, 0.05, 0, G); L.mark('nose', 113 * k, 1, 0, G);
    G.position.x = -2.5 * k;                                                           // (centres the build in the frame)
    return { az: 0.57, el: 0.58, d: 23.4, at: [0.05, 0.85, 0.1], ground: [[-20, 0, 180, 84], [58, 0, 56, 124]] };
  }

  // ======================================================================== B: Floodgate
  function floodgate() {
    // ---- six wheels, a slim chassis
    for (const x of [30, -28, -58]) for (const s of [-1, 1]) wheel(x, s * 41, 14.5, 17, { blocks: 14 });
    rect(-78, -20, 130, 40, 0.42, 0.5, m.dark, { dirt: 0.3 });
    for (const x of [30, -28, -58]) L.hcyl(0.12, 66 * k, m.pipe, x * k, 0.56, 0, R.O({ axis: 'z' }));
    // ---- the gate: eight leaves in a wide V, folded in and out along their hinges like a screen
    const A = [62, 0], T = [-12, 100], dir = [(T[0] - A[0]), (T[1] - A[1])], len = Math.hypot(...dir), u = dir.map(q => q / len), nn = [u[1], -u[0]];
    const joints = [[0, 0], [0.25, 3.4], [0.5, -2.4], [0.75, 3.4], [1, -1]].map(([q, e]) => [A[0] + u[0] * len * q + nn[0] * e, A[1] + u[1] * len * q + nn[1] * e]);
    const leafN = i => { const a = joints[i], b = joints[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
    const TH = i => 2.72 - i * 0.05;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const a = joints[i], b = joints[i + 1], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]), q0 = 1.4 / L2, lerp = q => [a[0] + (b[0] - a[0]) * q, s * (a[1] + (b[1] - a[1]) * q)];
      const [x1, y1] = lerp(q0), [x2, y2] = lerp(1 - q0), P = run(x1, y1, x2, y2, [nn[0], s * nn[1]]), l = P[1].s, cut = (s0, s1) => [at(P, s0), at(P, s1)], tall = TH(i), uo = i * 0.31 + (s > 0 ? 0.15 : 0);
      const f0 = [26, 0.36], f1 = [5, tall - 0.14], on = (q, e = 0) => [f0[0] + (f1[0] - f0[0]) * q + e, f0[1] + (f1[1] - f0[1]) * q + e * k * 0.4];
      // the leaf: a raked galvanised skin, three deep girders across it, a slim cobalt frame, a broad cobalt cap
      sweep(P, [[26, 0.14], f0, f1, [1, tall - 0.06], [-4, tall - 0.2], [-4, 0.3], [6, 0.14]], galv, { dirt: 0.3, dirtH: 0.7, face: 3, u: uo });
      for (const q of [0.25, 0.5, 0.75]) sweep(P, [on(q - 0.05, 0), on(q - 0.045, 3), on(q + 0.035, 3.4), on(q + 0.05, 0)], crestM, { dirt: 0.25, dirtH: 0.6 });
      sweep(P, [on(-0.05, -1), on(-0.05, 3), on(0.09, 3), on(0.1, -1)], cobalt, { dirt: 0.5, dirtH: 0.5, face: 3 });
      for (const [p, w] of [[0, 2.4], [l / 2 - 1, 2], [l - 2.4, 2.4]]) sweep(cut(p, p + w), [on(-0.02, 3.4), on(0.95, 3.4), on(0.95, -1), on(-0.02, -1)], cobaltHi, { dirt: 0.3, dirtH: 0.8, face: 2, u: uo + p * 0.01 });
      sweep(P, [on(0.93, 3.6), [6.5, tall + 0.02], [4.6, tall + 0.07], [-3.4, tall + 0.07], [-5, tall - 0.04], [-5, tall - 0.4], on(0.93, -1)], cobaltP, { dirt: 0.1 });
      sweep(cut(2.4, l - 2.4), [[1.6, tall + 0.075], [-0.4, tall + 0.075]], iron, { closed: false, dirt: 0 });
      if (i === 3) sweep(cut(l - 10, l - 0.6), [[6.6, tall + 0.03], [4.6, tall + 0.085], [-3.5, tall + 0.085], [-5.2, tall - 0.02]], haz, { closed: false, dirt: 0 });
      for (const p of [l * 0.3, l * 0.7]) sweep(cut(p - 1, p + 1), [[-3.5, 0.35], [-3.5, tall - 0.3], [-6, tall - 0.4], [-13, 0.4]], m.top, { dirt: 0.4 });
      sweep(P, [[-3, 1.35], [-3, 1.6], [-7.5, 1.6], [-7.5, 1.35]], m.steel, { dirt: 0.1 });
    }
    // rubber skirts across the folds that open outward, hinge posts at every joint, small carrying wheels behind the V
    for (const s of [-1, 1]) for (let i = 1; i < 5; i++) {
      const [x, y] = joints[i];
      if (i === 1 || i === 3) { const n0 = leafN(i - 1), n1 = leafN(i), F = []; for (let q = 0; q <= 6; q++) { const nx = n0[0] + (n1[0] - n0[0]) * q / 6, ny = n0[1] + (n1[1] - n0[1]) * q / 6, l = Math.hypot(nx, ny); F.push({ x, y: s * y, nx: nx / l, ny: s * ny / l, s: q * 2, so: q % 2 ? 0.93 : 0.99, sh: 1, t: 0 }); }
        sweep(F, [[26, 0.14], [26, 0.36], [6, TH(i) - 0.2], [3, TH(i) - 0.2], [3, 0.14]], M.plain('#24272b', 0.9, 0.1), { dirt: 0.4, crease: 0.2 }); }
      if (i === 2) { const n0 = leafN(1), n1 = leafN(2), nx = (n0[0] + n1[0]) / 2, ny = (n0[1] + n1[1]) / 2, l = Math.hypot(nx, ny), q = [nx / l, ny / l], h = TH(2), c = e => ({ x: x - q[1] * e, y: s * (y + q[0] * e), nx: q[0], ny: s * q[1], s: e + 4, so: 1, sh: 1, t: 0 });
        sweep([c(-5), c(5)], [[31, 0.12], [33, 0.4], [12.4, h - 0.12], [8, h + 0.12], [-4, h + 0.12], [-4, 0.12]], m.top, { dirt: 0.35, dirtH: 0.7, crease: 0.3 }); for (const e of [0.2, 0.5, 0.8]) for (const w of [-3, 3]) { const p2 = c(w), of = 33.2 - 20.6 * e; L.sphere(0.05, m.steel, (p2.x + p2.nx * of) * k, 0.42 + (h - 0.5) * e, (p2.y + p2.ny * of) * k, R.O({ dirt: 0 })); } }
      L.cyl(4.6 * k, 2.72, iron, x * k, 0.12, s * y * k, R.O({ seg: 20, dirt: 0.4 })); for (const h of [0.7, 1.5, 2.3]) L.hoop(4.7 * k, 0.05, m.steel, x * k, h, s * y * k, R.O());
      disc(x, s * y, 5.2, 2.8, 0.08, m.steel); disc(x, s * y, 2.4, 2.88, 0.05, iron);
      if (i % 2 === 0) { const wx = x - 13, wy = s * (y - (i === 4 ? 10 : 5)); wheel(wx, wy, 8.5, 9, { blocks: 10 }); for (const q of [-1, 1]) rect(wx - 2, wy + q * 6 - 1, 15, 2, 0.34, 0.2, m.steel, { dirt: 0.2 }); rect(wx + 9, wy - 7, 3, 14, 0.34, 0.5, m.armor, { dirt: 0.2 }); }
    }
    // the prow: a cobalt stem with a steel cutwater, a team light in its cap
    ext(poly([[93, 0], [82, -11], [64, -12], [58, 0], [64, 12], [82, 11]]), 0.12, 0.5, m.steel, { bevel: 0.06, dirt: 0.5 });
    L.cyl(12 * k, 2.6, cobalt, 70 * k, 0.16, 0, R.O({ seg: 8, dirt: 0.4, rTop: 8.5 * k, ry: Math.PI / 8 })); disc(70, 0, 9.4, 2.74, 0.1, crestM, { seg: 8 }); disc(70, 0, 5, 2.84, 0.05, iron); disc(70, 0, 2.7, 2.88, 0.04, eye(TEAM, 1.8, 0.5), { cast: false });
    // the rams that swing the leaves out, their hoses
    for (const s of [-1, 1]) {
      ram([24, s * 29, 1.1], [32, s * 42, 1.9], 0.13); ram([0, s * 32, 1.05], [10, s * 66, 1.6], 0.16, 0.6); ram([-22, s * 32, 1.0], [-10, s * 86, 1.6], 0.14, 0.62);
      hose([[6, s * 28, 1.2], [10, s * 40, 1.5], [6, s * 50, 1.2], [9, s * 62, 1.6]]); hose([[-16, s * 30, 1.1], [-10, s * 48, 1.4], [-15, s * 62, 1.1], [-8, s * 82, 1.6]], 0.035, M.plain('#5a2a1e', 0.8));
    }
    // ---- the cab, a wedge tucked into the V
    const C = V.cab({ x0: 16, xf: 54, xc: 32, hw: 30, nf: 9, y0: 0.5, yt: 1.6, roof: [21, -17, 14, 34], grime: 29 });
    V.hatch(28, 9, 5.6, C.yu + 0.07); V.beacon(20, -23, C.yu); V.mast(31, -9, C.yu + 0.07); V.stack(0.6, 1.32, 2.6);
    // ---- the flatbed: Fuel drums down the spine, ammo boxes along both sides, sodium light between
    const yf = 1.1;
    ext(poly([[14, -34], [-73, -34], [-76, -31], [-76, 31], [-73, 34], [14, 34]]), 0.66, yf - 0.66, m.armor, { bevel: 0.05 });
    rect(-74, -32, 87, 64, yf, 0.02, M.plain('#24272a', 0.8, 0.3), { dirt: 0 });
    for (const s of [-1, 1]) {
      strip(-72, s * 33.2, 11, s * 33.2, 2.6, yf + 0.01, 0.05, m.glow);
      strip(-72, s * 12.6, 12, s * 12.6, 1.6, yf + 0.03, 0.05, sodium, { cast: false });
      [-1.5, -30, -58.5].forEach((x, i) => crate(x, s * 22.6, 26, 16, yf + 0.02, i === (s < 0 ? 0 : 1) ? 0.56 : [0.72, 0.6, 0.8][i], i === (s < 0 ? 0 : 1) ? { open: true } : { along: false }));
      lamp(-15.8, s * 31.6, yf, 1.0); lamp(-44.2, s * 31.6, yf, 1.0);
    }
    [2, -19.5, -41, -62.5].forEach((x, i) => fdrum(x, 0, 10.4, yf + 0.02, 1.06, i * 1.3 + 0.5));
    for (const x of [-8.7, -30.2, -51.7]) rect(x - 1, -11, 2, 22, yf + 0.02, 0.9, m.steel, { dirt: 0.2 });
    // ---- the tail: a tilted ramp of paving slabs on rollers, a tamping bar across its foot
    const g = L.group(-77 * k, 1.24, 0, 0, G); g.rotation.z = 0.46;
    rect(-27, -31, 27, 62, -0.16, 0.12, m.armor, { parent: g });
    for (const s of [-1, 1]) rect(-27, s * 30.5 - 1.8, 28, 3.6, -0.16, 0.44, haz, { parent: g, dirt: 0.2 });
    for (let i = 0; i < 6; i++) L.hcyl(1.5 * k, 56 * k, m.steel, (-3 - i * 4.4) * k, 0.0, 0, { axis: 'z', parent: g, dirt: 0 });
    for (const x of [-13, -26.6]) for (let j = 0; j < 3; j++) ext(rr(x, -28.2 + j * 19, 12.6, 18.2, 0.8), 0.06, 0.18, (j + (x < -20 ? 1 : 0)) % 2 ? pave : concHi, { parent: g, bevel: 0.03, dirt: 0 });
    rect(-107, -36, 6, 72, 0.08, 0.34, m.steel, { dirt: 0.3 }); for (let y = -30; y <= 30; y += 12) rect(-105, y - 3, 2, 6, 0.42, 0.03, sodiumSoft, { dirt: 0, cast: false });
    for (const s of [-1, 1]) { V.brake(-80, s * 26 - 4, 4, 8, 1.3); rect(-79, s * 37 - 2.6, 3.4, 5.2, 0.7, 0.34, m.glow, { dirt: 0, cast: false }); L.beam([-76 * k, 0.8, s * 33.4 * k], [-104 * k, 0.3, s * 35 * k], 0.18, 0.2, m.armor, R.O()); }
    L.mark('store', -30 * k, 2.1, 0, G); L.mark('tail', -108 * k, 0.05, 0, G); L.mark('nose', 93 * k, 1, 0, G);
    G.position.x = 7 * k;                                                              // (centres the build in the frame)
    return { az: 0.7, el: 0.7, d: 21, at: [0.02, 0.85, 0.1], ground: [[-22, 0, 140, 84], [18, 0, 56, 160]] };
  }

  // ======================================================================== C: Caisson
  function caisson() {
    // ---- tracks inside the dock walls, seen in the slot between wall and deck
    for (const y of [-56, 56]) track(-86, 74, y, 20, 0.42, { pitch: 0.31 });
    ext(poly([[74, -45], [-74, -45], [-80, -38], [-80, 38], [-74, 45], [74, 45]]), 0.36, 0.7, m.armor, { bevel: 0.07 });
    ext(rr(-76, -42, 146, 84, 3), 1.04, 0.06, m.top, { bevel: 0.02 }); grime(-78, -43, 150, 86, 1.11, 0.9, 53);
    for (const s of [-1, 1]) strip(-72, s * 43.4, 62, s * 43.4, 2.6, 1.07, 0.05, m.glow);
    // ---- the dock: thick concrete slabs, sunk panels in their battered faces, a cobalt steel edge, dark tide-stained feet
    const HS = 2.05, HF = 2.72, wall = (h, b, t) => [[b, 0.16], [b, 0.44], [1.5, h - 0.16], [0, h], [-t, h], [-t - 1.5, h - 0.12], [-t - 1.5, 0.16]];
    const stain = M.rough('#6a6758');
    function slab(x1, y1, x2, y2, out, h, b, t) {
      const P = run(x1, y1, x2, y2, out), l = P[1].s, cut = (a, e) => [at(P, a), at(P, e)];
      const F = (q, e) => [b + (1.5 - b) * q + e, 0.44 + (h - 0.6) * q + e * k * 0.3];
      sweep(P, wall(h, b, t), conc, { dirt: 0.25, dirtH: 0.8, crease: 0.4, face: 4, u: L.rnd() });
      for (const [a, e] of [[0, 3.6], [l / 2 - 1.8, l / 2 + 1.8], [l - 3.6, l]]) sweep(cut(a, e), [F(0, 2.8), F(0.97, 2.8), F(0.97, -1), F(0, -1)], concHi, { dirt: 0.45, dirtH: 0.8 });
      for (const q of [0.07, 0.88]) sweep(P, [F(q - 0.07, 2.4), F(q + 0.07, 2.4), F(q + 0.07, -1), F(q - 0.07, -1)], concHi, { dirt: 0.4, dirtH: 0.8 });
      sweep(P, [F(-0.02, 2.7), F(0.17, 2.7), F(0.17, -1), F(-0.02, -1)], stain, { dirt: 0.4 });
      // the steel edge along the crest, anchor bolts, a recessed deck strip behind it
      sweep(cut(0.8, l - 0.8), [[4.2, h - 0.42], [2.2, h - 0.04], [0.6, h + 0.07], [-5.2, h + 0.07], [-5.2, h - 0.08], [0, h - 0.42]], cobaltP, { dirt: 0, crease: 0.4 });
      sweep(cut(3, l - 3), [[-t + 0.6, h - 0.08], [-t + 0.6, h + 0.04], [-t + 3, h + 0.04], [-t + 3, h - 0.08]], iron, { dirt: 0 });
      return P;
    }
    // a mooring bollard on the wall's top; a tyre fender hung on its face
    const bollard = (x, y, h) => { disc(x, y, 3.6, h, 0.06, iron); disc(x, y, 2, h + 0.06, 0.2, m.steel); disc(x, y, 3, h + 0.26, 0.07, iron); };
    function fender(p, h, b) { const o = b / 2 + 4.6, g = L.group((p.x + p.nx * o) * k, h * 0.5, (p.y + p.ny * o) * k, Math.atan2(p.nx, p.ny), G); g.rotation.order = 'YXZ'; g.rotation.x = -0.28;
      L.mesh(new THREE.TorusGeometry(6.6 * k, 2.8 * k, 12, 28), rubber, 0, 0, 0, { parent: g, dirt: 0.5 }); L.box(1 * k, h * 0.26, 1 * k, m.steel, 0, 6.6 * k, 0, { parent: g, dirt: 0 }); }
    for (const s of [-1, 1]) {
      for (const [a, b] of [[-66, -21], [-19, 26], [28, 73]]) { const P = slab(a, s * 81, b, s * 81, [0, s], HS, 12, 13); fender(at(P, P[1].s / 2), HS, 12); bollard((a + b) / 2, s * 73.4, HS); }
      // the corner: a cobalt steel casting turning the wall, higher to meet the front
      const arcP = [], c0 = [75, s * 71], r0 = 10; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2, nx = Math.sin(a), ny = s * Math.cos(a); arcP.push({ x: c0[0] + nx * (r0 + i / 12 * 2), y: c0[1] + ny * r0, nx, ny, s: i * 3.4, so: 1 + 0.58 * i / 12, sh: 1.02 + (HF / HS - 1) * i / 12, t: 0 }); }
      sweep(arcP, [[13.4, 0.16], [13.4, 0.44], [2.4, HS - 0.16], [0.4, HS + 0.02], [-8.8, HS + 0.02], [-9, 0.16]], cobaltHi, { dirt: 0.4, crease: 0.4, face: 4 });
      disc(78, s * 74, 4.4, HF - 0.1, 0.1, m.steel); disc(78, s * 74, 2.4, HF, 0.05, iron);
      for (const x of [-58, -34, -6, 20, 40, 64]) { ext(rr(x - 3.4, s < 0 ? -70 : 40, 6.8, 30, 1), 1.08, 0.18, m.armor, { bevel: 0.03 }); disc(x, s * 43.6, 2.2, 1.26, 0.05, m.steel); disc(x, s * 65, 2.2, 1.26, 0.05, m.steel); }
    }
    for (const [a, b] of [[-70, -24.5], [-22.5, 22.5], [24.5, 70]]) { const P = slab(87, a, 87, b, [1, 0], HF, 20, 16); if (a !== -22.5) fender(at(P, P[1].s / 2), HF, 20); bollard(78.6, (a + b) / 2, HF); }
    rect(66, -64, 8, 128, 0.4, 0.5, m.dark, { dirt: 0.2 }); for (const s of [-1, 1]) rect(-72, s * 67 - 2, 144, 4, 0.4, 0.4, m.dark, { dirt: 0.2 });
    for (const y of [-35, 0, 35]) ram([62, y, 1.2], [71, y, 1.9], 0.12);
    // ---- the bridge: a low armoured house behind the front wall
    const C = V.cab({ x0: 36, xf: 67, xc: 57, hw: 22, nf: 12, y0: 1.06, yt: 1.66, roof: [39, -14, 13, 28], grime: 31 });
    V.hatch(46, 7, 5, C.yu + 0.07); V.beacon(40, -17.5, C.yu); V.mast(48, -8, C.yu + 0.07);
    for (const s of [-1, 1]) crate(48.5, s * 32.4, 23, 16.5, 1.1, 0.62, s < 0 ? { open: true } : { along: false });
    // ---- the carousel: shells laid like the hours of a clock on a geared turntable, an amber ring under the hub
    const cx = -13, N = 14, a0 = f * Math.PI * 2 / N / 4, y0 = 1.1;
    disc(cx, 0, 43, y0, 0.1, m.dark, { seg: 64 }); L.hoop(42.5 * k, 0.07, m.steel, cx * k, y0 + 0.1, 0, R.O());
    const T = L.group(cx * k, y0 + 0.1, 0, -a0, G), p = { parent: T };
    disc(0, 0, 40, 0, 0.12, M.plain('#33383d', 0.5, 0.6), { ...p, seg: 64 });
    for (let i = 0; i < N * 4; i++) { const a = i * Math.PI * 2 / (N * 4); L.box(2.4 * k, 0.12, 2.2 * k, m.steel, Math.cos(a) * 40.2 * k, 0, Math.sin(a) * 40.2 * k, { ...p, ry: -a, dirt: 0 }); }
    disc(0, 0, 13.6, 0.12, 0.05, eye('#ff962a', 1.6, 0.62), { ...p, seg: 48, cast: false });
    for (let i = 0; i < N; i++) {
      const g = L.group(0, 0.3, 0, -i * Math.PI * 2 / N, T), q = { parent: g };
      // a shell, base to the hub: rim, brass case, shoulder, copper band, dark ogive
      const lathe = new THREE.LatheGeometry([[0, 13.6], [3.7, 13.6], [3.7, 14.6], [3.1, 15], [3.4, 15.4], [3.4, 25], [2.8, 26.6], [2.8, 27.4]].map(([r, h]) => new THREE.Vector2(r * k, h * k)), 18); lathe.rotateZ(-Math.PI / 2);
      L.mesh(lathe, brass, 0, 0, 0, { ...q, dirt: 0 });
      const nose = new THREE.LatheGeometry([[2.85, 27.4], [2.85, 30], [2.4, 33], [1.5, 35.6], [0, 37.6]].map(([r, h]) => new THREE.Vector2(r * k, h * k)), 18); nose.rotateZ(-Math.PI / 2);
      L.mesh(nose, tipM, 0, 0, 0, { ...q, dirt: 0 }); L.hcyl(3.0 * k, 1.6 * k, copper, 28.4 * k, 0, 0, { ...q, dirt: 0 });
      for (const r of [18.5, 30]) L.box(1.6 * k, 0.1, 9 * k, iron, r * k, -0.16, 0, { ...q, dirt: 0 });
      const b = Math.PI / N; L.box(22 * k, 0.12, 1.3 * k, m.top, Math.cos(b) * 27 * k, -0.18, Math.sin(b) * 27 * k, { ...q, ry: -b, dirt: 0 });
    }
    L.hoop(24 * k, 0.035, m.steel, 0, 0.43, 0, p);
    L.cyl(12 * k, 0.42, m.top, 0, 0.12, 0, { ...p, seg: 28, rTop: 10 * k, dirt: 0 }); disc(0, 0, 8.4, 0.54, 0.05, m.roof, p); L.hoop(6.4 * k, 0.05, sodiumSoft, 0, 0.6, 0, { ...p, cast: false }); disc(0, 0, 3.4, 0.58, 0.1, m.steel, p);
    // a feed arm over the rim to the bridge, sodium lamps round the ring
    ext(rr(22, -5.5, 16, 11, 2), 1.6, 0.16, m.armor, { bevel: 0.03 }); rect(23, -3.2, 13, 6.4, 1.76, 0.02, haz, { dirt: 0 });
    for (const a of [0.9, 2.24, -0.9, -2.24]) { const x = cx + Math.cos(a) * 49, y = Math.sin(a) * 40; lamp(x, y, 1.1, 0.8, { i: 1.2 }); }
    // drums and boxes at the deck's back corners
    for (const s of [-1, 1]) { fdrum(-66, s * 32, 8.8, 1.1, 0.9, s); fdrum(-66, s * 12.5, 8.8, 1.1, 0.9, s * 2 + 0.4); }
    // ---- the tail: hopper of hot mix, auger, a wide screed with a glowing edge
    ext(poly([[-76, -40], [-76, 40], [-90, 52], [-90, -52]]), 0.5, 0.62, m.armor, { bevel: 0.04 }); rect(-88, -44, 9.5, 88, 1.12, 0.02, asph, { dirt: 0 });
    L.hcyl(1.2 * k, 88 * k, m.steel, -83.4 * k, 1.16, 0, R.O({ axis: 'z', dirt: 0 }));
    for (let i = 0; i < 22; i++) { const y = -42 + i * 4; strip(-86.6, y - 1.4, -80.2, y + 1.4, 1.2, 1.14, 0.1, m.steel); }
    ext(rr(-103, -62, 12, 124, 2), 0.1, 0.62, m.top, { bevel: 0.04 }); for (let y = -52; y <= 52; y += 8) rect(-101.2, y - 2.4, 2.2, 4.8, 0.72, 0.03, sodiumSoft, { dirt: 0, cast: false });
    for (const y of [-44, -22, 0, 22, 44]) rect(-97.6, y - 6, 5, 12, 0.72, 0.09, m.armor, { dirt: 0 });
    for (const s of [-1, 1]) {
      ext(rr(-104, s < 0 ? -68 : 57, 14, 11, 1.5), 0.1, 0.72, haz, { bevel: 0.03 }); ram([-70, s * 47, 1.0], [-94, s * 47, 0.9], 0.1);
      V.brake(-92, s * 30 - 4, 4, 8, 1.16); rect(-91.5, s * 47 - 2.4, 3.4, 4.8, 1.13, 0.1, m.glow, { dirt: 0, cast: false });
    }
    L.mark('store', cx * k, 1.9, 0, G); L.mark('tail', -106 * k, 0.05, 0, G); L.mark('nose', 107 * k, 1, 0, G);
    G.position.x = -1.5 * k;
    return { az: 0.72, el: 0.74, d: 26, at: [0.24, 0.85, 0.1], ground: [[0, 0, 196, 172]] };
  }

  // low light from ahead, so a barrier's raked face is modelled as it leans away from the sun
  const sky = new THREE.DirectionalLight('#d5deef', HERO ? 0.95 : 1.5); sky.position.set(12, 4.5, HERO ? 7 : 0.5); L.getScene().add(sky);
  const view = ({ a: breakwater, b: floodgate, c: caisson })[v]();
  if (HERO) {
    const cam = new THREE.PerspectiveCamera(24, 1, 0.5, 200), { az, el, d } = view;
    cam.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(...view.at); cam.updateProjectionMatrix(); L.useCamera(cam);
    const key = new THREE.DirectionalLight('#dfe8ff', 0.6); key.position.set(5, 9, 12); L.getScene().add(key);
  }
  V.finish(part);
  if (HERO) {                                                                         // soft contact shadows under it
    const t = L.canvasTex(256, (g, n) => { g.filter = 'blur(20px)'; g.fillStyle = '#000'; g.fillRect(n * 0.2, n * 0.2, n * 0.6, n * 0.6); });
    for (const [x, y, w, d] of view.ground) {
      const geo = new THREE.PlaneGeometry(w * k / 0.6, d * k / 0.6); geo.rotateX(-Math.PI / 2);
      const q = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false })); q.position.set(x * k, 0.003, y * k); q.userData.decal = true; G.add(q);
    }
  }
}

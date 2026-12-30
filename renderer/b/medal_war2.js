// More of what only the war medals show (b/medal_war.js; tools/medals/war3.py strikes them). Faces +x; its left hand is +z.
//   ?of=skull,casque     the skull in a black and gold war helmet, a red crest across it
//   ?of=rounds           a ring of shells, points out
//   ?of=banner           a torn red banner on its pole, crossed sabers in a wreath on it
//   ?of=skulls           three skulls heaped
//   ?of=mask             a god's gold mask, cracked;  ?of=rays  the sunburst behind it;  ?of=blade  the sword through it
//   ?of=eagle            an eagle, wings up, its claws in a skull;  ?of=flags  the four colonies' flags, fallen
import * as THREE from 'three';
import { skull, half, mix, cl, U, D, E, C, chain } from './skullkit.js';
export const config = { pad: false };
export default function (L) {
  const Q = new URLSearchParams(location.search), N3 = (k, d) => (Q.get(k) || d).split(',').map(Number), list = Q.get('of').split(','), S = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, h = +(Q.get('h') || 0.13);
  let sd = 5, G = L.getRoot(); const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const met = (c, r = 0.3, m = 0.55, o = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, side: THREE.DoubleSide, ...o }), gold = met('#e0a32e'), black = met('#3b3e45', 0.34, 0.75), red = met('#b3121c', 0.8, 0), brass = met('#d9a53a', 0.24), copper = met('#c0602c', 0.26), bone = (c = '#d2cfca') => new THREE.MeshPhysicalMaterial({ color: c, roughness: 1, metalness: 0, specularIntensity: 0, vertexColors: true, side: THREE.DoubleSide });
  const put = (g, m, p = G) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const grid = (nu, nv, f) => { const P = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const tube = (pts, r, m = gold, p = G, closed = false) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), pts.length * 6, r, 12, closed), m, p);
  const taper = (pts, r0, r1, m, p = G, round = false) => { const c = new THREE.CatmullRomCurve3(pts); return put(grid(40, 14, (u, v) => { const o = c.getPoint(u), t = c.getTangent(u), n = V(0, 0, 1).cross(t).normalize(), b = t.clone().cross(n), q = v * 2 * Math.PI, r = (r0 + (r1 - r0) * Math.pow(u, 1.3)) * (round ? Math.sqrt(Math.min(1, u / 0.12 + 0.001)) : 1); return o.addScaledVector(n, r * Math.cos(q)).addScaledVector(b, r * Math.sin(q)).toArray(); }), m, p); };
  const starG = (r, d) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, q = i % 2 ? r * 0.42 : r; s[i ? 'lineTo' : 'moveTo'](q * Math.cos(a), q * Math.sin(a)); } s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d * 0.2, bevelEnabled: true, bevelThickness: d, bevelSize: r * 0.3, bevelOffset: -r * 0.3, bevelSegments: 1 }); };
  const leaf = (r) => { const s = new THREE.Shape(); s.moveTo(0, 0); for (const k of [1, -1]) for (let i = 1; i <= 24; i++) { const t = k > 0 ? i / 24 : 1 - i / 24; s.lineTo(t * r, k * r * 0.27 * Math.sin(t * Math.PI) * (1 + 0.32 * Math.cos(t * 19))); } return new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.02, bevelSegments: 2 }); };
  const head = (o = {}) => { const g = new THREE.Group(); G.add(g); const m = put(skull(THREE, { h, jaw: o.jaw || 0 }), bone(o.col), g); m.scale.setScalar(o.s || 0.2); m.rotation.y = Math.PI / 2; return g; };

  for (const of of list) {
    G = new THREE.Group(); L.getRoot().add(G);
    if (of === 'skull') { const g = head({ s: list.includes('casque') ? 0.187 : 0.2 }); if (list.includes('casque')) g.position.set(0.02, -0.08, 0); }
    if (of === 'casque') {
      const cx = -0.38, Y0 = 0.42, B = 0.60, open = (y) => B + 0.07 * S(-0.2, -0.9, y) - 0.20 * S(-0.9, -2.0, y), foot = (a) => a < 1.5 ? -2.05 + 0.95 * S(0.95, 1.5, a) : -1.1 - 0.35 * S(1.5, 2.2, a);
      const wall = (a, y, o = 0) => { const t = cl((Y0 - y) / 2.5), fl = a > 1.4 ? 0.35 * S(-0.7, -1.45, y) * S(1.4, 2, a) : 0, rx = (Math.cos(a) > 0 ? 1.95 : 1.85) - 0.1 * t + fl + o, rz = 1.6 - 0.16 * t * (a < 1.4 ? 1 : 0.4) + fl * 0.5 + o; return [cx + rx * Math.cos(a), y, rz * Math.sin(a)]; };
      const brow = (a) => Y0 - 0.22 * Math.exp(-Math.pow(a / 0.22, 2));
      const dome = (o) => (u, v) => { const a = u * 2 * Math.PI, A = Math.min(a, 2 * Math.PI - a), q = v * Math.PI / 2, k = Math.pow(Math.sin(q), 0.85), y1 = A < B ? brow(A) : Y0; return [cx + ((Math.cos(a) > 0 ? 1.95 : 1.85) + o) * k * Math.cos(a), y1 + (1.95 + o - y1) * Math.pow(Math.cos(q), 0.9), (1.6 + o) * k * Math.sin(a)]; };
      put(grid(240, 80, dome(0)), black); put(grid(120, 40, dome(-0.06)), met('#101114', 0.9, 0));
      for (const s of [1, -1]) {
        const m = (o) => (u, v) => { const y0 = Y0, a0 = u, yy = (a) => y0 + (foot(a) - y0) * v; let a = mix(B, Math.PI, a0); const y = yy(a); a = mix(open(y), Math.PI, a0); const p = wall(a, y, o); return [p[0], p[1], p[2] * s]; };
        put(grid(200, 80, m(0)), black); put(grid(100, 40, m(-0.06)), met('#101114', 0.9, 0));
        const e = []; for (let i = 0; i <= 14; i++) e.push(V(...m(0.0)(0, i / 14))); for (let i = 1; i <= 26; i++) e.push(V(...m(0.0)(i / 26, 1))); tube(e, 0.075);
        const e2 = []; for (let i = 2; i <= 12; i++) e2.push(V(...m(0.02)(0.085, i / 14))); tube(e2, 0.028);
        for (const [u, v] of [[0.16, 0.2], [0.16, 0.8]]) { const p = m(0.03)(u, v), o = put(new THREE.SphereGeometry(0.085, 20, 14), gold); o.position.set(...p); }
      }
      const b = []; for (let i = 0; i <= 24; i++) { const a = (i / 24 - 0.5) * 2 * B; b.push(V(cx + 1.97 * Math.cos(a), brow(Math.abs(a)), 1.62 * Math.sin(a))); } tube(b, 0.085);
      for (const k of [0.16]) { const c = []; for (let i = -16; i <= 16; i++) { const a = i / 16 * 1.45, p = dome(0.03)(((a / (2 * Math.PI)) + 1) % 1, 0.86); c.push(V(...p)); } tube(c, 0.045); void k; }
      put(grid(16, 60, (u, v) => { const p = dome(0.03 + 0.10 * Math.cos((u - 0.5) * Math.PI))(0, 1 - v * 0.98); return [p[0], p[1], (u - 0.5) * 0.3 * (1 - 0.3 * v)]; }), gold); // the ridge up the front
      { const o = put(starG(0.3, 0.1), gold); const p = dome(0.14)(0, 0.72); o.position.set(...p); o.rotation.set(0, Math.PI / 2, 0); o.rotateX(-0.45); }
      // the crest: a gold holder ear to ear, stiff red bristles standing out of it
      const arc = (t, r) => [-0.42, 0.25 + (1.72 + r) * Math.sin(t), (1.62 + r) * Math.cos(t)], hold = []; for (let i = 0; i <= 30; i++) hold.push(V(...arc(0.10 + i / 30 * (Math.PI - 0.2), 0.10))); for (const x of [0.16, -0.16]) tube(hold.map((p) => p.clone().add(V(x, 0, 0))), 0.075);
      const cone = new THREE.ConeGeometry(0.034, 1, 5); cone.translate(0, 0.5, 0); const reds = ['#8c0c14', '#b3121c', '#cf1f24', '#a00f18'].map((c) => met(c, 0.75, 0));
      for (let i = 0; i < 2600; i++) { const t = 0.10 + rnd() * (Math.PI - 0.2), p = V(...arc(t, 0.05)), d = V((rnd() - 0.5) * 0.30, Math.sin(t) + (rnd() - 0.5) * 0.10, Math.cos(t) + (rnd() - 0.5) * 0.10).normalize(), o = put(cone, reds[i % 4]); o.position.copy(p).add(V((rnd() - 0.5) * 0.24, 0, 0)); o.quaternion.setFromUnitVectors(V(0, 1, 0), d); o.scale.set(1, 0.86 + 0.1 * Math.sin(t * 40) + rnd() * 0.08, 1); }
    }
    if (of === 'rounds') {
      const n = 26, P = (a) => a.map(([x, y]) => new THREE.Vector2(x, y)), cas = new THREE.LatheGeometry(P([[0, 0], [0.24, 0], [0.24, 0.07], [0.19, 0.1], [0.19, 0.15], [0.245, 0.2], [0.235, 1.28], [0.16, 1.45], [0.16, 1.62]]), 30), bul = new THREE.LatheGeometry(P([[0.155, 1.6], [0.155, 1.85], [0.14, 2.05], [0.10, 2.28], [0.05, 2.44], [0.0, 2.5]]), 30);
      for (let i = 0; i < n; i++) { const g = new THREE.Group(), a = i / n * 2 * Math.PI; G.add(g); g.rotation.x = a; const q = new THREE.Group(); g.add(q); q.position.y = 2.75; put(cas, brass, q); put(bul, copper, q); }
    }
    if (of === 'banner') {
      const W = 3.3, H = 5.0, tear = (u) => 0.80 + 0.13 * Math.sin(u * 9 + 1) + 0.06 * Math.sin(u * 23) - 0.16 * Math.pow(Math.abs(((u * 5.3) % 1) - 0.5) * 2, 3), fold = (u, v) => 0.17 * Math.sin(u * 14 + v * 1.8) * (0.25 + 0.75 * v) + 0.10 * Math.sin(u * 27 - v * 3) * v + 0.25 * Math.sin(v * 3) * (u - 0.5);
      const cloth = (o) => (u, v) => [fold(u, v) + o, -v * H * tear(u), (u - 0.5) * W * (1 - 0.05 * v)];
      put(grid(260, 180, cloth(0)), met('#b0141c', 0.85, 0)); for (const e of [0.035, 0.965]) put(grid(8, 160, (u, v) => cloth(0.03)(e + (u - 0.5) * 0.05, v)), gold); put(grid(200, 8, (u, v) => cloth(0.03)(u, 0.03 + v * 0.045)), gold);
      const rod = put(new THREE.CylinderGeometry(0.11, 0.11, W + 1.0, 24), gold); rod.rotation.x = Math.PI / 2; rod.position.y = 0.08; for (const s of [1, -1]) { const o = put(new THREE.SphereGeometry(0.24, 24, 18), gold); o.position.set(0, 0.08, s * (W / 2 + 0.55)); }
      const pole = put(new THREE.CylinderGeometry(0.12, 0.12, 9, 24), met('#5a3a22', 0.6, 0.1)); pole.position.set(-0.45, -2.9, 0); const sp = put(new THREE.OctahedronGeometry(0.42), gold); sp.scale.set(0.45, 2.1, 1); sp.position.set(-0.4, 2.25, 0); const co = put(new THREE.CylinderGeometry(0.2, 0.14, 0.4, 24), gold); co.position.set(-0.45, 1.45, 0);
      const c = new THREE.Group(); G.add(c); c.position.set(0.3, -1.95, 0); c.rotation.y = Math.PI / 2; for (const s of [1, -1]) { // two sabers, points up
        const q = new THREE.Group(); c.add(q); q.rotation.z = s * 0.72; q.position.z = s > 0 ? 0 : 0.12; const bl = (v) => s * 0.10 * Math.sin(v * 1.6); put(grid(10, 60, (u, v) => { const w = 0.115 * Math.pow(Math.max(0, 1 - Math.pow(v, 7)), 0.6), e = (u - 0.5) * 2; return [e * w - bl(v), -0.55 + v * 1.65, 0.06 * (1 - Math.abs(e))]; }), gold, q); const gr = put(new THREE.CylinderGeometry(0.075, 0.075, 0.4, 14), gold, q); gr.position.y = -0.78; tube([V(-0.26, -0.55, 0.03), V(0, -0.58, 0.05), V(0.26, -0.55, 0.03)], 0.05, gold, q); tube([V(s * 0.24, -0.56, 0.03), V(s * 0.27, -0.8, 0.03), V(0, -1.0, 0.03)], 0.035, gold, q); const o = put(new THREE.SphereGeometry(0.1, 16, 12), gold, q); o.position.y = -1.0;
      }
      for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + s * (0.14 + i * 0.29), R = 1.05; for (const e of [-0.42, 0.42]) { const o = put(leaf(0.52), gold, c); o.position.set(R * Math.cos(a), R * Math.sin(a), 0); o.rotation.z = a + s * (Math.PI / 2 + e); } }
    }
    if (of === 'skulls') for (const [x, y, z, ry, rz, rx] of [[0, 0.1, 2.05, -0.42, 0.10, 0.14], [0, 0.1, -2.05, 0.42, 0.10, -0.14], [1.6, -0.35, 0, 0, 0.04, 0]]) { const g = head({ col: '#a9b0ba' }); g.position.set(x, y, z); g.rotation.set(rx, ry, -rz, 'YXZ'); }
    if (of === 'eagle') {
      const white = met('#e9e6df', 0.7, 0.05), feather = (len, w, m, p, bend = 0.12, tip = 0.5) => { const o = put(grid(14, 46, (u, v) => { const s = (u - 0.5) * 2, prof = Math.pow(Math.min(1, v / 0.16), 0.6) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (v - (1 - tip)) / tip), 2.4)), 0.55), ww = w * prof; return [0.10 * w * 2 * (1 - Math.pow(Math.abs(s), 1.6)) + 0.09 * w * Math.exp(-Math.pow(s / 0.13, 2)) + 0.02 * w * Math.sin(v * len * 26 - Math.abs(s) * 7) - bend * v * v * len, v * len, s * ww + 0.06 * len * v * v]; }), m, p); return o; };
      const lay = (x, y, z, ang, len, w, m = gold, s = 1, tilt = 0) => { const g = new THREE.Group(); G.add(g); g.position.set(x, y, z * s); g.rotation.x = s * (Math.PI / 2 - ang); g.scale.z = s; const o = feather(len, w, m, g); o.rotation.z = tilt; return o; }; // ang: 90° up, 0 out to the side
      const R = Math.PI / 180;
      for (const s of [1, -1]) {
        const arm = new THREE.QuadraticBezierCurve(new THREE.Vector2(0.7, 1.0), new THREE.Vector2(1.5, 2.9), new THREE.Vector2(3.1, 2.75));
        for (let i = 0; i < 10; i++) { const t = i / 9; lay(-0.25 - t * 0.02 * i * 0.2, 2.75 - 0.35 * t, 3.05 - 0.15 * t, (74 - 82 * t) * R, 3.9 - 0.8 * Math.pow(t, 1.4) - 0.5 * Math.pow(1 - t, 4), 0.33, gold, s); }
        for (let i = 0; i < 9; i++) { const t = i / 8, p = arm.getPoint(1 - t * 0.95); lay(-0.35, p.y - 0.1, p.x, (-12 - 52 * t) * R, 2.9 - 0.7 * t, 0.33, gold, s); }
        for (let i = 0; i < 9; i++) { const t = i / 8; lay(0.0, 2.75 - 0.3 * t, 2.95 - 0.1 * t, (76 - 80 * t) * R, 1.9 - 0.25 * t, 0.27, gold, s); }
        for (let i = 0; i < 10; i++) { const t = i / 9, p = arm.getPoint(1 - t * 0.97); lay(-0.05, p.y, p.x, (-10 - 50 * t) * R, 1.65 - 0.3 * t, 0.29, gold, s); }
        for (let r = 0; r < 3; r++) for (let i = 0; i < 13; i++) { const t = i / 12, p = arm.getPoint(1 - t * 0.98); lay(0.12 + r * 0.09, p.y + 0.10 * r, p.x + 0.12 * (1 - t), (62 - 118 * Math.pow(t, 0.7)) * R, 0.95 - r * 0.2, 0.22 - r * 0.02, gold, s); }
        const lead = []; for (let i = 0; i <= 10; i++) { const p = arm.getPoint(i / 10); lead.push(V(0.28, p.y + 0.12, p.x * s)); } tube(lead, 0.15);
      }
      for (let i = -3; i <= 3; i++) lay(-0.5 - Math.abs(i) * 0.05, -1.3, Math.abs(i) * 0.22, (-90 + Math.abs(i) * 11) * R, 3.5, 0.4, gold, i < 0 ? -1 : 1);
      const body = put(new THREE.SphereGeometry(1, 40, 30), gold); body.scale.set(1.0, 1.95, 1.22); 
      for (let r = 0; r < 11; r++) { const y = -1.75 + r * 0.33, k = Math.sqrt(Math.max(0, 1 - (y / 1.95) ** 2)); for (let i = 0; i < 9; i++) { const a = (i - 4 + (r % 2) * 0.5) * 0.36, g = new THREE.Group(); G.add(g); g.rotation.y = -a; g.position.set((1.0 * k + 0.12) * Math.cos(a), y + 0.35, (1.22 * k + 0.10) * Math.sin(a)); const o = feather(0.72, 0.24, r > 8 ? white : gold, g, 0.1, 0.7); o.rotation.z = Math.PI - 0.06 - y * 0.05; o.rotation.y = 0; } }
      // the head, in profile
      const F = (x, y, z) => { x = Math.abs(x); let d = U(E(x, y, z, [0, 0.1, 0], [1.95, 1.85, 2.6]), chain(x, y, z, [[0, -1, -0.9], [0, -3.2, -0.6], [0, -4.6, 0]], [1.7, 2.25, 2.3], 0.8), 1.4); d = U(d, C(x, y, z, [1.35, 0.72, -0.3], [1.0, 0.62, 2.5], 0.42, 0.36), 0.4); d = D(d, E(x, y, z, [2.0, 0.02, 1.25], [0.75, 0.42, 0.75]), 0.25); d = Math.min(d, E(x, y, z, [1.38, 0.02, 1.25], [0.36, 0.36, 0.36]));
        let b = chain(x, y, z, [[0, -0.15, 1.9], [0, 0.05, 3.3], [0, -0.35, 4.6], [0, -1.35, 5.35], [0, -2.3, 5.3]], [1.12, 0.98, 0.72, 0.42, 0.05], 0.35); b = U(b, chain(x, y, z, [[0, -1.05, 1.9], [0, -1.35, 4.3]], [0.8, 0.34], 0.2), 0.12); b = D(b, C(x, y, z, [1.15, -0.85, 1.7], [0.75, -0.98, 4.4], 0.12, 0.1), 0.12); b = D(b, E(x, y, z, [0.75, 0.35, 3.0], [0.3, 0.13, 0.3]), 0.08); return U(d, b, 0.22); };
      const beak = (x, y, z) => S(2.25, 2.45, z + 0.12 * Math.sin(y * 5)) * S(-2.7, -2.5, y), hg = half(THREE, F, { h: Math.min(h, 0.1), x1: 4, y0: -7.2, y1: 2.6, z0: -5, z1: 6.2, bump: (x, y, z) => (1 - beak(x, y, z)) * 0.028 * Math.sin(Math.abs(x) * 9 + y * 5.5 + 1.8 * Math.sin(z * 4 + y)) * Math.sin(z * 2.4 + y * 1.1 + 2 * Math.sin(y * 3)), paint: (x, y, z) => { const e = Math.hypot(Math.abs(x) - 1.5, y - 0.02, z - 1.3) < 0.47 && y < 0.3 ? 1 : 0, k = beak(x, y, z), m = Math.abs(y + 0.92) < 0.09 && z > 1.2 ? 0.3 : 1; return e ? [0.03, 0.03, 0.03] : [mix(0.92, 0.92, k) * m, mix(0.90, 0.52, k) * m, mix(0.86, 0.06, k) * m]; } });
      const hd = put(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide })); hd.scale.setScalar(0.36); hd.position.set(0.05, 2.75, 0); hd.rotation.y = Math.PI - 0.42;
      for (let r = 0; r < 5; r++) for (let i = 0; i < 11; i++) { const a = (i - 5 + (r % 2) * 0.5) * 0.3, g = new THREE.Group(); G.add(g); g.rotation.y = -a; const w = 1.16 - r * 0.075; g.position.set(w * 0.95 * Math.cos(a), 1.28 + r * 0.27, w * Math.sin(a)); const o = feather(0.95 - r * 0.05, 0.17, white, g, 0.02, 0.9); o.rotation.z = Math.PI - 0.02; }
      // the skull in its claws
      const g = head({ s: 0.2 }); g.position.set(0.25, -3.98, 0);
      const horn = met('#4a3a26', 0.3, 0.2), leg = met('#e0a32e', 0.45);
      for (const s of [1, -1]) { for (let i = 0; i < 7; i++) { const q = new THREE.Group(); G.add(q); q.position.set(0.45, -1.0 - i * 0.02, s * (0.3 + i * 0.09)); const o = feather(0.95, 0.2, gold, q, 0.02, 0.7); o.rotation.z = Math.PI - 0.1; }
        for (const [j, dz] of [[0, -0.16], [1, 0.42]]) { const z0 = s * 0.62, z1 = s * (0.62 + dz); taper([V(0.55, -1.62, z0), V(1.0, -1.66, mix(z0, z1, 0.6)), V(1.42, -1.92, z1), V(1.52, -2.3, z1)], 0.14, 0.09, leg); taper([V(1.51, -2.22, z1), V(1.66, -2.42, z1), V(1.68, -2.66, z1 - s * 0.02), V(1.55, -2.82, z1 - s * 0.03)], 0.09, 0.01, horn); for (let k = 0; k < 3; k++) { const o = put(new THREE.TorusGeometry(0.15 - k * 0.012, 0.035, 8, 20), leg); o.position.set(1.1 + k * 0.15, -1.71 - k * 0.09, mix(z0, z1, 0.7 + k * 0.12)); o.rotation.y = Math.PI / 2; } void j; } }
    }
    if (of === 'mask') { G.scale.setScalar(1.25); G.position.y = 0.12; // a god's gold face: hollow, stern, cracked across one eye, bearded, behind it the rays (rays) and the sword (blade)
      const F = (x, y, z) => { const X = Math.abs(x); let d = E(X, y, z, [0, 0.6, -0.6], [5.5, 7.6, 5.7]);
        d = U(d, chain(X, y, z, [[0.75, 1.75, 5.2], [2.3, 2.45, 4.95], [4.3, 3.05, 3.2]], [0.62, 0.66, 0.42], 0.4), 0.7); d = D(d, E(X, y, z, [2.35, 0.75, 5.5], [1.75, 1.15, 1.35]), 0.7);                          // the brow, drawn down; the hollows under it
        d = U(d, E(X, y, z, [3.35, -0.95, 3.3], [1.45, 1.0, 1.3]), 0.9); d = D(d, E(X, y, z, [3.5, -3.1, 4.4], [1.0, 1.7, 1.0]), 1.1);
        d = U(d, chain(X, y, z, [[0, 2.0, 5.1], [0, 0.4, 5.75], [0, -1.35, 6.55]], [0.72, 0.6, 0.72], 0.4), 0.45); d = U(d, E(X, y, z, [0.78, -1.45, 5.65], [0.5, 0.46, 0.62]), 0.3); d = D(d, E(X, y, z, [0.42, -1.92, 5.95], [0.24, 0.16, 0.4]), 0.1); // the nose
        d = U(d, chain(X, y, z, [[0, -3.0, 5.35], [0.5, -2.92, 5.3], [1.75, -3.45, 4.55]], [0.32, 0.36, 0.16], 0.2), 0.25); d = U(d, chain(X, y, z, [[0, -3.85, 5.2], [1.4, -3.75, 4.6]], [0.44, 0.18], 0.2), 0.25); d = D(d, chain(X, y, z, [[0, -3.38, 5.75], [0.8, -3.36, 5.45], [1.95, -3.72, 4.6]], [0.11, 0.1, 0.1], 0.1), 0.1); // the mouth, shut, its corners down
        d = D(d, C(X, y, z, [1.25, -1.5, 5.5], [2.45, -3.7, 4.5], 0.16, 0.1), 0.45); d = D(d, C(X, y, z, [0.42, 2.0, 5.65], [0.36, 3.2, 5.35], 0.13, 0.05), 0.3); for (const q of [4.0, 4.9]) d = D(d, chain(X, y, z, [[0, q - 0.25, 5.15 - (q - 4) * 0.45], [2.2, q, 4.65 - (q - 4) * 0.5]], [0.1, 0.05], 0.1), 0.35);
        const a = X - 2.3, b = y - 0.72 - 0.2 * a, lid = Math.pow(a / 1.42, 2) + Math.pow(b / (b > 0 ? 0.50 : 0.56), 2), e = (Math.sqrt(lid) - 1) * 0.5; d = U(d, Math.max(Math.abs(e - 0.12) - 0.13, Math.abs(z - 4.35 + 0.28 * Math.max(0, a)) - 0.35), 0.18); return D(d, Math.max(e, 0.5 - z), 0.06); };                   // the lids, and the empty eyes
      const crack = [[1.0, 8.3], [1.5, 6.6], [0.9, 5.5], [1.9, 4.3], [1.6, 3.2], [2.3, 2.0], [2.1, 0.9], [2.8, -0.4], [2.4, -1.5], [3.4, -2.6], [3.1, -3.6], [4.3, -4.6]], off = [[1.9, 4.3], [3.1, 4.9], [3.6, 6.0]], off2 = [[2.4, -1.5], [1.5, -2.2]], dist = (P, x, y, w0) => { let d = 9; for (let i = 0; i + 1 < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1], t = cl(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)); d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) - w0 * (1 - 0.6 * (i + t) / P.length)); } return d; };
      const g = half(THREE, F, { h: Math.min(h, 0.07), x1: 6, y0: -7.6, y1: 8.8, z0: -1, z1: 7.8, bump: () => 0, paint: (x, y, z) => { const a = Math.abs(x) - 2.3, b = y - 0.72 - 0.2 * a, k = Math.pow(a / 1.36, 2) + Math.pow(b / 0.5, 2) < 1 && z < 4.55 ? 0.02 : 1; return [k, k, k]; } }), P = g.attributes.position, cc = g.attributes.color;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (z < 0.5) continue; const w = Math.min(dist(crack, x, y, 0.17), dist(off, x, y, 0.09), dist(off2, x, y, 0.09)), k = cl(1 - w / 0.07); if (k > 0) { P.setZ(i, z - 0.5 * k); cc.setXYZ(i, cc.getX(i) * (1 - 0.97 * k), cc.getY(i) * (1 - 0.97 * k), cc.getZ(i) * (1 - 0.97 * k)); } }
      const gm = met('#e0a32e', 0.42, 0.5, { vertexColors: true }), o = put(g, gm); o.scale.setScalar(0.2); o.rotation.y = Math.PI / 2;
      // hair and beard: thick locks, each curling at its end
      const lock = (y, z, a, len, r, x, curl) => { const pts = []; for (let i = 0; i <= 9; i++) { const t = i / 9, w = 0.07 * len * Math.sin(t * 7 + y * 3), b = a + curl * t * t; pts.push(V(x - 0.25 * t * t - 0.42 * Math.pow(1 - t, 5), y + len * t * Math.sin(b) + w * Math.cos(b), z + len * t * Math.cos(b) - w * Math.sin(b))); } taper(pts, r, r * 0.2, gold, G, true); }, R = Math.PI / 180;
      for (const s of [1, -1]) {
        for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const t = (i + 0.5 * (r % 2)) / 6, z = s * (0.06 + 1.0 * t), y = -0.98 - 0.12 * r + 0.62 * t * t; lock(y, z, (-90 + s * (3 + 15 * t)) * R, 1.55 - 0.26 * r - 0.75 * t, 0.13, 0.74 - 0.62 * t * t + r * 0.10, s * -0.12 * (1 + t)); }
        for (const [z, y, a, l] of [[0.05, -0.47, -28, 0.62], [0.05, -0.50, -48, 0.5]]) lock(y, s * z, s > 0 ? a * R : Math.PI - a * R, l, 0.085, 1.08, s * -0.4);
        for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const t = (i + r * 0.5) / 9, a = (88 - 100 * t) * R; lock(0.12 + 1.42 * Math.sin(a), s * 1.05 * Math.cos(a), s > 0 ? a - 0.35 : Math.PI - a + 0.35, 0.62, 0.13, 0.28 - 0.25 * r - 0.15 * t, s * -0.9); }
      }
      const ban = []; for (let i = 0; i <= 20; i++) { const a = (12 + i / 20 * 156) * R; ban.push(V(0.44, 0.10 + 1.40 * Math.sin(a), 1.02 * Math.cos(a))); } tube(ban, 0.07);
    }
    if (of === 'rays') {
      for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI, l = i % 2 ? 0.8 : 1.35, w = i % 2 ? 0.13 : 0.2, q = new THREE.Group(); G.add(q); q.position.set(-0.75, 0.05, 0); q.rotation.x = a; put(grid(2, 1, (u, v) => [u === 0.5 ? 0.12 * (1 - v) : 0, 2.12 + v * l, (u - 0.5) * 2 * w * (1 - v * 0.96)]), met('#e0a32e', 0.3, 0.55, { flatShading: true }), q); }
      for (const [r, k] of [[2.12, 0.1], [1.92, 0.05]]) { const t = put(new THREE.TorusGeometry(r, k, 14, 120), gold); t.rotation.y = Math.PI / 2; t.position.set(-0.7, 0.05, 0); }
    }
    if (of === 'blade') {
      const bl = met('#aab2bf', 0.3, 0.6, { flatShading: true }), half2 = (v) => 0.30 * (v < 0.86 ? 1 - 0.12 * v : (1 - 0.12 * v) * (1 - (v - 0.86) / 0.14)); put(grid(4, 60, (u, v) => { const e = (u - 0.5) * 2; return [-0.35 + 0.13 * (1 - Math.abs(e)), 3.0 - v * 6.7, e * half2(v)]; }), bl); // the sword: its hilt over the head, its point below the beard
      const gu = []; for (let i = -8; i <= 8; i++) gu.push(V(-0.3, 2.95 - 0.16 * Math.pow(i / 8, 2) * 2, i / 8 * 0.95)); tube(gu, 0.13); for (const s of [1, -1]) { const k = put(new THREE.SphereGeometry(0.19, 20, 16), gold); k.position.set(-0.3, 2.62, s * 0.97); }
      put(grid(30, 60, (u, v) => { const a = u * 2 * Math.PI, r = 0.13 + 0.018 * Math.sin(v * 70); return [-0.3 + r * Math.cos(a), 3.0 + v * 0.95, r * Math.sin(a)]; }), met('#3a2418', 0.7, 0.1)); const pm = put(new THREE.SphereGeometry(0.24, 24, 18), gold); pm.position.set(-0.3, 4.1, 0);
    }
    if (of === 'flags') for (const [s, ang, col] of [[1, 196, '#1d55b8'], [1, 238, '#d9a516'], [-1, 196, '#b0141c'], [-1, 238, '#1f7a34']]) {
      const g = new THREE.Group(); G.add(g); g.position.set(-0.9 - (ang > 220 ? -0.3 : 0), 0.4, 0); g.scale.z = s; const q = new THREE.Group(); g.add(q); q.rotation.x = (ang - 90) * Math.PI / 180 * 1; const pole = put(new THREE.CylinderGeometry(0.08, 0.08, 6.4, 16), met('#6a4526', 0.6, 0.1), q); pole.position.y = 3.2; const t = put(new THREE.OctahedronGeometry(0.24), gold, q); t.scale.set(0.5, 1.9, 1); t.position.y = 6.6;
      put(grid(90, 60, (u, v) => { const e = 1 - 0.1 * Math.pow(Math.abs(((v * 4.2) % 1) - 0.5) * 2, 2) * S(0.6, 1, u); return [0.16 * Math.sin(u * 9 + v * 3) * u + 0.09 * Math.sin(u * 19) * u, 3.7 + v * 2.4 - 0.25 * u, (ang > 220 ? -1 : 1) * u * 2.0 * e]; }), met(col, 0.85, 0), q);
    }
  }
  const c = N3('cam', '16,0,0'), at = N3('at', '0,0,0'), cam = new THREE.PerspectiveCamera(+(Q.get('fov') || 22), 1, 0.1, 200); cam.position.set(...c); cam.lookAt(...at); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
}

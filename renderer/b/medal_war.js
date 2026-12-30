// Things only the war medals show, in metal (tools/medals/war3.py strikes them):
//   ?of=crown&crack=0..1     a king's crown, split down the front, its halves apart by crack
//   ?of=helmet               a general's steel helmet: four stars, a chin strap
//   ?of=saber                a curved saber with a knuckle guard, point up
//   ?of=cloud                a mushroom cloud, lit from inside
//   ?of=skull&jaw=0..1&h=   a human skull (b/skullkit.js); h: its mesh's step in cm, 0.09 for the medal
//   ?of=nuke                 the nuclear missile (b/nuke.js), nose down
// The camera as in b/medal_unit.js: cam=ahead,up,side  at=x,y,z  fov=
import * as THREE from 'three';
import { nukeMissile } from './nuke.js';
import { skull } from './skullkit.js';
export const config = { pad: false };
export default function (L) {
  const Q = new URLSearchParams(location.search), N3 = (k, d) => (Q.get(k) || d).split(',').map(Number), list = Q.get('of').split(','), S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let G = L.getRoot(), of; const met = (c, r = 0.28) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.55, roughness: r, side: THREE.DoubleSide }), tone = list.length > 1 || Q.get('tone'), gold = met(tone ? '#e0a32e' : '#d8d8d8'), dark = met('#6a6a6a', 0.6), gem = met(tone ? '#c01020' : '#9a9a9a', 0.08);
  const put = (g, m, p = G) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const grid = (nu, nv, f) => { const P = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const ball = (r, x, y, z, m = gold, p = G, sy = 1) => { const o = put(new THREE.SphereGeometry(r, 28, 20), m, p); o.position.set(x, y, z); o.scale.y = sy; return o; };
  const at3 = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)];
  const star = (r, d) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, q = i % 2 ? r * 0.42 : r; s[i ? 'lineTo' : 'moveTo'](q * Math.cos(a), q * Math.sin(a)); } s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d * 0.2, bevelEnabled: true, bevelThickness: d, bevelSize: r * 0.3, bevelOffset: -r * 0.3, bevelSegments: 1 }); };

  // several at once: of=skull,crown; the crown and the helmet are set on the skull's head
  for (of of list) {
  G = new THREE.Group(); L.getRoot().add(G); const worn = list.includes('skull');
  if (worn && of === 'crown') { G.scale.setScalar(0.92); G.position.set(-0.2, 0.58, 0); G.rotation.set(0.04, 0, 0.1); }
  if (worn && of === 'helmet') G.position.set(-0.36, 0.24, 0);
  if (of === 'crown') {
    const n = 8, crack = +(Q.get('crack') || 0), top = (a) => { const f = Math.abs(((a / (2 * Math.PI) * n) % 1 + 1) % 1 - 0.5) * 2; return 0.95 + 1.15 * Math.pow(f, 1.25); }, R = (y) => 1.62 + 0.17 * y + 0.05 * y * y;
    const zig = (v) => [0, 0.05, -0.03, 0.09, 0.01, 0.075, -0.05, 0.02, -0.02].reduce((q, c, i, A) => (v * 7.99 >= i && v * 7.99 < i + 1 ? c + (A[i + 1] - c) * (v * 7.99 - i) : q), 0);
    for (const s of [1, -1]) {
      const h = new THREE.Group(); G.add(h);
      // each half from the crack at the front round to the crack at the back
      const ang = (u, v) => { const a = zig(v) * s, b = Math.PI - 0.0; return s * (a + (b - a) * u); };
      const wall = (rr) => (u, v) => { const a = ang(u, v), y = v * top(a); return at3(R(y) + rr, a, y); };
      put(grid(300, 44, wall(0.07)), gold, h); put(grid(300, 44, wall(-0.07)), dark, h);
      put(grid(300, 3, (u, v) => { const a = ang(u, 1), y = top(a); return at3(R(y) + 0.07 - v * 0.14, a, y); }), gold, h);
      for (const e of [0, 1]) put(grid(3, 44, (u, v) => { const a = ang(e, v), y = v * top(a); return at3(R(y) + 0.07 - u * 0.14, a, y); }), dark, h);
      const rail = (y, r, ry) => put(grid(200, 14, (u, v) => { const a = ang(u, y / 2), q = v * 2 * Math.PI; return at3(R(y) + 0.07 + r * Math.cos(q), a, y + ry * Math.sin(q)); }), gold, h);
      rail(0.03, 0.1, 0.1); rail(0.62, 0.075, 0.07);
      for (let i = 0; i < 90; i++) { const a = s * (0.09 + i / 90 * 2.98); ball(0.035, ...at3(R(0.14) + 0.1, a, 0.17), gold, h); ball(0.03, ...at3(R(0.5) + 0.09, a, 0.5), gold, h); }
      for (let k = 0; k < n; k++) {
        const a = k * 2 * Math.PI / n, a0 = Math.atan2(Math.sin(a), Math.cos(a)) * s; if (a0 < 0.05 && !(k === 0 && s > 0)) continue; if (k === 0) continue; if (k === n / 2 && s < 0) continue;
        const y = 2.12, r = R(y); ball(0.17, ...at3(r, a, y + 0.12), gold, h);
      }
      for (let k = 0; k < n * 2; k++) { const a = (k + 0.5) * Math.PI / n, a0 = Math.atan2(Math.sin(a), Math.cos(a)) * s; if (a0 < 0) continue; const y = 0.335, p = at3(R(y) + 0.07, a, y), o = ball(0.13, ...p, gem, h, k % 2 ? 1 : 0.8); o.rotation.y = -a; const b = put(new THREE.TorusGeometry(0.15, 0.03, 10, 30), gold, h); b.position.set(...p); b.rotation.y = -a + Math.PI / 2; }
      for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n, a0 = Math.atan2(Math.sin(a), Math.cos(a)) * s; if (a0 < 0.05 || (k === n / 2 && s < 0)) continue; const y = 1.12, o = ball(0.15, ...at3(R(y) + 0.06, a, y), gem, h, 1.6); o.rotation.y = -a; }
      // the halves come apart at the front, hinged at the back, one sunk lower
      h.position.set(-R(0) * 0, 0, 0); const piv = new THREE.Group(); G.add(piv); piv.position.set(-1.6, 0, 0); h.position.set(1.6, 0, 0); piv.add(h); piv.rotation.y = -s * crack * 0.32; piv.rotation.x = s * crack * 0.2; piv.position.z = s * crack * 0.12; piv.position.y = s > 0 ? 0 : -crack * 0.14;
    }
  }
  if (of === 'helmet') { // steel: a dome, its rim flared and dipping over the ears, four stars across the front, a strap under the chin
    const steel = met(tone ? '#4c6a34' : '#8a8a8a', 0.5), rim = (a) => 0.02 + 0.30 * Math.pow(Math.max(0, Math.cos(a)), 2) - 0.10 * Math.pow(Math.sin(a), 2), Y1 = 1.62;
    const sh = (off) => (u, v) => { const a = u * 2 * Math.PI, q = v * Math.PI / 2, y1 = rim(a), k = Math.pow(Math.sin(q), 0.9), fl = 0.17 * S(0.8, 1, v) * (0.55 + 0.45 * Math.cos(a)), r = k + fl; return [(1.93 + off) * r * Math.cos(a) * (Math.cos(a) > 0 ? 0.98 : 1.0), y1 + (Y1 + off - y1) * Math.pow(Math.cos(q), 0.92), (1.55 + off) * r * Math.sin(a)]; };
    put(grid(220, 90, sh(0.05)), steel); put(grid(220, 90, sh(-0.02)), met('#15161a', 0.9));
    put(grid(220, 10, (u, v) => { const p = sh(0.015)(u, 1), q = v * 2 * Math.PI, a = u * 2 * Math.PI; return [p[0] + 0.05 * Math.cos(q) * Math.cos(a), p[1] + 0.05 * Math.sin(q), p[2] + 0.05 * Math.cos(q) * Math.sin(a)]; }), steel);
    for (const u of [-0.135, -0.045, 0.045, 0.135]) { const F = (a, b) => new THREE.Vector3(...sh(0.05)(a, b)), p = F(u, 0.63), X = F(u + 0.004, 0.63).sub(p).normalize(), Yv = F(u, 0.62).sub(p).normalize(), Z = new THREE.Vector3().crossVectors(Yv, X).normalize(); if (Z.x < 0) Z.negate(); const X2 = new THREE.Vector3().crossVectors(Yv, Z).normalize(), o = put(star(0.29, 0.08), gold); o.matrixAutoUpdate = false; o.matrix.makeBasis(X2, Yv, Z).setPosition(p); }
    for (const s of [1, -1]) { const c = new THREE.CatmullRomCurve3([[-0.1, 0.0, 1.5], [0.0, -0.75, 1.42], [0.5, -1.55, 1.12], [1.25, -2.12, 0.62], [1.62, -2.3, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z * s))); put(grid(80, 12, (u, v) => { const p = c.getPoint(u), t = c.getTangent(u), n = new THREE.Vector3(p.x * 0.4, 0, p.z).normalize(), b = new THREE.Vector3().crossVectors(t, n).normalize(), q = v * 2 * Math.PI; return p.addScaledVector(b, 0.1 * Math.cos(q)).addScaledVector(n, 0.03 * Math.sin(q)).toArray(); }), met(tone ? '#4a3524' : '#6a6a6a', 0.8)); }
  }
  if (of === 'saber') {
    const c = (y) => 0.055 * y * y * 0.42, w = (t) => 0.27 * (t < 0.86 ? 1 - 0.18 * t : (1 - 0.18 * t) * Math.pow(Math.max(0, 1 - (t - 0.86) / 0.14), 0.7));
    for (const s of [1, -1]) put(grid(8, 120, (u, v) => { const y = v * 7, x = (u - 0.5) * 2 * w(v); return [s * 0.085 * (1 - Math.pow(Math.abs(u - 0.42) / 0.58, 1.4)) * (1 - 0.6 * v), y, x + c(y) + (v > 0.86 ? (v - 0.86) * 1.2 : 0)]; }), met('#c4c8cc'));
    const grip = put(grid(60, 90, (u, v) => { const a = u * 2 * Math.PI, y = -1.35 * v, r = 0.2 + 0.035 * Math.sin(v * 90) + 0.03 * Math.sin(v * Math.PI); return [r * Math.cos(a), y, r * Math.sin(a) * 1.15]; }), dark); void grip;
    const T = (pts, r, m = gold) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 70, r, 12), m);
    T([[0, 0.02, 0.75], [0, 0, 0.3], [0, 0, -0.3], [0, -0.1, -0.75], [0, -0.7, -0.92], [0, -1.25, -0.6], [0, -1.45, -0.1]], 0.1); T([[0.12, -0.02, -0.3], [0.32, -0.45, -0.62], [0.16, -1.2, -0.5]], 0.055); ball(0.17, 0, 0.02, 0.85); ball(0.25, 0, -1.48, 0);
  }
  if (of === 'cloud') { // a mushroom cloud, lit from inside: many small billows, each rough at three scales
    let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const shapes = Array.from({ length: 7 }, () => { const g = new THREE.SphereGeometry(1, 44, 30), p = g.attributes.position, W = Array.from({ length: 15 }, (_, i) => [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1, i < 5 ? 3 : i < 10 ? 6.5 : 13, rnd() * 6, i < 5 ? 0.07 : i < 10 ? 0.045 : 0.022]); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let d = 0; for (const [a, b, c, f, ph, k] of W) d += k * (1 - 2 * Math.abs(Math.sin((a * x + b * y + c * z) * f * 0.5 + ph))); p.setXYZ(i, x * (1 + d), y * (1 + d), z * (1 + d)); } g.computeVertexNormals(); return g; });
    const mats = Array.from({ length: 11 }, (_, i) => { const h = i / 10, m = new THREE.MeshStandardMaterial({ color: new THREE.Color('#8b8078').lerp(new THREE.Color('#ff7a26'), h * 0.7), roughness: 1, metalness: 0 }); m.envMapIntensity = 0.35; m.emissive = new THREE.Color('#ff3a06').lerp(new THREE.Color('#ffd070'), h * h); m.emissiveIntensity = 1.5 * Math.pow(h, 1.6); return m; });
    const puff = (x, y, z, r, h) => { const o = put(shapes[Math.floor(rnd() * 7)], mats[Math.round(Math.min(1, Math.max(0, h)) * 10)]); o.position.set(x, y, z); o.scale.set(r, r * 0.9, r); o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); };
    for (let i = 0; i < 230; i++) { const a = rnd() * 6.283, q = rnd() * 6.283, R = 2.0, t = 1.0, rr = R + t * Math.cos(q), y = 6.6 + t * 0.78 * Math.sin(q); puff(rr * Math.cos(a), y, rr * Math.sin(a), 0.42 + rnd() * 0.34, Math.max(0, -Math.sin(q) * 0.85 - Math.cos(q) * 0.25)); }
    for (let i = 0; i < 120; i++) { const a = rnd() * 6.283, r = 2.3 * Math.sqrt(rnd()); puff(r * Math.cos(a), 7.25 + 0.95 * Math.sqrt(1 - Math.pow(r / 2.5, 2)), r * Math.sin(a), 0.42 + rnd() * 0.4, 0.05); }
    for (let i = 0; i < 230; i++) { const v = rnd(), a = rnd() * 6.283, r = 0.55 + 0.75 * Math.pow(1 - v, 3.2) + 0.75 * Math.pow(v, 7); puff(r * Math.cos(a), 0.2 + v * 6, r * Math.sin(a), 0.26 + rnd() * 0.2, 0.25 + 0.75 * v * v); }
    for (let i = 0; i < 90; i++) { const a = rnd() * 6.283, r = 1.55 + 0.22 * rnd(); puff(r * Math.cos(a), 3.7 + 0.1 * rnd(), r * Math.sin(a), 0.2 + rnd() * 0.12, 0.1); }
    for (let i = 0; i < 260; i++) { const a = rnd() * 6.283, v = rnd(), r = 1.2 + 2.6 * v; puff(r * Math.cos(a), 0.15 + 0.35 * rnd() + 0.35 * Math.sin(v * 3.1), r * Math.sin(a), 0.3 + rnd() * 0.3, 0.5 * (1 - v)); }
  }
  if (of === 'skull') { const o = put(skull(THREE, { jaw: +(Q.get('jaw') || 0), h: +(Q.get('h') || 0.13) }), new THREE.MeshPhysicalMaterial({ color: '#d2cfca', roughness: 1, metalness: 0, specularIntensity: 0, vertexColors: true, side: THREE.DoubleSide })); o.scale.setScalar(0.2); o.rotation.y = Math.PI / 2; }
  if (of === 'nuke') nukeMissile(L, G, 5, 0.64, Q.get('team') || '#c9302a');
  }
  const c = N3('cam', '9,2,0'), at = N3('at', '0,1,0'), cam = new THREE.PerspectiveCamera(+(Q.get('fov') || 26), 1, 0.1, 200), up = N3('up', '0,1,0');
  cam.up.set(...up); cam.position.set(c[0], c[1], c[2]); cam.lookAt(...at); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
}

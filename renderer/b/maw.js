// Design options for the Horde's Maw (js/render.js drawMaw): the waves' great mound with its ring of crystal spires and
// the infested ground, in one sprite, where today the code draws nest-3 ringed by nine flat purple triangles.
// Built round the Burrow at level 3 (murmur_moles c=burrow&s=3, the game's nest-3: the same heap, throat and Deep's
// star), in the buildings' 57-degree view, wider: the frame covers ~30 units (7 tiles at nest-3's 4.35 units a tile).
//   ?v=a  Crown of spires: nine great spires leaning out round the mound, each in a collar of heaved soil, veins between
//   ?v=b  Geode cage: seven colossal spires bowing in over the throat like closing fingers, cracked glowing ground
//   ?v=c  Spire field: a broad heaved crater, crystal clusters scattered through it on the tunnel ridges, no clean ring
// Job: maw::#38d4ff:maw-a:c=burrow&s=3&v=a   (the URL must carry c=burrow&s=3 for the core)
import core from './murmur_moles.js';
import { molekit } from './murmur_moleskit.js';
const P = new URLSearchParams(location.search);
const V = P.get('v') || 'a';
export const config = { pad: false, size: 1536 };

export default function (L) {
  core(L);                                  // the level-3 Burrow (its root scaled 1.06)
  const K = molekit(L), { THREE } = K, X = K.XTAL;
  L.seed(9100 + V.charCodeAt(0));
  const R = (a, b) => a + (b - a) * L.rnd();
  const CZ = -0.3, root = L.getRoot();
  L.frameCompoundOpts({ half: 12, width: 0.88, cy: 0.56 });
  const clodM = [L.M.rough('#5a4636'), L.M.rough('#4a392c'), L.M.rough('#6a5442')];
  const veinM = new THREE.MeshStandardMaterial({ color: '#3c2450', emissive: new THREE.Color('#8a3cff').multiplyScalar(K.NIGHTISH ? 0.35 + K.GLOW * 0.4 : 0.06 + K.GLOW * 0.3), roughness: 0.7 });
  veinM.userData.glow = K.dimGlow('#9a4cff', 1.2);
  const clodGeo = (s, k) => { const g = new THREE.DodecahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = 1 + 0.3 * K.nz(p.getX(i) * 2 + k, p.getY(i) * 2, p.getZ(i) * 2); p.setXYZ(i, p.getX(i) * q, p.getY(i) * q, p.getZ(i) * q); } g.scale(s, s * 0.7, s * (0.8 + 0.4 * L.rnd())); g.computeVertexNormals(); return g; };
  const clods = (x, z, r, n, s0 = 0.08, h = 0.3) => { for (let i = 0; i < n; i++) { const a = L.rnd() * 6.28, rr = Math.pow(L.rnd(), 0.7) * r, s = s0 * (0.5 + L.rnd()); L.mesh(clodGeo(s, i + x * 7), clodM[i % 3], x + Math.cos(a) * rr, h * Math.max(0, 1 - rr / r) + s * 0.2, z + Math.sin(a) * rr, { dirt: 0.1, dirtH: s, ry: L.rnd() * 6 }); } };
  const heap = (x, z, r, h) => K.seg(null, [x, -0.05, z], r, h, r, L.M.rough('#5e4a39'), { lump: 0.18, flat: 1 });
  const vein = (pts, r0) => K.tube(null, K.curve(pts, 50), (t) => r0 * (1 - 0.5 * t) + 0.012, veinM, { n: 70, radial: 7, dirt: 0 });

  // ---- the infested ground: a wide dark stain of churned, crystal-flecked earth, ragged at its edge, fading out
  function stain(R0, tone, fl = 0.5) {
    const n = 1024, tex = L.canvasTex(n, (g) => {
      const c = n / 2, img = g.createImageData(n, n), D = img.data;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const dx = (x - c) / c, dy = (y - c) / c, rr = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        const edge = 0.9 + 0.07 * K.nz(Math.cos(a) * 2.2, 0.4, Math.sin(a) * 2.2) + 0.03 * Math.sin(a * 11 + 3 * K.nz(dx * 4, 2, dy * 4));
        const al = Math.min(1, Math.max(0, (edge - rr) / 0.22)) * (0.55 + 0.25 * K.nz(dx * 9, 3, dy * 9));
        const fleck = K.nz(dx * 60, 5, dy * 60) > 0.62 ? 1 : 0, lil = K.nz(dx * 80, 9, dy * 80) > 0.72 ? 1 : 0;
        const i4 = (y * n + x) * 4;
        D[i4] = tone[0] + 30 * fleck + 90 * lil * fl; D[i4 + 1] = tone[1] + 25 * fleck + 60 * lil * fl; D[i4 + 2] = tone[2] + 30 * fleck + 120 * lil * fl; D[i4 + 3] = Math.round(Math.max(0, al) * 255);
      }
      g.putImageData(img, 0, 0);
    });
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, depthWrite: false });
    const pg = new THREE.PlaneGeometry(R0 * 2, R0 * 2); pg.rotateX(-Math.PI / 2);
    const pm = new THREE.Mesh(pg, m); pm.position.set(0, 0.004, CZ); pm.receiveShadow = true; pm.userData.decal = true; root.add(pm);
  }

  if (V === 'a') {
    stain(11.5, [48, 32, 44]);
    const N = 9;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + 0.3, r = 7.6 + 0.5 * Math.sin(k * 2.7), x = Math.cos(a) * r, z = CZ + Math.sin(a) * r * 0.95;
      heap(x, z, 1.1, 0.5); clods(x, z, 1.5, 40, 0.1, 0.5);
      const len = 4.2 + 1.4 * ((k * 37) % 5) / 5;
      K.shard(null, [x, 0.2, z], [Math.cos(a) * 0.32, 1, Math.sin(a) * 0.32], len, 0.6, X, { collarMat: clodM[1] });
      for (const d of [-0.55, 0.6]) K.shard(null, [x + Math.cos(a + d * 2) * 0.55, 0.15, z + Math.sin(a + d * 2) * 0.55], [Math.cos(a + d) * 0.7, 1, Math.sin(a + d) * 0.7], len * R(0.35, 0.5), 0.26, X, { collar: false });
      // a vein from each spire back up to the mound's rim
      const b = a + 0.25, pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6, rr = r - 0.6 - t * (r - 4.4); pts.push([Math.cos(b + 0.15 * Math.sin(t * 4 + k)) * rr, 0.03, CZ + Math.sin(b + 0.15 * Math.sin(t * 4 + k)) * rr]); }
      vein(pts, 0.07);
    }
  } else if (V === 'b') {
    stain(11, [36, 24, 38], 0.8);
    // cracks: glowing fissures radiating through the stain
    const crackM = veinM;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * 6.283 + R(-0.15, 0.15), pts = []; let rr = 4.6, aa = a;
      for (let i = 0; i <= 8; i++) { pts.push([Math.cos(aa) * rr, 0.01, CZ + Math.sin(aa) * rr]); rr += R(0.4, 0.6); aa += R(-0.12, 0.12); }
      K.tube(null, pts, (t) => 0.05 * (1 - 0.7 * t) + 0.01, crackM, { n: 40, radial: 5, flat: 0.25, dirt: 0 });
    }
    const N = 7;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + 0.45, r = 6.6, x = Math.cos(a) * r, z = CZ + Math.sin(a) * r;
      heap(x, z, 1.4, 0.7); clods(x, z, 1.9, 60, 0.12, 0.7);
      // a colossal finger of crystal: two stacked shards bending in over the throat
      const len = 5.6 + 0.8 * Math.sin(k * 1.9), d1 = [-Math.cos(a) * 0.35, 1, -Math.sin(a) * 0.35 * 0.9];
      K.shard(null, [x, 0.3, z], d1, len, 0.7, X, { collarMat: clodM[0] });
      const v = new THREE.Vector3(...d1).normalize().multiplyScalar(len * 0.62), tip = [x + v.x, 0.3 + v.y, z + v.z];
      K.shard(null, tip, [-Math.cos(a) * 1.1, 0.55, -Math.sin(a) * 1.1], len * 0.55, 0.42, X, { collar: false });
      K.cluster(null, [x + Math.cos(a) * 0.9, 0.1, z + Math.sin(a) * 0.9], [Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6], 4, 1.6, 0.26, X, 0.5, { collar: false });
    }
  } else {
    stain(12, [52, 38, 40], 0.4);
    // a broad crater: rings of heaved soil and ridges running out, with crystal breaking through along them
    const ridgeM = [L.M.rough('#7a6550'), L.M.rough('#6a5644')];
    for (let k = 0; k < 7; k++) {
      const a0 = (k / 7) * 6.283 + 0.2, pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12, rr = 4.2 + t * 6.2, aa = a0 + 0.35 * t * t * (k % 2 ? 1 : -1); pts.push([Math.cos(aa) * rr, 0, CZ + Math.sin(aa) * rr]); }
      for (let i = 0; i < pts.length - 1; i++) for (const sd of [-1, 1]) {
        const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz), s0 = R(0.2, 0.32) * (1 - i / 16), off = sd * 0.22;
        const g = clodGeo(s0, i * 2 + k * 40 + (sd > 0 ? 1 : 0)); g.scale(1.4, 0.8, 1.1);
        L.mesh(g, ridgeM[(i + k) % 2], p[0] - dz / l * off, s0 * 0.2, p[2] + dx / l * off, { dirt: 0, ry: Math.atan2(-dz, dx) });
      }
      vein(pts.map(([x, , z]) => [x, 0.03, z]).reverse(), 0.06);
      // clusters breaking through along the ridge, bigger toward the mound
      for (const t of [0.12, 0.55]) {
        const p = pts[Math.round(t * 12)], s = 1.6 - t;
        K.cluster(null, [p[0], 0.05, p[2]], [p[0] * 0.08, 1, (p[2] - CZ) * 0.08], 2 + Math.round(2 * s), (1.0 + 1.9 * s) * R(0.8, 1.15), 0.14 + 0.24 * s, X, 0.5, { collarMat: clodM[1] });
      }
    }
    for (let k = 0; k < 10; k++) { const a = R(0, 6.28), rr = R(5, 9); clods(Math.cos(a) * rr, CZ + Math.sin(a) * rr, 1.0, 18, 0.1, 0.25); }
  }
}

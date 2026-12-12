// Spoil heap concepts (design canvas only): the tip beside a tunnel entrance while the Tunneler digs. One tile, no
// pad, the buildings' camera. v = a (fine red auger cuttings) | b (spoil and broken grout off a small stacker) |
// c (coarse rotor-cut slabs and chunks). g = 1 (fresh) | 2 (grown)
import { earthMat, heap } from './gradekit.js';
export const config = { pad: false };
export default async function (L) {
  const { THREE, M, box, mesh } = L;
  const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', G = +(Q.get('g') || 2);
  L.seed(5100 + V.charCodeAt(0) * 3 + G);
  const e1 = await earthMat(L, V === 'c' ? '#8a8078' : V === 'b' ? '#7c6a60' : '#6e5a50'), e2 = await earthMat(L, V === 'c' ? '#a09488' : '#8e7666');
  const s = G === 1 ? 0.62 : 1;
  const chunk = (x, z, sz, mat) => { const g = V === 'c' ? new THREE.BoxGeometry(sz * 1.6, sz * 0.5, sz * 1.1) : new THREE.DodecahedronGeometry(sz, 0); if (V !== 'c') g.scale(1, 0.6, 1);
    const m = mesh(g, mat, x, sz * 0.25, z, { dirt: 0 }); m.rotation.set(L.rnd() * 0.6, L.rnd() * 6, L.rnd() * 0.6); };
  heap(L, e1, -0.3, 0.2, 3.6 * s, 2.4 * s, 3 + G, { sx: 1.05, sz: 0.85 });
  heap(L, e2, 1.6 * s, -1.0 * s, 2.0 * s, 1.3 * s, 7 + G, { sx: 1, sz: 0.9 });
  if (G === 2) heap(L, e1, -2.4, 1.6, 1.6, 0.8, 11, { sx: 1.1, sz: 0.8 });
  const grout = M.rough('#a9a397'), rock = M.rough('#8a7262');
  for (let i = 0; i < (V === 'c' ? 34 : 22) * s; i++) { const a = L.rnd() * 6.28, d = (2.6 + L.rnd() * 1.8) * s; chunk(Math.cos(a) * d, Math.sin(a) * d * 0.8, (V === 'c' ? 0.22 : 0.1) + L.rnd() * (V === 'c' ? 0.3 : 0.16), V === 'b' && L.rnd() < 0.4 ? grout : V === 'c' ? rock : e1); }
  if (V === 'b') {   // the stacker's end over the heap: a short belt on a tripod
    const steel = M.paint('#5a6066'), dark = M.plain('#17181a', 0.9, 0.1);
    const g = L.group(-4.6, 0, 2.6, 0.7); const len = 4.6, a = 0.42;
    const b = L.group(0, 0.9, 0, 0, g); b.rotation.z = a;
    L.box(len, 0.12, 0.9, steel, len / 2, 0, 0, { parent: b }); L.box(len, 0.05, 0.7, dark, len / 2, 0.12, 0, { parent: b, dirt: 0 });
    for (const z of [-0.45, 0.45]) L.box(len, 0.25, 0.08, M.paint('#4f565e'), len / 2, 0, z, { parent: b });
    for (const z of [-0.7, 0.7]) L.beam([len * 0.7, 0, z], [len * 0.7, 2.1, z * 0.6], 0.12, 0.12, steel, { parent: g });
    L.box(0.6, 0.6, 0.6, M.hazard, len * 0.7, 0, 0, { parent: g });
  }
  if (V === 'a') for (let i = 0; i < 8; i++) { const x = -3 + L.rnd() * 6, z = 2 + L.rnd() * 1.4; box(0.5, 0.04, 0.18, M.plain('#2b2724', 0.9), x, 0.01, z, { ry: L.rnd() * 3, dirt: 0, cast: false }); }
  if (V === 'c') for (let i = 0; i < 3; i++) { const m = box(1.2, 0.35, 0.8, rock, -2 + i * 2.1, 0, 3.2 - i * 0.3, { ry: L.rnd() * 2, dirt: 0.3 }); m.rotation.z = 0.2; }
}

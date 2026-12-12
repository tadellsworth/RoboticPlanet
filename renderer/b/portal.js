// Tunnel portal concepts (design canvas only). A building on a 1 x 2 pad (10 x 20 units), the mouth facing the camera
// (south), the road or rail running in from the near tile; an earth berm over the bore behind the headwall.
//   v = a (round bore, concrete road) | b (segment-lined horseshoe, rail) | c (wide box cut, two-lane asphalt)
//   state = open | sealed (caved in: the mouth choked with rubble, the headwall broken, the lights dead)
//   dir = s | n | e | w   the way the mouth faces (s: towards the camera)
import { earthMat, heap } from './gradekit.js';
export const config = { pad: false };
const Q = new URLSearchParams(location.search);
const V = Q.get('v') || 'a', SEALED = Q.get('state') === 'sealed', DIR = Q.get('dir') || 's';
const ROT = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
export default async function (L) {
  const { THREE, M, box, cyl, mesh, TEAM } = L;
  L.seed(7300 + V.charCodeAt(0));
  L.frameCompoundOpts({ half: 10.12, width: 0.85, cy: 0.6 });
  const root = L.getRoot(), before = new Set(root.children);
  L.longPad(10, 20);
  const night = L.TOD === 'night' || L.TOD === 'evening';
  const conc = M.rough('#9a9285'), concD = M.rough('#7d766b'), concIn = M.rough('#5e5850');
  const steel = M.paint('#5a6066'), steelD = M.paint('#3f4449', { rivets: false }), hole = M.plain('#060507', 1, 0);
  const asphalt = M.rough('#33363d'), road = M.rough('#b9bec5'), kerb = M.rough('#5d636b');
  const earth = await earthMat(L, '#a5826c');
  const team = SEALED ? M.plain('#2a3036', 0.6, 0.3) : M.emit(TEAM, 1.6);
  const sodium = SEALED ? M.plain('#3a3530', 0.7) : M.emit(V === 'c' ? '#e4eeff' : '#ff9234', 2.6);
  const amber = SEALED ? M.plain('#3a3530', 0.7) : M.emit('#ffa632', 2.2);
  const nc = { dirt: 0, cast: false };
  const ZH = -1.6;                       // the headwall's face
  const lampAt = (x, y, z, mat, hex) => { box(0.32, 0.22, 0.3, mat, x, y, z, nc); if (night && !SEALED) L.pointLight(hex, 5, x, y + 0.2, z + 0.6, 6); };

  // ---- the way in: road or rail down the near tile, and on into the bore
  const W0 = V === 'c' ? 7.2 : V === 'b' ? 3.6 : 4.6;
  if (V === 'b') {
    box(4.2, 0.14, 11.6 + 6, M.rough('#6f6457'), 0, 0, 10 - (17.6) / 2, { dirt: 0.2 });
    for (let z = 9.6; z > -7.8; z -= 0.72) box(3.2, 0.1, 0.34, M.wood, 0, 0.12, z, { dirt: 0.4 });
    for (const x of [-0.95, 0.95]) box(0.14, 0.16, 17.6, M.chrome, x, 0.22, 10 - 8.8, { dirt: 0 });
  } else if (V === 'c') {
    box(W0, 0.08, 17.6, asphalt, 0, 0, 10 - 8.8, { dirt: 0.1 });
    for (const x of [-W0 / 2 - 0.2, W0 / 2 + 0.2]) box(0.4, 0.16, 11.6, kerb, x, 0, 10 - 5.8, { dirt: 0.3 });
    for (let z = 9.4; z > -7.6; z -= 1.6) box(0.14, 0.02, 0.8, M.plain('#d9d4c4', 0.8), 0, 0.08, z, nc);
    for (const x of [-W0 / 2 + 0.3, W0 / 2 - 0.3]) box(0.1, 0.02, 17.4, M.plain('#d9d4c4', 0.8), x, 0.08, 10 - 8.8, nc);
  } else {
    box(W0, 0.08, 17.6, road, 0, 0, 10 - 8.8, { dirt: 0.2 });
    for (const x of [-W0 / 2 - 0.2, W0 / 2 + 0.2]) box(0.4, 0.16, 11.6, kerb, x, 0, 10 - 5.8, { dirt: 0.3 });
    for (let z = 9.4; z > -7.6; z -= 1.4) box(0.12, 0.02, 0.6, M.plain('#e8b13a', 0.8), 0, 0.08, z, nc);
  }

  // ---- the headwall with its opening (a shape with a hole, extruded 0.9 deep), wing walls, the berm behind
  const HW = 9.6, HH = V === 'c' ? 4.4 : 5.6;
  const s = new THREE.Shape(); s.moveTo(-HW / 2, 0); s.lineTo(HW / 2, 0); s.lineTo(HW / 2, HH); s.lineTo(-HW / 2, HH); s.closePath();
  const hp = new THREE.Path();
  let open;                                     // the opening as a list of [x, y], for the bore
  if (V === 'a') { const r = 2.7, cy = 2.1; open = []; const a0 = Math.asin(-cy / r); for (let i = 0; i <= 48; i++) { const a = a0 + (Math.PI - 2 * a0) * (1 - i / 48); open.push([r * Math.cos(a), cy + r * Math.sin(a)]); } }
  else if (V === 'b') { const r = 2.35, cy = 2.3; open = [[2.35, 0]]; for (let i = 0; i <= 40; i++) { const a = Math.PI * i / 40; open.push([r * Math.cos(a), cy + r * Math.sin(a)]); } open.push([-2.35, 0]); }
  else open = [[3.7, 0], [3.7, 3.0], [-3.7, 3.0], [-3.7, 0]];
  open.forEach(([x, y], i) => i ? hp.lineTo(x, y) : hp.moveTo(x, y)); hp.closePath(); s.holes.push(hp);
  const hg = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 24 });
  const uv = hg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
  mesh(hg, conc, 0, 0, ZH - 0.9, { dirt: 0.5, dirtH: 1.5 });
  // the bore: the opening swept back 8 units, seen from inside (dark lining), lights along the crown
  {
    const bs = new THREE.Shape(); open.forEach(([x, y], i) => i ? bs.lineTo(x, y) : bs.moveTo(x, y)); bs.closePath();
    const bg = new THREE.ExtrudeGeometry(bs, { depth: 8, bevelEnabled: false, curveSegments: 24 });
    const m = concIn.clone(); m.side = THREE.BackSide; mesh(bg, m, 0, 0, ZH - 8.9, { dirt: 0.2 });
    box(V === 'c' ? 7.6 : 5.6, V === 'c' ? 3.1 : 4.9, 0.2, hole, 0, 0, ZH - 8.9, nc);
    box(V === 'c' ? 7.3 : V === 'b' ? 4.5 : 5.0, 0.1, 8.0, M.plain('#2b2724', 0.9), 0, 0.02, ZH - 4.9, nc);
    const crown = V === 'c' ? 2.9 : V === 'b' ? 4.55 : 4.7;
    for (let z = ZH - 1.4; z > ZH - 8.4; z -= 1.5) { box(0.5, 0.06, 0.18, sodium, V === 'c' ? -1.8 : 0, crown - 0.1, z, nc); if (V === 'c') box(0.5, 0.06, 0.18, sodium, 1.8, crown - 0.1, z, nc); }
    if (V === 'b') for (let z = ZH - 0.4; z > ZH - 3; z -= 0.6) { const g = new THREE.TorusGeometry(2.3, 0.09, 6, 40, Math.PI); mesh(g, concD, 0, 2.3, z, { dirt: 0.3 }); }
  }
  // portal trim per concept
  if (V === 'a') {
    const g = new THREE.TorusGeometry(2.78, 0.2, 10, 56, Math.PI + 2 * Math.asin(2.1 / 2.78)); g.rotateZ(-Math.asin(2.1 / 2.78));
    mesh(g, steel, 0, 2.1, ZH + 0.05, { dirt: 0.4 });
    box(HW - 0.6, 0.12, 0.14, team, 0, HH - 0.5, ZH + 0.02, nc);
    for (const x of [-3.5, 3.5]) lampAt(x, 3.9, ZH + 0.16, sodium, '#ff9234');
  } else if (V === 'b') {
    for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry(2.45 + i * 0.22, 0.12, 8, 48, Math.PI); mesh(g, concD, 0, 2.3, ZH + 0.18 - i * 0.12, { dirt: 0.4 }); }
    for (const x of [-4.1, 4.1]) box(0.5, 5.8, 0.5, steelD, x, 0, ZH + 0.5);
    box(9.0, 0.6, 0.6, steelD, 0, 5.6, ZH + 0.5); box(8.4, 0.14, 0.14, team, 0, 5.95, ZH + 0.82, nc);
    box(8.6, 0.32, 0.5, M.hazard, 0, 5.3, ZH + 0.52, { dirt: 0.2 });
    for (const x of [-2.9, 2.9]) lampAt(x, 4.9, ZH + 0.85, sodium, '#ff9234');
    box(0.3, 2.2, 0.3, steelD, 2.7, 0, 5.2); box(0.46, 0.7, 0.3, M.plain('#1a1c1f', 0.6), 2.7, 2.2, 5.2); box(0.2, 0.2, 0.06, amber, 2.7, 2.62, 5.37, nc);
  } else {
    box(8.2, 0.7, 0.3, M.hazard, 0, 3.05, ZH + 0.15, { dirt: 0.2 });
    box(HW - 0.6, 0.12, 0.14, team, 0, HH - 0.4, ZH + 0.02, nc);
    box(0.5, 3.0, 0.3, conc, 0, 0, ZH + 0.12, { dirt: 0.4 });
    for (const x of [-4.3, 4.3]) lampAt(x, 3.6, ZH + 0.16, sodium, '#e4eeff');
  }
  // wing walls, coping, the berm over the bore
  for (const sx of [-1, 1]) { const w = box(0.5, 1.6, 3.4, conc, sx * (HW / 2 - 0.25), 0, ZH + 1.6, { dirt: 0.6 }); }
  box(HW + 0.2, 0.25, 1.1, concD, 0, HH, ZH - 0.45, { dirt: 0.3 });
  {
    const bs = new THREE.Shape(), BW = HW + 0.3, BH = HH + 0.5; bs.moveTo(-BW / 2, 0); bs.lineTo(BW / 2, 0); bs.lineTo(BW / 2, BH); bs.lineTo(-BW / 2, BH); bs.closePath();
    const bh = new THREE.Path(); open.forEach(([x, y], i) => i ? bh.lineTo(x, y) : bh.moveTo(x, y)); bh.closePath(); bs.holes.push(bh);
    const g = new THREE.ExtrudeGeometry(bs, { depth: 8.0, bevelEnabled: false, curveSegments: 24, steps: 8 }); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.abs(x) > BW / 2 - 0.05) p.setX(i, x * (1 - 0.3 * y / BH) + Math.sin(z * 1.3 + y) * 0.12);
      if (y > BH - 0.05) { p.setY(i, y + Math.sin(x * 2 + z * 3) * 0.12 - 0.25 * Math.pow(Math.abs(x) / (BW / 2), 2)); p.setX(i, p.getX(i) * 0.7); } }
    g.computeVertexNormals(); const uv2 = g.attributes.uv; for (let i = 0; i < uv2.count; i++) uv2.setXY(i, uv2.getX(i) / 3, uv2.getY(i) / 3);
    mesh(g, earth, 0, 0, ZH - 0.9 - 8.0, { dirt: 0 });
    box(BW - 0.2, BH * 0.85, 0.3, earth, 0, 0, ZH - 0.9 - 8.0 - 0.3, { dirt: 0 });
    for (let i = 0; i < 14; i++) { const c = new THREE.DodecahedronGeometry(0.15 + L.rnd() * 0.3, 0); mesh(c, earth, (L.rnd() - 0.5) * 5, BH - 0.1, ZH - 1.5 - L.rnd() * 7, { dirt: 0 }); }
  }
  // guard rail posts and a sign-less marker post each side of the approach
  for (const sx of [-1, 1]) for (let z = 1; z < 9.5; z += 1.6) box(0.14, 0.7, 0.14, steel, sx * (V === 'c' ? 4.4 : 3.2), 0, z);
  for (const sx of [-1, 1]) box(0.1, 0.1, 8.4, M.hazard, sx * (V === 'c' ? 4.4 : 3.2), 0.6, 5.2, { dirt: 0.2 });

  if (SEALED) {
    // caved in: rubble choking the mouth and spilling onto the approach, the coping broken, slabs thrown down
    const rub = M.rough('#8c8478');
    heap(L, earth, 0, ZH + 0.4, 3.6, 3.4, 5, { sz: 0.75 });
    for (let i = 0; i < 46; i++) { const sz = 0.2 + L.rnd() * 0.55; const g = new THREE.BoxGeometry(sz * (1 + L.rnd()), sz * 0.6, sz * (1 + L.rnd()));
      const a = L.rnd() * Math.PI, d = Math.sqrt(L.rnd()) * 4.2; const m = mesh(g, L.rnd() < 0.6 ? rub : concD, Math.cos(a) * d * 1.1, L.rnd() * 1.6 * Math.max(0, 1 - d / 4.2) + 0.1, ZH + 0.6 + Math.sin(a) * d * 0.9, { dirt: 0.4 });
      m.rotation.set(L.rnd() * 3, L.rnd() * 3, L.rnd() * 3); }
    for (const [x, z, ry] of [[-2.2, 3.2, 0.5], [2.6, 5.4, -0.8], [0.6, 7.2, 1.2]]) { const m = box(1.4, 0.3, 0.9, concD, x, 0.05, z, { dirt: 0.5, ry }); m.rotation.z = 0.15; }
    const sc = L.canvasTex(256, (g, n) => { const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, 'rgba(20,16,12,0.75)'); gr.addColorStop(1, 'rgba(20,16,12,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); });
    const sg = new THREE.PlaneGeometry(9, 9); sg.rotateX(-Math.PI / 2); const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: sc, transparent: true, depthWrite: false, roughness: 1 })); sm.position.set(0, 0.1, ZH + 3.5); sm.userData.decal = true; root.add(sm);
    box(3.2, 0.5, 0.2, M.hazard, 0, 0.1, 7.8, { dirt: 0.3 });
  }
  // turn everything we built to face DIR
  const G = new THREE.Group(); G.rotation.y = ROT[DIR] || 0; root.add(G);
  for (const o of [...root.children]) if (!before.has(o) && o !== G) G.add(o);
}

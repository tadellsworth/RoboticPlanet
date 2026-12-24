// What's left of a Dry Suit on the sea floor (rob_dry.js ?r=<kind>&wreck=1..): the robot's own model, built as usual, then broken here. Each
// mesh is cut small and baked, every triangle given to a piece by where it lies, the pieces crushed (more where they tore) and laid down where the
// water left them; its lamps and lights are dead, its steel dulled by silt. No ground and no shadow (the game lays that): a robot's frame, straight down.
//   ?wreck=n   which way it broke (HOW)
const HOW = [
  // broken in two behind the cab, the back half swung round; its left skirt torn off and thrown aside
  { seed: 11, cut: (x, y, z) => y > 0.0 && z < -1.75 && x > -2.6 && x < 2.2 ? 2 : x + 0.35 * Math.sin(z * 3) < -0.35 ? 1 : 0, at: [{ ry: 0.1, rx: 0.2, move: [0.35, 0, 0.1] }, { ry: -0.5, rx: -0.16, rz: 0.08, move: [-0.55, 0, 0.35] }, { ry: 0.34, rx: -0.9, move: [0.2, 0, -0.75] }] },
  // rolled onto its side, its nose driven in and bent round, its back torn open
  { seed: 29, cut: (x, y, z) => x + 0.3 * Math.sin(z * 4) > 1.15 ? 1 : z > 1.8 && x < 0.6 ? 2 : 0, at: [{ ry: -0.24, rx: -0.42, move: [-0.2, 0, -0.1] }, { ry: 0.55, rx: -0.2, rz: -0.24, move: [0.45, 0, 0.35] }, { ry: -0.5, rx: 0.8, move: [-0.35, 0, 0.8] }] },
  // in bits: four pieces and a bottle, strewn
  { seed: 47, cut: (x, y, z) => (x > 0.5 ? 0 : 1) + (z > 0.2 + 0.4 * Math.sin(x * 2) ? 2 : 0), at: [{ ry: 0.5, rx: 0.4, move: [0.6, 0, -0.8] }, { ry: -0.7, rx: -0.3, move: [-0.9, 0, -0.35] }, { ry: -0.2, rx: 0.5, move: [0.85, 0, 0.95] }, { ry: 0.95, rx: 0.3, move: [-0.55, 0, 0.8] }], s: 0.76 },
];
export function wreck(K, n) {
  const { L, THREE, G, TEAM } = K, H = HOW[(n - 1) % HOW.length], root = L.getRoot(), V = THREE.Vector3; root.updateMatrixWorld(true);
  const h3 = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + H.seed) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const no = (x, y, z) => { const i = [x, y, z].map(Math.floor), f = [x - i[0], y - i[1], z - i[2]].map(t => t * t * (3 - 2 * t)); let v = 0; for (let k = 0; k < 8; k++) { const o = [k & 1, k >> 1 & 1, k >> 2]; v += h3(i[0] + o[0], i[1] + o[1], i[2] + o[2]) * o.reduce((p, b, m) => p * (b ? f[m] : 1 - f[m]), 1); } return v; };
  // dead: no light in it, its colours sunk towards the silt's
  const silt = new THREE.Color('#45565a'), dead = new Map(), die = m => {
    if (dead.has(m)) return dead.get(m); const d = m.clone(), e = m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0; let o = d;
    if (e) { const c = new THREE.Color(m.emissive), t = new THREE.Color(TEAM), own = Math.abs(c.r - t.r) + Math.abs(c.g - t.g) + Math.abs(c.b - t.b) < 0.3; o = new THREE.MeshStandardMaterial({ color: own ? t.multiplyScalar(0.3) : new THREE.Color('#12191b'), roughness: 0.5, metalness: 0.1 }); }
    else if (o.color) o.color.lerp(silt, 0.4).multiplyScalar(0.84); o.userData = { ...o.userData, glow: undefined, e: 0.12 }; if (o.roughness !== undefined) o.roughness = Math.max(o.roughness, 0.62); o.side = THREE.DoubleSide; o.vertexColors = false; dead.set(m, o); return o; };
  const bins = new Map(), cx = G ? G.position.x : 0, a = new V(), b = new V(), c = new V();
  const put = (m, p, tri) => { const k = p + m.uuid; let B = bins.get(k); if (!B) bins.set(k, B = { m, p, pos: [], uv: [] }); for (const [v, u] of tri) { B.pos.push(v.x, v.y, v.z); B.uv.push(u[0], u[1]); } };
  const mid = (p, r) => [new V().addVectors(p[0], r[0]).multiplyScalar(0.5), [(p[1][0] + r[1][0]) / 2, (p[1][1] + r[1][1]) / 2]];
  const split = (m, t, d) => { const l = [0, 1, 2].map(i => t[i][0].distanceToSquared(t[(i + 1) % 3][0])), i = l.indexOf(Math.max(...l)); if (d > 0 && l[i] > 0.09) { const A = t[i], B = t[(i + 1) % 3], C = t[(i + 2) % 3], M = mid(A, B); split(m, [A, M, C], d - 1); split(m, [M, B, C], d - 1); return; } const g = new V().add(t[0][0]).add(t[1][0]).add(t[2][0]).multiplyScalar(1 / 3); put(m, H.cut(g.x - cx, g.y, g.z), t); };
  const all = []; root.traverse(o => { if (o.isMesh) all.push(o); });
  for (const o of all) {
    if (o.renderOrder === 6) { o.visible = false; continue; } // (its glass is gone)
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = g.attributes.position, U = g.attributes.uv, m = die(Array.isArray(o.material) ? o.material[0] : o.material);
    for (let i = 0; i < P.count; i += 3) split(m, [a, b, c].map((_, j) => [new V().fromBufferAttribute(P, i + j).applyMatrix4(o.matrixWorld), U ? [U.getX(i + j), U.getY(i + j)] : [0, 0]]), 9);
    o.visible = false;
  }
  const pieces = H.at.map((w, i) => { const g = new THREE.Group(); root.add(g); g.userData.lo = 9; g.rotation.set(w.rx || 0, w.ry || 0, w.rz || 0); g.scale.setScalar(H.s || 0.78); return g; }), C = pieces.map(() => [new V(), 0]);
  for (const B of bins.values()) for (let i = 0; i < B.pos.length; i += 3) { C[B.p][0].x += B.pos[i]; C[B.p][0].z += B.pos[i + 2]; C[B.p][1]++; }
  for (const B of bins.values()) {
    const [s, k] = C[B.p], ox = s.x / k, oz = s.z / k, P = B.pos;
    for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], d = 0.13 + 0.1 * no(x, z, 3); // (dented: gently all over, sharply on top)
      P[i] = x - ox + d * no(x * 1.3, y * 2, z * 1.3); P[i + 2] = z - oz + d * no(x * 1.3 + 9, y * 2, z * 1.3); P[i + 1] = y * (0.92 + 0.1 * no(x, z, 7)) - 0.34 * Math.max(0, no(x * 0.9 + 4, 1, z * 0.9)) * Math.min(1, y) + d * 0.6 * no(x * 2, y, z * 2 + 5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2)); g.computeVertexNormals();
    const o = new THREE.Mesh(g, B.m); o.castShadow = o.receiveShadow = true; pieces[B.p].add(o);
  }
  pieces.forEach((g, i) => { const [s, k] = C[i], w = H.at[i].move; g.position.set(s.x / k + w[0] * 0.65, 0, s.z / k + w[2] * 0.65); g.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(g); g.position.y = -bx.min.y - 0.28; });
  { // all of it inside the frame, whatever broke off
    const bx = new THREE.Box3(); for (const g of pieces) bx.expandByObject(g); const mx = (bx.min.x + bx.max.x) / 2, mz = (bx.min.z + bx.max.z) / 2, f = Math.min(1, 9.2 / Math.max(bx.max.x - bx.min.x, bx.max.z - bx.min.z));
    for (const g of pieces) { g.position.set(cx + (g.position.x - mx) * f, g.position.y * f, (g.position.z - mz) * f); g.scale.multiplyScalar(f); }
  }
}

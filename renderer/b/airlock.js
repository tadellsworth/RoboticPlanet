// The Airlock: the small building in the middle of a Pressure Dome, the one that holds its glass up (js/ocean-ui.js,
// drawAirlock). In the dome's own style (pdome.js, look A): a low concrete ring with eight stubby buttresses and lit strips
// between them, in it a round, heavy hatch over the shaft down to the ground water, dogged shut under a handwheel; behind it
// the pump house and its two air bottles, the pipes that run from them to the shaft, and a lamp on a post.
//   ?state=whole   the lamp steady green, warm light        ?state=crack  the lamp amber
//   ?state=flood   render with tod=night: every lamp out, silt on it, only a cold trace of light
// The buildings' camera and frame (lib.js), with no pad: it stands on the dome's floor. Marks: lamp, hatch.
export const config = { pad: false };
export default function (L) {
  const { box, cyl, hcyl, beam, pipe, hoop, sphere, mesh, ao, M, THREE, TEAM, pointLight } = L, { cos, sin, PI } = Math;
  const ST = new URLSearchParams(location.search).get('state') || 'whole', FLOOD = ST === 'flood';
  const conc = M.rough('#b3aca0'), concD = M.rough('#8a8479'), steel = M.paint('#8d979d', { metal: 0.35, rough: 0.48, rivets: false }), steelD = M.paint('#555d64', { metal: 0.4, rough: 0.5, rivets: false });
  const plate = M.paint('#717a80', { metal: 0.35, rough: 0.55 }), lid = M.paint('#3f4d57', { metal: 0.35, rough: 0.4, rivets: false }), rib = M.paint('#a3adb2', { metal: 0.3, rough: 0.42, rivets: false }), deck = M.paint('#454d53', { metal: 0.3, rough: 0.6 }), white = M.paint('#b9c1c2', { rivets: false, rough: 0.5, metal: 0.15 }), yellow = M.paint('#c49a2c', { rivets: false }), brass = M.plain('#b07a40', 0.42, 0.75), dark = M.dark;
  const em = (hex, k) => { const m = new THREE.MeshStandardMaterial({ color: '#000000', emissive: hex, emissiveIntensity: k, roughness: 0.6 }); m.envMapIntensity = 0; m.userData.glow = hex; return m; };
  const lit = (hex, k, off) => (FLOOD ? M.plain(off || '#20323a', 0.35, 0.2) : em(hex, k)), strip = lit(TEAM, 0.95), warm = lit(ST === 'crack' ? '#ffa928' : '#ffd9a0', 1.6, '#2c2a26'), nc = { cast: false, dirt: 0 };
  const LAMP = { whole: '#7dff9a', crack: '#ffa928', flood: '' }[ST];
  L.seed(29);

  // ---- the ring: a round slab, a kerb with lit strips, eight buttresses
  ao(0, 0.1, 10, 10, 0.5); cyl(4.85, 0.34, concD, 0, 0, 0, { seg: 64, dirtH: 0.5 }); cyl(4.45, 0.08, deck, 0, 0.34, 0, { seg: 64, dirt: 0.2 });
  const arc = (r0, r1, y, h, a0, a1, mat, o = {}) => { // a piece of a ring wall, from angle a0 to a1
    const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: !!o.bev, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 20 });
    g.rotateX(-PI / 2); { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3); } return mesh(g, mat, 0, y, 0, o); };
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) * PI / 4, b = a + PI / 4, g = L.group(0, 0, 0, a);
    arc(3.95, 4.6, 0.34, 0.62, a + 0.12, b - 0.12, conc, { bev: true, dirtH: 0.8 }); arc(4.12, 4.42, 1.0, 0.1, a + 0.17, b - 0.17, dark, nc); arc(4.17, 4.37, 1.1, 0.06, a + 0.2, b - 0.2, strip, nc); arc(4.62, 4.68, 0.62, 0.2, a + 0.2, b - 0.2, strip, nc);
    box(1.3, 1.25, 1.05, conc, 4.25, 0.2, 0, { parent: g, dirtH: 1 }); box(1.0, 0.16, 0.7, steelD, 4.2, 1.45, 0, { parent: g, dirt: 0 }); box(0.3, 0.7, 1.12, steelD, 4.86, 0.2, 0, { parent: g, dirt: 0.3 });
    for (const s of [-1, 1]) cyl(0.07, 0.07, M.chrome, 4.2 + s * 0.3, 1.61, 0, { parent: g, seg: 10, dirt: 0 });
  }

  // ---- the hatch, a little toward us: its collar with bolts and a hazard band, the lid with its ribs, dogs and handwheel
  const hx = 0, hz = 0.62, H = L.group(hx, 0, hz), p = { parent: H };
  ao(hx, hz, 6, 6, 0.5, 0.43); cyl(2.95, 0.4, steelD, 0, 0.4, 0, { ...p, seg: 64, dirt: 0.3 }); cyl(2.62, 0.75, steel, 0, 0.8, 0, { ...p, seg: 64, rTop: 2.5, dirt: 0.4 });
  { const g = new THREE.RingGeometry(2.55, 2.9, 72, 1); g.rotateX(-PI / 2); const uv = g.attributes.uv, q = g.attributes.position; for (let i = 0; i < uv.count; i++) { const an = Math.atan2(q.getZ(i), q.getX(i)); uv.setXY(i, an / PI * 6, Math.hypot(q.getX(i), q.getZ(i)) * 0.7); } mesh(g, M.hazard, 0, 0.815, 0, { ...p, ...nc }); }
  for (let k = 0; k < 20; k++) { const a = k * PI / 10; cyl(0.09, 0.12, M.chrome, cos(a) * 2.72, 0.8, sin(a) * 2.72, { ...p, seg: 6, dirt: 0 }); }
  hoop(2.42, 0.13, steelD, 0, 1.56, 0, p); hoop(2.2, 0.05, warm, 0, 1.6, 0, { ...p, cast: false });
  { const g = new THREE.SphereGeometry(4.4, 56, 14, 0, PI * 2, 0, Math.asin(2.08 / 4.4)); g.translate(0, -4.4 * cos(Math.asin(2.08 / 4.4)), 0); mesh(g, lid, 0, 1.6, 0, { ...p, dirt: 0.1 }); } // (the lid: a shallow cap)
  for (let k = 0; k < 6; k++) { const r = L.group(hx, 0, hz, k * PI / 3 + 0.26); { const g = L.group(1.32, 1.9, 0, 0, r); g.rotation.z = -0.3; box(1.4, 0.24, 0.34, rib, 0, -0.04, 0, { parent: g, dirt: 0 }); } box(0.7, 0.36, 0.46, yellow, 2.2, 1.56, 0, { parent: r, dirt: 0.2 }); box(0.3, 0.12, 0.6, steelD, 2.0, 1.86, 0, { parent: r, dirt: 0 }); } // (its ribs, and the dogs that hold it down)
  cyl(0.72, 0.3, steel, 0, 2.0, 0, { ...p, seg: 32, dirt: 0 }); cyl(0.16, 0.7, M.chrome, 0, 2.2, 0, { ...p, seg: 16, dirt: 0 });
  hoop(0.86, 0.1, yellow, 0, 2.82, 0, p); for (const a of [0.4, 0.4 + PI / 2]) box(1.7, 0.1, 0.1, yellow, 0, 2.77, 0, { ...p, ry: a, dirt: 0 }); sphere(0.17, M.chrome, 0, 2.86, 0, p);
  L.mark('hatch', hx, 2, hz);

  // ---- the pump house, behind it to the left: a steel box with a chamfered roof, a grille, a fan
  const px = -1.75, pz = -2.62, P = L.group(px, 0, pz, 0.12), q = { parent: P };
  ao(px, pz, 4.2, 3.0, 0.5, 0.43); box(3.5, 2.7, 2.1, conc, 0, 0.4, 0, { ...q, dirtH: 1.2 }); box(3.7, 0.3, 2.3, steelD, 0, 1.0, 0, { ...q, dirt: 0.2 }); box(3.74, 0.5, 2.34, plate, 0, 3.05, 0, { ...q, dirt: 0 }); box(3.1, 0.34, 1.75, steel, 0, 3.5, 0, { ...q, dirt: 0 });
  box(1.1, 0.95, 0.08, M.grille(), -0.95, 1.55, 1.07, { ...q, dirt: 0 }); box(1.5, 0.16, 0.1, strip, 0.75, 2.62, 1.09, { ...q, ...nc }); box(0.85, 1.5, 0.1, steelD, 0.85, 0.75, 1.07, { ...q, dirt: 0.3 }); box(0.4, 0.3, 0.12, warm, 0.85, 1.75, 1.08, { ...q, ...nc });
  cyl(0.72, 0.34, steelD, -0.75, 3.8, 0, { ...q, seg: 32, dirt: 0 }); cyl(0.6, 0.05, dark, -0.75, 4.12, 0, { ...q, seg: 32, dirt: 0 }); hoop(0.66, 0.07, yellow, -0.75, 4.16, 0, q); for (let k = 0; k < 3; k++) box(1.14, 0.05, 0.2, steel, -0.75, 4.15, 0, { ...q, ry: k * PI / 3 + 0.3, dirt: 0 }); cyl(0.14, 0.1, M.chrome, -0.75, 4.17, 0, { ...q, seg: 12, dirt: 0 });
  box(1.1, 0.4, 1.0, steelD, 0.8, 3.82, 0, { ...q, dirt: 0 }); box(1.0, 0.05, 0.3, M.hazard, 0.8, 4.22, 0.28, { ...q, ...nc });

  // ---- the air bottles, behind it to the right, and the pipes to the shaft
  for (const [x, z] of [[0.98, -3.15], [2.36, -2.72]]) { ao(x, z, 1.6, 1.6, 0.45, 0.43); cyl(0.66, 0.3, steelD, x, 0.4, z, { seg: 28 }); cyl(0.6, 2.5, white, x, 0.7, z, { seg: 32, dirtH: 0.8 }); sphere(0.6, white, x, 3.2, z, { dome: true, dirt: 0 }); for (const y of [1.25, 2.75]) hoop(0.62, 0.07, steelD, x, y, z); cyl(0.13, 0.36, brass, x, 3.74, z, { seg: 12, dirt: 0 }); hoop(0.64, 0.05, strip, x, 2.02, z, { cast: false }); }
  pipe([[0.98, 4.02, -3.15], [1.7, 4.02, -2.93], [2.36, 4.02, -2.72]], 0.1, brass);
  pipe([[2.36, 1.0, -2.2], [2.9, 1.0, -1.5], [2.9, 1.0, -0.35], [2.25, 1.0, 0.1]], 0.2, steelD); for (const [x, z] of [[2.9, -1.35], [2.9, -0.5]]) hcyl(0.29, 0.14, M.chrome, x, 1.0, z, { axis: 'z', dirt: 0 });
  cyl(0.09, 0.6, M.chrome, 2.9, 1.15, -0.92, { seg: 10, dirt: 0 }); hoop(0.3, 0.06, brass, 2.9, 1.76, -0.92); beam([2.62, 1.76, -0.92], [3.18, 1.76, -0.92], 0.07, 0.07, brass); // (its valve)
  pipe([[-3.1, 1.3, -1.7], [-3.1, 1.3, -0.4], [-2.35, 1.3, 0.05]], 0.3, white); for (const z of [-1.5, -0.6]) hcyl(0.4, 0.16, steelD, -3.1, 1.3, z, { axis: 'z', dirt: 0 });

  // ---- the lamp on its post, at the right: what it shows is the dome's state
  const lx = 3.55, lz = -1.75; cyl(0.3, 0.3, steelD, lx, 0.4, lz, { seg: 16 }); cyl(0.13, 3.7, steel, lx, 0.6, lz, { seg: 12, rTop: 0.1 }); cyl(0.5, 0.2, steelD, lx, 4.2, lz, { seg: 20, dirt: 0 });
  sphere(0.56, FLOOD ? M.plain('#1c2b2c', 0.2, 0.3) : em(LAMP, 2.2), lx, 4.84, lz, { cast: false, dirt: 0 }); cyl(0.4, 0.12, steelD, lx, 5.32, lz, { seg: 20, dirt: 0 }); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.5; beam([lx + cos(a) * 0.52, 4.35, lz + sin(a) * 0.52], [lx + cos(a) * 0.52, 5.34, lz + sin(a) * 0.52], 0.05, 0.05, steelD); }
  L.mark('lamp', lx, 4.84, lz);
  if (!FLOOD) { pointLight(LAMP, 9, lx - 0.3, 4.9, lz + 0.8, 6); pointLight(TEAM, 5, 0, 1.6, 4.2, 5); pointLight('#ffd9a0', 7, 0, 3.4, hz + 1.6, 5); }
}
